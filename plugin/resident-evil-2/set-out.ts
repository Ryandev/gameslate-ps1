import { extent, type MapLandmark } from '@mabelguide/sdk';
import type { Re2Page } from './pages.js';

/*
 * Where the pins of things are drawn. The game gives the spot to stand on, which on its small pages is often on a wall's line, or
 * on another thing's: each goes to the nearest dot of its room's floor that has floor round it and no other pin close by.
 */

/** What a pin has to have to be set out: its page, and whose it is, for two of different stories are never there together. */
export interface Re2SetPin {
    readonly page: Re2Page;
    readonly mark: MapLandmark;
    readonly stories: readonly string[];
}

interface Dot {
    readonly x: number;
    readonly y: number;
}
export interface Re2FloorDot extends Dot {
    /** For how many dots there is floor on every side, up to `CLEAREST`. */
    readonly clear: number;
}
/** The dots of a room's floor. */
export type Re2FloorOf = (page: Re2Page) => readonly Re2FloorDot[];

const CLEAREST = 2;
/** How many dots further a pin goes to be one dot clearer of a wall. */
const PER_CLEAR = 3;
/** How far apart two pins are told apart, and how far from its spot a thing may go for it. */
const APART = 7;
const FURTHEST = 24;

export function re2FloorDotsIn({ x, y, width, height }: Dot & { readonly width: number; readonly height: number }, isFloor: (x: number, y: number) => boolean): Re2FloorDot[] {
    const isClear = (dot: Dot, by: number): boolean => [-by, 0, by].every(dx => [-by, 0, by].every(dy => isFloor(dot.x + dx, dot.y + dy)));
    return Array.from({ length: width * height }, (_, i): Dot => ({ x: x + (i % width), y: y + Math.floor(i / width) }))
        .filter(dot => isFloor(dot.x, dot.y))
        .map(dot => ({ ...dot, clear: !isClear(dot, 1) ? 0 : isClear(dot, CLEAREST) ? CLEAREST : 1 }));
}

const away = (a: Dot, b: Dot): number => Math.hypot(a.x - b.x, a.y - b.y);
const costOf = (dot: Re2FloorDot, at: Dot): number => away(dot, at) + PER_CLEAR * (CLEAREST - dot.clear);
/** The floor from the best dot for a pin of something at `at` on: near it, and clear of the walls. */
const bestFirst = (floor: readonly Re2FloorDot[], at: Dot): Re2FloorDot[] =>
    floor.map(dot => ({ dot, cost: costOf(dot, at) })).sort((a, b) => a.cost - b.cost).map(({ dot }) => dot);
/** The best dot for a mark at `at`, or the spot itself where a room has no floor. */
export const re2BestOn = (floor: readonly Re2FloorDot[], at: Dot): Dot =>
    floor.reduce<{ readonly dot: Dot; readonly cost: number }>((best, dot) => {
        const cost = costOf(dot, at);
        return cost < best.cost ? { dot, cost } : best;
    }, { dot: at, cost: Infinity }).dot;

const isTogether = (a: Re2SetPin, b: Re2SetPin): boolean => a.page.floor === b.page.floor && a.stories.some(s => b.stories.includes(s));
const dotOf = ({ mark: { world } }: Re2SetPin): Dot => ({ x: world[0], y: world[2] });

/** `pins` with every thing on its room's floor and clear of the others that a story has on the page. Doors stay where they are. */
export function re2SetOut<Pin extends Re2SetPin>(pins: readonly Pin[], floorOf: Re2FloorOf): Pin[] {
    const isDoor = ({ mark }: Pin): boolean => mark.category === 'doors';
    const placed = pins.filter(isDoor);
    const things = pins.filter(pin => !isDoor(pin)).map(pin => {
        const at = dotOf(pin);
        const others = placed.filter(p => isTogether(p, pin)).map(dotOf);
        const room = (dot: Dot): number => extent([APART, ...others.map(o => away(o, dot))], 'how far the pins are').min;
        const [first = at, ...rest] = bestFirst(floorOf(pin.page), at);
        /* the first that is clear of the other pins, or in a full room the clearest */
        const best = rest.filter(dot => away(dot, first) <= FURTHEST).reduce<Dot>((chosen, dot) => (room(chosen) >= room(dot) ? chosen : dot), first);
        const moved: Pin = { ...pin, mark: { ...pin.mark, world: [best.x, 0, best.y] } };
        placed.push(moved);
        return moved;
    });
    return [...pins.filter(isDoor), ...things];
}
