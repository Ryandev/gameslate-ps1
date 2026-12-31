import fs from 'node:fs';
import { guardNotNull } from '@mabelguide/sdk';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';

/** The player's own disc, for the tests that `SPYRO1_DISC` turns on: opened to read, and its path never said. */
export const SPYRO1_DISC = process.env.SPYRO1_DISC ?? '';

export function openedSpyro1Disc(): PsxDisc {
    const handle = fs.openSync(SPYRO1_DISC, 'r');
    const disc = openPsxDisc({
        name: 'disc',
        size: fs.fstatSync(handle).size,
        read: (offset, length) => {
            const bytes = new Uint8Array(length);
            return bytes.subarray(0, fs.readSync(handle, bytes, 0, length, offset));
        },
    });
    guardNotNull(disc, 'SPYRO1_DISC names a file that is not a PlayStation disc');
    return disc;
}
