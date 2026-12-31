import { append } from '@mabelguide/sdk';
import type { Re2Page } from './pages.js';
import { isInShape, type Re2Shape } from './room-shapes.js';
import { RE2_LEAST_REACH, type Re2Arrival, type Re2Found } from './scripts.js';
import { re2SpotOn, RE2_UNITS_A_PIXEL, type Re2Floors } from './sheets.js';

/*
 * A room as it is, laid on its page of the game's map: the floor that can be walked on and the storey it is at, the furniture that
 * stands in it, and a wall round both. What the program's own picture of the room shows is not looked at, only where it puts it.
 */

/** Squares a pixel of the page. */
export const RE2_SQUARES = 4;
/** What stands on this many storeys or more is a wall, and what is lower is furniture. */
const WALL_STOREYS = 3;
/** How thick a wall is drawn, in squares: two rooms' walls meet between them. */
export const RE2_WALL_THICK = 8;
/** How far past its piece of the page a room may reach. */
const PAST = 12 * RE2_SQUARES;
/** The floor is looked for this far round what the player walks up to. */
const NEAR = 900;
/** Half the player's width, in squares: where they don't fit there is no floor. */
const BODY = 3;
/** Stairs to another room are no longer than this, in the game's units; a platform is. */
const LONGEST_FLIGHT = 24 * RE2_UNITS_A_PIXEL;
/** Half a doorway's width, and how far from its own spot it may be drawn, in squares. */
const DOOR = { half: 8, furthest: 48 } as const;

export const RE2_NOTHING = 0, RE2_WALL = 1, RE2_FURNITURE = 2;
/** A square of floor at storey n is this and n. */
export const RE2_FLOOR_AT = 3;

export interface PlanBox {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}
export interface Re2Plan {
    readonly across: number;
    readonly down: number;
    /** Where its first square is on the page, in the page's pixels. */
    readonly x: number;
    readonly y: number;
    readonly squares: Uint8Array;
    /** Steps in the room, and stairs to another floor; in squares, as the doorways are. */
    readonly steps: readonly PlanBox[];
    readonly doorways: readonly PlanBox[];
}

export interface Re2RealRoom {
    readonly id: { readonly stage: number; readonly room: number };
    readonly page: Re2Page;
    readonly shapes: readonly Re2Shape[];
    readonly found: readonly Re2Found[];
    /** Where the player stands who comes in from another room, and which. */
    readonly arrivals: readonly (Re2Arrival & { readonly from: Re2RealRoom['id'] })[];
    /** Whether a door leads to another floor of the area. */
    readonly leadsUpOrDown: (to: { readonly stage: number; readonly room: number }) => boolean;
}

interface Squares {
    readonly across: number;
    readonly down: number;
}
interface Ground extends Squares {
    /** The middle of a square, in the game's units. */
    readonly at: (x: number, y: number) => readonly [x: number, z: number];
    readonly squareAt: (x: number, z: number) => readonly [x: number, y: number];
    /** Whether a square is in the room's piece of the page. */
    readonly isOnPiece: (square: number) => boolean;
}
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Marks the squares of each shape. */
function laid({ across, down, at, squareAt }: Ground, shapes: readonly Re2Shape[]): Uint8Array {
    const on = new Uint8Array(across * down);
    for (const shape of shapes) {
        const [left, bottom] = squareAt(shape.x, shape.z);
        const [right, top] = squareAt(shape.x + shape.width, shape.z + shape.depth);
        for (let y = Math.max(0, Math.floor(top)); y < Math.min(down, Math.ceil(bottom)); y++)
            for (let x = Math.max(0, Math.floor(left)); x < Math.min(across, Math.ceil(right)); x++) if (isInShape(shape, at(x, y))) on[y * across + x] = 1;
    }
    return on;
}

/** The squares joined to `first` that are `isOpen`. */
export function joinedTo(first: number, { across, down }: Squares, isOpen: (square: number) => boolean, seen: Uint8Array): number[] {
    const part = [first];
    seen[first] = 1;
    const add = (next: number): void => {
        if (seen[next] !== 0 || !isOpen(next)) return;
        seen[next] = 1;
        part.push(next);
    };
    for (let i = 0; i < part.length; i++) {
        const square = part[i] ?? 0;
        const x = square % across;
        if (x + 1 < across) add(square + 1);
        if (x > 0) add(square - 1);
        if (square + across < across * down) add(square + across);
        if (square >= across) add(square - across);
    }
    return part;
}
const isOnEdge = (square: number, { across, down }: Squares): boolean => {
    const x = square % across;
    return x === 0 || x === across - 1 || square < across || square >= across * (down - 1);
};

/** Each square with a marked one within `far` of it, across and down. */
export function re2Spread(on: Uint8Array, { across, down }: Squares, far: number): Uint8Array {
    const rows = new Uint8Array(on.length);
    on.forEach((is, square) => {
        if (is === 0) return;
        const [x, row] = [square % across, square - (square % across)];
        rows.fill(1, row + Math.max(0, x - far), row + Math.min(across, x + far + 1));
    });
    const all = new Uint8Array(on.length);
    for (let x = 0; x < across; x++) {
        /* the last marked square of the column, from above and then from below */
        for (let y = 0, last = -Infinity; y < down; y++) {
            if (rows[y * across + x] === 1) last = y;
            if (y - last <= far) all[y * across + x] = 1;
        }
        for (let y = down - 1, last = Infinity; y >= 0; y--) {
            if (rows[y * across + x] === 1) last = y;
            if (last - y <= far) all[y * across + x] = 1;
        }
    }
    return all;
}

/** Fills what a room has all round it: the inside of a pillar or a block. */
export function fillWalls(squares: Uint8Array, ground: Squares): void {
    const seen = new Uint8Array(squares.length);
    squares.forEach((is, square) => {
        if (is !== RE2_NOTHING || seen[square]) return;
        const part = joinedTo(square, ground, n => squares[n] === RE2_NOTHING, seen);
        if (!part.some(s => isOnEdge(s, ground))) for (const s of part) squares[s] = RE2_WALL;
    });
}

/** What stands at a storey: walls, what is lower than a wall, and the stairs, where one storey's floor ends and the next begins. */
interface Standing {
    readonly walls: Uint8Array;
    readonly low: Uint8Array;
    readonly stairs: Uint8Array;
}
function standingAt(ground: Ground, shapes: readonly Re2Shape[], storey: number): Standing {
    const here = shapes.filter(s => s.stops && s.storeys.includes(storey));
    const walls = laid(ground, here.filter(s => s.storeys.length >= WALL_STOREYS));
    /* one crawls in a tunnel and nowhere else */
    const tunnels = shapes.filter(s => s.way === 'tunnel' && s.storeys.includes(storey));
    for (const tunnel of tunnels) laid(ground, [tunnel]).forEach((is, square) => { if (is === 0) walls[square] = 1; });
    return { walls, low: laid(ground, here.filter(s => s.storeys.length < WALL_STOREYS)), stairs: laid(ground, shapes.filter(s => s.way === 'stairs')) };
}

/** Where a storey's floor is looked for: near what the player walks up to or comes in at, or all over a room that has neither. */
function startsAt({ across, down, squareAt }: Ground, { found, arrivals }: Re2RealRoom, storey: number): Uint8Array {
    const starts = new Uint8Array(across * down);
    if (found.length + arrivals.length === 0) return starts.fill(1);
    const near = (NEAR / RE2_UNITS_A_PIXEL) * RE2_SQUARES;
    for (const { x, z, level } of [...arrivals, ...found]) {
        if (level !== storey) continue;
        const [left, top] = squareAt(x, z);
        for (let y = Math.max(0, Math.floor(top - near)); y < Math.min(down, top + near); y++) starts.fill(1, y * across + Math.max(0, Math.floor(left - near)), y * across + Math.min(across, Math.ceil(left + near)));
    }
    return starts;
}

/** Adds the floor of a storey that has something all round it, or else, not `isBounded`, what of the open floor is on the room's piece. */
function addStorey(squares: Uint8Array, ground: Ground, room: Re2RealRoom, { storey, isBounded }: { readonly storey: number; readonly isBounded: boolean }): void {
    const { across } = ground;
    const { walls, low, stairs } = standingAt(ground, room.shapes, storey);
    const isTaken = (square: number): boolean => walls[square] === 1 || low[square] === 1;
    /* the player's middle keeps half their width away from everything; the floor goes on up to it */
    const tight = re2Spread(walls.map((is, square) => (is === 1 || low[square] === 1 ? 1 : 0)), ground, BODY);
    const isOpen = (square: number): boolean => tight[square] === 0 && stairs[square] === 0 && (squares[square] ?? 0) < RE2_FLOOR_AT;
    const seen = new Uint8Array(squares.length);
    const stood = new Uint8Array(squares.length);
    startsAt(ground, room, storey).forEach((is, square) => {
        if (is === 0 || seen[square] || !isOpen(square)) return;
        const part = joinedTo(square, ground, isOpen, seen);
        const isLoose = part.some(s => isOnEdge(s, ground));
        if (isLoose !== isBounded) for (const s of part) if (isBounded || ground.isOnPiece(s)) stood[s] = 1;
    });
    const round = re2Spread(stood, ground, BODY);
    const isFloor = (square: number): boolean => round[square] === 1 && !isTaken(square) && stairs[square] === 0 && (squares[square] ?? 0) < RE2_FLOOR_AT;
    const looked = new Uint8Array(squares.length);
    stood.forEach((is, square) => {
        if (is === 1 && looked[square] === 0 && isFloor(square)) for (const s of joinedTo(square, ground, isFloor, looked)) squares[s] = RE2_FLOOR_AT + storey;
    });
    const besideFloor = (isIt: (square: number) => boolean): number[] => {
        const looked = new Uint8Array(squares.length);
        const all: number[] = [];
        squares.forEach((is, square) => {
            if (is !== RE2_FLOOR_AT + storey) return;
            for (const [dx, dy] of BESIDE) {
                const next = square + dy * across + dx;
                if (looked[next] === 0 && isIt(next)) append(all, joinedTo(next, ground, isIt, looked));
            }
        });
        return all;
    };
    for (const s of besideFloor(n => stairs[n] === 1 && !isTaken(n))) if ((squares[s] ?? 0) < RE2_FLOOR_AT) squares[s] = RE2_FLOOR_AT + storey;
    /* furniture is what the floor goes up to */
    for (const s of besideFloor(n => low[n] === 1 && walls[n] === 0 && ground.isOnPiece(n))) if (squares[s] === RE2_NOTHING) squares[s] = RE2_FURNITURE;
}

export function addWalls(squares: Uint8Array, ground: Squares): void {
    re2Spread(squares.map(s => (s === RE2_NOTHING ? 0 : 1)), ground, RE2_WALL_THICK).forEach((is, square) => {
        if (is === 1 && squares[square] === RE2_NOTHING) squares[square] = RE2_WALL;
    });
}

/** The stairs that lead to another floor and are used as a door is. */
const flightsOf = ({ shapes, found, leadsUpOrDown }: Re2RealRoom): Re2Shape[] =>
    shapes.filter(s => s.way === 'door-stairs' && Math.max(s.width, s.depth) <= LONGEST_FLIGHT && found.some(f => f.kind === 'exit' && leadsUpOrDown(f.to) && s.storeys.includes(f.level) && isInShape(s, [f.x, f.z])));

/** The game has a second shape over some stairs, a hair off. */
const isSameSpot = (a: Re2Shape, b: Re2Shape): boolean =>
    [a.x - b.x, a.z - b.z, a.x + a.width - b.x - b.width, a.z + a.depth - b.z - b.depth].every(off => Math.abs(off) <= RE2_UNITS_A_PIXEL);

/** Such stairs are floor too, but for what else stands there. */
function addFlights(squares: Uint8Array, ground: Ground, shapes: readonly Re2Shape[], flights: readonly Re2Shape[]): void {
    for (const flight of flights) {
        const [storey = 0] = flight.storeys;
        const others = laid(ground, shapes.filter(s => s.stops && s.storeys.includes(storey) && !isSameSpot(s, flight)));
        laid(ground, [flight]).forEach((is, square) => {
            if (is === 1 && others[square] === 0 && (squares[square] ?? 0) < RE2_FLOOR_AT) squares[square] = RE2_FLOOR_AT + storey;
        });
    }
}

/** A doorway through the wall nearest to where the door is used from. */
export function doorwayAt(squares: Uint8Array, { across, down }: Squares, [atX, atY]: readonly [number, number]): PlanBox | null {
    let best: { readonly x: number; readonly y: number; readonly side: (typeof BESIDE)[number]; readonly far: number } | null = null;
    const [from, to] = [(at: number): number => Math.max(1, Math.floor(at - DOOR.furthest)), (at: number, size: number): number => Math.min(size - 1, Math.ceil(at + DOOR.furthest))];
    for (let y = from(atY); y < to(atY, down); y++) {
        for (let x = from(atX); x < to(atX, across); x++) {
            const far = Math.hypot(x + 0.5 - atX, y + 0.5 - atY);
            if ((squares[y * across + x] ?? 0) <= RE2_WALL || far > Math.min(DOOR.furthest, best?.far ?? Infinity)) continue;
            const side = BESIDE.find(([dx, dy]) => squares[(y + dy) * across + x + dx] === RE2_WALL);
            if (side) best = { x, y, side, far };
        }
    }
    if (!best) return null;
    const { x, y, side: [dx, dy] } = best;
    const [left, top, size] = [Math.round(atX) - DOOR.half, Math.round(atY) - DOOR.half, 2 * DOOR.half];
    if (dx !== 0) return { x: dx > 0 ? x + 1 : x - RE2_WALL_THICK, y: top, width: RE2_WALL_THICK, height: size };
    return { x: left, y: dy > 0 ? y + 1 : y - RE2_WALL_THICK, width: size, height: RE2_WALL_THICK };
}

/** The part of some steps that is floor. */
function floorIn(squares: Uint8Array, { across, down, squareAt }: Ground, { x, z, width, depth }: Re2Shape): PlanBox | null {
    const [left, bottom] = squareAt(x, z);
    const [right, top] = squareAt(x + width, z + depth);
    let box: { left: number; top: number; right: number; bottom: number } | null = null;
    for (let j = Math.max(0, Math.floor(top)); j < Math.min(down, Math.ceil(bottom)); j++) {
        for (let i = Math.max(0, Math.floor(left)); i < Math.min(across, Math.ceil(right)); i++) {
            if ((squares[j * across + i] ?? 0) < RE2_FLOOR_AT) continue;
            box = box ? { left: Math.min(box.left, i), top: box.top, right: Math.max(box.right, i + 1), bottom: j + 1 } : { left: i, top: j, right: i + 1, bottom: j + 1 };
        }
    }
    return box && { x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top };
}

/** What a door lets the player in well inside of has gone by the time it opens, as rubble has: less than this far is a wall they stand against. */
const WELL_INSIDE = 2 * RE2_UNITS_A_PIXEL;
const isCleared = (shape: Re2Shape, { arrivals }: Re2RealRoom): boolean => {
    const inside = { ...shape, x: shape.x + WELL_INSIDE, z: shape.z + WELL_INSIDE, width: shape.width - 2 * WELL_INSIDE, depth: shape.depth - 2 * WELL_INSIDE };
    return shape.stops && shape.way === null && arrivals.some(a => shape.storeys.includes(a.level) && isInShape(inside, [a.x, a.z]));
};

/** The doorways: each where the door is used from, or, for one a script opens from no spot in the room, where the player comes in by it. */
function doorwaysOf(squares: Uint8Array, ground: Ground, { id, found, arrivals }: Re2RealRoom, flights: readonly Re2Shape[]): PlanBox[] {
    const at = ({ x, z }: { readonly x: number; readonly z: number }): PlanBox | null => (flights.some(s => isInShape(s, [x, z])) ? null : doorwayAt(squares, ground, ground.squareAt(x, z)));
    const isOff = ({ x, z }: { readonly x: number; readonly z: number }): boolean => {
        const [left, top] = ground.squareAt(x, z);
        return left < 0 || top < 0 || left >= ground.across || top >= ground.down;
    };
    const ways = found.flatMap(f => {
        /* a way from a room to itself is a scene's, or the other end of the room */
        if (f.kind !== 'exit' || (f.to.stage === id.stage && f.to.room === id.room)) return [];
        if (f.reach >= RE2_LEAST_REACH && !isOff(f)) return at(f) ?? [];
        return arrivals.filter(a => a.from.stage === f.to.stage && a.from.room === f.to.room).flatMap(a => at(a) ?? []);
    });
    return ways.filter((d, i) => ways.findIndex(o => o.x === d.x && o.y === d.y) === i);
}

/** The room on its page, or null when the page has no place for it or its floor can't be told from what is round it. */
export function re2PlanOf(given: Re2RealRoom, floors: Re2Floors): Re2Plan | null {
    const room = { ...given, shapes: given.shapes.filter(s => !isCleared(s, given)) };
    const piece = floors[room.page.floor]?.pieces[room.page.piece];
    const origin = re2SpotOn(floors, room.page, { x: 0, z: 0 });
    if (!piece || !origin) return null;
    const [x, y] = [piece.x - PAST / RE2_SQUARES, piece.y - PAST / RE2_SQUARES];
    const units = RE2_UNITS_A_PIXEL / RE2_SQUARES;
    const [across, down] = [piece.width * RE2_SQUARES + 2 * PAST, piece.height * RE2_SQUARES + 2 * PAST];
    const ground: Ground = {
        across,
        down,
        isOnPiece: square => square % across >= PAST && square % across < across - PAST && square >= PAST * across && square < (down - PAST) * across,
        at: (sx, sy) => [((x - origin.x) * RE2_SQUARES + sx + 0.5) * units, ((origin.y - y) * RE2_SQUARES - sy - 0.5) * units],
        squareAt: (wx, wz) => [(origin.x - x) * RE2_SQUARES + wx / units, (origin.y - y) * RE2_SQUARES - wz / units],
    };
    const squares = new Uint8Array(ground.across * ground.down);
    const storeys = [...new Set([...room.arrivals, ...room.found].map(f => f.level))].sort((a, b) => a - b);
    const hasFloor = (): boolean => squares.some(s => s >= RE2_FLOOR_AT);
    /* where nothing bounds a room, a tunnel's end or the side of a platform, its piece of the page does */
    for (const isBounded of [true, false]) if (!hasFloor()) for (const storey of storeys.length > 0 ? storeys : [0]) addStorey(squares, ground, room, { storey, isBounded });
    if (!hasFloor()) return null;
    const flights = flightsOf(room);
    addFlights(squares, ground, room.shapes, flights);
    addWalls(squares, ground);
    fillWalls(squares, ground);
    /* a way up or down on its own stairs has no door */
    const doorways = doorwaysOf(squares, ground, room, flights);
    const steps = [...room.shapes.filter(s => s.way === 'stairs'), ...flights].flatMap(s => floorIn(squares, ground, s) ?? []);
    return { across: ground.across, down: ground.down, x, y, squares, steps, doorways };
}
