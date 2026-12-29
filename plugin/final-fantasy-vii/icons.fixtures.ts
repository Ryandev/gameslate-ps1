import zlib from 'node:zlib';
import { join, u16, u32 } from './field.fixtures.js';

/* A made-up menu sheet and face, in the layout of the console's pictures: no pixel of the game's is here. */

const [FOUR_BIT, EIGHT_BIT, HAS_COLOURS] = [0, 1, 8];

function picture(bits: number, [across, rows]: readonly [number, number], colours: readonly number[], [words, height]: readonly [number, number], pixels: Uint8Array): Uint8Array {
    return join(
        u32(0x10, bits | HAS_COLOURS),
        u32(12 + 2 * colours.length), u16(0, 480, across, rows, ...colours),
        u32(12 + pixels.length), u16(0, 0, words, height), pixels,
    );
}

/** The colour the made sheet has in row `row`: its number in red, so a picture tells which row it was drawn with. */
export const rowRed = (row: number): number => row + 1;

/** The menu’s file: a sheet of 256x256, all of one colour in each row of colours. */
export function windowBytes(): Uint8Array {
    const colours = Array.from({ length: 16 * 16 }, (_, i) => (i % 16 === 0 ? 0 : rowRed(Math.floor(i / 16))));
    const packed = zlib.gzipSync(picture(FOUR_BIT, [16, 16], colours, [64, 256], new Uint8Array(128 * 256).fill(0x11)));
    return join(u16(packed.length, 0, 0), packed, new Uint8Array(8));
}

export const faceBytes = (red = 9): Uint8Array =>
    picture(EIGHT_BIT, [256, 1], Array.from({ length: 256 }, (_, i) => (i === 0 ? 0 : red)), [24, 48], new Uint8Array(48 * 48).fill(1));

const FACES = ['CLOUD', 'BARRE', 'TIFA', 'EARITH', 'RED', 'YUFI', 'KETC', 'BINS', 'CIDO', 'PCLOUD', 'PCEFI'];
export const PICTURE_FILES: Readonly<Record<string, Uint8Array>> = {
    'INIT/WINDOW.BIN': windowBytes(),
    ...Object.fromEntries(FACES.map((name, i) => [`MENU/${name}.TIM`, faceBytes(i + 1)])),
};
