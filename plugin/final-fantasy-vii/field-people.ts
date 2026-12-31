import type { FieldPoint } from './field-file.js';
import { ff7LineOf } from './field-finds.js';
import { ff7PeopleOf, ff7PersonName, ff7TextAt, openFf7Script, type Ff7Script } from './field-script.js';
import { FF7_BANK_BYTES, FF7_BANKS } from './addresses.js';
import { readFf7Text } from './text.js';

/*
 * Who there is to talk to in a field by a name of their own, and when they are there (FF7-39).
 *
 * The name is the first line of what they say when spoken to, as the game's own window has it. Where they stand comes from
 * the script that sets them up as the player walks in, which looks at the story and at the save's bits. It is followed
 * down each of its ways. A way that turns on anything else (who is in the party, a passing value) is left out unless every
 * turn of it comes to the same, so a person is never on the Map where they may not be.
 */
const OP = {
    ret: 0x00,
    ask: 0x48,
    say: 0x40,
    jump: 0x10,
    jumpFar: 0x11,
    ifByte: 0x14,
    ifByteFar: 0x15,
    ifWord: 0x16,
    ifWordFar: 0x17,
    ifWide: 0x18,
    ifWideFar: 0x19,
    ifInParty: 0xcb,
    ifMember: 0xcc,
    talkOff: 0x7e,
    solidOff: 0xc7,
    model: 0xa1,
    menu: 0x49,
    pay: 0x3a,
    heal: 0x3e,
    visible: 0xa4,
    place: 0xa5,
    placeNoTriangle: 0xa7,
} as const;
/** Orders that wait, speak, ask another or walk: what follows them is a scene, not where someone stands as the player walks in. */
const SCENE: ReadonlySet<number> = new Set([0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x12, 0x13, 0x24, OP.say, OP.ask, 0xa8, 0xa9, 0xad, 0xc0, 0xc1, 0xc2]);
/** Orders that ask the pad or anything else no save has. */
const OTHER_IFS: ReadonlyMap<number, number> = new Map([[0x30, 3], [0x31, 3], [0x32, 3], [OP.ifInParty, 2], [OP.ifMember, 2]]);

const NEW_LINE = 0xe7;
const OPENING_QUOTE = 0xb2;
const TEXT_END = 0xff;
const SPOKEN_TO = 1;
const STORY_BANK = 2;
/** More ways than this through one person's setup, and they are left out. */
const MOST_WAYS = 400;

/** What a way through the setup asks of the save: the story between two values and not at others, and bits and bytes. */
export interface Ff7When {
    readonly from: number;
    readonly to: number;
    readonly not: readonly number[];
    /** `index.bit` to whether it is set. */
    readonly bits: ReadonlyMap<string, boolean>;
}

export interface Ff7Standing {
    readonly person: number;
    /** Where they stand, and each way of the save that puts them there. */
    readonly stands: readonly { readonly spot: FieldPoint; readonly when: readonly Ff7When[] }[];
    /** Some of what puts them here can't be told from the save. */
    readonly partly: boolean;
}

export interface Ff7FieldPeople {
    readonly named: readonly (Ff7Standing & { readonly name: string })[];
    /** Save points, and people who save the game for you. */
    readonly saves: readonly Ff7Standing[];
    /** Who gives everyone their HP and MP back, for money or for nothing. */
    readonly rests: readonly Ff7Standing[];
}

const STORY_END = 0xffff;
const ALWAYS: Ff7When = { from: 0, to: STORY_END, not: [], bits: new Map() };

interface Stand {
    readonly spot: FieldPoint | null;
    readonly talks: boolean;
    readonly shown: boolean;
}
interface Way {
    readonly when: Ff7When;
    readonly stand: Stand;
}

type Asked = readonly [yes: Ff7When | null, no: Ff7When | null];

function storyAsked(when: Ff7When, how: number, value: number): Asked | null {
    const within = (from: number, to: number): Ff7When | null => {
        const [a, b] = [Math.max(from, when.from), Math.min(to, when.to)];
        return a > b || (a === b && when.not.includes(a)) ? null : { ...when, from: a, to: b, not: when.not.filter(n => n >= a && n <= b) };
    };
    const but = (): Ff7When | null => {
        if (value < when.from || value > when.to) return when;
        if (value === when.from) return within(value + 1, when.to);
        return value === when.to ? within(when.from, value - 1) : { ...when, not: [...when.not, value] };
    };
    const at = when.not.includes(value) ? null : within(value, value);
    const [below, upTo, above, fromIt] = [within(0, value - 1), within(0, value), within(value + 1, STORY_END), within(value, STORY_END)];
    const answers: readonly Asked[] = [[at, but()], [but(), at], [above, upTo], [below, fromIt], [fromIt, below], [upTo, above]];
    return answers[how] ?? null;
}

function bitAsked(when: Ff7When, key: string, yesIsSet: boolean): Asked {
    const known = when.bits.get(key);
    const as = (isSet: boolean): Ff7When | null => (known === undefined || known === isSet ? { ...when, bits: new Map([...when.bits, [key, isSet]]) } : null);
    return [as(yesIsSet), as(!yesIsSet)];
}

const TEST_AND = 6;
const TEST_ON = 9;
const TEST_OFF = 10;

/** What an order asks, for a way so far: null for anything the save can't answer. */
function askedAt({ view }: Ff7Script, at: number, when: Ff7When): Asked | null {
    const order = view.getUint8(at);
    const banks = view.getUint8(at + 1);
    if ((banks & 0xf) !== 0) return null;
    const isByte = order === OP.ifByte || order === OP.ifByteFar;
    const [of, value, how] = isByte ? [view.getUint8(at + 2), view.getUint8(at + 3), view.getUint8(at + 4)] : [view.getUint16(at + 2, true), view.getUint16(at + 4, true), view.getUint8(at + 6)];
    if (!isByte) return banks >> 4 === STORY_BANK && of === 0 ? storyAsked(when, how, value) : null;
    const bank = FF7_BANKS.get(banks >> 4);
    if (bank === undefined) return null;
    const bit = how === TEST_AND ? (value !== 0 && (value & (value - 1)) === 0 ? Math.log2(value) : null) : value;
    if (bit === null || bit > 7 || (how !== TEST_AND && how !== TEST_ON && how !== TEST_OFF)) return null;
    return bitAsked(when, `${bank * FF7_BANK_BYTES + of}.${bit}`, how !== TEST_OFF);
}

/** Where an order's jump goes, or an `if` when its answer is no. */
function jumpAt({ view }: Ff7Script, at: number): { readonly to: number; readonly isIf: boolean } | null {
    const order = view.getUint8(at);
    if (order === OP.jump) return { to: at + 1 + view.getUint8(at + 1), isIf: false };
    if (order === OP.jumpFar) return { to: at + 1 + view.getUint16(at + 1, true), isIf: false };
    const byByte = order === OP.ifByte || order === OP.ifByteFar;
    if (byByte || (order >= OP.ifWord && order <= OP.ifWideFar)) {
        const arg = at + (byByte ? 5 : 7);
        const isFar = order === OP.ifByteFar || order === OP.ifWordFar || order === OP.ifWideFar;
        return { to: arg + (isFar ? view.getUint16(arg, true) : view.getUint8(arg)), isIf: true };
    }
    const other = OTHER_IFS.get(order);
    return other === undefined ? null : { to: at + other + view.getUint8(at + other), isIf: true };
}

/** Follows the setup from its `i`th order. null is a way that can't be told. */
class Setup {
    private ways = 0;
    constructor(private readonly script: Ff7Script, private readonly orders: readonly number[]) {}

    private after(stand: Stand, at: number): Stand {
        const { view } = this.script;
        switch (view.getUint8(at)) {
            case OP.talkOff: return { ...stand, talks: view.getUint8(at + 1) === 0 };
            case OP.visible: return { ...stand, shown: view.getUint8(at + 1) !== 0 };
            case OP.place:
            case OP.placeNoTriangle: {
                const isPlain = view.getUint8(at + 1) === 0 && view.getUint8(at + 2) === 0;
                return { ...stand, spot: isPlain ? [view.getInt16(at + 3, true), view.getInt16(at + 5, true), view.getInt16(at + 7, true)] : null };
            }
            default: return stand;
        }
    }

    follow(i: number, way: Way, returned = false): (Way | null)[] {
        const at = this.orders[i];
        if (++this.ways > MOST_WAYS * this.orders.length) return [null];
        if (at === undefined) return [way];
        const order = this.script.view.getUint8(at);
        if (SCENE.has(order) || (order === OP.ret && returned)) return [way];
        const jump = jumpAt(this.script, at);
        if (!jump) return this.follow(i + 1, { ...way, stand: this.after(way.stand, at) }, returned || order === OP.ret);
        const to = this.orders.indexOf(jump.to);
        if (to <= i) return [way];
        if (!jump.isIf) return this.follow(to, way, returned);
        const asked = order < OP.ifByte || order > OP.ifWideFar ? null : askedAt(this.script, at, way.when);
        if (asked) return [...(asked[0] ? this.follow(i + 1, { ...way, when: asked[0] }, returned) : []), ...(asked[1] ? this.follow(to, { ...way, when: asked[1] }, returned) : [])];
        const [yes, no] = [this.follow(i + 1, way, returned), this.follow(to, way, returned)];
        return JSON.stringify(yes.map(plain)) === JSON.stringify(no.map(plain)) ? yes : [null];
    }
}

const plain = (way: Way | null): unknown => way && [way.when.from, way.when.to, way.when.not, [...way.when.bits], isThere(way.stand) ? way.stand.spot : 'away'];
const isThere = ({ spot, talks, shown }: Stand): boolean => spot !== null && talks && shown;

/** The first line of a text, where the words after it are spoken: the speaker's name. A name the player chose is no plain text. */
function speakerOf(text: Uint8Array): string | null {
    const [line, end] = [text.indexOf(NEW_LINE), text.indexOf(TEXT_END)];
    return line > 0 && line < end && text[line + 1] === OPENING_QUOTE && text[0] !== OPENING_QUOTE ? readFf7Text(text.subarray(0, line)) : null;
}

function speakerIn(script: Ff7Script, orders: readonly number[]): { readonly name: string; readonly times: number } | null {
    const said = new Map<string, number>();
    for (const at of orders) {
        const order = script.bytes[at];
        if (order !== OP.say && order !== OP.ask) continue;
        const text = ff7TextAt(script, script.bytes[at + (order === OP.say ? 2 : 3)] ?? 0);
        const name = text && speakerOf(text);
        if (name) said.set(name, (said.get(name) ?? 0) + 1);
    }
    const [top] = [...said].sort((a, b) => b[1] - a[1]);
    return top ? { name: top[0], times: top[1] } : null;
}

/** The same but for one part: a bit set in one and not in the other, or the story going on from where the other ends. */
function joined(a: Ff7When, b: Ff7When): Ff7When | null {
    const [bits, story] = [(when: Ff7When) => JSON.stringify([...when.bits].sort()), ({ from, to, not }: Ff7When) => `${from} ${to} ${not.join()}`];
    if (bits(a) === bits(b) && a.to + 1 === b.from) return { ...a, to: b.to, not: [...a.not, ...b.not] };
    if (story(a) !== story(b) || a.bits.size !== b.bits.size) return null;
    const apart = [...a.bits].filter(([key, isSet]) => b.bits.get(key) !== isSet);
    const [one] = apart;
    return one && apart.length === 1 && b.bits.has(one[0]) ? { ...a, bits: new Map([...a.bits].filter(([key]) => key !== one[0])) } : null;
}

function fewest(ways: readonly Ff7When[]): Ff7When[] {
    for (const [i, a] of ways.entries()) {
        for (const [j, b] of ways.entries()) {
            const one = i === j ? null : joined(a, b);
            if (one) return fewest([one, ...ways.filter((_, k) => k !== i && k !== j)]);
        }
    }
    return [...ways];
}

function standsOf(script: Ff7Script, setup: readonly number[]): Omit<Ff7Standing, 'person'> {
    const ways = new Setup(script, setup).follow(0, { when: ALWAYS, stand: { spot: null, talks: true, shown: true } });
    const stands = new Map<string, { spot: FieldPoint; when: Ff7When[] }>();
    for (const way of ways) {
        if (!way || !isThere(way.stand) || !way.stand.spot) continue;
        const key = way.stand.spot.join();
        const stand = stands.get(key) ?? { spot: way.stand.spot, when: [] };
        stand.when.push(way.when);
        stands.set(key, stand);
    }
    return { stands: [...stands.values()].map(({ spot, when }) => ({ spot, when: fewest(when) })), partly: ways.includes(null) };
}

/** The game's own names for a save point's shining mark, and for the line around it. */
const SAVE_POINT: ReadonlySet<string> = new Set(['save', 'savemk']);
const SAVE_LINE = 'savel0';
/** The menu that saves, which a few people open. */
const MENU_SAVE = 14;

export function readFf7People(bytes: Uint8Array): Ff7FieldPeople {
    const script = openFf7Script(bytes);
    const everyone = ff7PeopleOf(script).map((scripts, person) => {
        const setup = scripts.get(0) ?? [];
        const orders = [...scripts.values()].flat();
        const has = (order: number, among: readonly number[] = orders): boolean => among.some(at => bytes[at] === order);
        const spoken = scripts.get(SPOKEN_TO) ?? [];
        return { person, name: ff7PersonName(script, person), setup, isSeen: has(OP.model, setup), spoken, saves: orders.some(at => bytes[at] === OP.menu && bytes[at + 2] === MENU_SAVE), heals: has(OP.heal, has(OP.pay) ? orders : spoken), line: ff7LineOf(script, orders) };
    });
    const seen = everyone.filter(p => p.isSeen);
    const standing = <T extends { readonly person: number; readonly setup: readonly number[] }>({ person, setup }: T): Ff7Standing => ({ person, ...standsOf(script, setup) });
    const named = seen.flatMap(p => {
        const speaker = speakerIn(script, p.spoken);
        return speaker ? [{ ...p, ...speaker }] : [];
    });
    /* someone beside them may say their name's lines too: they are who says the most */
    const people = named.filter(({ name, times, person }) => !named.some(o => o.name === name && (o.times > times || (o.times === times && o.person < person))));
    const marks = seen.filter(p => SAVE_POINT.has(p.name));
    const lines = marks.length > 0 ? [] : everyone.filter(p => p.name === SAVE_LINE);
    return {
        named: people.map(p => ({ ...standing(p), name: p.name })),
        saves: [...marks, ...seen.filter(p => p.saves)].map(standing).concat(lines.flatMap(({ person, line }) => (line ? [{ person, stands: [{ spot: line, when: [ALWAYS] }], partly: false }] : []))),
        rests: seen.filter(p => p.heals).map(standing),
    };
}
