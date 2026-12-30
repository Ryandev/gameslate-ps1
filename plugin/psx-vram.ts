import { guard } from '@mabelguide/sdk';

/*
 * The console's video memory, filled from a file's blocks: a u32 length with the header, the place
 * and size in words (four u16), then the words. Final Fantasy VII's fields and World Map keep pictures so (Final
 * Fantasy Inside wiki, "MIM file structure" and "TXZ").
 */
export const VRAM = { width: 1024, height: 512 } as const;
const BLOCK_HEADER = 12;

export interface VramBlock {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    /** Where the next one would start in the file. */
    readonly end: number;
}

export const emptyVram = (): Uint16Array => new Uint16Array(VRAM.width * VRAM.height);

export function loadVramBlock(words: Uint16Array, file: Uint8Array, at: number, { mayEndShort = false } = {}): VramBlock {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    guard(at + BLOCK_HEADER <= file.length, `the pixels end at ${file.length}, inside the block at ${at}`);
    const bytes = view.getUint32(at, true);
    const field = (o: number): number => view.getUint16(at + o, true);
    const [x, y, width, height] = [field(4), field(6), field(8), field(10)];
    guard(bytes === BLOCK_HEADER + 2 * width * height && (mayEndShort || at + bytes <= file.length), `a block of ${width}x${height} says it takes ${bytes} bytes`);
    guard(x + width <= VRAM.width && y + height <= VRAM.height, `a block lies outside video memory: ${x},${y} ${width}x${height}`);
    const held = Math.floor((Math.min(at + bytes, file.length) - at - BLOCK_HEADER) / (2 * width));
    for (let row = 0; row < Math.min(height, held); row++)
        for (let i = 0; i < width; i++) words[(y + row) * VRAM.width + x + i] = view.getUint16(at + BLOCK_HEADER + 2 * (row * width + i), true);
    return { x, y, width, height, end: at + bytes };
}

/** Whether another block starts here: what is left may be padding. */
export const hasVramBlock = (file: Uint8Array, at: number): boolean =>
    at + BLOCK_HEADER <= file.length && new DataView(file.buffer, file.byteOffset, file.byteLength).getUint32(at, true) > BLOCK_HEADER;

const eightBits = (five: number): number => (five << 3) | (five >> 2);

/** Writes one of the console's colours as red, green, blue and whole. */
export function putColour(pixels: Uint8Array, at: number, colour: number): void {
    pixels[at] = eightBits(colour & 31);
    pixels[at + 1] = eightBits((colour >> 5) & 31);
    pixels[at + 2] = eightBits((colour >> 10) & 31);
    pixels[at + 3] = 255;
}
