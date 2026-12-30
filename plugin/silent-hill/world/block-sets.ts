import { Bytes, guard, guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../../psx-iso.js';
import { CONSTANTS, SYMBOLS } from '../decomp-addresses.js';
import { SH_MAP_FILE_BASE } from '../map-tables.js';
import { listShFiles, readShFile, type ShFile } from '../sheets/disc-files.js';
import { readShProgram, type ShProgram } from '../sheets/program.js';
import { readShBlock, readShPieces, type ShBlock, type ShPieces } from './block.js';

/*
 * Which squares a map of the game is made of. A map's file begins with the address of a record in the main program, and
 * the record has the set's short name in it. A square's file is named by the set and by where it is, in blocks of
 * 40 m along x and z, two hexadecimal digits each.
 */
const RECORD_NAME = { at: 2, letters: 4 } as const;
const SQUARE = /^2\/([A-Z]*)([0-9A-F]{2})([0-9A-F]{2})\.6$/;

type Disc = Pick<PsxDisc, 'exe' | 'readRange' | 'sectorCount'>;

export interface ShSquare {
    /** Which block of 40 m, along x and along z. */
    readonly x: number;
    readonly z: number;
}
export const shSquareId = ({ x, z }: ShSquare): string => `${x}:${z}`;

export interface ShSet {
    readonly name: string;
    readonly squares: readonly ShSquare[];
    readonly block: (square: ShSquare) => ShBlock;
    /** What its squares share; null for a set that shares nothing. */
    readonly shared: () => ShPieces | null;
}
export interface ShWorld {
    readonly program: ShProgram;
    readonly setOf: (map: number) => ShSet;
    /** The bytes of a picture by its name; null for one the disc hasn't got. */
    readonly picture: (name: string) => Uint8Array | null;
}

const signed = (hex: string): number => (parseInt(hex, 16) << 24) >> 24;

const lettersAt = (program: ShProgram, at: number): string => {
    const codes = Array.from({ length: RECORD_NAME.letters }, (_, i) => program.u8(at + i));
    const end = codes.indexOf(0);
    /* spread-ok: four letters */
    return String.fromCharCode(...codes.slice(0, end < 0 ? codes.length : end));
};

function openSet(disc: Disc, files: readonly ShFile[], name: string): ShSet {
    const found = files.flatMap(file => {
        const [, set, x, z] = SQUARE.exec(file.path) ?? [];
        return set === name && x !== undefined && z !== undefined ? [{ file, square: { x: signed(x), z: signed(z) } }] : [];
    });
    guard(found.length > 0, () => `Silent Hill has no squares called ${name}`);
    const byId = new Map(found.map(({ file, square }) => [shSquareId(square), file]));
    const shared = files.find(f => f.path === `2/${name}_GLB.5`);
    return {
        name,
        squares: found.map(f => f.square),
        block: square => {
            const file = byId.get(shSquareId(square));
            guardNotNull(file, () => `Silent Hill's ${name} has no square ${shSquareId(square)}`);
            return readShBlock(readShFile(disc, file));
        },
        shared: () => (shared ? readShPieces(readShFile(disc, shared)) : null),
    };
}

export function openShWorld(disc: Disc): ShWorld {
    const files = listShFiles(disc);
    const byPath = new Map(files.map(f => [f.path, f]));
    const program = readShProgram(disc);
    const sets = new Map<string, ShSet>();
    return {
        program,
        setOf: map => {
            const file = files[CONSTANTS.FILE_VIN_MAP0_S00_BIN + map];
            guardNotNull(file, () => `Silent Hill has no file for map ${map}`);
            const record = new Bytes(readShFile(disc, file)).readUInt32LE(SYMBOLS.g_MapOverlayHdr - SH_MAP_FILE_BASE);
            const name = lettersAt(program, record + RECORD_NAME.at);
            const set = sets.get(name) ?? openSet(disc, files, name);
            sets.set(name, set);
            return set;
        },
        picture: name => {
            const file = byPath.get(`2/${name}.TIM`);
            return file ? readShFile(disc, file) : null;
        },
    };
}
