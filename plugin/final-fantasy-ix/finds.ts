import type { Vec3 } from '../topdown.js';
import { FF9_ORDER, type Ff9Order, type Ff9Script } from './script.js';

/*
 * What a field's script says about getting about in it: the ways out, and the things lying there to be picked
 * up. Both are told by what the orders do, for the script gives neither a name.
 */
/** Where the save marks what has been opened: bits, counted from its first byte. */
const OPENED = [[896 * 8, 961 * 8], [966 * 8, 976 * 8]] as const;
/** Something given by one number is a thing by its number, a key item past the first of these, a card, then an amount of gil. */
const GIVEN = { keyItems: 256, cards: 512, gil: 1000 } as const;
const OPENS_THE_WAY = 1;
/** The part of a thing that runs once, as the field opens. */
const SETS_UP = 0;

/** Corners on the ground, x then z; the script gives no height. */
export type Ff9Stretch = ReadonlyArray<readonly [number, number]>;
export interface Ff9Exit {
    readonly entry: number;
    readonly stretch: Ff9Stretch;
    /** The field it leads to; null when it is the World Map. */
    readonly toField: number | null;
}
export type Ff9Gift = { readonly kind: 'item' | 'key' | 'card' | 'gil'; readonly amount: number };
export interface Ff9Find {
    readonly entry: number;
    /** x and z; the height where the script gives it. */
    readonly spot: { readonly x: number; readonly z: number; readonly height: number | null };
    readonly gift: Ff9Gift;
    /** The save's bit for it. */
    readonly mark: number;
}

const isOpened = (bit: number): boolean => OPENED.some(([from, to]) => bit >= from && bit < to);
const givenTo = (orders: readonly Ff9Order[], order: number): (readonly (number | null)[])[] => orders.filter(o => o.order === order).map(o => o.given);

function giftOf(number: number): Ff9Gift {
    if (number >= GIVEN.gil) return { kind: 'gil', amount: number - GIVEN.gil };
    if (number >= GIVEN.cards) return { kind: 'card', amount: number - GIVEN.cards };
    return number >= GIVEN.keyItems ? { kind: 'key', amount: number - GIVEN.keyItems } : { kind: 'item', amount: number };
}

function spotOf(orders: readonly Ff9Order[]): Ff9Find['spot'] | null {
    for (const [x, down, z] of givenTo(orders, FF9_ORDER.placeAt)) if (x != null && down != null && z != null) return { x, z, height: 0 - down };
    for (const [x, z] of givenTo(orders, FF9_ORDER.place)) if (x != null && z != null) return { x, z, height: null };
    return null;
}

/** A chest's orders are one pattern: give a thing or, by the same number, gil, and mark it in the save. */
function findOf(entry: number, orders: readonly Ff9Order[]): Ff9Find[] {
    const numbers = new Set(givenTo(orders, FF9_ORDER.giveItem).flatMap(([number]) => (number == null ? [] : [number])));
    const [number] = numbers;
    const marks = new Set(orders.flatMap(o => (o.marks !== undefined && isOpened(o.marks) ? [o.marks] : [])));
    const [mark] = marks;
    const spot = spotOf(orders);
    if (number === undefined || numbers.size > 1 || mark === undefined || marks.size > 1 || spot === null) return [];
    return [{ entry, spot, gift: giftOf(number), mark }];
}

/** Sums that say what lies at a spot: "x is", "z is", "what is given is", and "it was taken is bit". Two bytes of number follow each. */
const LIES = { x: [0xd8, 0xdc, 0x7d], z: [0xd8, 0xde, 0x7d], gift: [0xd8, 0xe0, 0x7d], mark: [0xd4, 0xe2, 0xe4] } as const;
/** "x is" and the rest end the same way: the number, then "set it to that", then the end. */
const SUM_BYTES = 7;

/** A thing with no body of its own, found where one stands: its spot, number and bit are told to the part all such things share. */
function lyingOf(entry: number, orders: readonly Ff9Order[]): Ff9Find[] {
    const told = (says: readonly number[]): number | undefined => {
        const sum = orders.find(o => o.sum?.length === SUM_BYTES && says.every((b, i) => o.sum?.[i] === b))?.sum;
        return sum && (sum[says.length] ?? 0) | ((sum[says.length + 1] ?? 0) << 8);
    };
    const signed = (word: number): number => (word << 16) >> 16;
    const [x, z, number, mark] = [told(LIES.x), told(LIES.z), told(LIES.gift), told(LIES.mark)];
    if (x === undefined || z === undefined || number === undefined || mark === undefined || !isOpened(mark)) return [];
    return [{ entry, spot: { x: signed(x), z: signed(z), height: null }, gift: giftOf(number), mark }];
}

export function ff9Finds({ things }: Ff9Script): Ff9Find[] {
    return things.flatMap(({ entry, parts }) => {
        const chest = findOf(entry, parts.flatMap(p => p.orders));
        return chest.length > 0 ? chest : parts.flatMap(p => lyingOf(entry, p.orders));
    });
}

export function ff9Exits({ things }: Ff9Script): Ff9Exit[] {
    const exits = things.filter(t => t.kind === OPENS_THE_WAY).flatMap(({ entry, parts }): Ff9Exit[] => {
        const orders = parts.flatMap(p => p.orders);
        const [region] = givenTo(orders, FF9_ORDER.region);
        const [field] = givenTo(orders, FF9_ORDER.goToField).flatMap(([to]) => (to == null ? [] : [to]));
        const isToWorld = orders.some(o => o.order === FF9_ORDER.goToWorld);
        if (region === undefined || (field === undefined && !isToWorld)) return [];
        const stretch = Array.from({ length: region.length / 2 }, (_, i) => [region[2 * i] ?? 0, region[2 * i + 1] ?? 0] as const);
        return [{ entry, stretch, toField: field ?? null }];
    });
    /* one way out may be there twice, for two times of the story */
    const sameAs = (a: Ff9Exit, b: Ff9Exit): boolean => a.toField === b.toField && JSON.stringify(a.stretch) === JSON.stringify(b.stretch);
    return exits.filter((exit, i) => exits.findIndex(e => sameAs(e, exit)) === i);
}

/** The sheets of the picture that a field shows or puts away as its things are set up: a place's written name goes, most often. */
export function ff9SheetsAtStart({ things }: Ff9Script): ReadonlyMap<number, boolean> {
    const opening = things.flatMap(t => t.parts.filter(p => p.tag === SETS_UP).flatMap(p => p.orders));
    return new Map(givenTo(opening, FF9_ORDER.sheet).flatMap(([sheet, on]) => (sheet == null || on == null ? [] : [[sheet, on !== 0] as const])));
}

/** The middle of a stretch of ground. */
export const middleOf = (stretch: Ff9Stretch): { x: number; z: number } => ({ x: stretch.reduce((sum, [x]) => sum + x, 0) / stretch.length, z: stretch.reduce((sum, [, z]) => sum + z, 0) / stretch.length });

/** The ground at (x, z), or the nearest there is; the highest where floors lie over one another. */
export function onGround(ground: ReadonlyArray<readonly [Vec3, Vec3, Vec3]>, { x, z }: { readonly x: number; readonly z: number }): Vec3 | null {
    let found: Vec3 | null = null;
    let nearest: { away: number; at: Vec3 } | null = null;
    for (const [a, b, c] of ground) {
        const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
        const second = area === 0 ? -1 : ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / area;
        const third = area === 0 ? -1 : ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / area;
        if (second >= 0 && third >= 0 && second + third <= 1) {
            const height = a[1] + second * (b[1] - a[1]) + third * (c[1] - a[1]);
            if (found === null || height > found[1]) found = [x, height, z];
            continue;
        }
        const middle: Vec3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
        const away = (middle[0] - x) ** 2 + (middle[2] - z) ** 2;
        if (nearest === null || away < nearest.away) nearest = { away, at: middle };
    }
    return found ?? nearest?.at ?? null;
}
