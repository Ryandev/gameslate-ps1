/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import type { Spot, SuikodenGround } from '../suikoden/ground.js';
import type { Suikoden2Ground } from './area.js';
import { blockedCells, canStandOn, floorFrom } from './ground.js';
import { COMMAND2, CONDITION2, type Suikoden2Event, type Suikoden2Figure } from './script.js';
import { doorwaysOf } from './ways.js';

/*
 * What a house is, by who trades in it: the command that opens a shop says which kind. Many houses stand on one ground,
 * each with a floor of its own, so a door's house is the one whose floor its hero is put down on.
 */
const [GOODS, ARMOR, FIGURES_FROM] = [7, 1, 8];
/** Each kind of shop by its number in the command; goods and armor share one, and tell them apart further on. */
const TRADES: Readonly<Record<number, string>> = { 9: 'smithy', 11: 'appraiser', 13: 'rune shop', 15: 'inn', 31: 'trading post' };
/** Of two in one house, the one it is known by. */
const KNOWN_BY = ['inn', 'item shop', 'armor shop', 'smithy', 'rune shop', 'appraiser', 'trading post'];
/** How far behind a counter a keeper can stand. */
const COUNTER = 5;
/** Fewer cells than these are a gap between walls. */
const LEAST = 60;
export const SUIKODEN2_HOUSE = 'house';

export interface Suikoden2Shop {
    readonly trade: string;
    readonly at: Spot;
}

export function shopsOf(events: readonly Suikoden2Event[], figures: readonly Suikoden2Figure[]): Suikoden2Shop[] {
    return events.flatMap(event => event.commands.flatMap(({ kind, args }): Suikoden2Shop[] => {
        if (kind !== COMMAND2.shop) return [];
        const trade = args[0] === GOODS ? (args[7] === ARMOR ? 'armor shop' : 'item shop') : TRADES[args[0] ?? 0];
        return trade === undefined ? [] : keeperOf(event, args[1] ?? 0, events, figures).map(at => ({ trade, at }));
    }));
}

/** Where who keeps a shop stands, or what is spoken to for it does: where the screen has them, or else where a script puts them. */
function keeperOf({ begins }: Suikoden2Event, keeper: number, events: readonly Suikoden2Event[], figures: readonly Suikoden2Figure[]): Spot[] {
    const asked = begins.find(c => c.kind === CONDITION2.talk)?.args[0];
    const who = [keeper, ...(asked === undefined ? [] : [asked])];
    const standing = who.flatMap(i => figures[i - FIGURES_FROM] ?? []).filter(({ x, y }) => x > 0 && y > 0);
    if (standing.length > 0) return standing;
    return events.flatMap(e => e.commands).flatMap(({ kind, args: [i = 0, x = 0, y = 0] }) => (kind === COMMAND2.put && who.includes(i) ? [{ x, y }] : []));
}

const count = ({ floor }: SuikodenGround): number => floor.reduce((sum, cell) => sum + cell, 0);
/** A house is a small part of a ground of many, and the dark round them all can be walked on too: a door's own spot is often in it. */
const [LARGEST, FAR_IN] = [1 / 6, 10];
/** The floor of the house a door puts the hero down in; null when there is none by the door. */
export function floorOfHouse(ground: Suikoden2Ground, events: readonly Suikoden2Event[], { x, y }: Spot): SuikodenGround | null {
    const blocked = blockedCells(ground);
    const [width, height] = [ground.width * 2, ground.height * 2];
    for (const door of doorwaysOf(events, { width, height })) if (door.x > 0 && door.x < width && door.y > 0 && door.y <= height) blocked[(door.y - 1) * width + door.x] = 1;
    for (let far = 0; far <= FAR_IN; far++) for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const at = { x: Math.floor(x) + far * dx, y: Math.floor(y) + far * dy };
        if (!canStandOn(blocked, width, height, at)) continue;
        const floor = floorFrom(blocked, width, height, [at]);
        const cells = count(floor);
        if (cells >= LEAST && cells < width * height * LARGEST) return floor;
    }
    return null;
}

/** What the house is whose floor this is. */
export function houseOn({ width, height, floor }: SuikodenGround, shops: readonly Suikoden2Shop[]): string {
    const isIn = ({ at }: Suikoden2Shop): boolean => {
        for (let y = Math.max(0, Math.floor(at.y) - COUNTER); y <= Math.min(height - 1, at.y + COUNTER); y++) {
            for (let x = Math.max(0, Math.floor(at.x) - COUNTER); x <= Math.min(width - 1, at.x + COUNTER); x++) if (floor[y * width + x] === 1) return true;
        }
        return false;
    };
    const trades = new Set(shops.filter(isIn).map(shop => shop.trade));
    return KNOWN_BY.find(trade => trades.has(trade)) ?? SUIKODEN2_HOUSE;
}
