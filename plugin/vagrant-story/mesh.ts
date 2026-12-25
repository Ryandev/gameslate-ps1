import type { Vec3 } from '../topdown.js';
import { VRAM_H, VRAM_W, type PsxVram } from '../psx-gpu.js';

/*
 * What the game draws of a room, y up like the ground (`ground.ts`):
 * - the room section's first part: a count of groups, a 64-byte header each, then each group's
 *   triangles (32 bytes) and quads (40). A face's first corner is three s16; the others are signed
 *   bytes from it, times 8, or times 1 where the header's second byte has bit 3 set. The texture's
 *   corners start from the third, as in the shapes (`models.ts`), the colours from the first;
 * - the zone's `ZONEnnn.ZND`: at `+0x10` a list of TIMs that fill the console's video memory.
 * The layout is a fact read from the source of morris/vstools (MIT), none of its code used;
 * checked on the disc: every room's faces end exactly where the section does, and
 * the faces are the ones a recorded run was drawing (`painted.disc.test.ts`).
 */
const GROUP_BYTES = 64;
const FINE_BIT = 0x08;
const TRIANGLE_BYTES = 32;
const QUAD_BYTES = 40;
const SEE_THROUGH = 0x02;
/*
 * The texture page every zone shares, none of it a picture of the room: a blank patch (black for the
 * dark behind a wall or down a pit, pale for the forest's mist), the green arrows at the doors, light,
 * and the runes a script moves into place, which lie in a corner of the room until it does.
 */
const SHARED_PAGE = 6;
const PAGE_BITS = 0x1f;

export interface MeshCorner {
    readonly at: Vec3;
    readonly u: number;
    readonly v: number;
    readonly rgb: Vec3;
}
export interface MeshFace {
    /** three or four, the console's order: 0 1 2, then 2 1 3 */
    readonly corners: readonly MeshCorner[];
    readonly page: number;
    readonly clut: number;
    readonly seeThrough: boolean;
    /** from the page every zone shares: nothing of the room's own */
    readonly shared: boolean;
}

export function readVsMesh(mpd: Uint8Array): MeshFace[] {
    const view = new DataView(mpd.buffer, mpd.byteOffset, mpd.byteLength);
    const room = view.getUint32(0, true);
    const start = room + 96;
    const end = start + view.getUint32(room, true);
    const groups = view.getUint32(start, true);
    let at = start + 4 + groups * GROUP_BYTES;
    const faces: MeshFace[] = [];
    for (let g = 0; g < groups; g++) {
        const scale = (view.getUint8(start + 4 + g * GROUP_BYTES + 1) & FINE_BIT) !== 0 ? 1 : 8;
        const [triangles, quads] = [view.getUint32(at, true), view.getUint32(at + 4, true)];
        at += 8;
        for (let f = 0; f < triangles + quads; f++) {
            const quad = f >= triangles;
            const o = at;
            const b = (n: number): number => view.getUint8(o + n);
            const [x, y, z] = [view.getInt16(o, true), view.getInt16(o + 2, true), view.getInt16(o + 4, true)];
            const near = (n: number): Vec3 => [x + view.getInt8(o + n) * scale, 0 - y - view.getInt8(o + n + 1) * scale, z + view.getInt8(o + n + 2) * scale];
            const corners: MeshCorner[] = [
                { at: [x, 0 - y, z], rgb: [b(12), b(13), b(14)], u: b(24), v: b(25) },
                { at: near(6), rgb: [b(16), b(17), b(18)], u: b(28), v: b(29) },
                { at: near(9), rgb: [b(20), b(21), b(22)], u: b(19), v: b(23) },
            ];
            if (quad) corners.push({ at: near(32), rgb: [b(36), b(37), b(38)], u: b(35), v: b(39) });
            const page = view.getUint16(o + 30, true);
            faces.push({ corners, clut: view.getUint16(o + 26, true), page, shared: (page & PAGE_BITS) === SHARED_PAGE, seeThrough: (b(15) & SEE_THROUGH) !== 0 });
            at += quad ? QUAD_BYTES : TRIANGLE_BYTES;
        }
    }
    if (at !== end) throw new Error(`Vagrant Story room's faces end at ${at}, not ${end}`);
    return faces;
}

export function readVsZoneVram(znd: Uint8Array): PsxVram {
    const view = new DataView(znd.buffer, znd.byteOffset, znd.byteLength);
    const vram = new Uint16Array(VRAM_W * VRAM_H);
    const list = view.getUint32(16, true);
    let at = list + 20;
    for (let n = view.getUint32(list + 16, true); n > 0; n--) {
        const image = at + 4 + 8;
        const [x, y, w, h] = [4, 6, 8, 10].map(o => view.getUint16(image + o, true));
        if (view.getUint32(at + 4, true) !== 0x10 || x === undefined || y === undefined || w === undefined || h === undefined) throw new Error('a zone picture that is no TIM');
        for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) vram[(y + r) * VRAM_W + x + c] = view.getUint16(image + 12 + (r * w + c) * 2, true);
        at += 4 + view.getUint32(at, true);
    }
    return vram;
}
