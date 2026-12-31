import { append, extent } from '@mabelguide/sdk';
import { RE2_SQUARES } from '../resident-evil-2/room-plan.js';
import { re3BoxOf, isInRe3Shape, re3TopAt, type Re3Shape } from './room-shapes.js';
import { RE3_UNITS_A_DOT, type Re3Laid } from './sheets.js';

/*
 * The ground of a room, square by square of its sheet, by the rule the game moves the player with: a step up is taken, what stands higher
 * stops them, and they stand on the highest thing they reach.
 */

/** The highest step the player goes up, and how much higher a slope may already be at the next square. */
const STEP = 460, SLOPE = 400;
/** The furthest they go down. */
const DROP = 900;
/** They pass under what begins this much over their feet. */
const UNDER = 10;
/** The shapes are looked up by blocks of this many squares. */
const BLOCK = 16;
/** A room is no larger than the game's own numbers go. */
const FURTHEST = 34_000;

export interface Re3Ground {
    readonly across: number;
    readonly down: number;
    /** Where its first square is on the sheet, in squares. */
    readonly left: number;
    readonly top: number;
    /** The middle of a square, in the game's units. */
    readonly at: (x: number, y: number) => readonly [x: number, z: number];
    readonly squareAt: (x: number, z: number) => readonly [x: number, y: number];
    /** How high the ground is at a square for one who comes from so high; null where they are stopped. */
    readonly under: (square: number, from: number) => number | null;
    readonly shapesAt: (x: number, y: number) => readonly Re3Shape[];
}

export interface Re3GroundOf {
    readonly shapes: readonly Re3Shape[];
    readonly laid: Re3Laid;
    /** Where there is no shape to stand on, the player stands on the room's own ground: only this low, or, for null, anywhere. */
    readonly lowest: number | null;
}

/** The height the shapes at a spot give the player, or null where one stops them. */
function standAt(shapes: readonly Re3Shape[], [x, z]: readonly [number, number], from: number, lowest: number | null): number | null {
    let ground: number | null = null;
    for (const shape of shapes) {
        if (from > shape.bottom + UNDER || !isInRe3Shape(shape, x, z)) continue;
        const top = re3TopAt(shape, x, z);
        if (shape.stops && top < from - STEP) return null;
        const reach = shape.figure === 'ramp' || shape.figure === 'stairs' ? STEP + SLOPE : STEP;
        if (top >= from - reach && top < (ground ?? Infinity)) ground = top;
    }
    if (ground !== null && ground <= from + DROP) return ground;
    return lowest === null || from >= lowest - STEP ? from : null;
}

export function re3GroundOf({ shapes, laid, lowest }: Re3GroundOf): Re3Ground {
    const clamp = (at: number): number => Math.max(-FURTHEST, Math.min(FURTHEST, at));
    const boxes = shapes.map(shape => {
        const { left, right, near, far } = re3BoxOf(shape);
        const [[x0, y1], [x1, y0]] = [laid.toSheet(clamp(left), clamp(near)), laid.toSheet(clamp(right), clamp(far))];
        return { shape, left: Math.floor(x0 * RE2_SQUARES), top: Math.floor(y0 * RE2_SQUARES), right: Math.ceil(x1 * RE2_SQUARES), bottom: Math.ceil(y1 * RE2_SQUARES) };
    });
    const [xs, ys] = [extent(boxes.flatMap(b => [b.left, b.right]), 'the shapes of a room'), extent(boxes.flatMap(b => [b.top, b.bottom]), 'the shapes of a room')];
    const [left, top, across, down] = [xs.min - 1, ys.min - 1, xs.max - xs.min + 2, ys.max - ys.min + 2];
    const blocksAcross = Math.ceil(across / BLOCK);
    const blocks: Re3Shape[][] = Array.from({ length: blocksAcross * Math.ceil(down / BLOCK) }, () => []);
    for (const b of boxes) {
        for (let y = Math.floor((b.top - top) / BLOCK); y <= Math.floor((b.bottom - top) / BLOCK); y++)
            for (let x = Math.floor((b.left - left) / BLOCK); x <= Math.floor((b.right - left) / BLOCK); x++) append(blocks[y * blocksAcross + x] ?? [], [b.shape]);
    }
    const at = (x: number, y: number): readonly [number, number] => laid.toRoom((left + x + 0.5) / RE2_SQUARES, (top + y + 0.5) / RE2_SQUARES);
    const shapesAt = (x: number, y: number): readonly Re3Shape[] => blocks[Math.floor(y / BLOCK) * blocksAcross + Math.floor(x / BLOCK)] ?? [];
    /* a square is asked about by all those round it, mostly from the same height */
    const [asked, answers] = [new Float64Array(across * down).fill(NaN), new Float64Array(across * down)];
    const under = (square: number, from: number): number | null => {
        if (asked[square] !== from) {
            const [x, y] = [square % across, Math.floor(square / across)];
            asked[square] = from;
            answers[square] = standAt(shapesAt(x, y), at(x, y), from, lowest) ?? NaN;
        }
        const answer = answers[square] ?? NaN;
        return Number.isNaN(answer) ? null : answer;
    };
    const squareAt = (x: number, z: number): readonly [number, number] => {
        const [sheetX, sheetY] = laid.toSheet(x, z);
        return [sheetX * RE2_SQUARES - left, sheetY * RE2_SQUARES - top];
    };
    return { across, down, left, top, at, squareAt, under, shapesAt };
}

/** A square of the ground in the game's units. */
export const RE3_SQUARE = RE3_UNITS_A_DOT / RE2_SQUARES;
