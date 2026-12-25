import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { heightAt, type GroundTriangle } from '../height-shading.js';
import { openPsxDisc } from '../psx-iso.js';
import { decompressXgLzss, openXgDiscFs, XG_DISC_DIRS, XG_TITLE_FIELD_ID, XG_US_CD1_BUILD, XG_US_CD2_BUILD, type XgDiscFs } from './addresses.js';
import { xgRoomToDrawing } from './map.js';
import { XG_WORLD_MAP_ID } from './places.js';
import { xenogearsSource } from './source.js';
import { extractXgWorldMapData, parseWalkmeshBundle, parseXgFieldRoom, readXgRadar, type XgFieldWalkmesh } from './walkmesh.js';

/** A walkmesh of one mesh a triangle, all passable. */
function bundleOf(meshes: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>): Uint8Array {
    const [materialsAt, firstAt] = [0x38, 0x3c];
    const bytes = new Uint8Array(firstAt + meshes.length * 40);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, meshes.length, true);
    view.setUint32(0x14, materialsAt, true);
    meshes.forEach((corners, m) => {
        const [triangleAt, verticesAt] = [firstAt + m * 40, firstAt + m * 40 + 16];
        view.setUint32(4 + m * 4, 14, true);
        view.setUint32(0x18 + m * 8, triangleAt, true);
        view.setUint32(0x1c + m * 8, verticesAt, true);
        [0, 1, 2, -1, -1, -1].forEach((n, i) => view.setInt16(triangleAt + i * 2, n, true));
        corners.forEach((c, i) => c.forEach((n, k) => view.setInt16(verticesAt + i * 8 + k * 2, n, true)));
    });
    return bytes;
}

const FLOOR = [[0, 0, 0], [100, 0, 0], [0, 0, 100]] as const;
const LEDGE = [[0, -200, 0], [50, -200, 0], [0, -200, 50]] as const;
const CAMERA = [[-9000, 0, -9000], [9000, 0, -9000], [0, 0, 9000]] as const;

describe("Xenogears' ground", () => {
    it('XG-17: a field keeps every mesh but the last, which is the camera’s', () => {
        const { vertices, triangles, boundaryEdges } = parseWalkmeshBundle(bundleOf([FLOOR, LEDGE, CAMERA]));
        expect(vertices).toEqual([...FLOOR, ...LEDGE]);
        expect(triangles).toHaveLength(2);
        expect(boundaryEdges).toHaveLength(6);
    });

    /* a TIM of 8 by 2 pixels: every kind of colour, low half of each byte first */
    const radar = (magic = 0x10) => {
        const bytes = new Uint8Array(8 + 12 + 12 + 8);
        const view = new DataView(bytes.buffer);
        view.setUint32(0, magic, true);
        view.setUint32(8, 12, true);
        view.setUint16(20 + 8, 2, true);
        view.setUint16(20 + 10, 2, true);
        bytes.set([0x10, 0x76, 0xa9, 0xcb, 0xed, 0xbf, 0xbb, 0x1b], 32);
        return bytes;
    };
    it('XG-16: the radar is read whole, over the whole world', () => {
        expect(readXgRadar(radar())).toEqual({
            cols: 8, rows: 2, cellStepX: 0x1000, cellStepZ: 0x4000,
            cells: [
                'ocean', 'highland', 'highland', 'land', 'land', 'coast', 'ocean', 'coast',
                'ocean', 'ocean', 'ocean', 'ocean', 'ocean', 'ocean', 'ocean', 'highland',
            ],
        });
        expect(readXgRadar(radar(0x11))).toBeNull();
        expect(readXgRadar(radar().subarray(0, 39))).toBeNull();
    });
});

/* Every run recorded: the shared saves' and the recipes' folders of `<frame>/ram.bin`. */
const savesDir = process.env['XG_SAVE_RUNS'] ?? '';
const runs = [
    ...(savesDir === '' ? [] : fs.readdirSync(savesDir).map(r => path.join(savesDir, r, 'snapshots'))),
    ...['XG_SNAPSHOTS', 'XG_CHEST_RUNS', 'XG_GIFT_RUN'].flatMap(name => process.env[name]?.split(':') ?? []),
].filter(dir => dir !== '' && fs.existsSync(dir));
const cd1 = process.env['XG_CD1_ROM'] ?? '';

function withDisc(use: (disc: XgDiscFs) => void): void {
    const fd = fs.openSync(cd1, 'r');
    try {
        const disc = openPsxDisc({
            name: cd1,
            size: fs.fstatSync(fd).size,
            read(offset, length) {
                const b = new Uint8Array(length);
                return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
            },
        });
        if (!disc) throw new Error('XG_CD1_ROM is no PlayStation disc');
        use(openXgDiscFs(disc));
    } finally {
        fs.closeSync(fd);
    }
}

function* recorded(): Generator<{ at: string; locationId: string | null; x: number; y: number; z: number; roomId?: number }> {
    for (const run of runs)
        for (const frame of fs.readdirSync(run).sort()) {
            const file = path.join(run, frame, 'ram.bin');
            if (!fs.existsSync(file)) continue;
            const ram = fs.readFileSync(file);
            const psx = consolePsx(ram.readUInt16LE(0x1807c) === 2 ? XG_US_CD2_BUILD : XG_US_CD1_BUILD);
            psx.ram.set(ram);
            const state = xenogearsSource.createSession(psx.memory)?.poll();
            if (state?.phase !== 'in_stage' || !state.position) continue;
            const { x, y, z, roomId } = state.position;
            yield { at: `${path.basename(path.dirname(run))}/${frame}`, locationId: state.locationId, x, y, z, ...(roomId === undefined ? {} : { roomId }) };
        }
}

/** The field's walkmesh with its camera's mesh alone taken for ground. */
function cameraMesh(bytes: Uint8Array): Uint8Array {
    const field = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const mesh = decompressXgLzss(bytes.subarray(field.getUint32(0x134, true))).slice();
    const view = new DataView(mesh.buffer);
    const last = view.getUint32(0, true) - 1;
    view.setUint32(4, view.getUint32(4 + last * 4, true), true);
    for (const half of [0x18, 0x1c]) view.setUint32(half, view.getUint32(half + last * 8, true), true);
    view.setUint32(0, 2, true);
    return mesh;
}

function heightsUnder({ vertices, triangles }: Pick<XgFieldWalkmesh, 'vertices' | 'triangles'>, x: number, z: number): number[] {
    return triangles.filter(t => t.walkable).flatMap(t => {
        const [a, b, c] = [vertices[t.v0], vertices[t.v1], vertices[t.v2]];
        if (!a || !b || !c) throw new Error('a triangle with a corner its mesh lacks');
        const h = heightAt([a, b, c] satisfies GroundTriangle, x, z);
        return h === null ? [] : [0 - h];
    });
}

describe.runIf(cd1 !== '')("Xenogears' ground, off the disc", () => {
    it.runIf(savesDir !== '')('XG-16: every recorded step on the World Map is on land', () => {
        withDisc(disc => {
            const world = extractXgWorldMapData(disc);
            if (!world) throw new Error('no World Map on the disc');
            let steps = 0;
            for (const p of recorded()) {
                if (p.locationId !== XG_WORLD_MAP_ID) continue;
                const cell = Math.floor(-p.z / world.cellStepZ) * world.cols + Math.floor(p.x / world.cellStepX);
                expect(['land', 'highland'], `${p.at} at ${p.x}, ${-p.z}`).toContain(world.cells[cell]);
                steps++;
            }
            expect(steps).toBeGreaterThan(10);
        });
        /* not a budget: hundreds of 2 MiB snapshots */
    }, 600_000);

    it.runIf(runs.length > 0)('XG-17: no room stands anyone on its camera’s mesh alone', () => {
        withDisc(disc => {
            let standing = 0;
            const nowhere: string[] = [];
            for (const p of recorded()) {
                if (p.roomId === undefined) continue;
                const bytes = disc.readFile(XG_DISC_DIRS.field, 184 + p.roomId * 2);
                const room = bytes && parseXgFieldRoom(p.roomId, bytes);
                if (!room) throw new Error(`${p.at}: no field ${p.roomId}`);
                if (heightsUnder(room, p.x, p.z).length > 0) {
                    standing++;
                    continue;
                }
                const camera = heightsUnder(parseWalkmeshBundle(cameraMesh(bytes)), p.x, p.z);
                expect(camera, `${p.at} in field ${p.roomId}: only the camera's mesh is under the party`).toEqual([]);
                nowhere.push(`${p.at} field ${p.roomId} ${p.x},${p.y},${p.z}`);
            }
            expect(standing).toBeGreaterThan(100);
            /* a recipe that jumps into a room by a poke has the party off every mesh until the room places them */
            expect(nowhere.length, nowhere.join('\n')).toBeLessThan(standing / 20);
        });
        /* not a budget: hundreds of 2 MiB snapshots, each with its room off the disc */
    }, 600_000);

    it('XG-17: every field keeps ground, and is framed on it, not on what lies far off', () => {
        withDisc(disc => {
            const loose: string[] = [];
            let fields = 0;
            for (let id = 0; id < 730; id++) {
                if (id === XG_TITLE_FIELD_ID) continue;
                const bytes = disc.readFile(XG_DISC_DIRS.field, 184 + id * 2);
                const room = bytes && parseXgFieldRoom(id, bytes);
                if (!room) throw new Error(`field ${id} has no ground`);
                fields++;
                const { fit, ground } = xgRoomToDrawing(room);
                expect(ground.length, `field ${id}`).toBeGreaterThan(0);
                /* of the frame's 1000: the rest is its edge, and room for a door or a chest beside the ground */
                const xs = ground.flatMap(t => t.map(c => c[0]));
                const zs = ground.flatMap(t => t.map(c => c[2]));
                const span = (n: number[]): number => n.reduce((a, b) => Math.max(a, b), -Infinity) - n.reduce((a, b) => Math.min(a, b), Infinity);
                const filled = Math.max(span(xs), span(zs)) * fit.scale;
                if (filled < 700) loose.push(`${id}: ${Math.round(filled)}`);
            }
            expect(fields).toBe(729);
            expect(loose).toEqual([]);
        });
        /* not a budget: it reads every room of the disc */
    }, 300_000);
});
