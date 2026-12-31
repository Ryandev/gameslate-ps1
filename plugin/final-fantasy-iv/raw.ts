import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { FFIV_BAG_TOOLS, FFIV_FIGHT, FFIV_IN_A_PLACE, FFIV_LINE, FFIV_MEMBER, ffivRam, FFIV_RUNNING, FFIV_SAVE } from './addresses.js';
import { FFIV_HALF } from './field.js';
import { FFIV_SPELL_LISTS, FFIV_SPELLS_IN_LIST } from './spells.js';

/* What one sample reads out of the console, before anything is made of it. */
export interface FfivMember {
    readonly who: number;
    readonly level: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    readonly experience: number;
    readonly right: number;
    readonly left: number;
    readonly head: number;
    readonly body: number;
    readonly arms: number;
}
export type FfivWhere = { readonly on: 'world'; readonly world: number } | { readonly on: 'map'; readonly map: number };
export interface FfivGame {
    readonly running: number;
    readonly where: FfivWhere;
    readonly x: number;
    readonly y: number;
    /** 0 up, 1 right, 2 down, 3 left. */
    readonly facing: number;
    /** What the party rides, 0 for nothing. */
    readonly vehicle: number;
    /** The five as the menu has them, from the top; nobody for an empty place. */
    readonly party: readonly (FfivMember | null)[];
    /** The same five as the fight has them, while there is one. */
    readonly fighting: readonly (FfivMember | null)[] | null;
    readonly bag: readonly { readonly item: number; readonly count: number }[];
    readonly gil: number;
    readonly seconds: number;
    readonly events: readonly number[];
    readonly chests: readonly number[];
    /** What each of the thirteen lists has, a spell's number in each place. */
    readonly spells: readonly (readonly number[])[];
}
/** A game that is played, or none yet. */
export type FfivRaw = FfivGame | 'title';

const at = (address: number): bigint => BigInt(ffivRam(address));
const byteList = (block: Bytes, from: number, count: number): number[] => Array.from({ length: count }, (_, i) => block.readUInt8(from + i));
const threeBytes = (block: Bytes, from: number): number => block.readUInt16LE(from) | (block.readUInt8(from + 2) << 16);

function memberAt(block: Bytes, base: number): FfivMember | null {
    const byte = (offset: number): number => block.readUInt8(base + offset);
    const word = (offset: number): number => block.readUInt16LE(base + offset);
    const who = byte(FFIV_MEMBER.who) & FFIV_MEMBER.whoBits;
    if (who === 0) return null;
    const { level, hp, maxHp, mp, maxMp, experience, right, left, head, body, arms } = FFIV_MEMBER;
    return {
        who, level: byte(level), hp: word(hp), maxHp: word(maxHp), mp: word(mp), maxMp: word(maxMp), experience: threeBytes(block, base + experience),
        right: byte(right), left: byte(left), head: byte(head), body: byte(body), arms: byte(arms),
    };
}
const membersIn = (block: Bytes, bytes: number): (FfivMember | null)[] => FFIV_LINE.map(kept => memberAt(block, kept * bytes));

function readOnce(memory: GameMemory): FfivRaw | null {
    const save = memory.read(at(FFIV_SAVE.from), FFIV_SAVE.to - FFIV_SAVE.from);
    const program = memory.read(at(FFIV_RUNNING.at), 1);
    if (!save || !program) return null;
    const byte = (address: number): number => save.readUInt8(address - FFIV_SAVE.from);
    const party = membersIn(save, FFIV_MEMBER.bytes);
    const slot = (i: number): number => FFIV_SAVE.bag - FFIV_SAVE.from + 2 * i;
    const bag = Array.from({ length: FFIV_SAVE.bagSlots }, (_, i) => ({ item: save.readUInt8(slot(i)), count: save.readUInt8(slot(i) + 1) }));
    /* the game empties all of this as it starts, and again when it is over. Behind the title somebody is in the party already, and the bag is still empty */
    if (!bag.some(({ item }) => FFIV_BAG_TOOLS.includes(item))) return 'title';
    const running = program.readUInt8(0);
    const fight = running === FFIV_RUNNING.fight ? memory.read(at(FFIV_FIGHT.from), FFIV_FIGHT.bytes * FFIV_MEMBER.count) : undefined;
    if (fight === null) return null;
    const world = byte(FFIV_SAVE.where);
    return {
        running,
        where: world === FFIV_IN_A_PLACE ? { on: 'map', map: byte(FFIV_SAVE.map) + (byte(FFIV_SAVE.half) === 0 ? 0 : FFIV_HALF) } : { on: 'world', world },
        x: byte(FFIV_SAVE.x), y: byte(FFIV_SAVE.y), facing: byte(FFIV_SAVE.facing), vehicle: byte(FFIV_SAVE.vehicle),
        party,
        fighting: fight ? membersIn(fight, FFIV_FIGHT.bytes) : null,
        bag,
        gil: threeBytes(save, FFIV_SAVE.gil - FFIV_SAVE.from),
        seconds: threeBytes(save, FFIV_SAVE.seconds - FFIV_SAVE.from),
        events: byteList(save, FFIV_SAVE.events - FFIV_SAVE.from, FFIV_SAVE.eventBytes),
        chests: byteList(save, FFIV_SAVE.chests - FFIV_SAVE.from, FFIV_SAVE.chestBytes),
        spells: Array.from({ length: FFIV_SPELL_LISTS }, (_, i) => byteList(save, FFIV_SAVE.spells - FFIV_SAVE.from + i * FFIV_SPELLS_IN_LIST, FFIV_SPELLS_IN_LIST)),
    };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readFfivRaw(memory: GameMemory): FfivRaw | null {
    /* counts the pictures shown, but not while the menu is open: then nothing moves either */
    const tick = (): number | null => memory.read(at(FFIV_SAVE.pictures), 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
