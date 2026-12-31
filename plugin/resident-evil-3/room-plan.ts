import { extent } from '@mabelguide/sdk';
import { addWalls, doorwayAt, fillWalls, joinedTo, RE2_FLOOR_AT, RE2_FURNITURE, RE2_NOTHING, RE2_SQUARES, RE2_WALL_THICK, type PlanBox, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { re3GroundOf, RE3_SQUARE, type Re3Ground, type Re3GroundOf } from './room-ground.js';
import { isInRe3Shape, re3TopAt, RE3_STOREY, type Re3Shape } from './room-shapes.js';
import type { Re3Laid } from './sheets.js';

/*
 * A room as it is, laid on its sheet of the game's map: the floor that can be walked on and how high it is, the furniture that stands in it,
 * and a wall round both. The squares, walls and doorways are Resident Evil 2's; how the ground is found is this game's own.
 */

export interface Re3Spot {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
export interface Re3RealRoom {
    readonly shapes: readonly Re3Shape[];
    /** Where the player stands who comes in, by any door of the game; or, for a room no door leads to, where its own doors are used from. */
    readonly starts: readonly Re3Spot[];
    /** Where they look at something or take it: what of the room lies behind a gate has these alone. */
    readonly uses: readonly Re3Spot[];
    /** Where the player stands at each way to another room. */
    readonly ways: readonly Pick<Re3Spot, 'x' | 'z'>[];
    readonly laid: Re3Laid;
    /** Whether a spot of it is in this place of the map: two rooms have a half elsewhere. */
    readonly isHere: (x: number) => boolean;
}

/** Half the player's width, in squares: where they don't fit there is no floor. */
const BODY = 2;
/** A spot the player comes in at may be this far, in squares, from where they fit. */
const NEAR = 5;
/** What a door lets the player in this far inside of has gone by the time it opens, as rubble has. */
const WELL_INSIDE = 250;
/** What a player can step up on isn't in their way. */
const STEP = 460;
/** What stands no higher than this over the floor is furniture, and the rest is wall. */
const LOW = 1.5 * RE3_STOREY;
/** Furniture is no larger than this across, in squares: a larger block is what the room is cut out of. */
const LARGEST = 80;
/**
 * A raised floor that has nothing under it is no larger than this, in squares. The top of the park's stairs, and one more place, would
 * else run on over all there is below. The largest that is a floor has about half of it.
 */
const MOST_ON_AIR = 45_000;
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const MOST_STOREYS = 100;

/** A height no floor has: up is less. */
const NONE = 0x7fff;

/** Whether the player's body fits at a square, with the ground there at `from`. */
function fits(ground: Re3Ground, square: number, from: number): boolean {
    for (let dy = -BODY; dy <= BODY; dy += BODY) for (let dx = -BODY; dx <= BODY; dx += BODY) if (ground.under(square + dy * ground.across + dx, from) === null) return false;
    return true;
}

/** The nearest square to where the player comes in that they fit on. */
function startOf(ground: Re3Ground, { x, y, z }: Re3Spot): number | null {
    const [atX, atY] = ground.squareAt(x, z);
    let best: { readonly square: number; readonly far: number } | null = null;
    for (let dy = -NEAR; dy <= NEAR; dy++) {
        for (let dx = -NEAR; dx <= NEAR; dx++) {
            const [sx, sy, far] = [Math.floor(atX) + dx, Math.floor(atY) + dy, Math.hypot(dx, dy)];
            const isIn = sx > BODY && sy > BODY && sx < ground.across - BODY && sy < ground.down - BODY;
            if (!isIn || far >= (best?.far ?? Infinity) || !fits(ground, sy * ground.across + sx, y)) continue;
            best = { square: sy * ground.across + sx, far };
        }
    }
    return best?.square ?? null;
}

/** Walks from a square to wherever it leads. False, with nothing walked, when that is out of the room. */
function walkFrom(ground: Re3Ground, start: number, y: number, heights: Int16Array): boolean {
    const { across, down } = ground;
    const edge = 2 * BODY;
    const part = [start];
    heights[start] = y;
    for (let i = 0; i < part.length; i++) {
        const square = part[i] ?? 0;
        const [x, row] = [square % across, Math.floor(square / across)];
        if (x < edge || row < edge || x >= across - edge || row >= down - edge) {
            for (const s of part) heights[s] = NONE;
            return false;
        }
        for (const [dx, dy] of BESIDE) {
            const next = square + dy * across + dx;
            if (heights[next] !== NONE) continue;
            const under = ground.under(next, heights[square] ?? NONE);
            if (under === null || !fits(ground, next, under)) continue;
            heights[next] = under;
            part.push(next);
        }
    }
    return true;
}

/** How much of the floor has nothing under it: the room's file has no shape for most raised streets. */
function onAir(ground: Re3Ground, heights: Int16Array, lowest: number): number {
    return heights.reduce((count, height, square) => {
        if (height === NONE || height >= lowest - STEP) return count;
        const [x, y] = [square % ground.across, Math.floor(square / ground.across)];
        const [worldX, worldZ] = ground.at(x, y);
        const isHeld = ground.shapesAt(x, y).some(s => isInRe3Shape(s, worldX, worldZ) && Math.abs(re3TopAt(s, worldX, worldZ) - height) < STEP);
        return isHeld ? count : count + 1;
    }, 0);
}

interface Walked {
    readonly ground: Re3Ground;
    readonly heights: Int16Array;
}
/** Walks from each start on, over what is walked already. Gives the starts that led out of the room, whose floor is not kept. */
const walkAll = ({ ground, heights }: Walked, starts: readonly Re3Spot[]): Re3Spot[] =>
    starts.filter(spot => {
        const start = startOf(ground, spot);
        return start !== null && heights[start] === NONE && !walkFrom(ground, start, spot.y, heights);
    });

/**
 * Every start's floor, or null when there is none. Where no shape is under the feet there may be a floor or not: it is taken for one, unless
 * that leads out of the room or is too large. Then only the lowest of the starts has floor of its own, and at last nothing but the shapes.
 */
function walkedIn(of: Omit<Re3GroundOf, 'lowest'>, starts: readonly Re3Spot[]): Walked | null {
    const lowest = extent(starts.map(s => s.y), 'where a room is come into').max;
    const begin = (ground: Re3Ground): Walked => ({ ground, heights: new Int16Array(ground.across * ground.down).fill(NONE) });
    const hasFloor = ({ heights }: Walked): boolean => heights.some(h => h !== NONE);
    const open = begin(re3GroundOf({ ...of, lowest: null }));
    if (walkAll(open, starts).length > 0 || onAir(open.ground, open.heights, lowest) > MOST_ON_AIR) {
        const held = begin(re3GroundOf({ ...of, lowest }));
        const lost = walkAll(held, starts);
        if (lost.length > 0) walkAll({ ground: re3GroundOf({ ...of, lowest: Infinity }), heights: held.heights }, lost);
        if (hasFloor(held)) return held;
    }
    return hasFloor(open) ? open : null;
}

/** The floor goes on from the player's middle up to what stops them. */
function grown(ground: Re3Ground, heights: Int16Array): Int16Array {
    let last = heights;
    for (let i = 0; i < BODY; i++) {
        const next = last.slice();
        last.forEach((height, square) => {
            if (height === NONE) return;
            for (const [dx, dy] of BESIDE) {
                const at = square + dy * ground.across + dx;
                if (next[at] === NONE) next[at] = ground.under(at, height) ?? NONE;
            }
        });
        last = next;
    }
    return last;
}

/** The part of the ground that has floor, with room round it for furniture and walls. */
interface Cut extends Pick<Re3Ground, 'left' | 'top' | 'across' | 'down'> {
    /** The height of the floor by the square of this cut. */
    readonly heights: Int16Array;
}
function cutOf(ground: Re3Ground, heights: Int16Array, isHere: Re3RealRoom['isHere']): Cut | null {
    const floor: { readonly x: number; readonly y: number; readonly height: number }[] = [];
    heights.forEach((height, square) => {
        const [x, y] = [square % ground.across, Math.floor(square / ground.across)];
        if (height !== NONE && isHere(ground.at(x, y)[0])) floor.push({ x, y, height });
    });
    if (floor.length === 0) return null;
    const [xs, ys] = [extent(floor.map(s => s.x), 'the floor of a room'), extent(floor.map(s => s.y), 'the floor of a room')];
    const past = LARGEST + RE2_WALL_THICK + 2;
    const cut = { left: xs.min - past, top: ys.min - past, across: xs.max - xs.min + 1 + 2 * past, down: ys.max - ys.min + 1 + 2 * past };
    const cutHeights = new Int16Array(cut.across * cut.down).fill(NONE);
    for (const { x, y, height } of floor) cutHeights[(y - cut.top) * cut.across + x - cut.left] = height;
    return { ...cut, heights: cutHeights };
}

/** The furniture the floor goes up to: what stops the player there and stands no higher than a wall does. */
function addFurniture(squares: Uint8Array, cut: Cut, ground: Re3Ground, isHere: Re3RealRoom['isHere']): void {
    const largest = LARGEST * RE3_SQUARE;
    const topAt = (square: number): number => {
        const [x, y] = [square % cut.across + cut.left, Math.floor(square / cut.across) + cut.top];
        const [worldX, worldZ] = ground.at(x, y);
        if (!isHere(worldX)) return NONE;
        const there = ground.shapesAt(x, y).filter(s => s.stops && isInRe3Shape(s, worldX, worldZ));
        if (there.length === 0) return NONE;
        return there.some(s => Math.max(s.width, s.depth) > largest) ? -Infinity : extent(there.map(s => s.top), 'what stands at a square').min;
    };
    const seen = new Uint8Array(squares.length);
    cut.heights.forEach((height, square) => {
        if (height === NONE) return;
        const isLow = (at: number): boolean => {
            if (squares[at] !== RE2_NOTHING) return false;
            const top = topAt(at);
            return top !== NONE && top >= height - LOW;
        };
        for (const [dx, dy] of BESIDE) {
            const next = square + dy * cut.across + dx;
            if (squares[next] === RE2_NOTHING && seen[next] === 0 && isLow(next)) for (const s of joinedTo(next, cut, isLow, seen)) squares[s] = RE2_FURNITURE;
        }
    });
}

/** The part of the stairs that is floor. Those turned an eighth have none: their steps would lie askew. */
function stepsIn(squares: Uint8Array, cut: Cut, ground: Re3Ground, shapes: readonly Re3Shape[]): PlanBox[] {
    return shapes.filter(s => s.figure === 'stairs' && !s.isTurned).flatMap(shape => {
        const [[x0, y1], [x1, y0]] = [ground.squareAt(shape.x, shape.z), ground.squareAt(shape.x + shape.width, shape.z + shape.depth)];
        const [xs, ys]: [number[], number[]] = [[], []];
        for (let y = Math.max(0, Math.floor(y0) - cut.top); y < Math.min(cut.down, Math.ceil(y1) - cut.top); y++) {
            for (let x = Math.max(0, Math.floor(x0) - cut.left); x < Math.min(cut.across, Math.ceil(x1) - cut.left); x++) {
                if ((squares[y * cut.across + x] ?? 0) < RE2_FLOOR_AT) continue;
                xs.push(x);
                ys.push(y);
            }
        }
        if (xs.length === 0) return [];
        const [across, down] = [extent(xs, 'some stairs'), extent(ys, 'some stairs')];
        return [{ x: across.min, y: down.min, width: across.max - across.min + 1, height: down.max - down.min + 1 }];
    });
}

function doorwaysIn(squares: Uint8Array, cut: Cut, ground: Re3Ground, { ways, isHere }: Re3RealRoom): PlanBox[] {
    const all = ways.filter(w => isHere(w.x)).flatMap(({ x, z }) => {
        const [sx, sy] = ground.squareAt(x, z);
        return doorwayAt(squares, cut, [sx - cut.left, sy - cut.top]) ?? [];
    });
    return all.filter((d, i) => all.findIndex(o => o.x === d.x && o.y === d.y) === i);
}

/** The room on its sheet, or null when none of its floor is found. */
export function re3PlanOf(room: Re3RealRoom): Re2Plan | null {
    const { starts, uses, laid, isHere } = room;
    if (starts.length === 0) return null;
    const isGone = (s: Re3Shape): boolean => s.stops && starts.some(a => a.y <= s.bottom && s.top < a.y - STEP && isInRe3Shape(s, a.x, a.z, WELL_INSIDE));
    const shapes = room.shapes.filter(s => !isGone(s));
    if (shapes.length === 0) return null;
    const walked = walkedIn({ shapes, laid }, starts);
    if (!walked) return null;
    walkAll(walked, uses);
    const { ground, heights } = walked;
    const cut = cutOf(ground, grown(ground, heights), isHere);
    if (!cut) return null;
    const lowest = cut.heights.reduce((low, h) => (h !== NONE && h > low ? h : low), -Infinity);
    const storeyOf = (height: number): number => Math.max(0, Math.min(MOST_STOREYS, Math.round((lowest - height) / RE3_STOREY)));
    const squares = Uint8Array.from(cut.heights, h => (h === NONE ? RE2_NOTHING : RE2_FLOOR_AT + storeyOf(h)));
    addFurniture(squares, cut, ground, isHere);
    addWalls(squares, cut);
    fillWalls(squares, cut);
    const { across, down } = cut;
    return {
        across,
        down,
        x: (ground.left + cut.left) / RE2_SQUARES,
        y: (ground.top + cut.top) / RE2_SQUARES,
        squares,
        steps: stepsIn(squares, cut, ground, room.shapes),
        doorways: doorwaysIn(squares, cut, ground, room),
    };
}
