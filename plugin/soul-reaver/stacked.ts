import type { Condition } from '@mabelguide/sdk';
import type { SrPlaced } from './layout.js';
import { srSpot, upwardOf } from './spots.js';

/*
 * Some levels lie over others, by up to 50 metres. Each is a cell of the Map, and what lies over the one he is in isn't drawn while
 * he is there: he would be under its floor.
 */
export const SR_LEVEL_COUNTER = 'level';
export const srCell = (index: number): string => `part_${index + 1}`;

/** Ground flatter than this is counted, in squares of a metre; what is this much higher is over it. */
const [FLAT, OVER_M] = [0.5, 2.5];
/** A level is over another when it hides at least this share of its ground: a corner of a cave under a lake doesn't take the lake away. */
const HIDES = 0.2;
/** Squares are numbered along rows this long, past any place's width. */
const ROW = 65_536;

export interface SrSquares {
    readonly low: Map<number, number>;
    readonly high: Map<number, number>;
}

/** The heights of the ground in each square, by the middle of the square. */
export function srSquaresOf({ level, at }: SrPlaced): SrSquares {
    const [low, high] = [new Map<number, number>(), new Map<number, number>()];
    for (const { corners } of level.faces('material')) {
        if (upwardOf(corners) < FLAT) continue;
        const [a, b, c] = [srSpot(corners[0], at), srSpot(corners[1], at), srSpot(corners[2], at)];
        const size = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
        if (size === 0) continue;
        for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x < Math.max(a[0], b[0], c[0]); x++)
            for (let z = Math.floor(Math.min(a[2], b[2], c[2])); z < Math.max(a[2], b[2], c[2]); z++) {
                const [across, down] = [x + 0.5 - a[0], z + 0.5 - a[2]];
                const [toB, toC] = [(across * (c[2] - a[2]) - (c[0] - a[0]) * down) / size, ((b[0] - a[0]) * down - across * (b[2] - a[2])) / size];
                if (toB < 0 || toC < 0 || toB + toC > 1) continue;
                const [square, height] = [z * ROW + x, a[1] + toB * (b[1] - a[1]) + toC * (c[1] - a[1])];
                low.set(square, Math.min(low.get(square) ?? height, height));
                high.set(square, Math.max(high.get(square) ?? height, height));
            }
    }
    return { low, high };
}

const isOver = (upper: SrSquares, lower: SrSquares): boolean => {
    let hidden = 0;
    for (const [square, height] of lower.low) if ((upper.high.get(square) ?? -Infinity) > height + OVER_M) hidden++;
    return lower.low.size > 0 && hidden / lower.low.size >= HIDES;
};

const lowestOf = ({ low }: SrSquares): number => [...low.values()].reduce((least, y) => Math.min(least, y), Infinity);

/**
 * How many levels lie one under another below each: those of one storey share no ground, so they can be drawn together. A drawing
 * holds only so many layers, and a place has up to 61 levels.
 */
export function srStoreysOf(grounds: readonly SrSquares[]): number[] {
    const storeys = grounds.map(() => 0);
    const done: number[] = [];
    for (const { i } of grounds.map((ground, i) => ({ i, y: lowestOf(ground) })).sort((a, b) => a.y - b.y)) {
        const own = [...(grounds[i]?.low.keys() ?? [])];
        storeys[i] = done.reduce((storey, k) => ((storeys[k] ?? 0) >= storey && own.some(square => grounds[k]?.low.has(square)) ? (storeys[k] ?? 0) + 1 : storey), 0);
        done.push(i);
    }
    return storeys;
}

/** When each cell that lies over another is drawn: not while he is in one of those under it. */
export function srDrawnWhen(placed: readonly SrPlaced[], grounds: readonly SrSquares[]): Record<string, Condition> {
    return Object.fromEntries(grounds.flatMap((upper, i): [string, Condition][] => {
        const under = placed.filter((_, k) => {
            const lower = grounds[k];
            return k !== i && lower !== undefined && isOver(upper, lower);
        });
        if (under.length === 0) return [];
        return [[srCell(i), { not: { any: under.map(({ level: { id } }): Condition => ({ counter: SR_LEVEL_COUNTER, gte: id, lte: id })) } }]];
    }));
}
