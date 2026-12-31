import { FFIV_ROM } from './addresses.js';
import type { FfivCartridge } from './cartridge.js';
import { FFIV_HALF } from './field.js';

/* The disc's own scripts, for the tests that hold the guide to them. */
const OP = { fight: 0xec, set: 0xf2, clear: 0xf3, give: 0xe0, take: 0xe1, teach: 0xe2, ask: 0xf7, branch: 0xeb, end: 0xff } as const;
export interface FfivScript {
    readonly sets: readonly number[];
    readonly clears: readonly number[];
    readonly fights: readonly number[];
    readonly gives: readonly number[];
    readonly takes: readonly number[];
    readonly teaches: readonly (readonly [list: number, spell: number])[];
}
const lengthOf = (op: number): number => (op === 0xfe ? 5 : op === OP.teach ? 3 : op >= 0xdb ? 2 : 1);

export function readFfivScript(cartridge: FfivCartridge, script: number): FfivScript {
    const startOf = (n: number): number => FFIV_ROM.eventData + cartridge.word(FFIV_ROM.events + 2 * n);
    const found: { op: number; a: number; b: number }[] = [];
    for (let at = startOf(script); at < startOf(script + 1); ) {
        const op = cartridge.byte(at);
        if (op === OP.branch) at += 3 + cartridge.byte(at + 2);
        else {
            if (op !== OP.end) found.push({ op, a: cartridge.byte(at + 1), b: cartridge.byte(at + 2) });
            at += op === OP.end ? 1 : lengthOf(op);
        }
    }
    const of = (op: number): number[] => found.filter(f => f.op === op).map(f => f.a);
    return { sets: of(OP.set), clears: of(OP.clear), fights: of(OP.fight), gives: of(OP.give), takes: of(OP.take), teaches: found.filter(f => f.op === OP.teach).map(f => [f.a, f.b]) };
}

export interface FfivCall {
    readonly script: number;
    /** The marks that have to be set for it to be the one. */
    readonly needs: readonly number[];
    readonly without: readonly number[];
}
const LISTS = { spot: { pointers: 0x97260, data: 0x97460 }, person: { pointers: 0x99800, data: 0x99c00 } } as const;
const [SET, NEXT] = [0xfe, 0xff];

/** What a spot or somebody does: the first of these whose marks fit. */
export function readFfivCalls(cartridge: FfivCartridge, kind: keyof typeof LISTS, number: number): FfivCall[] {
    const { pointers, data } = LISTS[kind];
    const [from, to] = [data + cartridge.word(pointers + 2 * number), data + cartridge.word(pointers + 2 * number + 2)];
    const calls: FfivCall[] = [];
    let [needs, without]: [number[], number[]] = [[], []];
    for (let at = from; at < to; ) {
        const byte = cartridge.byte(at++);
        if (byte === SET) needs.push(cartridge.byte(at++));
        else if (byte !== NEXT) without.push(byte);
        else if (at < to) {
            calls.push({ script: cartridge.byte(at++), needs, without });
            [needs, without] = [[], []];
        }
    }
    return calls;
}

const PEOPLE = { pointers: 0x98000, data: 0x98300, bytes: 4 } as const;
/** Who stands on a map, by the number of what they do. */
export function readFfivPeopleOn(cartridge: FfivCartridge, map: number): number[] {
    const half = map & FFIV_HALF;
    const set = cartridge.byte(FFIV_ROM.maps + FFIV_ROM.mapBytes * map + 3) | half;
    const [from, to] = [cartridge.word(PEOPLE.pointers + 2 * set), cartridge.word(PEOPLE.pointers + 2 * set + 2)];
    const people: number[] = [];
    for (let at = from; at < to; at += PEOPLE.bytes) {
        const who = cartridge.byte(PEOPLE.data + at);
        if (who === 0) break;
        people.push(who | half);
    }
    return people;
}

export const FFIV_ELEMENT = { fire: 0x01, ice: 0x02, bolt: 0x04, dark: 0x08, holy: 0x10, air: 0x20 } as const;
const BEASTS = { pointers: 0x726a0, data: 0x68000, names: 0x71800, nameBytes: 8 } as const;
const BLOCKS = [[0x80, 3], [0x40, 3]] as const;
const HAS_WEAKNESS = 0x20;
export function readFfivWeakness(cartridge: FfivCartridge, beast: number): number {
    const at = BEASTS.data + cartridge.word(BEASTS.pointers + 2 * beast);
    const has = cartridge.byte(at + 9);
    return (has & HAS_WEAKNESS) === 0 ? 0 : cartridge.byte(at + 10 + BLOCKS.reduce((sum, [bit, bytes]) => sum + ((has & bit) === 0 ? 0 : bytes), 0));
}
/** The kinds of beast in a fight: up to three. */
export const readFfivFight = (cartridge: FfivCartridge, fight: number): number[] => [1, 2, 3].map(i => cartridge.byte(0x70000 + 8 * fight + i)).filter(beast => beast !== 0xff);
export const ffivBeastName = (cartridge: FfivCartridge, beast: number): Uint8Array => cartridge.part(BEASTS.names + BEASTS.nameBytes * beast, BEASTS.nameBytes);
