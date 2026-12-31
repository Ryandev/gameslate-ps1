import fs from 'node:fs';
import { guardNotNull } from '@mabelguide/sdk';
import { openPsxDisc } from '../psx-iso.js';
import { FfivMaps } from './assets.js';
import { readFfivCartridge } from './cartridge.js';

/* The player's own disc, for the tests that need it: FFIV_ROM (.env.local). */
export const ROM = process.env.FFIV_ROM;
/** Room for a test that reads every map on the disc: not a budget. */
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
export const openMaps = (): FfivMaps => new FfivMaps(readFfivCartridge(openRom()));
