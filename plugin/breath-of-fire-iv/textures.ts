import { VRAM_W } from '../psx-gpu.js';
import { emptyVram, putColour } from '../psx-vram.js';
import { BOF4_PARTS } from './addresses.js';
import type { Bof4Moving } from './block.js';
import type { EmiPart } from './emi.js';

/*
 * A map's pictures as they lie in the console's picture memory. They are kept in squares of 32 words, and the part
 * says where the first goes and how many lie side by side; the colours lie in rows of 256.
 */
const [SQUARE, SQUARE_BYTES] = [32, 2048];
const [ROW_BYTES, ROW_COLOURS] = [0x200, 256];
/** The colours' first sixteen rows are at 240, and the next at 496. */
const [FIRST_ROW, ROWS_TOGETHER, NEXT_ROW] = [240, 16, 496];

function putPicture(vram: Uint16Array, { to, bytes }: EmiPart): void {
    const [left, top, across] = [(to >>> 24) * SQUARE, ((to >> 16) & 0xff) * SQUARE, (to >> 8) & 0xff];
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let square = 0; square * SQUARE_BYTES + SQUARE_BYTES <= bytes.length; square++) {
        const [x, y] = [left + (square % across) * SQUARE, top + Math.floor(square / across) * SQUARE];
        for (let i = 0; i < SQUARE * SQUARE; i++) vram[(y + (i >> 5)) * VRAM_W + x + (i & 31)] = view.getUint16(square * SQUARE_BYTES + i * 2, true);
    }
}

function putColours(vram: Uint16Array, { to, bytes }: EmiPart): void {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const from = (to - BOF4_PARTS.colours) / 2;
    for (let i = 0; i * 2 + 1 < bytes.length; i++) {
        const row = Math.floor((from + i) / ROW_COLOURS);
        const y = row < ROWS_TOGETHER ? FIRST_ROW + row : NEXT_ROW + row - ROWS_TOGETHER;
        vram[y * VRAM_W + ((from + i) % ROW_COLOURS)] = view.getUint16(i * 2, true);
    }
}

const isColours = ({ to }: EmiPart): boolean => to >= BOF4_PARTS.colours && to < BOF4_PARTS.coloursEnd && (to - BOF4_PARTS.colours) % ROW_BYTES === 0;

export function bof4Vram(parts: readonly EmiPart[], moving: readonly Bof4Moving[]): Uint16Array {
    const vram = emptyVram();
    for (const part of parts) {
        if (part.isPicture) putPicture(vram, part);
        else if (isColours(part)) putColours(vram, part);
        /* the rest is no picture: the ground, the people, the words, the program */
    }
    for (const { x, y, width, height, fromX, fromY } of moving)
        for (let row = 0; row < height; row++) vram.copyWithin((y + row) * VRAM_W + x, (fromY + row) * VRAM_W + fromX, (fromY + row) * VRAM_W + fromX + width);
    return vram;
}

/** A piece of a sheet: its page's first word, where on it, in pixels, and the place of its colours. */
export interface Bof4Cut {
    readonly page: number;
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
    readonly colours: number;
    /** A pixel is a byte, and else half of one. */
    readonly isWide?: boolean;
}
/** Lays a piece over what is drawn there: its first colour, where it has none, lets that through. */
export function cutBof4(onto: { readonly pixels: Uint8Array; readonly width: number; readonly x: number; readonly y: number }, video: Uint16Array, { page, left, top, width, height, colours, isWide = false }: Bof4Cut): void {
    const [across, bits] = isWide ? [1, 8] : [2, 4];
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const word = video[(top + y) * VRAM_W + page + ((left + x) >> across)] ?? 0;
            const colour = video[colours + ((word >> (bits * ((left + x) & ((1 << across) - 1)))) & ((1 << bits) - 1))] ?? 0;
            if (colour !== 0) putColour(onto.pixels, 4 * ((onto.y + y) * onto.width + onto.x + x), colour);
        }
}
