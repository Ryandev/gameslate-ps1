import fs from 'node:fs';
import { guardNotNull } from '@mabelguide/sdk';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';

/** The player's own disc, for the tests that `SH_ROM` turns on: opened to read, and its path never said. */
export function openedDisc(path: string): PsxDisc {
    const handle = fs.openSync(path, 'r');
    const disc = openPsxDisc({
        name: 'disc',
        size: fs.fstatSync(handle).size,
        read: (offset, length) => {
            const bytes = new Uint8Array(length);
            return bytes.subarray(0, fs.readSync(handle, bytes, 0, length, offset));
        },
    });
    guardNotNull(disc, 'SH_ROM is not a PlayStation disc');
    return disc;
}
