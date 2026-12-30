import type { InputFile } from '@mabelguide/sdk';

/*
 * A made-up disc in the shape of Silent Hill's: its list of files, a scrambled main program with made-up
 * tables and numbers, and two small-coloured pictures. The addresses are written out here, not taken from
 * the code under test, so that a wrong one there is seen.
 */
const SECTOR = 2048;
const [VOLUME, ROOT, BOOT_SETTINGS, BOOT] = [16, 18, 20, 21];
const EXE_HEADER = 0x800;
const BOOT_BASE = 0x80010000;
const FILE_LIST = 0x8001b11c;
const FILES = 2074;
const PROGRAM_BASE = 0x80024b60;
const PROGRAM_BYTES = 0x8b000;

const u16 = (n: number): number[] => [n & 0xff, (n >>> 8) & 0xff];
const u32 = (n: number): number[] => [...u16(n & 0xffff), ...u16(n >>> 16)];
const ascii = (text: string): number[] => [...text].map(c => c.charCodeAt(0));

/** Instructions of the processor's own that carry a number. */
export const li = (n: number): number => ((9 << 26) | (2 << 16) | (n & 0xffff)) >>> 0;
export const slti = (n: number): number => ((10 << 26) | (2 << 16) | (n & 0xffff)) >>> 0;
export const sra = (places: number): number => ((2 << 16) | (2 << 11) | (places << 6) | 3) >>> 0;
export const lui = (n: number): number => ((15 << 26) | (2 << 16) | n) >>> 0;
export const ori = (n: number): number => ((13 << 26) | (2 << 16) | n) >>> 0;

export type Write = readonly [address: number, bytes: readonly number[]];
export const word = (address: number, value: number): Write => [address, u32(value)];

const PIECES = 0x800ae8a0;
const SHEET_9_MARKS = 0x800aea44;
/** One sheet with marks, its second mark in one form only and its third in none. */
export const MADE_UP_SHEETS: readonly Write[] = [
    word(0x80066fb0, li(4)),
    word(0x800676ec, li(5)),
    [0x800a99b4, Array.from({ length: 24 }, () => 0)],
    [0x800a99cc, Array.from({ length: 24 }, (_, i) => (i === 9 ? 0 : 0xff))],
    [0x800aedbc + 12 * 9, [...u32(PIECES), ...u32(SHEET_9_MARKS), ...u16(501), ...u16(508)]],
    [PIECES + 4, [3, 2, 4, 2, 0, 0, 5, 6]],
    [SHEET_9_MARKS, [10, 0x100 - 20, 1, 2, 0x100 - 30, 40, 0, 1, 9, 9, 0, 0]],
];

const nowhere = (at: readonly number[]): Write[] => at.map(address => word(address, li(-1)));
/**
 * Made-up numbers for the arrow in the streets, whose squares all have one rule: the old town's below the fourth square
 * up and the town's middle at a dot of the sheet to a metre, the resort at two. No square has a spot of its own.
 */
export const MADE_UP_STREETS: readonly Write[] = [
    word(0x80067a6c, slti(4)), word(0x80067a78, slti(4)), word(0x80067a80, li(0)), word(0x80067a84, li(0)), word(0x80067aa8, sra(13)), word(0x80067ab0, li(7)), word(0x80067acc, li(-3)),
    ...nowhere([0x80067b04, 0x80067b74, 0x80067b1c, 0x80067b14, 0x80067b24, 0x80067b2c, 0x80067b40, 0x80067bac, 0x80067b48, 0x80067b5c, 0x80067b6c, 0x80067b88, 0x80067b98]),
    ...nowhere([0x80068580, 0x80068570, 0x80068588, 0x8006859c, 0x800685a8, 0x800685b4]),
    word(0x80068638, sra(13)), word(0x80068640, li(10)),
    word(0x80068074, li(99)), word(0x80068124, li(99)), word(0x8006802c, sra(12)), word(0x80068040, li(5)), word(0x80068058, li(20)),
];

export function programBytes(writes: readonly Write[]): Uint8Array {
    const bytes = new Uint8Array(PROGRAM_BYTES);
    for (const [address, values] of writes) bytes.set(values, address - PROGRAM_BASE);
    return bytes;
}

/** Turned over by the key, worked in whole numbers rather than the code's 32-bit ones. */
export function scrambled(plain: Uint8Array): Uint8Array {
    const out = plain.slice();
    const view = new DataView(out.buffer);
    let key = 0n;
    for (let at = 0; at < out.length; at += 4) {
        key = ((key + 0x01309125n) * 0x03a452f7n) % 0x100000000n;
        view.setUint32(at, Number(BigInt(view.getUint32(at, true)) ^ key), true);
    }
    return out;
}

/** A picture of the console's own: a palette whose colour n is `colours[n]`, then rows of palette numbers. */
export function timBytes(bitsEach: 4 | 8, width: number, height: number, colours: readonly number[], at: (x: number, y: number) => number): Uint8Array {
    const size = bitsEach === 8 ? 256 : 16;
    const palette = Array.from({ length: size }, (_, i) => u16(colours[i] ?? 0)).flat();
    const row = (width * bitsEach) / 8;
    const pixels = new Uint8Array(row * height);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const i = y * row + Math.floor((x * bitsEach) / 8);
            pixels[i] = (pixels[i] ?? 0) | (at(x, y) << (bitsEach === 4 && x % 2 === 1 ? 4 : 0));
        }
    const block = (across: number, down: number, length: number): number[] => [...u32(12 + length), 0, 0, 0, 0, ...u16(across), ...u16(down)];
    const head = [...u32(0x10), ...u32(bitsEach === 8 ? 9 : 8), ...block(size, 1, palette.length), ...palette, ...block(row / 2, height, pixels.length)];
    const out = new Uint8Array(head.length + pixels.length);
    out.set(head);
    out.set(pixels, head.length);
    return out;
}

/** Red, then a colour that takes half the green and blue away. */
export const [RED, HALF_CYAN] = [0x801f, 0x8000 | (16 << 5) | (16 << 10)];
export const sheetTim = (): Uint8Array => timBytes(8, 320, 480, [0, RED], (x, y) => (x === 5 && y === 7 ? 0 : 1));
export const marksTim = (): Uint8Array => timBytes(4, 128, 256, [0, HALF_CYAN], (x, y) => (x === 4 && y === 3 ? 1 : 0));

interface Listed {
    readonly number: number;
    readonly folder: number;
    readonly name: string;
    readonly kind: number;
    readonly contents: Uint8Array;
    /** What the list says, where it lies. */
    readonly says?: { readonly sector?: number; readonly units?: number };
}

const letters = (name: string): number[] => [...name.padEnd(8)].map(c => c.charCodeAt(0) - 0x20);
const packed = (four: readonly number[]): number => four.reduce((all, letter, i) => all | (letter << (6 * i)), 0);

export const madeUpFiles = (program: Uint8Array): Listed[] => [
    { number: 3, folder: 0, name: 'BODYPROG', kind: 2, contents: scrambled(program) },
    { number: 4, folder: 8, name: 'MP_ONE', kind: 0, contents: sheetTim() },
    { number: 5, folder: 8, name: 'MR_ONE', kind: 0, contents: marksTim() },
];

/** The whole disc as one file of plain sectors. */
export function madeUpDisc(files: readonly Listed[] = madeUpFiles(programBytes(MADE_UP_SHEETS)), bootBytes = 40 * SECTOR): InputFile {
    const boot = new Uint8Array(bootBytes);
    boot.set(ascii('PS-X EXE'));
    boot.set(u32(BOOT_BASE), 0x18);
    let free = BOOT + Math.ceil(bootBytes / SECTOR);
    const placed: [number, Uint8Array][] = [];
    for (const { number, folder, name, kind, contents, says } of files) {
        const at = FILE_LIST - BOOT_BASE + EXE_HEADER + 12 * number;
        const units = says?.units ?? Math.ceil(contents.length / 256);
        const all = letters(name);
        const entry = [((says?.sector ?? free) | (units << 19)) >>> 0, (folder | (packed(all.slice(0, 4)) << 4)) >>> 0, (packed(all.slice(4)) | (kind << 24)) >>> 0];
        if (at + 12 <= boot.length) boot.set(entry.flatMap(u32), at);
        placed.push([free, contents]);
        free += Math.ceil(contents.length / SECTOR);
    }
    const bytes = new Uint8Array((free + 1) * SECTOR);
    for (const [sector, contents] of placed) bytes.set(contents, sector * SECTOR);
    bytes.set(boot, BOOT * SECTOR);
    const settings = ascii('BOOT = cdrom:\\SLUS_007.07;1\r\n');
    bytes.set(settings, BOOT_SETTINGS * SECTOR);
    const record = (name: string, sector: number, size: number): number[] => {
        const length = 33 + name.length + ((33 + name.length) % 2);
        const out = Array.from({ length }, () => 0);
        out.splice(0, 1, length);
        out.splice(2, 4, ...u32(sector));
        out.splice(10, 4, ...u32(size));
        out.splice(32, 1 + name.length, name.length, ...ascii(name));
        return out;
    };
    bytes.set([...record('SYSTEM.CNF', BOOT_SETTINGS, settings.length), ...record('SLUS_007.07', BOOT, boot.length)], ROOT * SECTOR);
    const volume = VOLUME * SECTOR;
    bytes.set([1, ...ascii('CD001'), 1], volume);
    bytes.set(u32(ROOT), volume + 158);
    bytes.set(u32(SECTOR), volume + 166);
    return { name: 'made-up.iso', size: bytes.length, read: (offset, length) => bytes.slice(offset, offset + length) };
}

export const LISTED_FILES = FILES;
