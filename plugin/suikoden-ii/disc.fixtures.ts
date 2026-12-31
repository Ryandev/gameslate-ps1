import fs from 'node:fs';
import { guardNotNull } from '@mabelguide/sdk';
import { openPsxDisc } from '../psx-iso.js';

/* The player's own disc, for the tests that need it: SUIKODEN_II_ROM (.env.local). */
export const ROM = process.env.SUIKODEN_II_ROM;
/** A memory card with a finished game in its first place, for the test that needs one: SUIKODEN_II_SAVE. */
export const SAVE = process.env.SUIKODEN_II_SAVE;
/** Room for a test that reads every place on the disc: not a budget. */
export const wholeGame = 600_000;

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
