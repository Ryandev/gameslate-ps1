import fs from 'node:fs';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';

/** Opens the game's disc for one test, and closes it after. */
export function withLomDisc<T>(file: string, use: (disc: PsxDisc) => T): T {
    const fd = fs.openSync(file, 'r');
    try {
        const disc = openPsxDisc({
            name: 'disc',
            size: fs.fstatSync(fd).size,
            read(offset: number, length: number) {
                const b = new Uint8Array(length);
                return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
            },
        });
        if (!disc) throw new Error('not a PlayStation disc');
        return use(disc);
    } finally {
        fs.closeSync(fd);
    }
}
