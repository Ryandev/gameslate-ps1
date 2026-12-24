import fs from 'node:fs';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';

/** The player's own US disc (`SOTN_ROM`), for tests that hold the pack to it; unset, they're skipped. */
export const SOTN_ROM_PATH = process.env.SOTN_ROM;

export function openSotnDisc(path: string): PsxDisc {
    const fd = fs.openSync(path, 'r');
    const disc = openPsxDisc({
        name: 'Castlevania - Symphony of the Night (USA) (Track 1).bin',
        size: fs.fstatSync(fd).size,
        read(offset: number, length: number): Uint8Array {
            const buf = Buffer.alloc(length);
            const n = fs.readSync(fd, buf, 0, length, offset);
            return new Uint8Array(buf.buffer, buf.byteOffset, n);
        },
    });
    if (!disc) throw new Error('SOTN_ROM is not a PS1 disc');
    return disc;
}

/** Reads a file of the disc at `path` whole. */
export function openSotnDiscFiles(path: string): (name: string) => Uint8Array {
    const disc = openSotnDisc(path);
    return name => {
        const entry = disc.findFile(name);
        if (!entry) throw new Error(`no ${name} on the disc`);
        return disc.readRange(entry.lba, entry.size);
    };
}
