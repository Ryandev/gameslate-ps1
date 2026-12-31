import { guard } from '@mabelguide/sdk';
import { readFf7Text } from './text.js';

/*
 * What a field's scripts say about the field: the name the game's menu shows while there (the
 * order MPNAM names one of the field's own texts), and the values they give the story word. The
 * layout is the Final Fantasy Inside wiki's ("Script"). How long each order is was measured twice:
 * from the arguments its wiki page lists, and from how far the game's own order moves on, by the
 * decomp. Where the two differ (39, 3A, 62, D4, D5 and FD) the game's is taken. The scripts are
 * read from end to end, so a length that is wrong anywhere stops the read.
 */
const HEADER = 32;
const NAME_BYTES = 8;
const SCRIPTS = 32;

/** Each order's bytes, itself included, 16 to a line; 0 is no order, or one whose length varies. */
const LENGTHS = [
    '133333322f660020',
    '2323678989000000',
    'b25339220122572a',
    '4442245866641111',
    '3562050574220505',
    'a642237755578a81',
    'a256619192791436',
    '4234484545333323',
    '4544445454545454',
    '545453333345677b',
    '22332b9966241633',
    '5543662454355402',
    'b8fc133222433322',
    'd22gaa4431f2411b',
    '443335557aa5588b',
    '25e2222421322631',
].join('');
const LENGTH_DIGITS = 17;

const SPECIAL = 0x0f;
const MODEL = 0x28;
const NAME_THE_FIELD = 0x43;
const SET_WORD = 0x81;
const SET_BIT = 0x82;
/** The first save bank, by bytes, and nothing for the bit's: a plain number. */
const MARK_BANKS = 0x10;
/** SPECIAL's own orders, by the byte after it, that aren't 2 long. */
const SPECIAL_LENGTHS: ReadonlyMap<number, number> = new Map([[0xf5, 3], [0xf6, 6], [0xf7, 4], [0xf8, 4], [0xfb, 3], [0xfc, 3], [0xfd, 4]]);
/** The story word's bank, as words, and nothing for the value's: a plain number. */
const STORY_BANKS = 0x20;

export interface Ff7FieldWords {
    /** The names it gives itself, in the order its scripts do; some fields give none. */
    readonly names: readonly string[];
    /** The values it sets the story word to. */
    readonly story: readonly number[];
    /** The bits it sets in the save's first bank of bytes, as `byte.bit`. */
    readonly bits: readonly string[];
}

/** A field's scripts as they lie in its file. */
export interface Ff7Script {
    readonly bytes: Uint8Array;
    readonly view: DataView;
    /** Where the texts start, which is where the scripts end. */
    readonly text: number;
}

export function openFf7Script(bytes: Uint8Array): Ff7Script {
    guard(bytes.length >= HEADER, `a field's scripts take ${bytes.length} bytes`);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { bytes, view, text: view.getUint16(4, true) };
}

/** What the field's own file calls a person, in small letters. */
export function ff7PersonName({ bytes }: Ff7Script, person: number): string {
    const name = [...bytes.subarray(HEADER + person * NAME_BYTES, HEADER + (person + 1) * NAME_BYTES)];
    return name.map(letter => String.fromCharCode(letter)).join('').replace(/\0.*$/, '').toLowerCase();
}

function lengthAt({ bytes }: Ff7Script, at: number): number {
    const order = bytes[at] ?? 0;
    const next = bytes[at + 1] ?? 0;
    if (order === MODEL) return next;
    if (order === SPECIAL) return SPECIAL_LENGTHS.get(next) ?? 2;
    return parseInt(LENGTHS[order] ?? '0', LENGTH_DIGITS);
}

/**
 * Each person's scripts, as the places their orders start; a script two of their numbers share comes once, by the
 * lower. The first script sets the person up, and the second is what they do when spoken to. Each script must
 * end where the next begins.
 */
export function ff7PeopleOf(script: Ff7Script): ReadonlyMap<number, readonly number[]>[] {
    const { bytes, view, text } = script;
    const [people, songs] = [view.getUint8(2), view.getUint16(6, true)];
    const table = HEADER + people * NAME_BYTES + songs * 4;
    const code = table + people * SCRIPTS * 2;
    guard(code <= text && text <= bytes.length, `a field's scripts lie from ${code} to ${text} of ${bytes.length}`);
    const startOf = (person: number, number: number): number => view.getUint16(table + 2 * (person * SCRIPTS + number), true);
    const numbers = Array.from({ length: SCRIPTS }, (_, i) => i);
    const everyone = Array.from({ length: people }, (_, person) => numbers.map(number => startOf(person, number)));
    const bounds = [...new Set(everyone.flat())].sort((a, b) => a - b);
    guard(bounds.length === 0 || (bounds[0] === code && (bounds.at(-1) ?? text) <= text), () => `a field's scripts start at ${bounds[0]}, not ${code}`);
    const orders = new Map(bounds.map((start, i) => [start, ordersIn(script, start, bounds[i + 1] ?? text)]));
    return everyone.map(starts => new Map(starts.flatMap((start, number) => (starts.indexOf(start) === number ? [[number, orders.get(start) ?? []] as const] : []))));
}

/** Where each order from `start` to `end` starts. */
function ordersIn(script: Ff7Script, start: number, end: number): number[] {
    const orders: number[] = [];
    let at = start;
    while (at < end) {
        const length = lengthAt(script, at);
        guard(length > 0, () => `a field's script at ${start} has no order ${script.bytes[at]?.toString(16)} (at ${at})`);
        orders.push(at);
        at += length;
    }
    guard(at === end, () => `a field's script at ${start} runs to ${at}, past ${end}`);
    return orders;
}

/** The bytes of a field's own text by its number: where each starts, counted from the start of the section. */
export function ff7TextAt({ bytes, view, text }: Ff7Script, id: number): Uint8Array | null {
    if (text + 4 > bytes.length) return null;
    /* the texts start where the table ends; the count beside it is one byte, and says 0 for 256 */
    const count = view.getUint16(text + 2, true) / 2 - 1;
    /* a leftover field names itself by a text it hasn't got */
    if (id >= count) return null;
    const at = text + view.getUint16(text + 2 + 2 * id, true);
    guard(at < bytes.length, () => `a field's text ${id} lies past its end`);
    return bytes.subarray(at);
}

export function readFf7FieldWords(bytes: Uint8Array): Ff7FieldWords {
    const script = openFf7Script(bytes);
    const { view } = script;
    const [names, story, bits] = [new Set<string>(), new Set<number>(), new Set<string>()];
    for (const at of ff7PeopleOf(script).flatMap(scripts => [...scripts.values()].flat())) {
        if (bytes[at] === NAME_THE_FIELD) {
            /* one written with someone's name in it can't be read here, for the player chose that */
            const text = ff7TextAt(script, bytes[at + 1] ?? 0);
            const name = text && readFf7Text(text);
            if (name !== null) names.add(name);
        }
        const isStory = bytes[at] === SET_WORD && bytes[at + 1] === STORY_BANKS && bytes[at + 2] === 0;
        if (isStory) story.add(view.getUint16(at + 3, true));
        if (bytes[at] === SET_BIT && bytes[at + 1] === MARK_BANKS) bits.add(`${bytes[at + 2]}.${bytes[at + 3]}`);
    }
    return { names: [...names], story: [...story], bits: [...bits] };
}
