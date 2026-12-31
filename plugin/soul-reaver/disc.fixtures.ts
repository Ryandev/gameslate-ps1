import fs from 'node:fs';
import { guardNotNull } from '@mabelguide/sdk';
import { openPsxDisc } from '../psx-iso.js';

/* The player's own disc, for the tests that need it: SR_DISC (.env.local). */
export const DISC = process.env.SR_DISC;
/** Room for a test that reads every place on the disc: not a budget. */
export const wholeDisc = 300_000;

export function openDisc() {
    const fd = fs.openSync(DISC ?? '', 'r');
    const disc = openPsxDisc({
        name: 'disc', size: fs.fstatSync(fd).size,
        read(offset: number, length: number): Uint8Array {
            const bytes = new Uint8Array(length);
            return bytes.subarray(0, fs.readSync(fd, bytes, 0, length, offset));
        },
    });
    guardNotNull(disc, 'not a PlayStation disc');
    return disc;
}
