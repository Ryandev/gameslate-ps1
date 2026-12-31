import { FF7_BANK_BYTES, FF7_BANKS } from './addresses.js';
import { ff7MarkKey } from './field-finds.js';
import { ff7PeopleOf, openFf7Script } from './field-script.js';

/*
 * Every order of a field that writes a bit of the save, whoever's script it is in, and what that script
 * gives: what a disc test holds the marks against. Read apart from `field-finds.ts`, which it checks
 * (Final Fantasy Inside wiki, "Script").
 */
export type Ff7Change = 'set' | 'cleared' | 'turned over' | 'written over';
export interface Ff7MarkOrder {
    readonly field: number;
    readonly script: string;
    readonly mark: string;
    readonly change: Ff7Change;
    /** The thing the same script gives nearest to this order, as `kind id`: one script can hold a chest's several contents, each with a mark. */
    readonly gives: string | null;
}

const [WRITE_BYTE, SET_BIT, CLEAR_BIT, TURN_BIT, AND_BYTE, OR_BYTE, TURN_BYTE] = [0x80, 0x82, 0x83, 0x84, 0x8f, 0x91, 0x93];
/** Each of these writes a word of two bytes: a plain one, and sums that work on it. */
const WORDS: ReadonlySet<number> = new Set([0x77, 0x79, 0x7b, 0x7d, 0x81, 0x86, 0x88, 0x8a, 0x8c, 0x8e, 0x90, 0x92, 0x94, 0x96, 0x98]);
const BYTES: ReadonlySet<number> = new Set([0x76, 0x78, 0x7a, 0x7c, WRITE_BYTE, 0x85, 0x87, 0x89, 0x8b, 0x8d, AND_BYTE, OR_BYTE, TURN_BYTE, 0x95, 0x97, 0x99]);
/** Orders of one number to step up, step down or draw by lot: which half of its byte names the bank isn't said. */
const ALONE: ReadonlySet<number> = new Set([0x7a, 0x7b, 0x7c, 0x7d, 0x95, 0x96, 0x97, 0x98, 0x99]);
const [GIVE_ITEM, GIVE_MATERIA] = [0x58, 0x5b];
const KEY_ITEMS = { from: 0x40, to: 0x48 } as const;
const BITS = [0, 1, 2, 3, 4, 5, 6, 7];

function writesAt(bytes: Uint8Array, at: number): { mark: string; change: Ff7Change }[] {
    const [order = 0, banks = 0, to = 0, value = 0] = bytes.subarray(at, at + 4);
    const bank = FF7_BANKS.get(banks >> 4) ?? (ALONE.has(order) ? FF7_BANKS.get(banks & 0xf) : undefined);
    if (bank === undefined) return [];
    const index = bank * FF7_BANK_BYTES + to;
    const all = (change: Ff7Change, bits: readonly number[] = BITS, i = index) => bits.map(bit => ({ mark: ff7MarkKey({ index: i, bit }), change }));
    const isPlain = (banks & 0xf) === 0;
    const named = BITS.filter(bit => (value & (1 << bit)) !== 0);
    if (order === SET_BIT) return all('set', isPlain ? [value] : BITS);
    if (order === CLEAR_BIT) return all('cleared', isPlain ? [value] : BITS);
    if (order === TURN_BIT) return all('turned over', isPlain ? [value] : BITS);
    if (order === OR_BYTE && isPlain) return all('set', named);
    if (order === TURN_BYTE && isPlain) return all('turned over', named);
    if (order === AND_BYTE && isPlain) return all('cleared', BITS.filter(bit => !named.includes(bit)));
    if (BYTES.has(order)) return all('written over');
    return WORDS.has(order) ? [...all('written over'), ...all('written over', BITS, index + 1)] : [];
}

export function ff7MarkOrders(field: number, script: Uint8Array): Ff7MarkOrder[] {
    return ff7PeopleOf(openFf7Script(script)).flatMap((scripts, person) => [...scripts].flatMap(([number, orders]) => {
        const given = orders.flatMap(at => givenAt(script, at).map(thing => ({ at, thing })));
        const nearest = (to: number): string | null => [...given].sort((a, b) => Math.abs(a.at - to) - Math.abs(b.at - to))[0]?.thing ?? null;
        return orders.flatMap(at => writesAt(script, at).map(write => ({ field, script: `${person}/${number}`, ...write, gives: nearest(at) })));
    }));
}

function givenAt(bytes: Uint8Array, at: number): string[] {
    const [order = 0, banks = 0, low = 0, high = 0] = bytes.subarray(at, at + 4);
    if (order === GIVE_ITEM && banks === 0) return [`items ${low + high * 256}`];
    if (order === GIVE_MATERIA && banks === 0) return [`materia ${high}`];
    const isKeyItem = order === SET_BIT && banks === 0x10 && low >= KEY_ITEMS.from && low < KEY_ITEMS.to;
    return isKeyItem ? [`key_items ${(low - KEY_ITEMS.from) * 8 + high}`] : [];
}

const [IF_BYTE, IF_BYTE_FAR] = [0x14, 0x15];
const [ANY_OF, IS_ON, IS_OFF] = [6, 9, 10];

/** Every bit of the save a field's scripts ask for by itself or in a mask, as `ff7MarkKey` writes it; a byte compared whole counts as all eight. */
export function ff7BitsAskedFor(script: Uint8Array): string[] {
    return ff7PeopleOf(openFf7Script(script)).flatMap(scripts => [...scripts.values()].flat()).flatMap(at => {
        const [order = 0, banks = 0, from = 0, value = 0, how = 0] = script.subarray(at, at + 5);
        const bank = FF7_BANKS.get(banks >> 4);
        if ((order !== IF_BYTE && order !== IF_BYTE_FAR) || bank === undefined) return [];
        const isPlain = (banks & 0xf) === 0;
        const one = isPlain && (how === IS_ON || how === IS_OFF);
        const asked = one ? [value] : BITS.filter(bit => !isPlain || how !== ANY_OF || (value & (1 << bit)) !== 0);
        return asked.map(bit => ff7MarkKey({ index: bank * FF7_BANK_BYTES + from, bit }));
    });
}
