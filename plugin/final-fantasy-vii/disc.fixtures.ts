import type { InputFile } from '@mabelguide/sdk';
import { datBytes, fieldProgramBytes, join, mimBytes, onDisc, u32 } from './field.fixtures.js';
import { kernelBytes } from './kernel.fixtures.js';

/* A whole made-up disc image, for the parts that open one: a boot program of zeros and one field. */

const SECTOR = 2048;
const [VOLUME, ROOT, FIRST_FILE] = [16, 18, 20];
const ascii = (text: string): number[] => [...text].map(c => c.charCodeAt(0));

interface Entry {
    readonly name: string;
    readonly lba: number;
    readonly size: number;
    readonly isFolder?: boolean;
}

function directory(entries: readonly Entry[]): Uint8Array {
    const records = entries.map(({ name, lba, size, isFolder = false }) => {
        const length = 33 + name.length + ((33 + name.length) % 2);
        const record = new Uint8Array(length);
        record.set([length, 0]);
        record.set(u32(lba), 2);
        record.set(u32(size), 10);
        record.set([isFolder ? 2 : 0], 25);
        record.set([name.length, ...ascii(name)], 32);
        return record;
    });
    return join(...records);
}

/** A disc that boots `serial` (as `SCUS_941.63`) and holds field number `field`. */
export function discImage(name: string, serial: string, field: number, parts: Parameters<typeof datBytes>[0] = {}): InputFile {
    const bytes = new Uint8Array(400 * SECTOR);
    let free = FIRST_FILE;
    const put = (fileName: string, contents: ArrayLike<number>): Entry => {
        const entry = { name: fileName, lba: free, size: contents.length };
        bytes.set(contents, free * SECTOR);
        free += Math.ceil(contents.length / SECTOR);
        return entry;
    };
    const folder = (folderName: string, entries: readonly Entry[]): Entry => ({ ...put(folderName, directory(entries)), size: SECTOR, isFolder: true });
    const program = new Uint8Array(2 * SECTOR);
    program.set(ascii('PS-X EXE'));
    const [floor, pixels] = [put('MADE_UP.DAT', onDisc(datBytes(parts))), put('MADE_UP.MIM', onDisc(mimBytes()))];
    const root = directory([
        put('SYSTEM.CNF', ascii(`BOOT = cdrom:\\${serial};1\r\n`)),
        put(serial, program),
        folder('FIELD', [floor, pixels, put('FIELD.BIN', fieldProgramBytes(field, floor, pixels))]),
        folder('INIT', [put('KERNEL.BIN', kernelBytes())]),
    ]);
    bytes.set(root, ROOT * SECTOR);
    const volume = new Uint8Array(SECTOR);
    volume.set([1, ...ascii('CD001'), 1]);
    volume.set(u32(ROOT), 156 + 2);
    volume.set(u32(SECTOR), 156 + 10);
    bytes.set(volume, VOLUME * SECTOR);
    return { name, size: bytes.length, read: (offset, length) => bytes.slice(offset, offset + length) };
}
