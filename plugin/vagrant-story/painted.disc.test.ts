import fs from 'node:fs';
import path from 'node:path';
import { decodeHeights, type InputFile } from '@gameslate/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import type { Vec3 } from '../topdown.js';
import { VS_US_BUILD } from './addresses.js';
import { vsExtractor } from './assets.js';
import { readVsMesh, type MeshFace } from './mesh.js';
import { VS_AREAS } from './places.js';
import { vsSource } from './source.js';

/*
 * The painted rooms held against the game itself, with the player's own files: the disc (`VS_ROM`)
 * and a replay's snapshots (`VS_SNAPSHOTS`). A snapshot's memory still holds the list of faces the
 * console was drawing, each with its place on the screen, its texture and its colours' table.
 * Nothing here names a position: the camera is worked out from those lists.
 */
const DISC_TIMEOUT_MS = 600_000; // painting all 369 rooms, on a loaded machine; not a budget
const [rom = '', snapshots = ''] = [process.env['VS_ROM'], process.env['VS_SNAPSHOTS']];

/* a textured, shaded quad in the console's list: 12 words after its link, a corner every third */
const QUAD = { words: 12, command: 0x3c, mixed: 0x02, corner: 12 } as const;
/* the game keeps a zone's pictures this many pages further on than the zone's file says */
const PAGES_ON = 11;
/* what the console draws */
const SCREEN = { width: 320, height: 224 } as const;
/* a corner is drawn at a whole pixel */
const NEAR_PX = 2;

interface Seen {
    readonly face: MeshFace;
    readonly screen: readonly (readonly [number, number])[];
}

const nameOf = (uv: readonly number[], clut: number, page: number): string => [...uv, clut, page & 15].join();

/** The room's faces the console was drawing, each told by its texture alone; one the room has twice isn't told. */
function facesOnScreen(ram: Buffer, faces: readonly MeshFace[]): Seen[] {
    const byName = new Map<string, MeshFace[]>();
    for (const f of faces) {
        if (f.corners.length !== 4 || f.shared) continue;
        const name = nameOf(f.corners.flatMap(c => [c.u, c.v]), f.clut, f.page + PAGES_ON);
        byName.set(name, [...(byName.get(name) ?? []), f]);
    }
    const known: Seen[] = [];
    for (let at = 4; at + QUAD.words * 4 < ram.length; at += 4) {
        if (ram[at - 1] !== QUAD.words || ((ram[at + 3] ?? 0) & ~QUAD.mixed) !== QUAD.command) continue;
        const corners = [0, 1, 2, 3].map(i => at + i * QUAD.corner);
        const name = nameOf(corners.flatMap(o => [ram[o + 8] ?? 0, ram[o + 9] ?? 0]), ram.readUInt16LE(at + 10), ram.readUInt16LE(at + 22));
        const [face, twice] = byName.get(name) ?? [];
        if (face && !twice) known.push({ face, screen: corners.map(o => [ram.readInt16LE(o + 4), ram.readInt16LE(o + 6)] as const) });
    }
    return known;
}

/** x of a x = b, by elimination. */
function solve(a: readonly (readonly number[])[], b: readonly number[]): number[] {
    const m = a.map((row, i) => [...row, b[i] ?? 0]);
    m.forEach((_, c) => {
        const p = m.reduce((best, row, r) => (r > c && Math.abs(row[c] ?? 0) > Math.abs(m[best]?.[c] ?? 0) ? r : best), c);
        [m[c], m[p]] = [m[p] ?? [], m[c] ?? []];
        const pivot = m[c] ?? [];
        m.forEach((row, r) => {
            if (r === c) return;
            const f = (row[c] ?? 0) / (pivot[c] ?? 0);
            pivot.forEach((v, k) => (row[k] = (row[k] ?? 0) - f * v));
        });
    });
    return m.map((row, i) => (row[b.length] ?? 0) / (row[i] ?? 0));
}

interface Pair {
    readonly at: Vec3;
    readonly on: readonly [number, number];
}
type Camera = (at: Vec3) => readonly [number, number];

/** The one camera that puts these places on these pixels: eleven numbers, by least squares. */
function cameraOf(pairs: readonly Pair[], middle: Vec3): Camera {
    const near = (at: Vec3): Vec3 => [(at[0] - middle[0]) / 1000, (at[1] - middle[1]) / 1000, (at[2] - middle[2]) / 1000];
    const rows = pairs.flatMap(({ at, on: [u, v] }) => {
        const [x, y, z] = near(at);
        const [p, q] = [u / 100, v / 100];
        return [
            { row: [x, y, z, 1, 0, 0, 0, 0, -p * x, -p * y, -p * z], to: p },
            { row: [0, 0, 0, 0, x, y, z, 1, -q * x, -q * y, -q * z], to: q },
        ];
    });
    const eleven = Array.from({ length: 11 }, (_, i) => i);
    const of = (f: (r: { row: number[]; to: number }) => number): number => rows.reduce((sum, r) => sum + f(r), 0);
    const n = solve(eleven.map(i => eleven.map(j => of(r => (r.row[i] ?? 0) * (r.row[j] ?? 0)))), eleven.map(i => of(r => (r.row[i] ?? 0) * r.to)));
    return at => {
        const [x, y, z] = near(at);
        const row = (i: number): number => (n[i] ?? 0) * x + (n[i + 1] ?? 0) * y + (n[i + 2] ?? 0) * z;
        const w = row(8) + 1;
        return [(100 * (row(0) + (n[3] ?? 0))) / w, (100 * (row(4) + (n[7] ?? 0))) / w];
    };
}

/** The camera most of the faces agree on, and those: tried from three faces at a time, the same ones each run. */
function agreedCamera(seen: readonly Seen[], middle: Vec3): { camera: Camera; agree: Seen[] } {
    const pairsOf = (list: readonly Seen[]): Pair[] => list.flatMap(s => s.screen.map((on, i) => ({ at: s.face.corners[i]?.at ?? middle, on })));
    const agreeing = (camera: Camera): Seen[] =>
        seen.filter(s => pairsOf([s]).every(({ at, on }) => { const [u, v] = camera(at); return Math.hypot(u - on[0], v - on[1]) < NEAR_PX; }));
    let seed = 1;
    const pick = (): Seen[] => seen.slice((seed = (seed * 48271) % 2147483647) % seen.length).slice(0, 1);
    let agree: Seen[] = [];
    for (let t = 0; t < 2000; t++) {
        const found = agreeing(cameraOf(pairsOf([...pick(), ...pick(), ...pick()]), middle));
        if (found.length > agree.length) agree = found;
    }
    for (let t = 0; t < 4; t++) agree = agreeing(cameraOf(pairsOf(agree), middle));
    return { camera: cameraOf(pairsOf(agree), middle), agree };
}

const three = (id: number): string => id.toString().padStart(3, '0');
/* a room with fewer faces told on the screen says little */
const LEAST_FACES = 24;

describe('Vagrant Story painted from the disc', () => {
    let fd = -1;
    let file: InputFile;
    beforeAll(() => {
        if (!rom) return;
        fd = fs.openSync(rom, 'r');
        file = {
            name: 'Vagrant Story (USA).bin',
            size: fs.fstatSync(fd).size,
            read(offset, length) {
                const buf = Buffer.alloc(length);
                return new Uint8Array(buf.buffer, buf.byteOffset, fs.readSync(fd, buf, 0, length, offset));
            },
        };
    });
    afterAll(() => {
        if (fd >= 0) fs.closeSync(fd);
    });

    /** The pixels of the outline's ground the picture leaves empty, and the ones it has more than two cells, of 32 units, from any. */
    function against(heights: Uint8Array, unit: number, { width, pixels }: { width: number; pixels: Uint8Array }): { holes: number; strays: number } {
        const { triangles } = decodeHeights(heights);
        const k = width / 1000;
        const reach = 2 * 32 * unit * k + 1;
        const near = new Uint8Array(width * width);
        const holes = new Set<number>();
        for (let t = 0; t < triangles.length; t += 9) {
            const [xs, ys] = [0, 1].map(o => [0, 3, 6].map(i => (triangles[t + o + i] ?? 0) * k)) as [number[], number[]];
            /* which side of each edge a pixel's middle is on: inside, the same of all three */
            const inside = (x: number, y: number): boolean => {
                const sides = [0, 1, 2].map(i => {
                    const j = (i + 1) % 3;
                    return ((xs[j] ?? 0) - (xs[i] ?? 0)) * (y - (ys[i] ?? 0)) - ((ys[j] ?? 0) - (ys[i] ?? 0)) * (x - (xs[i] ?? 0));
                });
                return sides.every(s => s > 0.01) || sides.every(s => s < -0.01);
            };
            for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++)
                for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) if (pixels[(y * width + x) * 4 + 3] !== 255 && inside(x + 0.5, y + 0.5)) holes.add(y * width + x);
            const [x0, x1] = [Math.max(0, Math.floor(Math.min(...xs) - reach)), Math.min(width, Math.ceil(Math.max(...xs) + reach))];
            for (let y = Math.max(0, Math.floor(Math.min(...ys) - reach)); y < Math.min(width, Math.max(...ys) + reach); y++) near.fill(1, y * width + x0, y * width + x1);
        }
        let strays = 0;
        for (let i = 0; i < near.length; i++) if (near[i] === 0 && (pixels[i * 4 + 3] ?? 0) !== 0) strays++;
        return { holes: holes.size, strays };
    }

    it.runIf(rom !== '')('VS-14, VS-15, VS-16: every room has a picture over the whole of its outline\'s ground, and nothing more than two cells past it', () => {
        const extractor = vsExtractor();
        const parts = extractor.listAssets([file], 'folder').assets.filter(a => a.id.startsWith('picture-'));
        let rooms = 0;
        for (const { id } of VS_AREAS) {
            const plans = extractor.buildAsset(id, [file]);
            const outputs = parts.filter(p => p.locations?.includes(id)).flatMap(p => extractor.buildAsset(p.id, [file]));
            const location = plans.find(o => o.kind === 'location');
            /* each of the pictures' parts gives the area again, the same */
            const again = outputs.filter(o => o.kind === 'location');
            expect(again.length).toBeGreaterThan(0);
            for (const o of again) expect(o).toEqual(location);
            const layers = location?.kind === 'location' ? (location.location.map?.layers ?? []) : [];
            expect(outputs.filter(o => o.kind === 'image').map(o => o.id)).toEqual(layers.map(l => l.id));
            for (const layer of layers) {
                const picture = outputs.find(o => o.kind === 'image' && o.id === layer.id);
                const plan = plans.find(o => o.kind === 'floorplan' && o.id === layer.id);
                if (picture?.kind !== 'image' || !('pixels' in picture) || plan?.kind !== 'floorplan') throw new Error(`${layer.id}: no picture`);
                expect(against(plan.drawing.heights?.data ?? new Uint8Array(), layer.affine[0], picture), layer.id).toEqual({ holes: 0, strays: 0 });
                rooms++;
            }
        }
        expect(rooms).toBe(369);
    }, DISC_TIMEOUT_MS);

    it.runIf(rom !== '' && snapshots !== '')('VS-14: the faces are the ones the game was drawing in five rooms of a recorded run or more: one camera has every one of them on its pixels', () => {
        const disc: PsxDisc | null = openPsxDisc(file);
        const whole = new Set<number>();
        for (const name of fs.readdirSync(snapshots)) {
            const ram = path.join(snapshots, name, 'ram.bin');
            if (!fs.existsSync(ram)) continue;
            const psx = consolePsx(VS_US_BUILD);
            psx.ram.set(fs.readFileSync(ram));
            const state = vsSource.createSession(psx.memory)?.poll();
            const mpd = disc?.findFile(`MAP/MAP${three(state?.position?.roomId ?? -1)}.MPD`);
            if (!state?.position || state.phase !== 'in_stage' || !disc || !mpd) continue;
            const known = facesOnScreen(Buffer.from(psx.ram.buffer, psx.ram.byteOffset, psx.ram.byteLength), readVsMesh(disc.readRange(mpd.lba, mpd.size)));
            if (known.length < LEAST_FACES) continue;
            const { x, y, z } = state.position;
            const { camera, agree } = agreedCamera(known, [x, y, z]);
            if (agree.length < known.length) continue; // the room was moving: a door, trees, water
            /* and the same camera has Ashley, whose place comes from elsewhere, on the screen */
            const [u, v] = camera([x, y, z]);
            expect(u > 0 && u < SCREEN.width && v > 0 && v < SCREEN.height, `${name}: ${u}, ${v}`).toBe(true);
            whole.add(state.position.roomId ?? -1);
        }
        expect(whole.size).toBeGreaterThanOrEqual(5);
    }, DISC_TIMEOUT_MS);
});
