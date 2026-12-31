/*! Derived from TheMobyCollective/spyro-2 (CC0-1.0) */
import { spyroView } from '../spyro/level-file.js';
import type { SpyroThing } from '../spyro/things.js';

/*
 * Who talks, and what he gives for it. A level's file has for each of them his name, then what he says in pages; a page begins
 * with a few orders to the game, and it is those that hand over an orb or the talisman, or ask to be paid. Read as the game reads
 * them (its routine at 8003a0d8); what he says is passed over.
 */
const TOLD = { lastPage: 3, name: 3, pages: 4 } as const;
/** Orders 1 to 9 give something: 1 the talisman, and each after it one of the level's orbs. */
const [TALISMAN, FIRST_ORB, LAST_ORB] = [1, 2, 9];
/** The game's number for an orb. */
export const SPYRO2_ORB = 113;
const PAYS = 0x25;
/** How long an order is with what it says, where that isn't two bytes. */
const LENGTHS: ReadonlyMap<number, number> = new Map([[0x23, 3], [PAYS, 5], [0x26, 1], [0x2a, 1], [0x2b, 1]]);
/** An order to pay that names no price. */
const NO_TOLL = 0xff;
const WORD = 4;
const NAME = /^[A-Z][ -~]{2,40}$/;

export interface Spyro2Talker {
    readonly name: string;
    readonly hasTalisman: boolean;
    /** The orbs he gives, each by its bit. */
    readonly orbs: readonly number[];
    /** What he is paid for, each by its place in the game's list. */
    readonly tolls: readonly number[];
}

/** The orders of a page, or undefined when it is none. */
function ordersAt(file: Uint8Array, at: number): Uint8Array[] | undefined {
    const end = at + (file[at] ?? 0);
    if (at <= 0 || end > file.length) return undefined;
    const orders: Uint8Array[] = [];
    let next = at + 1;
    while (next < end) {
        const length = LENGTHS.get(file[next] ?? 0) ?? 2;
        orders.push(file.subarray(next, next + length));
        next += length;
    }
    return next === end ? orders : undefined;
}

/** Undefined for a thing that says nothing. */
export function spyro2Talk(file: Uint8Array, thing: Pick<SpyroThing, 'told'>): Spyro2Talker | undefined {
    const view = spyroView(file);
    const word = (index: number): number => {
        const at = thing.told + WORD * index;
        return at + WORD <= file.length ? view.getUint32(at, true) : 0;
    };
    const [named, first] = [word(TOLD.name), word(TOLD.pages)];
    if (thing.told === 0 || named === 0 || named >= file.length) return undefined;
    const end = file.indexOf(0, named);
    const letters = Array.from(file.subarray(named, end), letter => String.fromCharCode(letter)).join('');
    /* his first page follows his name, from the next whole word on */
    if (!NAME.test(letters) || Math.ceil((end + 1) / WORD) * WORD !== first) return undefined;
    const pages = Array.from({ length: (file[thing.told + TOLD.lastPage] ?? 0) + 1 }, (_, page) => ordersAt(file, word(TOLD.pages + page)));
    const orders: Uint8Array[] = [];
    for (const page of pages) {
        if (!page) return undefined;
        for (const order of page) orders.push(order);
    }
    const sorted = (numbers: readonly number[]): number[] => [...new Set(numbers)].sort((a, b) => a - b);
    return {
        name: letters,
        hasTalisman: orders.some(([order]) => order === TALISMAN),
        orbs: sorted(orders.flatMap(([order = 0, gives]) => (order >= FIRST_ORB && order <= LAST_ORB && gives === SPYRO2_ORB ? [order - FIRST_ORB] : []))),
        tolls: sorted(orders.flatMap(([order, , , toll = NO_TOLL]) => (order === PAYS && toll !== NO_TOLL ? [toll - 1] : []))),
    };
}
