import type { SotnLayerRef, SotnParsedRoom } from './stage.js';

/*
 * Made-up tiles, colour tables and layouts, laid out as the disc's files hold them (render.ts):
 * nothing here comes from the game.
 */

export const STRIP = 0x2000;
const OVERLAY = 0x80180000;
export const RED = 31; /* BGR555 */
export const GREEN = 31 << 5;
export const BLUE = 31 << 10;
export const GREY = 16 | (16 << 5) | (16 << 10);

/** A stage's `F_<STAGE>.BIN`: 32 strips of 32x128 halfwords, strip n at the loader's x and y. */
export function stageChr(): Uint8Array {
    return new Uint8Array(32 * STRIP);
}
export function gameChr(): Uint8Array {
    return new Uint8Array(33 * STRIP);
}
/* where (x, y) of video memory sits in a 0x40000-byte strip file: four strips a 64-wide page */
export function stripOffset(x: number, y: number): number {
    const col = x - 0x200;
    const page = col >> 6;
    const strip = page * 4 + ((col & 63) >= 32 ? 1 : 0) + ((y & 0xff) >= 128 ? 2 : 0);
    return strip * STRIP + (y & 127) * 64 + (col & 31) * 2;
}
export function poke(file: Uint8Array, at: number, halfword: number): void {
    file[at] = halfword & 0xff;
    file[at + 1] = halfword >> 8;
}
/** Colour table `k` of the stage's (x 0x200, y 0xF0 + k / 16), entry `i`. */
export function setStageColour(chr: Uint8Array, k: number, i: number, colour: number): void {
    poke(chr, stripOffset(0x200 + (k % 16) * 16 + i, 0xf0 + (k >> 4)), colour);
}
/** A 16x16 tile of one 4-bit index at gfx index `gfx` of stage page `page` (texture page page + 8). */
export function fillTile(chr: Uint8Array, page: number, gfx: number, texel: number): void {
    const u0 = (gfx << 4) & 0xff;
    const v0 = gfx & 0xf0;
    for (let v = 0; v < 16; v++)
        for (let u = 0; u < 16; u += 4) {
            const word = texel | (texel << 4) | (texel << 8) | (texel << 12);
            poke(chr, stripOffset(0x200 + page * 64 + ((u0 + u) >> 2), v0 + v), word);
        }
}

export interface Layer {
    tiles: number[];
    /** per tile id: page, gfx index, colour table */
    defs: Array<[number, number, number]>;
    rect: [number, number, number, number];
    zPriority: number;
    flags: number;
}

/** An overlay holding each layer's layout and tile tables, and the refs `stage.ts` would read. */
export function overlay(layers: Layer[]): { bin: Uint8Array; refs: SotnLayerRef[] } {
    const parts: Uint8Array[] = [];
    let at = 0x100;
    const place = (bytes: Uint8Array): number => {
        const off = at;
        parts.push(bytes);
        at += (bytes.length + 3) & ~3;
        return off;
    };
    const tdAt: number[] = [];
    const refs: SotnLayerRef[] = [];
    const ptrs: Array<{ at: number; to: number }> = [];
    for (const l of layers) {
        const layout = new Uint8Array(l.tiles.length * 2);
        l.tiles.forEach((t, i) => poke(layout, i * 2, t));
        const layoutOff = place(layout);
        const n = l.defs.length;
        const page = place(Uint8Array.from(l.defs.map(d => d[0])));
        const gfx = place(Uint8Array.from(l.defs.map(d => d[1])));
        const clut = place(Uint8Array.from(l.defs.map(d => d[2])));
        const collision = place(new Uint8Array(n));
        const td = place(new Uint8Array(16));
        ptrs.push({ at: td, to: page }, { at: td + 4, to: gfx }, { at: td + 8, to: clut }, { at: td + 12, to: collision });
        tdAt.push(td);
        const [left, top, right, bottom] = l.rect;
        refs.push({ layoutOff, tileDefOff: td, left, top, right, bottom, params: 0, zPriority: l.zPriority, flags: l.flags });
    }
    const bin = new Uint8Array(at);
    let off = 0x100;
    for (const p of parts) {
        bin.set(p, off);
        off += (p.length + 3) & ~3;
    }
    const view = new DataView(bin.buffer);
    for (const { at: a, to } of ptrs) view.setUint32(a, OVERLAY + to, true);
    return { bin, refs };
}

/** A one-cell layout (16x16 tiles) all of tile `t`, but tile `other` at its first tile. */
export function oneCell(t: number, other = t): number[] {
    const tiles = new Array<number>(256).fill(t);
    tiles[0] = other;
    return tiles;
}

export const room = (over: Partial<SotnParsedRoom> = {}): SotnParsedRoom => ({
    roomIndex: 0,
    stageDir: 'TST',
    fg: null,
    bg: null,
    left: 3,
    top: 5,
    right: 3,
    bottom: 5,
    isSaveRoom: false,
    isTransitionRoom: false,
    isHiddenRoom: false,
    isWarpRoom: false,
    isSealed: false,
    isOffMap: false,
    offMapCells: new Set(),
    solidSpans: [],
    platformSpans: [],
    waterSpans: [],
    hazardSpans: [],
    ...over,
});

export const SHOW = 0x1;
export const px = (pic: { width: number; pixels: Uint8Array }, x: number, y: number): number[] => {
    const o = (y * pic.width + x) * 4;
    return [...pic.pixels.subarray(o, o + 4)];
};

