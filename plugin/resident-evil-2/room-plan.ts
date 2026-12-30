import type { Re2Page } from './pages.js';
import { isInShape, type Re2Shape } from './room-shapes.js';
import type { Re2Found } from './scripts.js';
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
const WALL = 8;
/** How far past its piece of the page a room may reach. */
const PAST = 4 * RE2_SQUARES;
/** The floor is looked for this far round what the player walks up to. */
const NEAR = 900;
/** Half a doorway's width, and how far from its own spot it may be drawn, in squares. */
const DOOR = { half: 8, furthest: 32 } as const;

export const RE2_NOTHING = 0, RE2_WALL = 1, RE2_FURNITURE = 2;
/** A square of floor at storey n is this and n. */
export const RE2_FLOOR_AT = 3;

interface Box {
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
    readonly steps: readonly Box[];
    readonly doorways: readonly Box[];
}

export interface Re2RealRoom {
    readonly id: { readonly stage: number; readonly room: number };
    readonly page: Re2Page;
    readonly shapes: readonly Re2Shape[];
    readonly found: readonly Re2Found[];
    /** Whether a door leads to another floor of the area. */
    readonly leadsUpOrDown: (to: { readonly stage: number; readonly room: number }) => boolean;
    /** The storey of the room that is on another floor's page, when its stairs are in the room itself. */
    readonly goesUpTo: number | null;
}

interface Ground {
    readonly across: number;
    readonly down: number;
    /** The middle of a square, in the game's units. */
    readonly at: (x: number, y: number) => readonly [x: number, z: number];
    readonly squareAt: (x: number, z: number) => readonly [x: number, y: number];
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

/** The squares joined to `first` that are `isOpen`, or null when they run out of the grid: that is outside the room. */
function joinedTo(first: number, { across, down }: Ground, isOpen: (square: number) => boolean, seen: Uint8Array): number[] | null {
    const part = [first];
    seen[first] = 1;
    let isOutside = false;
    for (let i = 0; i < part.length; i++) {
        const square = part[i] ?? 0;
        const [x, y] = [square % across, Math.floor(square / across)];
        if (x === 0 || y === 0 || x === across - 1 || y === down - 1) isOutside = true;
        for (const [dx, dy] of BESIDE) {
            const [nx, ny] = [x + dx, y + dy];
            const next = ny * across + nx;
            if (nx < 0 || ny < 0 || nx >= across || ny >= down || seen[next] || !isOpen(next)) continue;
            seen[next] = 1;
            part.push(next);
        }
    }
    return isOutside ? null : part;
}

/** Fills what a room has all round it: the inside of a pillar or a block. */
function fillWalls(squares: Uint8Array, ground: Ground): void {
    const seen = new Uint8Array(squares.length);
    squares.forEach((is, square) => {
        if (is !== RE2_NOTHING || seen[square]) return;
        for (const s of joinedTo(square, ground, n => squares[n] === RE2_NOTHING, seen) ?? []) squares[s] = RE2_WALL;
    });
}

function addStorey(squares: Uint8Array, ground: Ground, { shapes, found }: Re2RealRoom, storey: number): void {
    const { across, down, squareAt } = ground;
    const here = shapes.filter(s => s.stops && s.storeys.includes(storey));
    const walls = laid(ground, here.filter(s => s.storeys.length >= WALL_STOREYS));
    const low = laid(ground, here.filter(s => s.storeys.length < WALL_STOREYS));
    const seen = new Uint8Array(across * down);
    const steps = laid(ground, shapes.filter(s => s.isSteps));
    /* one storey's floor ends at the steps to the next */
    const isFloor = (square: number): boolean => walls[square] === 0 && low[square] === 0 && steps[square] === 0 && (squares[square] ?? 0) < RE2_FLOOR_AT;
    const near = (NEAR / RE2_UNITS_A_PIXEL) * RE2_SQUARES;
    for (const spot of found.filter(f => f.level === storey)) {
        const [left, top] = squareAt(spot.x, spot.z);
        for (let y = Math.max(0, Math.floor(top - near)); y < Math.min(down, top + near); y++) {
            for (let x = Math.max(0, Math.floor(left - near)); x < Math.min(across, left + near); x++) {
                const square = y * across + x;
                if (seen[square] || !isFloor(square)) continue;
                for (const s of joinedTo(square, ground, isFloor, seen) ?? []) squares[s] = RE2_FLOOR_AT + storey;
            }
        }
    }
    squares.forEach((is, square) => {
        if (is !== RE2_FLOOR_AT + storey) return;
        for (const [dx, dy] of BESIDE) {
            const next = square + dy * across + dx;
            const isStep = (n: number): boolean => steps[n] === 1 && walls[n] === 0 && low[n] === 0;
            if (seen[next] || !isStep(next)) continue;
            for (const s of joinedTo(next, ground, isStep, seen) ?? []) if ((squares[s] ?? 0) < RE2_FLOOR_AT) squares[s] = RE2_FLOOR_AT + storey;
        }
    });
    /* furniture is what the floor goes up to */
    const furnished = new Uint8Array(across * down);
    squares.forEach((is, square) => {
        if (is !== RE2_FLOOR_AT + storey) return;
        for (const [dx, dy] of BESIDE) {
            const next = square + dy * across + dx;
            if (furnished[next] || low[next] !== 1 || walls[next] !== 0) continue;
            for (const s of joinedTo(next, ground, n => low[n] === 1 && walls[n] === 0, furnished) ?? []) if (squares[s] === RE2_NOTHING) squares[s] = RE2_FURNITURE;
        }
    });
}

function addWalls(squares: Uint8Array, { across, down }: Ground): void {
    const inside = squares.slice();
    for (let square = 0; square < inside.length; square++) {
        if (inside[square] === RE2_NOTHING) continue;
        const [x, y] = [square % across, Math.floor(square / across)];
        if (BESIDE.every(([dx, dy]) => inside[(y + dy) * across + x + dx] !== RE2_NOTHING)) continue;
        for (let j = Math.max(0, y - WALL); j <= Math.min(down - 1, y + WALL); j++)
            for (let i = Math.max(0, x - WALL); i <= Math.min(across - 1, x + WALL); i++) if (squares[j * across + i] === RE2_NOTHING) squares[j * across + i] = RE2_WALL;
    }
}

/** The shapes that are stairs to another floor: what a way up or down lies on, or what rises from one storey up to where the room goes on. */
function flightsOf({ shapes, found, leadsUpOrDown, goesUpTo }: Re2RealRoom): Re2Shape[] {
    const ways = found.filter(f => f.kind === 'exit' && leadsUpOrDown(f.to));
    const lowest = found.reduce((low, f) => Math.min(low, f.level), Infinity);
    return shapes.filter(s =>
        s.stops
            ? goesUpTo !== null && s.storeys[0] === lowest + 1 && s.storeys.at(-1) === goesUpTo
            : !s.isSteps && s.figure === 'box' && ways.some(f => s.storeys.includes(f.level) && isInShape(s, [f.x, f.z])),
    );
}

/** Whether two shapes meet, or all but do. */
const isBeside = (a: Re2Shape, b: Re2Shape): boolean =>
    a.x <= b.x + b.width + RE2_UNITS_A_PIXEL && b.x <= a.x + a.width + RE2_UNITS_A_PIXEL && a.z <= b.z + b.depth + RE2_UNITS_A_PIXEL && b.z <= a.z + a.depth + RE2_UNITS_A_PIXEL;
/** The game has a second shape over some stairs, a hair off, to keep all but the player from them. */
const isSameSpot = (a: Re2Shape, b: Re2Shape): boolean =>
    [a.x - b.x, a.z - b.z, a.x + a.width - b.x - b.width, a.z + a.depth - b.z - b.depth].every(off => Math.abs(off) <= RE2_UNITS_A_PIXEL);

/** The stairs are floor too, but for what else stands there; what is under stairs that rise is furniture. */
function addFlights(squares: Uint8Array, ground: Ground, shapes: readonly Re2Shape[], flights: readonly Re2Shape[]): void {
    for (const flight of flights) {
        const storey = flight.stops ? (flight.storeys[0] ?? 1) - 1 : (flight.storeys[0] ?? 0);
        const others = shapes.filter(s => s.stops && s.storeys.includes(storey) && !isSameSpot(s, flight));
        const taken = laid(ground, others);
        laid(ground, [flight]).forEach((is, square) => {
            if (is === 1 && (flight.stops || taken[square] === 0) && (squares[square] ?? 0) < RE2_FLOOR_AT) squares[square] = RE2_FLOOR_AT + storey;
        });
        if (!flight.stops) continue;
        laid(ground, others.filter(s => s.storeys.length === 1 && isBeside(s, flight))).forEach((is, square) => {
            if (is === 1 && squares[square] === RE2_NOTHING) squares[square] = RE2_FURNITURE;
        });
    }
}

/** A doorway through the wall nearest to where the door is used from. */
function doorwayAt(squares: Uint8Array, { across, down }: Ground, [atX, atY]: readonly [number, number]): Box | null {
    let best: { readonly x: number; readonly y: number; readonly side: (typeof BESIDE)[number]; readonly far: number } | null = null;
    for (let y = 1; y < down - 1; y++) {
        for (let x = 1; x < across - 1; x++) {
            const far = Math.hypot(x + 0.5 - atX, y + 0.5 - atY);
            if ((squares[y * across + x] ?? 0) < RE2_FLOOR_AT || far > Math.min(DOOR.furthest, best?.far ?? Infinity)) continue;
            const side = BESIDE.find(([dx, dy]) => squares[(y + dy) * across + x + dx] === RE2_WALL);
            if (side) best = { x, y, side, far };
        }
    }
    if (!best) return null;
    const { x, y, side: [dx, dy] } = best;
    const [left, top, size] = [Math.round(atX) - DOOR.half, Math.round(atY) - DOOR.half, 2 * DOOR.half];
    if (dx !== 0) return { x: dx > 0 ? x + 1 : x - WALL, y: top, width: WALL, height: size };
    return { x: left, y: dy > 0 ? y + 1 : y - WALL, width: size, height: WALL };
}

/** The part of some steps that is floor. */
function floorIn(squares: Uint8Array, { across, down, squareAt }: Ground, { x, z, width, depth }: Re2Shape): Box | null {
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

/** The room on its page, or null when the page has no place for it or its floor can't be told from what is round it. */
export function re2PlanOf(room: Re2RealRoom, floors: Re2Floors): Re2Plan | null {
    const piece = floors[room.page.floor]?.pieces[room.page.piece];
    const origin = re2SpotOn(floors, room.page, { x: 0, z: 0 });
    if (!piece || !origin) return null;
    const [x, y] = [piece.x - PAST / RE2_SQUARES, piece.y - PAST / RE2_SQUARES];
    const units = RE2_UNITS_A_PIXEL / RE2_SQUARES;
    const ground: Ground = {
        across: piece.width * RE2_SQUARES + 2 * PAST,
        down: piece.height * RE2_SQUARES + 2 * PAST,
        at: (sx, sy) => [((x - origin.x) * RE2_SQUARES + sx + 0.5) * units, ((origin.y - y) * RE2_SQUARES - sy - 0.5) * units],
        squareAt: (wx, wz) => [(origin.x - x) * RE2_SQUARES + wx / units, (origin.y - y) * RE2_SQUARES - wz / units],
    };
    const squares = new Uint8Array(ground.across * ground.down);
    for (const storey of [...new Set(room.found.map(f => f.level))].sort((a, b) => a - b)) addStorey(squares, ground, room, storey);
    if (!squares.some(s => s >= RE2_FLOOR_AT)) return null;
    const flights = flightsOf(room);
    addFlights(squares, ground, room.shapes, flights);
    addWalls(squares, ground);
    fillWalls(squares, ground);
    /* a way up or down on its own stairs has no door */
    const doorways = room.found.filter(f => f.kind === 'exit' && !flights.some(s => isInShape(s, [f.x, f.z]))).flatMap(f => doorwayAt(squares, ground, ground.squareAt(f.x, f.z)) ?? []);
    const steps = [...room.shapes.filter(s => s.isSteps), ...flights].flatMap(s => floorIn(squares, ground, s) ?? []);
    return { across: ground.across, down: ground.down, x, y, squares, steps, doorways: doorways.filter((d, i) => doorways.findIndex(o => o.x === d.x && o.y === d.y) === i) };
}
