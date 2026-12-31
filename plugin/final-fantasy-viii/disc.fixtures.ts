import fs from 'node:fs';
import { guardNotNull } from '@mabelguide/sdk';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';

/** The player's own discs, where the environment names them. */
export const DISCS = [process.env.FF8_CD1_ROM, process.env.FF8_CD2_ROM, process.env.FF8_CD3_ROM, process.env.FF8_CD4_ROM].flatMap((path, i) => (path === undefined ? [] : [{ number: i + 1, path }]));

export function openDisc(path: string): PsxDisc {
    const fd = fs.openSync(path, 'r');
    const disc = openPsxDisc({
        name: 'disc.bin', size: fs.fstatSync(fd).size,
        read: (offset, length) => {
            const bytes = new Uint8Array(length);
            fs.readSync(fd, bytes, 0, length, offset);
            return bytes;
        },
    });
    guardNotNull(disc, 'not a PlayStation disc');
    return disc;
}
