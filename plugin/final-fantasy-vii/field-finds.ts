import { FF7_BANK_BYTES, FF7_BANKS } from './addresses.js';
import type { FieldPoint } from './field-file.js';
import { ff7PeopleOf, openFf7Script, type Ff7Script } from './field-script.js';

/*
 * What there is to pick up in a field and who sells there, read from the field's own scripts
 * (Final Fantasy Inside wiki, "Script").
 *
 * A thing is found when one of a person's scripts gives it, and "person" is the game's word for a chest too. Its
 * mark is the bit of the save that the same script sets and the same person looks at again, to know that it
 * has gone. No bit is a mark unless it is the only one of that kind, so what can't be told is left out or has none.
 * One field can't say what others do to its bit: `fields.disc.test.ts` holds each mark against every order that writes it.
 */
const TEST_BYTE = 0x14;
const TEST_BYTE_FAR = 0x15;
const TEST_AND = 6;
const TEST_ON = 9;
const TEST_OFF = 10;
const MENU = 0x49;
const MENU_SHOP = 8;
const GIVE_ITEM = 0x58;
const GIVE_MATERIA = 0x5b;
const SET_BIT = 0x82;
const OR_BYTE = 0x91;
const PLACE = 0xa5;
const PLACE_NO_TRIANGLE = 0xa7;
const LINE = 0xd0;
/** The script a person runs when spoken to. */
const SPOKEN_TO = 1;

const KEY_ITEMS = { first: 0x40, bytes: 8 } as const;

/** Bits several things of a town set beside their own ("something here was opened"), as `ff7Mark` counts them. */
const SHARED_MARKS: ReadonlySet<string> = new Set(['281.0']);
/**
 * Bits another field's script takes back: a coupon handed in, an errand whose bit is turned over, and the chests of the Shinra
 * building's gift room, which are emptied once and filled again. The thing would come back to the Map, so it isn't on it.
 */
const TAKEN_BACK: ReadonlySet<string> = new Set(['160.6', '162.3', '433.1', '433.2']);
/**
 * Bits that two places holding different things share, so that neither says which was taken: Kalm gives only the first, and
 * the way Barret can go in the last cave marks two things of elsewhere as gone that it doesn't give.
 */
const EITHER_OR: ReadonlySet<string> = new Set(['281.1', '49.6', '1170.4']);

const NO_MARKS: ReadonlySet<string> = new Set([...SHARED_MARKS, ...TAKEN_BACK]);

export type Ff7ThingKind = 'items' | 'materia' | 'key_items';

/** A bit of the save's five banks, laid end to end. */
export interface Ff7Mark {
    readonly index: number;
    readonly bit: number;
}

export interface Ff7Find {
    /** The game's number for who gives it, the lowest where several give one thing. */
    readonly person: number;
    readonly kind: Ff7ThingKind;
    /** What it is; null where the script chooses among several. */
    readonly thing: { readonly id: number; readonly count: number } | null;
    /** null where the game leaves no bit of its own for it. */
    readonly mark: Ff7Mark | null;
    readonly spot: FieldPoint;
}

export interface Ff7Shop {
    readonly person: number;
    readonly spot: FieldPoint;
}

export interface Ff7FieldFinds {
    readonly finds: readonly Ff7Find[];
    readonly shops: readonly Ff7Shop[];
}

export const ff7MarkKey = ({ index, bit }: Ff7Mark): string => `${index}.${bit}`;

interface Given {
    readonly kind: Ff7ThingKind;
    readonly id: number;
    readonly count: number;
}

const bitOf = (mask: number): number | null => (mask !== 0 && (mask & (mask - 1)) === 0 ? Math.log2(mask) : null);
const spotKey = (spot: FieldPoint): string => spot.join();

function middleOf(spots: readonly FieldPoint[]): FieldPoint | null {
    if (spots.length === 0) return null;
    const mean = (i: 0 | 1 | 2): number => spots.reduce((sum, spot) => sum + spot[i], 0) / spots.length;
    return [mean(0), mean(1), mean(2)];
}

/** What single orders say, each by the place it starts at. */
class Orders {
    constructor(private readonly script: Ff7Script) {}

    private readonly byte = (at: number): number => this.script.view.getUint8(at);

    /** The bit an order names by a bank, a byte and either a bit or a mask; null for one of no saved bank, or by a variable. */
    private markAt(at: number, bit: number | null): Ff7Mark | null {
        const banks = this.byte(at + 1);
        const bank = FF7_BANKS.get(banks >> 4);
        if (bank === undefined || (banks & 0xf) !== 0 || bit === null || bit > 7) return null;
        return { index: bank * FF7_BANK_BYTES + this.byte(at + 2), bit };
    }

    readonly setAt = (at: number): Ff7Mark | null => {
        if (this.byte(at) === SET_BIT) return this.markAt(at, this.byte(at + 3));
        return this.byte(at) === OR_BYTE ? this.markAt(at, bitOf(this.byte(at + 3))) : null;
    };

    readonly testedAt = (at: number): Ff7Mark | null => {
        if (this.byte(at) !== TEST_BYTE && this.byte(at) !== TEST_BYTE_FAR) return null;
        const [value, how] = [this.byte(at + 3), this.byte(at + 4)];
        if (how === TEST_AND) return this.markAt(at, bitOf(value));
        return how === TEST_ON || how === TEST_OFF ? this.markAt(at, value) : null;
    };

    readonly givenAt = (at: number): Given | null => {
        const order = this.byte(at);
        if (order === GIVE_ITEM && this.byte(at + 1) === 0) {
            return { kind: 'items', id: this.script.view.getUint16(at + 2, true), count: this.byte(at + 4) };
        }
        if (order === GIVE_MATERIA && this.byte(at + 1) === 0) return { kind: 'materia', id: this.byte(at + 3), count: 1 };
        const key = this.setAt(at);
        return key && isKeyItem(key) ? { kind: 'key_items', id: (key.index - KEY_ITEMS.first) * 8 + key.bit, count: 1 } : null;
    };

    private readonly pointAt = (at: number): FieldPoint => {
        const along = (i: number): number => this.script.view.getInt16(at + 2 * i, true);
        return [along(0), along(1), along(2)];
    };

    /** Where a person is put, by plain numbers. */
    readonly placedAt = (at: number): FieldPoint | null => {
        const isPlaced = this.byte(at) === PLACE || this.byte(at) === PLACE_NO_TRIANGLE;
        return isPlaced && this.byte(at + 1) === 0 && this.byte(at + 2) === 0 ? this.pointAt(at + 3) : null;
    };

    /** The middle of a line on the ground that the player steps on or over. */
    readonly lineAt = (at: number): FieldPoint | null => (this.byte(at) === LINE ? middleOf([this.pointAt(at + 1), this.pointAt(at + 7)]) : null);

    readonly shopAt = (at: number): number | null => (this.byte(at) === MENU && this.byte(at + 2) === MENU_SHOP ? this.byte(at + 3) : null);
}

const isKeyItem = ({ index }: Ff7Mark): boolean => index >= KEY_ITEMS.first && index < KEY_ITEMS.first + KEY_ITEMS.bytes;

function all<T>(orders: readonly number[], read: (at: number) => T | null): T[] {
    return orders.flatMap(at => {
        const value = read(at);
        /* in a list of its own: a point is a list too, and would come apart */
        return value === null ? [] : [value];
    });
}

/** One of each, by what `key` makes of it. */
function oneOfEach<T>(values: readonly T[], key: (value: T) => string): T[] {
    return [...new Map(values.map(value => [key(value), value])).values()];
}

/** A person's own spot: the first their scripts put them on, or the line they are. */
const spotOf = (read: Orders, orders: readonly number[]): FieldPoint | null => all(orders, read.placedAt)[0] ?? middleOf(all(orders, read.lineAt));

/** What one of a person's scripts gives, or null when it's nothing to look for. */
function findIn(read: Orders, person: number, scripts: ReadonlyMap<number, readonly number[]>, number: number): Ff7Find | null {
    const orders = scripts.get(number) ?? [];
    const everything = [...scripts.values()].flat();
    const given = oneOfEach(all(orders, read.givenAt), g => `${g.kind} ${g.id}`);
    const spot = spotOf(read, everything);
    const [first] = given;
    if (!first || !spot) return null;
    const lookedAt = new Set(all(everything, read.testedAt).map(ff7MarkKey));
    const marks = oneOfEach(all(orders, read.setAt), ff7MarkKey).filter(m => lookedAt.has(ff7MarkKey(m)) && !isKeyItem(m) && !NO_MARKS.has(ff7MarkKey(m)));
    const [mark] = marks;
    const find = { person, kind: given.length === 1 ? first.kind : 'items', thing: given.length === 1 ? first : null, spot } as const;
    if (mark && marks.length === 1) return { ...find, mark, ...(EITHER_OR.has(ff7MarkKey(mark)) ? { thing: null } : {}) };
    /* nothing is left to tell that it has gone: a thing lying in one place, not the story's own gifts */
    const spots = oneOfEach(all(everything, read.placedAt), spotKey);
    const isLying = marks.length === 0 && number === SPOKEN_TO && spots.length === 1 && given.length === 1 && first.kind !== 'key_items';
    const setsNothing = all(orders, read.setAt).length === 0;
    return isLying && setsNothing ? { ...find, mark: null } : null;
}

/** One for all that `key` finds alike, in the middle of them: a thing can have a line on each side of it. */
function merged<T extends { readonly spot: FieldPoint }>(values: readonly T[], key: (value: T) => string): T[] {
    return oneOfEach([...values].reverse(), key).reverse().map(value => ({ ...value, spot: middleOf(values.filter(v => key(v) === key(value)).map(v => v.spot)) ?? value.spot }));
}

export function readFf7FieldFinds(bytes: Uint8Array): Ff7FieldFinds {
    const script = openFf7Script(bytes);
    const read = new Orders(script);
    const people = ff7PeopleOf(script);
    const finds = people.flatMap((scripts, person) => [...scripts.keys()].flatMap(number => findIn(read, person, scripts, number) ?? []));
    const shops = people.flatMap((scripts, person) => {
        const orders = [...scripts.values()].flat();
        const sold = all(orders, read.shopAt);
        const spot = spotOf(read, orders);
        return sold.length > 0 && spot ? [{ person, spot, sold: sold.join() }] : [];
    });
    return {
        finds: merged(finds, f => (f.mark ? ff7MarkKey(f.mark) : `person ${f.person}`)),
        shops: merged(shops, s => s.sold).map(({ person, spot }) => ({ person, spot })),
    };
}

/** Each spot a field's people are put on, or the middle of the line they are, by the person: in the order their scripts have them, each once. */
export function ff7PersonSpots(bytes: Uint8Array): FieldPoint[][] {
    const script = openFf7Script(bytes);
    const read = new Orders(script);
    return ff7PeopleOf(script).map(scripts => {
        const orders = [...scripts.values()].flat();
        const placed = oneOfEach(all(orders, read.placedAt), spotKey);
        const line = middleOf(all(orders, read.lineAt));
        return placed.length === 0 && line ? [line] : placed;
    });
}

/** The middle of the lines on the ground that these orders draw. */
export const ff7LineOf = (script: Ff7Script, orders: readonly number[]): FieldPoint | null => middleOf(all(orders, new Orders(script).lineAt));
