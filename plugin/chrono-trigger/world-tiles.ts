import type { PsxDisc } from '../psx-iso.js';
import { CT_DISC_FILES } from './addresses.js';
import { decompressCtSnesLz } from './lz.js';
import type { CtBlockSet } from './tiles.js';

/*
 * An era's world on the disc (`GAME1/KAZ_ROM.BIN`, four of the Super Nintendo's 64 KB banks end to
 * end). A header an era lists its parts by number, and a table for each kind of part gives where
 * each number starts, packed as `decompressCtSnesLz` reads. Read off the disc and checked against
 * the game's own screens (CT-16).
 */

export const CT_WORLD_COLS = 96;
export const CT_WORLD_ROWS = 64;
const LAYER_BYTES = CT_WORLD_COLS * CT_WORLD_ROWS;

const BANK_BYTES = 0x10000;
/** where each of the console's banks starts in the file */
const BANK_AT: ReadonlyMap<number, number> = new Map([
    [0xc4, 0x00000],
    [0xc5, 0x10000],
    [0xc3, 0x20000],
    [0xc6, 0x70000],
]);
const TABLES_AT = 0x70000;
const HEADERS = 0xfd00;
const TABLE = { tiles: 0xfe20, colours: 0xfea0, blocks: 0xff00, layers: 0xff20 } as const;
const HEADER = { tiles: 0, tileParts: 7, colours: 10, blocks: 16, layers: 17 } as const;
const HEADER_BYTES = 23;
const NO_PART = 0x80;
const POINTER_BYTES = 3;
const TILE_PART_BYTES = 0x1000;
const TILES_BYTES = 0x8000;
const COLOURS = 128;

export interface CtWorldPictures {
    readonly set: CtBlockSet;
    /** the ground, drawn from the block list's second half */
    readonly land: Uint8Array;
    /** towns, trees and mountains over it, from the first half */
    readonly over: Uint8Array;
}

/** Everything an era's world is drawn from. */
export function readCtWorldPictures(disc: PsxDisc, eraIndex: number): CtWorldPictures {
    const entry = disc.findFile(CT_DISC_FILES.KAZ_ROM_BIN);
    if (!entry) throw new Error(`Missing ${CT_DISC_FILES.KAZ_ROM_BIN} on Chrono Trigger disc`);
    const bankAt = (at: number): Uint8Array => disc.readRange(entry.lba, BANK_BYTES, at);
    const tables = bankAt(TABLES_AT);
    const u16 = (at: number): number => (tables[at] ?? 0) | ((tables[at + 1] ?? 0) << 8);
    const headerAt = u16(HEADERS + eraIndex * 2);
    const header = tables.subarray(headerAt, headerAt + HEADER_BYTES);

    const banks = new Map<number, Uint8Array>([[TABLES_AT, tables]]);
    const part = (table: number, index: number): Uint8Array => {
        const pointer = table + index * POINTER_BYTES;
        const start = BANK_AT.get(tables[pointer + 2] ?? 0);
        if (start === undefined) throw new Error(`the world's part ${index} is in no bank on the disc`);
        const bank = banks.get(start) ?? bankAt(start);
        banks.set(start, bank);
        return decompressCtSnesLz(bank, u16(pointer));
    };

    const tiles = new Uint8Array(TILES_BYTES);
    for (let i = 0; i < HEADER.tileParts; i++) {
        const index = header[HEADER.tiles + i] ?? NO_PART;
        if (index & NO_PART) continue;
        tiles.set(part(TABLE.tiles, index).subarray(0, TILE_PART_BYTES), i * TILE_PART_BYTES);
    }
    const packed = part(TABLE.colours, header[HEADER.colours] ?? 0);
    const colours = Uint16Array.from(
        { length: COLOURS },
        (_, i) => (packed[i * 2] ?? 0) | ((packed[i * 2 + 1] ?? 0) << 8),
    );
    const blocks = part(TABLE.blocks, header[HEADER.blocks] ?? 0);
    const layers = part(TABLE.layers, header[HEADER.layers] ?? 0);
    return {
        set: { blocks, tiles, planes: 4, colours },
        over: layers.subarray(0, LAYER_BYTES),
        land: layers.subarray(LAYER_BYTES, 2 * LAYER_BYTES),
    };
}
