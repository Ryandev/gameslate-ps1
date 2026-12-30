import { guard } from '@mabelguide/sdk';
import { numberAt, type ShProgram } from './program.js';

/*
 * The paper maps' sheets and the red pen's marks on them, read from the game's main program. A sheet is
 * drawn here 640 by 480: its picture is 320 by 480, shown on a screen four wide by three high, so each
 * of its pixels is twice as wide as it is high.
 */
export const SH_SHEET_SIZE = { width: 640, height: 480 } as const;
/** How many of our units one pixel of the game's picture is. */
export const SH_PIXEL = { across: 2, down: 1 } as const;
/** Sheet 0 is the game's "no sheet here". */
export const SH_SHEET_NUMBERS: readonly number[] = Array.from({ length: 23 }, (_, i) => i + 1);

const PICTURES = 0x800a99b4;
const MARK_SETS = 0x800a99cc;
const MARKS = { address: 0x800aedbc, entryBytes: 12 } as const;
/** The file each count starts from, in the map screen's calls to load a picture. */
const FIRST_SHEET_FILE = 0x80066fb0;
const FIRST_MARKS_FILE = 0x800676ec;
/** The save keeps this many story flags. */
const FLAGS = 52 * 32;
const FORMS = [0, 1] as const;

/** A piece of the marks' picture, in its own pixels. */
export interface ShPiece {
    readonly id: string;
    /** The number of the file it is cut from. */
    readonly file: number;
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

export interface ShMark {
    /** Its row in the game's list for the sheet, from 1. */
    readonly number: number;
    /** Its top left on the sheet, in the sheet's 640 by 480. */
    readonly x: number;
    readonly y: number;
    /** One or two ways it is drawn, each while its story flag is on: a door that won't open, then the same door open. */
    readonly forms: readonly { readonly flag: number; readonly piece: ShPiece; readonly width: number; readonly height: number }[];
}

export interface ShSheet {
    readonly number: number;
    /** The number of its picture's file. A sheet of the changed world has its twin's. */
    readonly pictureFile: number;
    readonly marks: readonly ShMark[];
}

function pieceAt(program: ShProgram, set: { readonly file: number; readonly address: number }, number: number): ShPiece {
    const at = set.address + 4 * number;
    return {
        id: `mark-${set.file}-${number}`,
        file: set.file,
        left: program.u8(at),
        top: program.u8(at + 1),
        width: program.u8(at + 2),
        height: program.u8(at + 3),
    };
}

function marksOf(program: ShProgram, sheet: number): ShMark[] {
    const set = program.s8(MARK_SETS + sheet);
    if (set < 0) return [];
    const entry = MARKS.address + MARKS.entryBytes * sheet;
    const pieces = { file: numberAt(program, FIRST_MARKS_FILE) + set, address: program.u32(entry) };
    const [marks, first, end] = [program.u32(entry + 4), program.s16(entry + 8), program.s16(entry + 10)];
    guard(first >= 0 && end >= first && end <= FLAGS, `sheet ${sheet}'s marks can't have the flags ${first} to ${end}`);
    const all = Array.from({ length: (end - first) >> 1 }, (_, i): ShMark => {
        const at = marks + 4 * i;
        const forms = FORMS.flatMap(form => {
            const number = program.u8(at + 2 + form);
            if (number === 0) return [];
            const piece = pieceAt(program, pieces, number);
            /* the game's own count: the first of a sheet's flags is one past the number the table gives */
            return [{ flag: first + 2 * i + form + 1, piece, width: piece.width * SH_PIXEL.across, height: piece.height * SH_PIXEL.down }];
        });
        /* told in pairs of pixels from the middle */
        const place = (from: number, pixel: number, size: number): number => size / 2 + 2 * program.s8(from) * pixel;
        return { number: i + 1, x: place(at, SH_PIXEL.across, SH_SHEET_SIZE.width), y: place(at + 1, SH_PIXEL.down, SH_SHEET_SIZE.height), forms };
    });
    /* a few rows are for marks the game never draws */
    return all.filter(mark => mark.forms.length > 0);
}

export const readShSheets = (program: ShProgram): ShSheet[] =>
    SH_SHEET_NUMBERS.map(number => ({
        number,
        pictureFile: numberAt(program, FIRST_SHEET_FILE) + program.u8(PICTURES + number),
        marks: marksOf(program, number),
    }));

/** What the game has drawn on a sheet so far. A flag that wasn't read draws nothing. */
export const shMarksDrawn = ({ marks }: ShSheet, isOn: (flag: number) => boolean | undefined): (Pick<ShMark, 'x' | 'y'> & ShMark['forms'][number])[] =>
    marks.flatMap(({ x, y, forms }) => forms.filter(({ flag }) => isOn(flag) === true).map(form => ({ x, y, ...form })));
