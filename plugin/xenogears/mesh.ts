/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import { VRAM_H, VRAM_W, type PsxVram } from '../psx-gpu.js';
import type { Vec3 } from '../topdown.js';
import { decompressXgLzss } from './addresses.js';
import type { XgThing } from './things.js';

/*
 * What the game draws of a field, y up like the ground (`map.ts`):
 * - at the offset in 0x138 of the field's file (`184 + 2 * field`), packed, the models. A model has
 *   one part: vertices, groups of faces (their corners' numbers) and, beside them, a list of how
 *   each face is drawn (texture corners or a colour, between the texture pages and colour tables
 *   that hold from there on);
 * - the file after it (`185 + 2 * field`): pictures for the console's video memory, by the sector.
 * The format is Noah's (`kernel/3dModel.cpp`, `field/field.cpp`: `loadImageFileToVram`), checked on
 * the disc: every list of all 729 fields ends inside its model.
 */
const MODELS_AT = 0x138;
const PART_HEADER = 0x10;
const PART_BYTES = 0x38;
const FACE_BYTES = 8;
const SECTOR = 2048;

/* how a face is drawn */
const SET_PAGE = 0xc4;
const SET_CLUT = 0xc8;
const IS_QUAD = 0x08;
const TEXTURED = 0x04;
const SEE_THROUGH = 0x02;
/** where a face's texture corners are, from its place in the list */
const QUAD_UV = [4, 6, 8, 10] as const;
const TRIANGLE_UV = [4, 6, 0] as const;

export interface XgCorner {
    readonly at: Vec3;
    readonly u: number;
    readonly v: number;
}
export interface XgFace {
    /** three or four, the console's order: 0 1 2, then 2 1 3 */
    readonly corners: readonly XgCorner[];
    readonly page: number;
    readonly clut: number;
    /** its one colour, 0 to 255 each; null when it has a texture */
    readonly colour: Vec3 | null;
    readonly seeThrough: boolean;
}

const TURN = 4096;
const cos = (a: number): number => Math.cos((a * 2 * Math.PI) / TURN);
const sin = (a: number): number => Math.sin((a * 2 * Math.PI) / TURN);

/** Its turn alone, as the rows of a 3x3, y still down. */
export function turnXg([rx, ry, rz]: Readonly<Vec3>): number[] {
    const [sx, cx, sy, cy, sz, cz] = [sin(rx), cos(rx), sin(ry), cos(ry), sin(rz), cos(rz)];
    return [cz * cy, -sz * cy, sy, sz * cx + cz * sy * sx, cz * cx - sz * sy * sx, -cy * sx, sz * sx - cz * sy * cx, cz * sx + sz * sy * cx, cy * cx];
}

/** The console's turn about x, then y, then z, and the thing's place; y up. */
function placed({ turn: [rx, ry, rz], place: [tx, ty, tz] }: Pick<XgThing, 'turn' | 'place'>): (x: number, y: number, z: number) => Vec3 {
    if (rx === 0 && ry === 0 && rz === 0) return (x, y, z) => [x + tx, 0 - y - ty, z + tz];
    const [sx, cx, sy, cy, sz, cz] = [sin(rx), cos(rx), sin(ry), cos(ry), sin(rz), cos(rz)];
    return (x, y, z) => [
        cz * cy * x - sz * cy * y + sy * z + tx,
        -((sz * cx + cz * sy * sx) * x + (cz * cx - sz * sy * sx) * y - cy * sx * z + ty),
        (sz * sx - cz * sy * cx) * x + (cz * sx + sz * sy * cx) * y + cy * cx * z + tz,
    ];
}

/** The faces of the things given, each where it stands. */
export function readXgMesh(field: Uint8Array, things: readonly XgThing[]): XgFace[] {
    if (things.length === 0) return [];
    const view = new DataView(field.buffer, field.byteOffset, field.byteLength);
    const models = decompressXgLzss(field.subarray(view.getUint32(MODELS_AT, true)));
    const from = new DataView(models.buffer, models.byteOffset, models.byteLength);
    const faces: XgFace[] = [];
    for (const thing of things) readModel(from, from.getUint32(4 + thing.model * 4, true), { part: 0, place: placed(thing) }, faces);
    return faces;
}

interface XgPart {
    readonly part: number;
    readonly place: (x: number, y: number, z: number) => Vec3;
}

/** The faces of one part of the model at `base`, added to `faces`: a field's thing has one part, a Gear one a joint. */
export function readModel(from: DataView, base: number, { part: number, place }: XgPart, faces: XgFace[]): void {
    const part = base + PART_HEADER + number * PART_BYTES;
    const vertices = base + from.getUint32(part + 8, true);
    const points = Array.from({ length: from.getUint16(part + 2, true) }, (_, i): Vec3 => {
        const o = vertices + i * 8;
        return place(from.getInt16(o, true), from.getInt16(o + 2, true), from.getInt16(o + 4, true));
    });
    let at = base + from.getUint32(part + 0x10, true);
    let draw = base + from.getUint32(part + 0x14, true);
    let [page, clut] = [0, 0];
    const corner = (n: number, uvAt: number | undefined): XgCorner => {
        const p = points[from.getUint16(at + n * 2, true)];
        if (!p) throw new Error('a Xenogears face with a corner its model lacks');
        return uvAt === undefined ? { at: p, u: 0, v: 0 } : { at: p, u: from.getUint8(draw + uvAt), v: from.getUint8(draw + uvAt + 1) };
    };
    for (let g = from.getUint16(part + 6, true); g > 0; g--) {
        let left = from.getUint16(at + 2, true);
        at += 4;
        while (left > 0) {
            const how = from.getUint8(draw + 3);
            if (how === SET_PAGE || how === SET_CLUT) {
                if (how === SET_PAGE) page = from.getUint16(draw, true);
                else clut = from.getUint16(draw, true);
                draw += 4;
                continue;
            }
            const quad = (how & IS_QUAD) !== 0;
            const textured = (how & TEXTURED) !== 0;
            const uv: readonly number[] = !textured ? [] : quad ? QUAD_UV : TRIANGLE_UV;
            const corners = [corner(0, uv[0]), corner(1, uv[1]), corner(2, uv[2])];
            if (quad) corners.push(corner(3, uv[3]));
            const colour: Vec3 | null = textured ? null : [from.getUint8(draw), from.getUint8(draw + 1), from.getUint8(draw + 2)];
            faces.push({ corners, page, clut, colour, seeThrough: (how & SEE_THROUGH) !== 0 });
            draw += !textured ? 4 : quad ? 12 : 8;
            at += FACE_BYTES;
            left--;
        }
    }
}

const isLittleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

/** A field's pictures where the game puts them in the console's video memory. */
export function readXgVram(pictures: Uint8Array): PsxVram {
    if (!isLittleEndian) throw new Error("Xenogears' pictures are read as a little-endian machine has them");
    /* a copy starts on a word, whatever the file's place in a bigger buffer */
    const words = new Uint16Array(pictures.slice(0, pictures.length & ~1).buffer);
    const vram = new Uint16Array(VRAM_W * VRAM_H);
    const whole = (count: number): number => Math.ceil((count * 2) / SECTOR) * (SECTOR / 2);
    let at = 0;
    while (at + SECTOR / 2 <= words.length) {
        const word = (n: number): number => words[at + n] ?? 0;
        const [x, wide, parts] = [word(2) + word(4), word(6), word(9)];
        let y = word(3) + word(5);
        if (wide === 0 || x + wide > VRAM_W || parts === 0) break;
        const heights = Array.from({ length: parts }, (_, p) => word(14 + p));
        at += whole(14 + parts);
        for (const high of heights) {
            for (let row = 0; row < high && y + row < VRAM_H; row++) vram.set(words.subarray(at + row * wide, at + (row + 1) * wide), (y + row) * VRAM_W + x);
            y += high;
            at += whole(wide * high);
        }
    }
    return vram;
}
