import fs from 'node:fs';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';

/** Opens a player's own disc, for the tests that are held to it. */
export function withFf7Disc(path: string, use: (disc: PsxDisc) => void): void {
    const fd = fs.openSync(path, 'r');
    try {
        const disc = openPsxDisc({
            name: 'disc',
            size: fs.fstatSync(fd).size,
            read: (offset, length) => {
                const bytes = new Uint8Array(length);
                return bytes.subarray(0, fs.readSync(fd, bytes, 0, length, offset));
            },
        });
        if (!disc) throw new Error('not a PlayStation disc');
        use(disc);
    } finally {
        fs.closeSync(fd);
    }
}
