import { Bytes, guard } from '@mabelguide/sdk';

/*
 * The disc's containers: a table of parts, each with where the game puts it, and then the parts, each from a sector's
 * start. The layout was read off this release's own files.
 */
const MARK = 'MATH_TBL';
const [MARK_AT, TABLE_AT, ROW_BYTES, SECTOR] = [8, 0x10, 0x10, 0x800];
/** A part that is a picture: it goes to the console's picture memory. */
const PICTURE = 3;

export interface EmiPart {
    /** An address in memory, or for a picture its place in picture memory. */
    readonly to: number;
    readonly isPicture: boolean;
    readonly bytes: Uint8Array;
}

/** The one part of a file that goes to an address, or null: only it and the table are read. */
export function readEmiPart(name: string, read: (sector: number, bytes: number) => Uint8Array, to: number): Uint8Array | null {
    const table = read(0, SECTOR);
    guard(new Bytes(table).toString('latin1', MARK_AT, MARK_AT + MARK.length) === MARK, () => `${name} isn't a container`);
    const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
    let sector = 1;
    for (let i = 0; i < view.getUint32(0, true); i++) {
        const row = TABLE_AT + i * ROW_BYTES;
        const size = view.getUint32(row, true);
        if (view.getUint32(row + 4, true) === to) return read(sector, size);
        sector += Math.ceil(size / SECTOR);
    }
    return null;
}

export function readEmi(name: string, file: Uint8Array): EmiPart[] {
    guard(new Bytes(file).toString('latin1', MARK_AT, MARK_AT + MARK.length) === MARK, () => `${name} isn't a container`);
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const parts: EmiPart[] = [];
    let at = SECTOR;
    for (let i = 0; i < view.getUint32(0, true); i++) {
        const row = TABLE_AT + i * ROW_BYTES;
        const size = view.getUint32(row, true);
        guard(at + size <= file.length, () => `${name} ends inside its part ${i}`);
        parts.push({ to: view.getUint32(row + 4, true), isPicture: view.getUint16(row + 12, true) === PICTURE, bytes: file.subarray(at, at + size) });
        at += Math.ceil(size / SECTOR) * SECTOR;
    }
    return parts;
}
