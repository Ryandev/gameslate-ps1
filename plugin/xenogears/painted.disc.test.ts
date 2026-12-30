import fs from 'node:fs';
import path from 'node:path';
import type { InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { agreedCamera, type Seen } from '../seen-camera.js';
import type { Vec3 } from '../topdown.js';
import { openXgDiscFs, XG_DISC_DIRS, XG_FIELD_ENTITY, XG_RAM, XG_US_CD1_BUILD, XG_US_CD2_BUILD, type XgDiscFs } from './addresses.js';
import { xgExtractor } from './assets.js';
import { xgPxAt, xgWorldFit } from './map.js';
import { readXgMesh, type XgFace } from './mesh.js';
import { paintXgWorld } from './painted-world.js';
import { xenogearsSource } from './source.js';
import { readXgThings, thingsToPaint } from './things.js';
import { extractXgWorldMapData } from './walkmesh.js';

/* The pictures held against the player's own disc (`XG_CD1_ROM`) and runs (`XG_SAVE_RUNS`, `XG_CHEST_RUNS`). */
const cd1 = process.env['XG_CD1_ROM'] ?? '';
const savesDir = process.env['XG_SAVE_RUNS'] ?? '';
const runs = [
    ...(savesDir === '' ? [] : fs.readdirSync(savesDir).map(r => path.join(savesDir, r, 'snapshots'))),
    ...['XG_SNAPSHOTS', 'XG_CHEST_RUNS', 'XG_GIFT_RUN'].flatMap(name => process.env[name]?.split(':') ?? []),
].filter(dir => dir !== '' && fs.existsSync(dir));

function withDisc(use: (input: InputFile) => void): void {
    const fd = fs.openSync(cd1, 'r');
    try {
        use({
            name: cd1,
            size: fs.fstatSync(fd).size,
            read(offset, length) {
                const b = new Uint8Array(length);
                return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
            },
        });
    } finally {
        fs.closeSync(fd);
    }
}
function filesOf(input: InputFile): ReturnType<typeof openXgDiscFs> {
    const disc = openPsxDisc(input);
    if (!disc) throw new Error('XG_CD1_ROM is no PlayStation disc');
    return openXgDiscFs(disc);
}
const SCREEN = { width: 320, height: 224 } as const;
const QUAD = { words: 9, command: 0x2c, corner: 8 } as const;

const nameOf = (uv: readonly number[], clut: number, page: number): string => [...uv, clut & 0x7fff, page & 31].join();

/** The faces the console was drawing, each told by its texture alone and whole on the screen; one the room has twice isn't told. */
function facesOnScreen(ram: Buffer, faces: readonly XgFace[]): Seen[] {
    const byName = new Map<string, XgFace[]>();
    for (const f of faces) {
        if (f.corners.length !== 4 || f.colour) continue;
        const name = nameOf(f.corners.flatMap(c => [c.u, c.v]), f.clut, f.page);
        byName.set(name, [...(byName.get(name) ?? []), f]);
    }
    const seen: Seen[] = [];
    for (let at = 4; at + QUAD.words * 4 < ram.length; at += 4) {
        /* the command's last two bits are how it's lit and mixed */
        if (ram[at - 1] !== QUAD.words || ((ram[at + 3] ?? 0) & ~3) !== QUAD.command) continue;
        const corners = [0, 1, 2, 3].map(i => at + i * QUAD.corner);
        const name = nameOf(corners.flatMap(o => [ram[o + 8] ?? 0, ram[o + 9] ?? 0]), ram.readUInt16LE(at + 10), ram.readUInt16LE(at + 18));
        const [face, twice] = byName.get(name) ?? [];
        const screen = corners.map(o => [ram.readInt16LE(o + 4), ram.readInt16LE(o + 6)] as const);
        const isDrawn = screen.every(([u, v]) => u >= 0 && u <= SCREEN.width && v >= 0 && v <= SCREEN.height) && screen.some(([u, v]) => u !== 0 || v !== 0);
        if (face && !twice && isDrawn) seen.push({ corners: face.corners.map(c => c.at), screen });
    }
    return seen;
}

/* not budgets: they read the whole disc, on a loaded machine */
const DISC_TIMEOUT_MS = 600_000;

describe.runIf(cd1 !== '')("Xenogears' pictures, off the disc", () => {
    it("XG-18, XG-20: a place's pictures have its outlines' names, one each at most, and come with the same map", () => {
        withDisc(input => {
            const extractor = xgExtractor();
            const parts = extractor.listAssets([input], 'folder').assets;
            const build = (id: string) => extractor.buildAsset(id, [input]);
            const outlines = build('nortune-kislev');
            const pictures = parts.filter(p => p.id.startsWith('picture-nortune-kislev')).map(p => build(p.id));
            const names = outlines.flatMap(o => (o.kind === 'floorplan' ? [o.id] : []));
            const painted = pictures.flat().flatMap(o => (o.kind === 'image' ? [o.id] : []));
            expect(new Set(painted).size).toBe(painted.length);
            expect(names).toEqual(expect.arrayContaining(painted));
            expect(painted.length).toBeGreaterThan(names.length / 2);
            const placeOf = (out: typeof outlines) => out.find(o => o.kind === 'location');
            for (const part of pictures) expect(placeOf(part)).toEqual(placeOf(outlines));
        });
    }, DISC_TIMEOUT_MS);

    it("XG-22: the World Map's picture has its land and its sea where the outline does", () => {
        withDisc(input => {
            const disc = filesOf(input);
            const world = extractXgWorldMapData(disc);
            if (!world) throw new Error('no World Map on the disc');
            const fit = xgWorldFit(world);
            const { width, pixels } = paintXgWorld(disc, fit);
            const isSea = (x: number, z: number): boolean => {
                const [u, v] = xgPxAt(fit, [x, 0, -z]);
                const e = (Math.floor((v * width) / 1000) * width + Math.floor((u * width) / 1000)) * 4;
                const [r = 0, g = 0, b = 0, a = 0] = pixels.subarray(e, e + 4);
                expect(a).toBe(255);
                return b > r * 1.5 && b > g * 1.2;
            };
            const agreed = { sea: 0, land: 0 };
            const all = { sea: 0, land: 0 };
            world.cells.forEach((cell, i) => {
                if (cell === 'coast') return;
                const kind = cell === 'ocean' ? 'sea' : 'land';
                all[kind]++;
                if (isSea(((i % world.cols) + 0.5) * world.cellStepX, (Math.floor(i / world.cols) + 0.5) * world.cellStepZ) === (kind === 'sea')) agreed[kind]++;
            });
            expect(agreed.sea / all.sea).toBeGreaterThan(0.95);
            expect(agreed.land / all.land).toBeGreaterThan(0.95);
        });
    }, DISC_TIMEOUT_MS);

    /** Each recorded moment in a room: the console's memory, and where the player is. */
    function* recordedRooms(): Generator<{ ram: Buffer; roomId: number; at: Vec3 }> {
        for (const run of runs)
            for (const frame of fs.readdirSync(run)) {
                const file = path.join(run, frame, 'ram.bin');
                if (!fs.existsSync(file)) continue;
                const ram = fs.readFileSync(file);
                const psx = consolePsx(ram.readUInt16LE(0x1807c) === 2 ? XG_US_CD2_BUILD : XG_US_CD1_BUILD);
                psx.ram.set(ram);
                const state = xenogearsSource.createSession(psx.memory)?.poll();
                if (state?.phase !== 'in_stage' || state.position?.roomId === undefined) continue;
                const { x, y, z, roomId } = state.position;
                yield { ram, roomId, at: [x, y, z] };
            }
    }
    const fieldOf = (disc: XgDiscFs, roomId: number): Uint8Array => {
        const field = disc.readFile(XG_DISC_DIRS.field, 184 + roomId * 2);
        if (!field) throw new Error(`no field ${roomId}`);
        return field;
    };

    /* the running game's own mark on each thing says whether it draws it */
    it.runIf(runs.length > 0)('XG-19: in every recorded room the game draws what a picture shows, and nothing said to be gone', () => {
        withDisc(input => {
            const disc = filesOf(input);
            const HIDDEN = 0x20;
            const seen = { there: { drawn: 0, not: 0 }, gone: { drawn: 0, not: 0 }, either: { drawn: 0, not: 0 } };
            for (const { ram, roomId } of recordedRooms()) {
                const actors = ram.readInt32LE(XG_RAM.fieldTotalActors & 0x1fffff);
                const from = ram.readUInt32LE(XG_RAM.fieldActorArrayPtr & 0x1fffff) & 0x1fffff;
                for (const { index, opening } of readXgThings(fieldOf(disc, roomId))) {
                    if (index >= actors) continue;
                    const isHidden = (ram.readUInt16LE(from + index * XG_FIELD_ENTITY.stride + XG_FIELD_ENTITY.flagsOff) & HIDDEN) !== 0;
                    seen[opening][isHidden ? 'not' : 'drawn']++;
                }
            }
            expect(seen.there.drawn).toBeGreaterThan(300);
            expect(seen.gone.drawn).toBe(0);
            /* a few snapshots are of a room still loading, its things not yet set out */
            expect(seen.there.not / seen.there.drawn).toBeLessThan(0.02);
        });
    }, DISC_TIMEOUT_MS);

    /* a snapshot's memory still holds the list of faces the console was drawing: a textured quad is 9 words, a corner every second */
    it.runIf(runs.length > 0)('XG-18: the faces are the ones the game was drawing: in five recorded rooms or more one camera has every one of them on its pixels, and the player on the screen', () => {
        withDisc(input => {
            const disc = filesOf(input);
            const held = new Set<number>();
            const tries = new Map<number, number>();
            for (const { ram, roomId, at } of recordedRooms()) {
                const tried = tries.get(roomId) ?? 0;
                /* working the camera out takes a while: three moments of a room are enough to ask */
                if (held.has(roomId) || tried >= 3) continue;
                tries.set(roomId, tried + 1);
                const field = fieldOf(disc, roomId);
                const seen = facesOnScreen(ram, readXgMesh(field, thingsToPaint(readXgThings(field)) ?? []));
                /* fewer say little */
                if (seen.length < 24) continue;
                /* a room in motion (a scene, a lift) has some of its faces elsewhere: it isn't told by this */
                const { camera, agree } = agreedCamera(seen, at);
                const [u, v] = camera(at);
                if (agree.length === seen.length && u > 0 && u < SCREEN.width && v > 0 && v < SCREEN.height) held.add(roomId);
            }
            expect(held.size, [...held].join()).toBeGreaterThanOrEqual(5);
            /* the rooms the README names, of those recorded here */
            expect([5, 69, 104, 241, 254, 290, 466, 628, 641].filter(id => tries.has(id) && !held.has(id))).toEqual([]);
        });
    }, DISC_TIMEOUT_MS);
});
