import type { Condition } from '@gameslate/sdk';
import { SOTN_CASTLE_MAP_BYTES } from './addresses.js';

/*
 * The game's own map memory, `g_CastleMap[0x800]` (sotn-decomp `dra/all_map_check`,
 * `func_800F2014`): two bits a cell, 64 cells a row in 16 bytes, the second castle's half
 * 0x400 bytes on. The low bit of a pair is set when the player enters the cell (the same code
 * counts `g_RoomCount`); the high bit when the bought map shows it.
 */

export const SOTN_CASTLE_MAP_SET = 'castleMap';
const ROW_BYTES = 16;
const SECOND_CASTLE_OFFSET = 0x400;

export interface SotnCell {
    readonly tileX: number;
    readonly tileY: number;
    readonly inverted: boolean;
}

/**
 * A castle cell's id, one for the cell wherever it's drawn: the whole map's cell, its area on a
 * zone's Local map (MAP-19, MAP-29), and the Rooms list's `mapCell` (SOTN-34).
 */
export const castleCellId = (cell: SotnCell): string =>
    `${cell.inverted ? 'i' : 'n'}${cell.tileX}_${cell.tileY}`;

/** The byte holding a cell's pair and the pair's shift within it. */
export function castleMapCellBits(cell: SotnCell): { index: number; shift: number } {
    if (cell.tileX < 0 || cell.tileX > 63 || cell.tileY < 0 || cell.tileY > 63)
        throw new RangeError(`castle map cell ${cell.tileX},${cell.tileY} outside 64x64`);
    const index =
        (cell.inverted ? SECOND_CASTLE_OFFSET : 0) + (cell.tileX >> 2) + cell.tileY * ROW_BYTES;
    return { index, shift: (3 - (cell.tileX & 3)) * 2 };
}

/** The cell's been entered, or shown by the bought map: what the game's own map draws. */
export function cellOnGameMap(cell: SotnCell): Condition {
    const { index, shift } = castleMapCellBits(cell);
    return { bit: { set: SOTN_CASTLE_MAP_SET, index, mask: 0b11 << shift } };
}

/**
 * The player has entered the cell: the pair's low bit alone, which counts `g_RoomCount` (the
 * 2026-12-16 shared saves: the low bits set matched `nRoomsExplored` on every save), so the
 * bought map's cells don't count as explored.
 */
export function cellEntered(cell: SotnCell): Condition {
    const { index, shift } = castleMapCellBits(cell);
    return { bit: { set: SOTN_CASTLE_MAP_SET, index, mask: 1 << shift } };
}

function cellEnteredIn(map: readonly number[], cell: SotnCell): boolean {
    const { index, shift } = castleMapCellBits(cell);
    const byte = map[index];
    if (byte === undefined) throw new RangeError(`g_CastleMap[0x${index.toString(16)}] outside the read`);
    return ((byte >> shift) & 1) !== 0;
}

/** A stage's room as its header gives it, in cells. */
export interface SotnRoomRect {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}

/** The cells a stage's rooms cover, each once. */
export function roomCells(rooms: readonly SotnRoomRect[], inverted: boolean): SotnCell[] {
    const seen = new Set<number>();
    const cells: SotnCell[] = [];
    for (const r of rooms)
        for (let y = r.top; y <= r.bottom; y++)
            for (let x = r.left; x <= r.right; x++)
                if (!seen.has(y * 64 + x)) {
                    seen.add(y * 64 + x);
                    cells.push({ tileX: x, tileY: y, inverted });
                }
    return cells;
}

/** Cells of this stage the player has entered, and how many it has (SOTN-12). */
export function roomsExploredHere(
    map: readonly number[],
    rooms: readonly SotnRoomRect[],
    inverted: boolean,
): { explored: number; total: number } {
    if (map.length !== SOTN_CASTLE_MAP_BYTES)
        throw new RangeError(`g_CastleMap read ${map.length} bytes, not ${SOTN_CASTLE_MAP_BYTES}`);
    const cells = roomCells(rooms, inverted);
    return { explored: cells.filter(c => cellEnteredIn(map, c)).length, total: cells.length };
}

const ROOM_HEADER_BYTES = 8;
const ROOM_LIST_END = 0x40;
const LOAD_ZONE_TILESET = 0xff;

/**
 * `g_api.o.rooms`: `RoomHeader { u8 left, top, right, bottom; RoomLoadDef load }`, ended by
 * `left == 0x40`. Entries whose tileset is 0xFF load the next stage and have no cells of their own
 * (the extractor skips them too, `stage.ts`).
 */
export function parseRoomHeaders(bytes: Uint8Array): SotnRoomRect[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const rooms: SotnRoomRect[] = [];
    for (let at = 0; at < bytes.length; at += ROOM_HEADER_BYTES) {
        const left = view.getUint8(at);
        if (left === ROOM_LIST_END) return rooms;
        if (at + ROOM_HEADER_BYTES > bytes.length) break;
        if (view.getUint8(at + 5) === LOAD_ZONE_TILESET) continue;
        rooms.push({
            left,
            top: view.getUint8(at + 1),
            right: view.getUint8(at + 2),
            bottom: view.getUint8(at + 3),
        });
    }
    throw new RangeError(`room list has no end within ${bytes.length} bytes`);
}
