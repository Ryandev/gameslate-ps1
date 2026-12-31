import { Bytes, guard, guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';

/*
 * The game's one archive. Its files have no names, only a number made from the name the game asks by, so a level is
 * found the way the game finds it. Written from the layout soul-re documents and the disc's own bytes.
 */
const NAME = 'BIGFILE.DAT';
const SECTOR_BYTES = 2048;
const [COUNT_BYTES, FOLDER_BYTES, FILE_BYTES, MOST_FOLDERS] = [4, 8, 16, 2000];
const KINDS = ['drm', 'crm', 'tim', 'smp', 'snd', 'smf', 'snf'] as const;
const LETTER_FROM = 26;
/** A level's pictures: 256 lines of 1,024 bytes, after a few numbers that say where in the console's memory they go. */
export const SR_PICTURE_LINE_BYTES = 1024;
export const SR_PICTURE_BYTES = SR_PICTURE_LINE_BYTES * 256;
const PICTURES_HEAD_BYTES = 36;

/** The number the game makes from a file's name: its length, its letters' sum and their mix, and its kind. */
export function srNameNumber(name: string): number {
    const dot = name.indexOf('.');
    const kind = KINDS.findIndex(k => k === name.slice(dot + 1).toLowerCase());
    guard(dot > 0 && kind >= 0, () => `${name} is no kind of file the game has`);
    const letters = Array.from(name.slice(0, dot).toUpperCase()).filter(c => c !== '\\').reverse().map(c => c.charCodeAt(0) - LETTER_FROM);
    const sum = letters.reduce((total, n) => total + n, 0);
    const mix = letters.reduce((so, n, i) => so ^ (n * i), 0);
    return ((letters.length << 27) | (sum << 15) | (mix << 3) | kind) >>> 0;
}

interface Entry {
    readonly at: number;
    readonly size: number;
}

export class SrArchive {
    private readonly entries = new Map<number, Entry>();
    private readonly disc: PsxDisc;
    private readonly lba: number;
    constructor(disc: PsxDisc) {
        const file = disc.findFile(NAME);
        guardNotNull(file, `no ${NAME} on the disc`);
        this.disc = disc;
        this.lba = file.lba;
        const count = this.read(0, COUNT_BYTES).readUInt32LE(0);
        guard(count > 0 && count <= MOST_FOLDERS, () => `${NAME} has ${count} folders`);
        const folders = this.read(COUNT_BYTES, count * FOLDER_BYTES);
        for (let i = 0; i < count; i++) this.addFolder(folders.readUInt32LE(i * FOLDER_BYTES + 4), folders.readUInt16LE(i * FOLDER_BYTES + 2));
    }

    private read(at: number, bytes: number): Bytes {
        return new Bytes(this.disc.readRange(this.lba + Math.floor(at / SECTOR_BYTES), bytes, at % SECTOR_BYTES));
    }

    private addFolder(at: number, files: number): void {
        const list = this.read(at + COUNT_BYTES, files * FILE_BYTES);
        for (let i = 0; i < files; i++) {
            const from = i * FILE_BYTES;
            /* a file is in every folder that needs it; each is the same */
            this.entries.set(list.readUInt32LE(from), { size: list.readUInt32LE(from + 4), at: list.readUInt32LE(from + 8) });
        }
    }

    private levelFile(name: string, kind: 'drm' | 'crm'): Bytes {
        const entry = this.entries.get(srNameNumber(`\\kain2\\area\\${name.replace(/\d.*$/, '')}\\bin\\${name}.${kind}`));
        guardNotNull(entry, () => `no level ${name} on the disc`);
        return this.read(entry.at, entry.size);
    }

    /** The block of the console's own picture memory that a level fills, line by line. */
    pictures(name: string): Bytes {
        const file = this.levelFile(name, 'crm');
        guard(file.length === PICTURES_HEAD_BYTES + SR_PICTURE_BYTES, () => `the pictures of ${name} are ${file.length} bytes`);
        return file.subarray(PICTURES_HEAD_BYTES, file.length);
    }

    /** A level's file, without the list of its pointers in front: each pointer counts from what is left. */
    level(name: string): Bytes {
        const file = this.levelFile(name, 'drm');
        /* the list is padded to whole blocks of 512 words, its count included */
        const list = Math.floor((file.readUInt32LE(0) + 512) / 512) * 512 * 4;
        guard(list < file.length, () => `level ${name} is all pointers`);
        return file.subarray(list, file.length);
    }
}
