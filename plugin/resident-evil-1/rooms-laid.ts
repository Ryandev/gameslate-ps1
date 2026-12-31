import type { Re2Plan } from '../resident-evil-2/room-plan.js';
import { RE2_FURNITURE, RE2_SQUARES } from '../resident-evil-2/room-plan.js';
import { re1PlaceKey, type Re1Box, type Re1Boxes } from './map-pictures.js';
import type { Re1Place } from './rooms-named.js';

/*
 * Where each room of a floor lies. The game has no list of it: a room knows only itself and where its doors let the player out. So two rooms
 * are put with the two sides of their door together, the game's own map says roughly where, and rooms that would lie over each other are
 * moved apart, for the real ones don't always fit.
 */

/** From one room to another: how much further the other's nought is, by one door. */
export interface Re1Link {
    readonly from: string;
    readonly to: string;
    readonly dx: number;
    readonly dy: number;
}
export interface Re1Unlaid {
    readonly key: string;
    readonly plan: Re2Plan;
}
type Spot = readonly [x: number, y: number];
export type Re1Laid = ReadonlyMap<string, Spot>;

/** A square of the game's picture is about this many dots. */
const DOTS_A_SQUARE = 1.62;
/** The pictures have rooms smaller or larger than they are, so they weigh little beside a door, and less the further off they are. */
const PICTURE_WEIGHS = 0.03;
const PICTURE_FAR = 8;
const APART_WEIGHS = 1;
/** Rooms further apart than this on the picture aren't beside each other, whatever door there is: it is a lift or a ladder. */
const MOST_GAP = 5;
const SETTLE = 400;
const ROUNDS = 60;
/** The last rounds only move apart, so that nothing is pulled back over another. */
const PULLED = 45;
const PULLS = 3;
/** To see what lies over what, a cell is this many dots. */
const CELL = 2;
const FURTHEST = 14;
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

const gapOf = (a: Re1Box, b: Re1Box): number => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom);
/** Whether a door joins two rooms on the floor. */
export function re1IsBeside(boxes: Re1Boxes, a: Re1Place, b: Re1Place): boolean {
    const [here, there] = [boxes.get(re1PlaceKey(a)), boxes.get(re1PlaceKey(b))];
    return !here || !there || gapOf(here, there) <= MOST_GAP;
}

/** The cells a room fills, by its own nought, with the edges of all of them. */
interface Block {
    readonly key: string;
    readonly left: number;
    readonly top: number;
    readonly across: number;
    readonly down: number;
    readonly filled: Uint8Array;
    readonly cells: readonly Spot[];
}
function blockOf({ key, plan }: Re1Unlaid): Block {
    const squares = CELL * RE2_SQUARES;
    const [across, down] = [Math.ceil(plan.across / squares), Math.ceil(plan.down / squares)];
    const filled = new Uint8Array(across * down);
    plan.squares.forEach((is, i) => {
        if (is >= RE2_FURNITURE) filled[Math.floor(Math.floor(i / plan.across) / squares) * across + Math.floor((i % plan.across) / squares)] = 1;
    });
    const cells: Spot[] = [];
    filled.forEach((is, i) => {
        if (is === 1) cells.push([i % across, Math.floor(i / across)]);
    });
    return { key, left: plan.x / CELL, top: plan.y / CELL, across, down, filled, cells };
}

/** Whether two rooms have a cell in common, the first of them moved by so many cells. */
function isOver(a: Block, b: Block, [dx, dy]: Spot): boolean {
    return a.cells.some(([x, y]) => {
        const [atX, atY] = [x + dx, y + dy];
        return atX >= 0 && atY >= 0 && atX < b.across && atY < b.down && b.filled[atY * b.across + atX] === 1;
    });
}

/** The shortest way to move the second room, straight along or down, so that it isn't over the first; none when it isn't, or none is short. */
function wayApart(a: Block, b: Block, [ax, ay]: Spot, [bx, by]: Spot): Spot | null {
    const [dx, dy] = [Math.round((ax - bx) / CELL + a.left - b.left), Math.round((ay - by) / CELL + a.top - b.top)];
    if (dx >= b.across || dy >= b.down || dx <= -a.across || dy <= -a.down || !isOver(a, b, [dx, dy])) return null;
    for (let by = 1; by <= FURTHEST; by++) for (const [x, y] of WAYS) if (!isOver(a, b, [dx - x * by, dy - y * by])) return [x * by * CELL, y * by * CELL];
    return null;
}

/** Each room where its doors and the picture have it on the whole. */
function pulled(at: Map<string, Spot>, links: readonly Re1Link[], pictures: Re1Laid, times: number): void {
    for (let i = 0; i < times; i++) {
        for (const [key, [hereX, hereY]] of at) {
            let [x, y, weight] = [0, 0, 0];
            const add = ([toX, toY]: Spot, weighs: number): void => {
                x += toX * weighs;
                y += toY * weighs;
                weight += weighs;
            };
            const picture = pictures.get(key);
            if (picture) add(picture, PICTURE_WEIGHS / Math.max(1, Math.hypot(picture[0] - hereX, picture[1] - hereY) / PICTURE_FAR));
            for (const { from, to, dx, dy } of links) {
                const other = at.get(from === key ? to : from);
                if (!other || (from !== key && to !== key)) continue;
                const way = to === key ? 1 : -1;
                add([other[0] + way * dx, other[1] + way * dy], APART_WEIGHS);
            }
            if (weight > 0) at.set(key, [x / weight, y / weight]);
        }
    }
}

/** Every pair that is over another moved half the way apart each. Says whether there was one. */
function movedApart(at: Map<string, Spot>, blocks: readonly Block[]): boolean {
    const moves: { readonly key: string; readonly by: Spot }[] = [];
    blocks.forEach((a, i) => {
        for (const b of blocks.slice(i + 1)) {
            const by = wayApart(a, b, at.get(a.key) ?? [0, 0], at.get(b.key) ?? [0, 0]);
            if (by) moves.push({ key: b.key, by: [by[0] / 2, by[1] / 2] }, { key: a.key, by: [-by[0] / 2, -by[1] / 2] });
        }
    });
    for (const { key, by } of moves) {
        const [x, y] = at.get(key) ?? [0, 0];
        at.set(key, [x + by[0], y + by[1]]);
    }
    return moves.length > 0;
}

const middleOf = ({ x, y, across, down }: Re2Plan): Spot => [x + across / RE2_SQUARES / 2, y + down / RE2_SQUARES / 2];

/** Where each room's own nought is on its floor, in dots, on the line of a square. */
export function re1LaidOut(rooms: readonly Re1Unlaid[], links: readonly Re1Link[], boxes: Re1Boxes): Re1Laid {
    const pictures = new Map(rooms.flatMap(({ key, plan }): [string, Spot][] => {
        const box = boxes.get(key);
        const [x, y] = middleOf(plan);
        return box ? [[key, [(DOTS_A_SQUARE * (box.left + box.right)) / 2 - x, (DOTS_A_SQUARE * (box.top + box.bottom)) / 2 - y]]] : [];
    }));
    const at = new Map(rooms.map(({ key }): [string, Spot] => [key, pictures.get(key) ?? [0, 0]]));
    const blocks = rooms.map(blockOf);
    pulled(at, links, pictures, SETTLE);
    for (let round = 0; round < ROUNDS; round++) {
        if (!movedApart(at, blocks)) break;
        if (round < PULLED) pulled(at, links, pictures, PULLS);
    }
    const onSquare = (dot: number): number => Math.round(dot * RE2_SQUARES) / RE2_SQUARES;
    return new Map([...at].map(([key, [x, y]]) => [key, [onSquare(x), onSquare(y)]]));
}
