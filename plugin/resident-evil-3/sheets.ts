import { Bytes, guard } from '@mabelguide/sdk';
import { RE3_PROGRAM } from './addresses.js';
import type { Re3Place, Re3Program } from './program.js';

/*
 * Where the game's map lays each room, from the map's own file: a dot of a sheet, and the spot of the room that is there. The file's pictures
 * of the rooms are not looked at.
 */

/** A dot of a sheet is this many of the game's units. */
export const RE3_UNITS_A_DOT = 450;
/** The sheets the story has; the file has two more, for the game beside the main one. */
export const RE3_SHEETS = 7;
const PART = { second: 12 } as const;
const ROW = { bytes: 8, x: 0, y: 2, worldX: 4, worldZ: 6 } as const;

interface Row {
    readonly x: number;
    readonly y: number;
    readonly worldX: number;
    readonly worldZ: number;
}
/** Each sheet's rows, by the place; null for a place no room has. */
export type Re3Sheets = readonly (readonly (Row | null)[])[];

function rowsIn(sheet: Bytes): (Row | null)[] {
    const list = sheet.readUInt32LE(PART.second);
    const [from, to] = [list + sheet.readUInt32LE(list), list + sheet.readUInt32LE(list + 4)];
    guard(to > from && to <= sheet.length && (to - from) % ROW.bytes === 0, 'a sheet of the map has no list of rooms');
    return Array.from({ length: (to - from) / ROW.bytes }, (_, i) => {
        const at = from + i * ROW.bytes;
        const row = { x: sheet.readInt16LE(at + ROW.x), y: sheet.readInt16LE(at + ROW.y), worldX: sheet.readInt16LE(at + ROW.worldX), worldZ: sheet.readInt16LE(at + ROW.worldZ) };
        return row.x > 0 && row.y > 0 ? row : null;
    });
}

export function readRe3Sheets(file: Uint8Array, program: Re3Program): Re3Sheets {
    let from = 0;
    return Array.from({ length: RE3_SHEETS }, (_, i) => {
        const size = program(RE3_PROGRAM.sheetSizes + 4 * i, 4).readUInt32LE(0);
        guard(size > 0 && from + size <= file.length, 'the file of the map is another size than the program has it');
        const rows = rowsIn(new Bytes(file.subarray(from, from + size)));
        from += size;
        return rows;
    });
}

/** Where the room's own nought is on its sheet, in dots: what is added to a spot told by `re3InDots`. */
export function re3ShiftOf(sheets: Re3Sheets, { sheet, place }: Pick<Re3Place, 'sheet' | 'place'>): readonly [x: number, y: number] | null {
    return re3LaidAt(sheets, { sheet, place, moved: 0 })?.toSheet(0, 0) ?? null;
}
/** A spot of a room in dots of its sheet, down the page as the sheet is, counted from the room's own nought. */
export const re3InDots = ({ moved }: Pick<Re3Place, 'moved'>, x: number, z: number): readonly [x: number, y: number] => [(x + moved) / RE3_UNITS_A_DOT, 0 - z / RE3_UNITS_A_DOT];

/** How a sheet lays a room: dots from the game's own units. North is up. */
export interface Re3Laid {
    /** The dot of a spot. */
    readonly toSheet: (x: number, z: number) => readonly [x: number, y: number];
    readonly toRoom: (x: number, y: number) => readonly [x: number, z: number];
}

export function re3LaidAt(sheets: Re3Sheets, { sheet, place, moved }: Re3Place): Re3Laid | null {
    const row = sheets[sheet]?.[place];
    if (!row) return null;
    const { x, y, worldX, worldZ } = row;
    return {
        toSheet: (atX, atZ) => [x + (atX + moved - worldX) / RE3_UNITS_A_DOT, y - (atZ - worldZ) / RE3_UNITS_A_DOT],
        toRoom: (sheetX, sheetY) => [(sheetX - x) * RE3_UNITS_A_DOT + worldX - moved, (y - sheetY) * RE3_UNITS_A_DOT + worldZ],
    };
}
