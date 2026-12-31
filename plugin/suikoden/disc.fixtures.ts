import fs from 'node:fs';
import { guardNotNull } from '@mabelguide/sdk';
import { openPsxDisc } from '../psx-iso.js';

/* The player's own disc and a memory card, for the tests that need them: SUIKODEN_ROM and SUIKODEN_SAVE (.env.local). */
export const [ROM, SAVE] = [process.env.SUIKODEN_ROM, process.env.SUIKODEN_SAVE];
/** Room for a test that reads every place on the disc: not a budget. */
export const wholeGame = 300_000;

export function romInput() {
    const fd = fs.openSync(ROM ?? '', 'r');
    return {
        name: ROM ?? '',
        size: fs.fstatSync(fd).size,
        read(offset: number, length: number): Uint8Array {
            const bytes = new Uint8Array(length);
            return bytes.subarray(0, fs.readSync(fd, bytes, 0, length, offset));
        },
    };
}
export function openRom() {
    const disc = openPsxDisc(romInput());
    guardNotNull(disc, 'not a PlayStation disc');
    return disc;
}

const [SPACE, FIRST_SMALL, FIRST_CAPITAL, LAST_CAPITAL] = [0x10, 0x11, 0x2b, 0x44];
/** The game's own letters as ours, sign for sign: what is no letter is a gap. */
export const suikodenLetters = (bytes: Uint8Array): string =>
    Array.from(bytes, sign => (sign <= SPACE || sign > LAST_CAPITAL ? ' ' : sign < FIRST_CAPITAL ? String.fromCharCode(97 + sign - FIRST_SMALL) : String.fromCharCode(65 + sign - FIRST_CAPITAL))).join('');
