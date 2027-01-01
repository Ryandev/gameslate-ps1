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

interface EmiRow extends Pick<EmiPart, 'to' | 'isPicture'> {
    readonly size: number;
}
function rowsOf(name: string, table: Uint8Array): EmiRow[] {
    guard(new Bytes(table).toString('latin1', MARK_AT, MARK_AT + MARK.length) === MARK, () => `${name} isn't a container`);
    const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
    return Array.from({ length: view.getUint32(0, true) }, (_, i) => {
        const row = TABLE_AT + i * ROW_BYTES;
        return { size: view.getUint32(row, true), to: view.getUint32(row + 4, true), isPicture: view.getUint16(row + 12, true) === PICTURE };
    });
}

/** The parts of a file that are wanted: only they and the table are read. */
export function readEmiSome(name: string, read: (sector: number, bytes: number) => Uint8Array, isWanted: (part: Pick<EmiPart, 'to' | 'isPicture'>) => boolean): EmiPart[] {
    let next = 1;
    return rowsOf(name, read(0, SECTOR)).flatMap(({ size, to, isPicture }) => {
        const sector = next;
        next += Math.ceil(size / SECTOR);
        return isWanted({ to, isPicture }) ? [{ to, isPicture, bytes: read(sector, size) }] : [];
    });
}

export function readEmi(name: string, file: Uint8Array): EmiPart[] {
    let next = SECTOR;
    return rowsOf(name, file).map(({ size, to, isPicture }, i) => {
        const at = next;
        guard(at + size <= file.length, () => `${name} ends inside its part ${i}`);
        next += Math.ceil(size / SECTOR) * SECTOR;
        return { to, isPicture, bytes: file.subarray(at, at + size) };
    });
}
