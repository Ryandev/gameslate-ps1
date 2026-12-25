/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import { VRAM_H, VRAM_W, type PsxVram } from '../psx-gpu.js';
import { VIEW_WIDTH } from '../topdown.js';
import { decompressXgLzss, splitXgArchive, XG_DISC_DIRS, type XgDiscFs } from './addresses.js';
import type { XgNorthUpFit } from './map.js';
import { DRAWN, raisedColours, type XgPainted } from './painted.js';

/*
 * XG-22: the World Map's own ground from above, as the story begins. The disc keeps it as 16 by 16
 * blocks, a sector each, of 2 by 2 cells of 8 by 8 squares; a square's word names its height, its
 * 16 by 16 texels and how they are turned. Read from Noah's `worldmap/worldmapWorldStreaming.cpp`.
 */
const GROUND_PICTURES = 45;
const GROUND = 52;
const BLOCKS = 16;
const SECTOR = 2048;
const CELL_BYTES = 0x144;
/** squares across a block, and a cell; a cell's rows carry the next one's first corner too */
const SQUARES = 16;
const CELL = 8;
const ACROSS = BLOCKS * SQUARES;
/** the world's units a square covers: the world is 0x8000 of them a side */
const UNITS = 0x8000 / ACROSS;
const PALETTES = 0x1e0 * VRAM_W;
const SIZE = 1000;
/* a square is some four pixels across in the picture, so its 16 by 16 texels are kept as the mean of each 4 by 4 */
const BIT = 4;
const BITS_A_SQUARE = 4;
const BITS_A_PAGE = 64;

function loadTim(vram: PsxVram, tim: Uint8Array): void {
    const v = new DataView(tim.buffer, tim.byteOffset, tim.byteLength);
    const block = (at: number): number => {
        const half = (o: number): number => v.getUint16(at + o, true);
        const [x, y, w, h] = [half(4), half(6), half(8), half(10)];
        for (let i = 0; i < w * h; i++) vram[(y + Math.floor(i / w)) * VRAM_W + x + (i % w)] = v.getUint16(at + 12 + i * 2, true);
        return at + v.getUint32(at, true);
    };
    const pixels = (v.getUint32(4, true) & 8) === 0 ? 8 : block(8);
    block(pixels);
}

/** One of the eight pages of ground textures in one of the two palettes, a quarter the size, as the console's 15-bit colours. */
function shrunkPage(vram: PsxVram, page: number, palette: number): Uint16Array {
    const at = page < 4 ? 0x200 + 0x80 * page : 256 * VRAM_W + 0x180 + 0x80 * (page - 4);
    const colours = PALETTES + palette * VRAM_W;
    const small = new Uint16Array(BITS_A_PAGE * BITS_A_PAGE);
    for (let i = 0; i < small.length; i++) {
        const [u, v] = [(i % BITS_A_PAGE) * BIT, Math.floor(i / BITS_A_PAGE) * BIT];
        let [r, g, b] = [0, 0, 0];
        for (let k = 0; k < BIT * BIT; k++) {
            const x = u + (k % BIT);
            const word = vram[at + (v + Math.floor(k / BIT)) * VRAM_W + (x >> 1)] ?? 0;
            const c = vram[colours + ((word >> ((x & 1) << 3)) & 255)] ?? 0;
            r += c & 31;
            g += (c >> 5) & 31;
            b += (c >> 10) & 31;
        }
        const n = BIT * BIT;
        small[i] = Math.round(r / n) | (Math.round(g / n) << 5) | (Math.round(b / n) << 10);
    }
    return small;
}

export function paintXgWorld(disc: XgDiscFs, fit: XgNorthUpFit): XgPainted {
    const pictures = disc.readFile(XG_DISC_DIRS.worldmap, GROUND_PICTURES);
    const ground = disc.readFile(XG_DISC_DIRS.worldmap, GROUND);
    if (!pictures || !ground) throw new Error("Xenogears' World Map ground missing from disc");
    const vram: PsxVram = new Uint16Array(VRAM_W * VRAM_H);
    for (const tim of splitXgArchive(decompressXgLzss(pictures))) loadTim(vram, tim);
    const words = new DataView(ground.buffer, ground.byteOffset, ground.byteLength);
    const pages = Array.from({ length: 16 }, (_, i) => shrunkPage(vram, i & 7, i >> 3));

    const wordAt = (sx: number, sy: number): number => {
        const block = Math.floor(sy / SQUARES) * BLOCKS + Math.floor(sx / SQUARES);
        const [ix, iy] = [sx % SQUARES, sy % SQUARES];
        const cell = (iy >= CELL ? 2 : 0) + (ix >= CELL ? 1 : 0);
        return words.getUint32(block * SECTOR + cell * CELL_BYTES + ((iy % CELL) * (CELL + 1) + (ix % CELL)) * 4, true);
    };
    /* the pack's north is up: its z is the world's own, turned over */
    const bitAt = (px: number, from: number): number => Math.floor(((((px + 0.5) * VIEW_WIDTH) / SIZE - from) / fit.scale / UNITS) * BITS_A_SQUARE);
    const colours = new Uint16Array(SIZE * SIZE);
    const last = ACROSS * BITS_A_SQUARE;
    for (let y = 0, i = 0; y < SIZE; y++) {
        const down = bitAt(y, fit.dz);
        for (let x = 0; x < SIZE; x++, i++) {
            const across = bitAt(x, fit.dx);
            if (across < 0 || down < 0 || across >= last || down >= last) continue;
            const q = wordAt(Math.floor(across / BITS_A_SQUARE), Math.floor(down / BITS_A_SQUARE));
            const [fx, fy] = [across % BITS_A_SQUARE, down % BITS_A_SQUARE];
            const u = ((q >>> 16) & 15) * BITS_A_SQUARE + ((q & 0x2000) === 0 ? fx : BITS_A_SQUARE - 1 - fx);
            const v = ((q >>> 20) & 15) * BITS_A_SQUARE + ((q & 0x4000) === 0 ? fy : BITS_A_SQUARE - 1 - fy);
            const page = ((q >>> 8) & 7) + ((q & 0x800) === 0 ? 0 : 8);
            colours[i] = (pages[page]?.[v * BITS_A_PAGE + u] ?? 0) | DRAWN;
        }
    }
    const raised = raisedColours(colours);
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    colours.forEach((colour, i) => {
        if (colour === 0) return;
        const c = (colour & 0x7fff) * 3;
        pixels[i * 4] = raised[c] ?? 0;
        pixels[i * 4 + 1] = raised[c + 1] ?? 0;
        pixels[i * 4 + 2] = raised[c + 2] ?? 0;
        pixels[i * 4 + 3] = 255;
    });
    return { width: SIZE, height: SIZE, pixels };
}
