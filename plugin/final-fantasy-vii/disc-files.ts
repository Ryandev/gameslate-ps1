import { guard, guardNotNull } from '@mabelguide/sdk';
import type { IsoDirEntry, PsxDisc } from '../psx-iso.js';
import { SYMBOLS } from './decomp-addresses.js';
import { FF7_FIELDS } from './field-file.js';
import { gunzip } from './gunzip.js';
import { unpackLzs } from '../lzs.js';

/*
 * Which file is which field. The state gives a field's number and the disc names its files, and only
 * the field program's own table ties them: for each field the sector and length of its DAT, MIM and
 * BSX (the decomp's `g_FieldFileInfo`).
 */
const FOLDER = 'FIELD';
const PROGRAM = `${FOLDER}/FIELD.BIN`;
/** Where the console keeps the program once it's unpacked. */
const PROGRAM_AT = 0x800a0000;
export const ROW_BYTES = 6 * 4;
/** The packed program follows two lengths. */
const PACKED_AT = 8;

export interface Ff7FieldFiles {
    readonly field: number;
    readonly floor: IsoDirEntry;
    readonly pixels: IsoDirEntry;
}

/** A place kept for another disc, or never made, has a file of one sector here, with nothing of a place in it. */
const LEFTOVER_BYTES = 2048;

type Disc = Pick<PsxDisc, 'findFile' | 'listDir' | 'readRange'>;

/** The field program's table of files, a row for each field. */
export function readFf7FileTable(disc: Pick<Disc, 'findFile' | 'readRange'>): DataView {
    const program = disc.findFile(PROGRAM);
    guardNotNull(program, `no ${PROGRAM} on this disc`);
    const table = gunzip(disc.readRange(program.lba, program.size), PACKED_AT).subarray(SYMBOLS.g_FieldFileInfo - PROGRAM_AT);
    guard(table.length >= FF7_FIELDS * ROW_BYTES, `the field program ends inside its table of files, ${table.length} bytes in`);
    return new DataView(table.buffer, table.byteOffset, table.byteLength);
}

/** Every field whose two files are on this disc. */
export function listFf7Fields(disc: Disc): Ff7FieldFiles[] {
    const view = readFf7FileTable(disc);
    const files = new Map(disc.listDir(FOLDER).map(f => [f.lba, f]));
    const fileAt = (at: number, ending: string): IsoDirEntry | undefined => {
        const file = files.get(view.getUint32(at, true));
        /* the wrong table would name other files, or none */
        guard(file === undefined || file.name.endsWith(ending), () => `field ${Math.floor(at / ROW_BYTES)}'s ${ending} is ${file?.name}`);
        return file;
    };
    const fields = Array.from({ length: FF7_FIELDS }, (_, field) => field).flatMap(field => {
        const floor = fileAt(field * ROW_BYTES, '.DAT');
        const pixels = fileAt(field * ROW_BYTES + 8, '.MIM');
        return floor && pixels && Math.min(floor.size, pixels.size) > LEFTOVER_BYTES ? [{ field, floor, pixels }] : [];
    });
    guard(fields.length > 0, 'the field program names no file on this disc');
    return fields;
}

export const readFf7File = (disc: Pick<PsxDisc, 'readRange'>, file: IsoDirEntry): Uint8Array =>
    unpackLzs(disc.readRange(file.lba, file.size));

/** A file by its name, or its path from the root; one named alone is looked for in each folder of the root. */
export function findFf7File(disc: Pick<PsxDisc, 'findFile' | 'listDir'>, name: string): IsoDirEntry | null {
    if (name.includes('/')) return disc.findFile(name);
    const folders = disc.listDir('').filter(f => f.isDirectory);
    return folders.flatMap(f => disc.listDir(f.name)).find(f => f.name === name) ?? null;
}
