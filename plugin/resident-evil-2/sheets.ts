import { guard, type Bytes, type GameState } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { RE2_FLOORS, RE2_RAM, RE2_ROOMS_IN_STAGE, type Re2Build } from './addresses.js';
import type { Re2Page } from './pages.js';
import { re2BuildOf, type Re2Raw } from './raw.js';

/*
 * The game's own map is a page a floor, each room a piece of picture at a place on it. Which rooms are on
 * which page, how each looks and where the arrow of a player in one goes is read from the tables of the
 * program, the running one's or the disc's: none of it is in this repository.
 */

/** One room's piece of a page. */
export interface Re2Piece {
    /** The room's mark among those been in. */
    readonly mark: number;
    /** The mark of a change that gives the room another look; 0 when there is none. */
    readonly change: number;
    /** By whom it is played, Leon then Claire: 1 keeps the room off a page he only has the map of in scenario A, 2 in B. */
    readonly hides: readonly [leon: number, claire: number];
    /** Where on the page its arrow is counted from. */
    readonly arrowX: number;
    readonly arrowY: number;
    /** Where its picture is among the page's, how big, and where on the screen it is drawn. */
    readonly from: { readonly left: number; readonly top: number };
    readonly width: number;
    readonly height: number;
    readonly x: number;
    readonly y: number;
}

export interface Re2Floor {
    /** The mark of the floor's map among those held. */
    readonly map: number;
    /** Which of the disc's pages of pictures it is drawn from. */
    readonly page: number;
    readonly pieces: readonly Re2Piece[];
}

/** By the floor's number. */
export type Re2Floors = readonly Re2Floor[];

/** Reads the program by its addresses: the running one, or the disc's. */
export type Re2ProgramReader = (address: number, length: number) => Bytes | null;

/** In a floor's entry of the table, and in a room's. */
const FLOOR = { rooms: 0, count: 4, map: 5, page: 6 } as const;
const PIECE = { left: 0, top: 1, width: 2, height: 3, x: 4, y: 6, arrowX: 8, arrowY: 10, mark: 12, change: 13, leon: 14, claire: 15 } as const;
const RAM_FROM = 0x80010000;
const RAM_TO = 0x80200000;

/** The arrow is a 12 by 12 picture placed by its corner, a pixel for 450 of the game's units, counted from -28000. */
export const RE2_UNITS_A_PIXEL = 450;
const ARROW = { half: 6, from: 28000 } as const;
const TURN = 4096;

/** The room's number among all of the game's, or undefined for a room the game hasn't got. */
export function re2RoomMark(stage: number, room: number): number | undefined {
    const rooms = RE2_ROOMS_IN_STAGE[stage];
    if (rooms === undefined || room < 0 || room >= rooms) return undefined;
    return RE2_ROOMS_IN_STAGE.slice(0, stage).reduce((sum, count) => sum + count, 0) + room;
}

function piecesAt(read: Re2ProgramReader, first: number, count: number): Re2Piece[] | null {
    const rows = read(first, count * RE2_FLOORS.roomBytes);
    if (!rows) return null;
    return Array.from({ length: count }, (_, i): Re2Piece => {
        const row = i * RE2_FLOORS.roomBytes;
        return {
            mark: rows.readUInt8(row + PIECE.mark),
            change: rows.readUInt8(row + PIECE.change),
            hides: [rows.readUInt8(row + PIECE.leon), rows.readUInt8(row + PIECE.claire)],
            arrowX: rows.readInt16LE(row + PIECE.arrowX),
            arrowY: rows.readInt16LE(row + PIECE.arrowY),
            from: { left: rows.readUInt8(row + PIECE.left), top: rows.readUInt8(row + PIECE.top) },
            width: rows.readUInt8(row + PIECE.width),
            height: rows.readUInt8(row + PIECE.height),
            x: rows.readInt16LE(row + PIECE.x),
            y: rows.readInt16LE(row + PIECE.y),
        };
    });
}

/** The tables of a program, or null when they can't be read or aren't tables. */
export function re2FloorsOf(build: Re2Build, read: Re2ProgramReader): Re2Floors | null {
    const list = read(RE2_RAM.floors - build.tablesBelow, RE2_FLOORS.count * RE2_FLOORS.bytes);
    if (!list) return null;
    const floors: Re2Floor[] = [];
    for (let floor = 0; floor < RE2_FLOORS.count; floor++) {
        const entry = floor * RE2_FLOORS.bytes;
        const first = list.readUInt32LE(entry + FLOOR.rooms);
        const count = list.readUInt8(entry + FLOOR.count);
        if (first < RAM_FROM || first >= RAM_TO || count < 1 || count > RE2_FLOORS.mostRooms) return null;
        const pieces = piecesAt(read, first, count);
        if (!pieces) return null;
        floors.push({ map: list.readUInt8(entry + FLOOR.map), page: list.readUInt16LE(entry + FLOOR.page), pieces });
    }
    return floors;
}

/** The running program's own. */
export function readRe2Floors(memory: GameMemory): Re2Floors | null {
    const build = re2BuildOf(memory.buildId);
    guard(build !== undefined, 'the tables of an unknown build');
    return re2FloorsOf(build, (address, length) => memory.read(BigInt(address), length));
}

/**
 * What is read of the tables stays as it is while a disc is in, so they are read once. A start of the game does write
 * a few of their figures again, the same ones each time, and a width that `map-rules.ts` takes from the scenario.
 */
export function re2FloorReader(memory: GameMemory): () => Re2Floors | null {
    let known: Re2Floors | null = null;
    return () => (known ??= readRe2Floors(memory));
}

export const re2MiddleOf = ({ x, y, width, height }: Re2Piece): { readonly x: number; readonly y: number } => ({ x: x + width / 2, y: y + height / 2 });

/** The rooms of a page that Next's mark may wait in for one on it: enough for all but a few steps, and each is one more pin to weigh. */
const NEAREST = 8;
export function re2NearestTo({ floor, piece }: Re2Page, floors: Re2Floors): Re2Page[] {
    const pieces = floors[floor]?.pieces ?? [];
    const goal = pieces[piece];
    if (!goal) return [];
    const from = re2MiddleOf(goal);
    return pieces
        .map((p, i) => ({ page: { floor, piece: i }, at: re2MiddleOf(p) }))
        .filter(({ page }) => page.piece !== piece)
        .sort((a, b) => Math.hypot(a.at.x - from.x, a.at.y - from.y) - Math.hypot(b.at.x - from.x, b.at.y - from.y))
        .slice(0, NEAREST)
        .map(({ page }) => page);
}

/** Where a spot of a room is on its floor's page, as the game places the middle of its arrow; null in a room it has no piece for. */
export function re2SpotOn(floors: Re2Floors, { floor, piece }: Re2Page, { x, z }: Pick<Re2Raw, 'x' | 'z'>): { readonly x: number; readonly y: number } | null {
    const on = floors[floor]?.pieces[piece];
    if (on === undefined) return null;
    const pixels = (units: number): number => (units + ARROW.from) / RE2_UNITS_A_PIXEL;
    return { x: on.arrowX + pixels(x) + ARROW.half, y: on.arrowY - pixels(z) + ARROW.half };
}

/** The player's spot and facing on the page they are on. */
export function re2PositionOn(floors: Re2Floors, page: Re2Page, player: Pick<Re2Raw, 'x' | 'z' | 'facing'>): GameState['position'] {
    const spot = re2SpotOn(floors, page, player);
    if (spot === null) return null;
    /* the game counts a turn from the right of the page, clockwise; a heading is counted from the top */
    const heading = (((player.facing % TURN) + TURN) % TURN) * (360 / TURN) + 90;
    return {
        x: spot.x,
        y: 0,
        z: spot.y,
        headingDeg: heading % 360,
        roomId: page.floor,
    };
}
