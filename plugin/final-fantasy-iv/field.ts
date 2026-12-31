import { guard } from '@mabelguide/sdk';
import { FFIV_ROM } from './addresses.js';
import type { FfivCartridge } from './cartridge.js';

/* A place's map as the cartridge has it: 32 by 32 squares in two layers, what each is to walk on, and what happens where. */
export const FFIV_SIZE = 32;
export const FFIV_SQUARES = FFIV_SIZE * FFIV_SIZE;
export const FFIV_MAPS = 384;
/** The maps come in two halves of 256, and what one names of another is in its own half. */
export const FFIV_HALF = 0x100;

export interface FfivField {
    readonly map: number;
    /** Which of the game's sixteen sets of squares it is drawn with. */
    readonly set: number;
    readonly colours: number;
    /** What lies in front and what behind, by square. */
    readonly front: Uint8Array;
    readonly back: Uint8Array;
    /** The back is seen through: glass, water, mist. */
    readonly isBlended: boolean;
    /** The number of the name the game shows, or null where it shows none. */
    readonly name: number | null;
    /** The square there, and what it is to walk on. */
    readonly kindAt: (x: number, y: number) => number;
}
export interface FfivSpot {
    readonly x: number;
    readonly y: number;
}
export interface FfivChest extends FfivSpot {
    /** Its number among all chests, which is its mark's. */
    readonly mark: number;
    readonly holds: { readonly item: number } | { readonly gil: number };
    readonly isGuarded: boolean;
    /** Drawn as a chest; the others are pots, grass and the like. */
    readonly isChest: boolean;
}
export type FfivWay = FfivSpot & ({ readonly to: 'map'; readonly map: number; readonly arrives: FfivSpot } | { readonly to: 'world'; readonly world: number });
export interface FfivEventSpot extends FfivSpot {
    readonly event: number;
}

/** The bits of a square: what it is to walk on, and what it does. */
export const FFIV_KIND = { low: 0x1, high: 0x2, either: 0x4, save: 0x8, leaves: 0x1000, acts: 0x8000 } as const;
export const isFfivOpen = (kind: number): boolean => (kind & (FFIV_KIND.low | FFIV_KIND.high | FFIV_KIND.either)) !== 0;
const [CHEST, OPENED] = [0x78, 0x77];
export const FFIV_CHEST_SQUARES = { shut: CHEST, open: OPENED } as const;
const [REPEATS, SQUARE] = [0x80, 0x7f];

/** Runs of a square: one with its top bit set is followed by how many more there are. */
export function unpackFfiv(cartridge: FfivCartridge, at: number, count: number, square = SQUARE): Uint8Array {
    const out = new Uint8Array(count);
    for (let from = at, i = 0; i < count; ) {
        const byte = cartridge.byte(from++);
        const run = (byte & REPEATS) === 0 ? 1 : cartridge.byte(from++) + 1;
        out.fill(byte & square, i, i + run);
        i += run;
    }
    return out;
}

function layoutOf(cartridge: FfivCartridge, layout: number): Uint8Array {
    const base = layout < FFIV_HALF ? FFIV_ROM.layouts : FFIV_ROM.laterLayouts;
    return unpackFfiv(cartridge, base + cartridge.word(FFIV_ROM.layouts + 2 * layout), FFIV_SQUARES);
}

const PROPERTY = { front: 1, set: 2, colours: 5, back: 8, scene: 9, backHalf: 10, name: 11, firstChest: 12 } as const;
const recordOf = (cartridge: FfivCartridge, map: number): Uint8Array => cartridge.part(FFIV_ROM.maps + FFIV_ROM.mapBytes * map, FFIV_ROM.mapBytes);
const property = (record: Uint8Array, name: keyof typeof PROPERTY): number => record[PROPERTY[name]] ?? 0;

export function readFfivField(cartridge: FfivCartridge, map: number): FfivField {
    guard(map >= 0 && map < FFIV_MAPS, () => `the game has no map ${map}`);
    const record = recordOf(cartridge, map);
    const half = map & FFIV_HALF;
    const [set, name] = [property(record, 'set'), property(record, 'name')];
    const front = layoutOf(cartridge, property(record, 'front') | half);
    const kinds = FFIV_ROM.kinds + 0x100 * set;
    return {
        map, set, front,
        colours: property(record, 'colours'),
        back: layoutOf(cartridge, property(record, 'back') | half | ((property(record, 'backHalf') & 1) << 8)),
        isBlended: (property(record, 'scene') & 1) !== 0,
        name: (name & 0x80) !== 0 ? null : name,
        kindAt: (x, y) => cartridge.word(kinds + 2 * (front[y * FFIV_SIZE + x] ?? 0)),
    };
}

const TRIGGER_BYTES = 5;
const [IS_CHEST, IS_EVENT, FIRST_WORLD] = [0xfe, 0xff, 0xfb];
const [HAS_ITEM, IS_GUARDED, THOUSANDS] = [0x80, 0x40, 0x80];
const PLACE_BITS = 0x3f;
const holdsOf = (flags: number, value: number): FfivChest['holds'] =>
    (flags & HAS_ITEM) !== 0 ? { item: value } : { gil: (value & ~THOUSANDS) * ((value & THOUSANDS) !== 0 ? 1000 : 10) };

export interface FfivHappens {
    readonly chests: readonly FfivChest[];
    readonly ways: readonly FfivWay[];
    readonly events: readonly FfivEventSpot[];
}
/** What happens where on a map. A square that isn't marked as doing anything does nothing, whatever the list says of it. */
export function readFfivHappens(cartridge: FfivCartridge, field: FfivField): FfivHappens {
    const { map, front, kindAt } = field;
    const half = map & FFIV_HALF;
    const [from, to] = [FFIV_ROM.triggerData + cartridge.word(FFIV_ROM.triggers + 2 * map), FFIV_ROM.triggerData + cartridge.word(FFIV_ROM.triggers + 2 * map + 2)];
    const first = property(recordOf(cartridge, map), 'firstChest');
    const chests: FfivChest[] = [];
    const ways: FfivWay[] = [];
    const events: FfivEventSpot[] = [];
    let mark = half + first;
    for (let at = from; at < to; at += TRIGGER_BYTES) {
        const [x = 0, y = 0, what = 0, a = 0, b = 0] = cartridge.part(at, TRIGGER_BYTES);
        const isLive = (kindAt(x, y) & FFIV_KIND.acts) !== 0;
        if (what === IS_CHEST) {
            const chest = { x, y, mark: mark++, holds: holdsOf(a, b), isGuarded: (a & IS_GUARDED) !== 0, isChest: front[y * FFIV_SIZE + x] === CHEST };
            if (isLive) chests.push(chest);
        } else if (!isLive) continue;
        else if (what === IS_EVENT) events.push({ x, y, event: a });
        else if (what >= FIRST_WORLD) ways.push({ x, y, to: 'world', world: what - FIRST_WORLD });
        else ways.push({ x, y, to: 'map', map: what | half, arrives: { x: a & PLACE_BITS, y: b } });
    }
    return { chests, ways, events };
}
