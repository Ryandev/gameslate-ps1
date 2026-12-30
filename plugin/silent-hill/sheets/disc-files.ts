import { Bytes, guard, guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../../psx-iso.js';

/*
 * The files of the US release, version 1.1. Its two archives have no list of their own: the boot program
 * holds it, and it is read here from the player's disc. Written from a prose note of the format and from
 * the disc's own bytes and instructions; the addresses are the boot program's.
 */

/** Where the boot program keeps the list, and how many files it names. */
export const SH_FILE_TABLE = { address: 0x8001b11c, count: 2074, entryBytes: 12 } as const;
/** A file's length is counted in these. */
const LENGTH_UNIT = 256;
const EXE_HEADER_BYTES = 0x800;
const SECTOR_BYTES = 2048;
/** The biggest file read here is a tenth of this; a list that says more is not one. */
const MAX_FILE_BYTES = 8 * 1024 * 1024;

/** The folders and kinds this reads from, by the list's own numbers. The rest are only numbers. */
const FOLDERS = new Map([[0, '1ST'], [8, 'TIM']]);
const KINDS = new Map([[0, 'TIM'], [2, 'BIN']]);

export interface ShFile {
    /** Its place in the list, which is how the game asks for it. */
    readonly number: number;
    /** `TIM/MP_0TOWN.TIM`; a folder or a kind not read here is its number. */
    readonly path: string;
    readonly sector: number;
    readonly bytes: number;
}

type Disc = Pick<PsxDisc, 'exe' | 'readRange' | 'sectorCount'>;

const NAME_LETTERS = 8;
const LETTERS_A_WORD = 4;
const LETTER_BITS = 6;
const FIRST_LETTER = 0x20;

/** Eight letters of six bits, the first lowest: four from bit 4 of one word, four from bit 0 of the next. */
function nameOf(first: number, second: number): string {
    const letter = (i: number): string => {
        const shift = LETTER_BITS * (i % LETTERS_A_WORD);
        const bits = i < LETTERS_A_WORD ? first >>> (4 + shift) : second >>> shift;
        return String.fromCharCode(FIRST_LETTER + (bits & 0x3f));
    };
    return Array.from({ length: NAME_LETTERS }, (_, i) => letter(i)).join('').trimEnd();
}

/** The disc's files, in the game's order. */
export function listShFiles({ exe }: Pick<Disc, 'exe'>): ShFile[] {
    const start = SH_FILE_TABLE.address - exe.loadAddress + EXE_HEADER_BYTES;
    const end = start + SH_FILE_TABLE.count * SH_FILE_TABLE.entryBytes;
    guard(start >= EXE_HEADER_BYTES && end <= exe.bytes.length, "the boot program is too short to hold Silent Hill's list of files");
    const program = new Bytes(exe.bytes);
    return Array.from({ length: SH_FILE_TABLE.count }, (_, number) => {
        const at = start + number * SH_FILE_TABLE.entryBytes;
        const [place, first, second] = [program.readUInt32LE(at), program.readUInt32LE(at + 4), program.readUInt32LE(at + 8)];
        const [folder, kind] = [first & 0xf, second >>> 24];
        return {
            number,
            path: `${FOLDERS.get(folder) ?? folder}/${nameOf(first, second)}.${KINDS.get(kind) ?? kind}`,
            sector: place & 0x7ffff,
            bytes: (place >>> 19) * LENGTH_UNIT,
        };
    });
}

/** One file's bytes, to the end of its last 256. */
export function readShFile(disc: Pick<Disc, 'readRange' | 'sectorCount'>, { path, sector, bytes }: ShFile): Uint8Array {
    guard(bytes > 0 && bytes <= MAX_FILE_BYTES, `${path} can't be ${bytes} bytes long`);
    guard(sector > 0 && sector + Math.ceil(bytes / SECTOR_BYTES) <= disc.sectorCount, `${path} runs past the end of the disc`);
    return disc.readRange(sector, bytes);
}

export function findShFile(files: readonly ShFile[], path: string): ShFile {
    const file = files.find(f => f.path === path);
    guardNotNull(file, `no ${path} in Silent Hill's list of files`);
    return file;
}
