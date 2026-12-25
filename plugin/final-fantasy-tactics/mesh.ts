import { VRAM_H, VRAM_W, type PsxVram } from '../psx-gpu.js';
import type { PsxDisc } from '../psx-iso.js';
import type { Vec3 } from '../topdown.js';
import { readFftMapFiles, SLOT, viewOf, type FftMapFiles } from './gns.js';

/*
 * What the game draws of a battlefield, y up, 28 units to a tile and 12 to a step of height.
 * Format facts from the decomp's own names for the loader (the geometry block, the light record, the
 * animated parts), whose build is the disc's byte for byte (README); no code of it is used.
 * `painted.disc.test.ts` holds them against the disc: the faces that are a tile's top lie on that tile.
 */
const PICTURE_BYTES = 0x20000;
const PICTURE_X = 768;
export const CLUT_Y = 480;
const PARTS = 8;
/** where each kind of polygon's flags start: textured triangles, then quads */
const TRIANGLE_FLAGS = 0x380;
const QUAD_FLAGS = 0x780;
const LIT = 0x8000;
const NO_TILE = 0xfffe;
/** the light's record: its lamps' colours come first */
const LAMP_COLOUR_BYTES = 18;

export interface FftCorner {
    readonly at: Vec3;
    readonly u: number;
    readonly v: number;
    readonly rgb: Vec3;
}
export interface FftFace {
    /** three or four, the console's order: 0 1 2, then 2 1 3 */
    readonly corners: readonly FftCorner[];
    readonly page: number;
    readonly clut: number;
    /** the tile it is the top of, or null */
    readonly tile: { readonly x: number; readonly y: number; readonly level: number } | null;
}
export interface FftScene {
    readonly faces: readonly FftFace[];
    readonly vram: PsxVram;
}

/** A normal's light: the game's three lamps, each its colour by how much it faces it, on the ambient. */
function lamps(light: Uint8Array): (n: Vec3) => Vec3 {
    const view = viewOf(light);
    const m = (i: number): number => view.getInt16(i * 2, true) / 4096;
    const ambient = [36, 37, 38].map(i => light[i] ?? 0);
    return n => {
        const faces = [0, 1, 2].map(l => Math.max(0, (m(9 + l * 3) * n[0] + m(10 + l * 3) * n[1] + m(11 + l * 3) * n[2]) / 4096));
        const channel = (c: number): number => Math.min(255, (ambient[c] ?? 0) + (faces[0] ?? 0) * m(c * 3) * 256 + (faces[1] ?? 0) * m(c * 3 + 1) * 256 + (faces[2] ?? 0) * m(c * 3 + 2) * 256);
        return [channel(0), channel(1), channel(2)];
    };
}

type Move = (v: Vec3) => Vec3;

const turn = (a: number): [number, number] => [Math.sin((a * Math.PI) / 2048), Math.cos((a * Math.PI) / 2048)];

/** Where each moving part (a door, a windmill's sails) stands before it moves: its first keyframe. */
function restingParts(record: Uint8Array | undefined): Move[] {
    const still: Move = v => v;
    const moves = Array.from({ length: PARTS + 1 }, () => still);
    if (!record) return moves;
    const view = viewOf(record);
    const [keys, first]: [Array<readonly number[]>, number[]] = [[], []];
    const parents: number[] = [];
    let at = 0;
    for (let type = view.getUint32(at, true); type !== 0; type = view.getUint32(at, true)) {
        const count = view.getUint32(at + 4, true);
        at += 8;
        if (type === 1) {
            for (let k = 1; k <= count; k++, at += 80) keys[k] = Array.from({ length: 12 }, (_, i) => view.getInt16(at + i * 2, true));
        } else if (type === 2) {
            for (let p = 1; p <= PARTS; p++) first[p] = record[at + (p - 1) * 64] ?? 0;
            at += 8 * PARTS * 16 * 4;
        } else if (type === 3) {
            for (let p = 1; p <= count; p++, at += 4) if (p <= PARTS) parents[p] = record[at] ?? 0;
        } else throw new Error(`a moving part's record of type ${type}`);
    }
    const own = (p: number): Move => {
        const key = keys[first[p] ?? 0];
        if (!key) return still;
        const [rx = 0, ry = 0, rz = 0, , tx = 0, ty = 0, tz = 0, , sx = 4096, sy = 4096, sz = 4096] = key;
        const [[sinX, cosX], [sinY, cosY], [sinZ, cosZ]] = [turn(rx), turn(ry), turn(rz)];
        return ([x0, y0, z0]) => {
            const [x, y, z] = [(x0 * sx) / 4096, (y0 * sy) / 4096, (z0 * sz) / 4096];
            const [x1, y1] = [x * cosZ - y * sinZ, x * sinZ + y * cosZ];
            const [x2, z2] = [x1 * cosY + z * sinY, z * cosY - x1 * sinY];
            return [x2 + tx, y1 * cosX - z2 * sinX + ty, y1 * sinX + z2 * cosX + tz];
        };
    };
    for (let p = 1; p <= PARTS; p++) {
        const parent = parents[p] ?? 0;
        const [mine, theirs] = [own(p), parent > 0 && parent < p ? (moves[parent] ?? still) : still];
        moves[p] = v => theirs(mine(v));
    }
    return moves;
}

function readFaces(files: FftMapFiles): FftFace[] {
    const flags = files.find(SLOT.flags);
    const flagAt = (o: number): number => (flags ? (flags[o] ?? 0) | ((flags[o + 1] ?? 0) << 8) : LIT);
    const lit = lamps(files.get(SLOT.light));
    const moves = restingParts(files.find(SLOT.animations));
    const faces: FftFace[] = [];
    let [triangles, quads] = [0, 0];
    for (let part = 0; part <= PARTS; part++) {
        const bytes = part === 0 ? files.get(SLOT.geometry) : files.find(SLOT.parts + part - 1);
        const move = moves[part];
        if (!bytes || !move) continue;
        const view = viewOf(bytes);
        const [n = 0, p = 0, q = 0, r = 0] = [0, 2, 4, 6].map(o => view.getUint16(o, true));
        const solid = 8;
        const normals = solid + n * 18 + p * 24 + q * 18 + r * 24;
        const materials = normals + n * 18 + p * 24;
        const tiles = materials + n * 10 + p * 12 + q * 4 + r * 4;
        for (let f = 0; f < n + p; f++) {
            const quad = f >= n;
            const i = quad ? f - n : f;
            const skip = quad ? n * 18 + i * 24 : i * 18;
            const m = materials + (quad ? n * 10 + i * 12 : i * 10);
            const vector = (o: number): Vec3 => [view.getInt16(o, true), view.getInt16(o + 2, true), view.getInt16(o + 4, true)];
            const flag = quad ? flagAt(QUAD_FLAGS + (quads + i) * 2) : flagAt(TRIANGLE_FLAGS + (triangles + i) * 2);
            const corners = [0, 4, 8, 10].slice(0, quad ? 4 : 3).map((uv, c): FftCorner => {
                const [x, y, z] = move(vector(solid + skip + c * 6));
                return {
                    at: [x, 0 - y, z],
                    u: bytes[m + uv] ?? 0,
                    v: bytes[m + uv + 1] ?? 0,
                    rgb: (flag & LIT) !== 0 ? lit(vector(normals + skip + c * 6)) : [128, 128, 128],
                };
            });
            const packed = view.getUint16(tiles + f * 2, true);
            faces.push({
                corners,
                clut: (CLUT_Y << 6) | (view.getUint16(m + 2, true) & 0x3f),
                page: view.getUint16(m + 6, true),
                tile: packed === NO_TILE ? null : { x: packed >> 8, y: (packed >> 1) & 0x7f, level: packed & 1 },
            });
        }
        triangles += n;
        quads += p;
    }
    return faces;
}

/** False for the Deep Dungeon's floors: the game starts them with no lamp lit, and each crystal broken there lights them more. */
export const isFftMapLit = (disc: PsxDisc, mapId: number): boolean =>
    readFftMapFiles(disc, mapId).get(SLOT.light, LAMP_COLOUR_BYTES).some(b => b !== 0);

export function readFftScene(disc: PsxDisc, mapId: number): FftScene {
    const files = readFftMapFiles(disc, mapId);
    const vram = new Uint16Array(VRAM_W * VRAM_H);
    const texture = viewOf(disc.readRange(files.textureLba, PICTURE_BYTES));
    let at = 0;
    for (let quarter = 0; quarter < 4; quarter++)
        for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++, at += 2) vram[y * VRAM_W + PICTURE_X + quarter * 64 + x] = texture.getUint16(at, true);
    const palettes = viewOf(files.get(SLOT.palettes));
    for (let i = 0; i < 256; i++) vram[CLUT_Y * VRAM_W + i] = palettes.getUint16(i * 2, true);
    return { faces: readFaces(files), vram };
}
