import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { SUIKODEN_FACES } from '../suikoden/addresses.js';
import { SUIKODEN2_FIELD, SUIKODEN2_FIGHT, SUIKODEN2_FIGURE, SUIKODEN2_MODE, SUIKODEN2_RAM, SUIKODEN2_RECORD, SUIKODEN2_ROOT, SUIKODEN2_SAVE, SUIKODEN2_VIEW } from './addresses.js';

/* What one sample reads out of the console: docs/specs/suikoden-ii.md says how each is known. */
export interface Suikoden2Person {
    readonly who: number;
    readonly level: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly weapon: number;
}
/** Something carried: its kind is one of the disc's seven tables (names.ts). */
export interface Suikoden2Carried {
    readonly kind: number;
    readonly item: number;
    readonly count: number;
}
export interface Suikoden2Game {
    readonly mode: number;
    readonly zone: number;
    readonly area: number;
    readonly screen: number;
    /** In halves of a tile; null while the place isn't shown. */
    readonly hero: { readonly x: number; readonly y: number; readonly facingDeg: number } | null;
    /** The six places; nobody in an empty one. */
    readonly party: readonly (Suikoden2Person | null)[];
    /** Who comes along without fighting. */
    readonly behind: readonly number[];
    readonly isFighting: boolean;
    readonly castle: number;
    readonly escapes: number;
    readonly liking: readonly number[];
    /** By the number of a person, from 0, who is nobody. */
    readonly joined: readonly number[];
    readonly kinds: readonly number[];
    readonly towns: readonly number[];
    readonly marks: readonly number[];
    readonly taken: readonly number[];
    readonly bag: readonly Suikoden2Carried[];
    readonly potch: number;
    readonly seconds: number;
}
export type Suikoden2Raw = Suikoden2Game | 'title';

const at = (address: number): bigint => BigInt(address >>> 0);
const [RAM_START, RAM_END] = [0x80000000, 0x80200000];
const isPointer = (word: number, bytes: number): boolean => word >= RAM_START && word + bytes <= RAM_END && word % 4 === 0;
const wordAt = (memory: GameMemory, address: number): number | null => memory.read(at(address), 4)?.readUInt32LE(0) ?? null;
const [HOUR, MINUTE, MOST_LEVELS] = [3600, 60, 99];

/** The six, or null when one of them isn't somebody with health of their own: it isn't set up, or isn't this game. */
function partyOf(save: Bytes): (Suikoden2Person | null)[] | null {
    const party: (Suikoden2Person | null)[] = [];
    for (let slot = 0; slot < SUIKODEN2_SAVE.slots; slot++) {
        const who = save.readUInt8(SUIKODEN2_SAVE.party + slot);
        if (who === 0) {
            party.push(null);
            continue;
        }
        if (who > SUIKODEN2_SAVE.people) return null;
        const record = SUIKODEN2_SAVE.records + who * SUIKODEN2_SAVE.recordBytes;
        const word = (offset: number): number => save.readUInt16LE(record + offset);
        const [level, hp, maxHp] = [word(SUIKODEN2_RECORD.level), word(SUIKODEN2_RECORD.hp), word(SUIKODEN2_RECORD.maxHp)];
        if (level === 0 || level > MOST_LEVELS || maxHp === 0 || hp > maxHp) return null;
        party.push({ who, level, hp, maxHp, weapon: save.readUInt8(record + SUIKODEN2_RECORD.weapon) });
    }
    return party.some(p => p !== null) ? party : null;
}

const FAILED = 'failed';
/** Where the hero stands and looks; null before anybody stands there. */
function heroIn(memory: GameMemory, view: Bytes): Suikoden2Game['hero'] | typeof FAILED {
    const people = view.readUInt32LE(SUIKODEN2_VIEW.people);
    if (!isPointer(people, SUIKODEN2_FIGURE.bytes)) return null;
    const figure = memory.read(at(people), SUIKODEN2_FIGURE.bytes);
    if (figure === null) return FAILED;
    return { x: view.readInt16LE(SUIKODEN2_VIEW.x), y: view.readInt16LE(SUIKODEN2_VIEW.y), facingDeg: SUIKODEN_FACES[figure.readUInt8(SUIKODEN2_FIGURE.facing) & 3] ?? 0 };
}

/** The party with the health each has in the fight: their own records keep what they began it with. */
function fightersOf(memory: GameMemory, party: readonly (Suikoden2Person | null)[]): { isFighting: boolean; party: readonly (Suikoden2Person | null)[] } | null {
    const fight = wordAt(memory, SUIKODEN2_RAM.fight);
    if (fight === null) return null;
    const { fighters, fighterBytes, who, maxHp, hp } = SUIKODEN2_FIGHT;
    const size = fighterBytes * SUIKODEN2_SAVE.slots;
    if (!isPointer(fight, fighters + size)) return { isFighting: false, party };
    const found = memory.read(at(fight + fighters), size);
    if (found === null) return null;
    const rows = party.map((_, i) => i * fighterBytes);
    return {
        isFighting: true,
        party: party.map(member => {
            const row = rows.find(from => found.readUInt8(from + who) === member?.who && found.readUInt16LE(from + maxHp) === member.maxHp);
            return member === null || row === undefined ? member : { ...member, hp: Math.min(member.maxHp, found.readUInt16LE(row + hp)) };
        }),
    };
}

const bytesOf = (save: Bytes, from: number, count: number): number[] => Array.from({ length: count }, (_, i) => save.readUInt8(from + i));
const bagOf = (save: Bytes): Suikoden2Carried[] => Array.from({ length: SUIKODEN2_SAVE.bagPlaces }, (_, i) => {
    const [item, how] = [save.readUInt8(SUIKODEN2_SAVE.bag + 2 * i), save.readUInt8(SUIKODEN2_SAVE.bag + 2 * i + 1)];
    return { item, kind: how >> 4, count: how & 15 };
}).filter(({ item }) => item > 0);

function readOnce(memory: GameMemory): Suikoden2Raw | null {
    const [root, mode] = [wordAt(memory, SUIKODEN2_RAM.root), wordAt(memory, SUIKODEN2_RAM.mode)];
    if (root !== SUIKODEN2_ROOT || mode === null) return null;
    if (mode === SUIKODEN2_MODE.title) return 'title';
    const [field, save] = [wordAt(memory, SUIKODEN2_RAM.field), memory.read(at(SUIKODEN2_SAVE.from), SUIKODEN2_SAVE.bytes)];
    if (field === null || save === null || !isPointer(field, SUIKODEN2_FIELD.bytes)) return null;
    const [place, known] = [memory.read(at(field), SUIKODEN2_FIELD.bytes), partyOf(save)];
    if (place === null || known === null) return null;
    const fight = mode === SUIKODEN2_MODE.fight ? fightersOf(memory, known) : { isFighting: false, party: known };
    if (fight === null) return null;
    const shown = place.readUInt32LE(SUIKODEN2_FIELD.view);
    /* a fight leaves the place as it was */
    const isShown = (mode === SUIKODEN2_MODE.field || fight.isFighting) && isPointer(shown, SUIKODEN2_VIEW.bytes);
    const view = isShown ? memory.read(at(shown), SUIKODEN2_VIEW.bytes) : null;
    if (isShown && view === null) return null;
    const hero = view === null ? null : heroIn(memory, view);
    if (hero === FAILED) return null;
    return {
        mode, hero, ...fight,
        zone: place.readUInt8(SUIKODEN2_FIELD.zone), area: place.readUInt8(SUIKODEN2_FIELD.area), screen: place.readUInt8(SUIKODEN2_FIELD.screen),
        potch: save.readUInt32LE(SUIKODEN2_SAVE.potch),
        seconds: save.readUInt16LE(SUIKODEN2_SAVE.playtime) * HOUR + save.readUInt16LE(SUIKODEN2_SAVE.playtime + 2) * MINUTE + save.readUInt16LE(SUIKODEN2_SAVE.playtime + 4),
        behind: bytesOf(save, SUIKODEN2_SAVE.behind, 2).filter(who => who > 0),
        castle: save.readUInt8(SUIKODEN2_SAVE.castle),
        escapes: save.readUInt8(SUIKODEN2_SAVE.escapes),
        liking: Array.from({ length: SUIKODEN2_SAVE.people + 1 }, (_, who) => save.readInt8(SUIKODEN2_SAVE.liking + who)),
        joined: [0, ...bytesOf(save, SUIKODEN2_SAVE.recruited, SUIKODEN2_SAVE.recruits)],
        kinds: Array.from({ length: SUIKODEN2_SAVE.people + 1 }, (_, who) => save.readUInt8(SUIKODEN2_SAVE.kinds + 2 * who + 1) & 15),
        towns: bytesOf(save, SUIKODEN2_SAVE.towns, SUIKODEN2_SAVE.townsBytes),
        marks: bytesOf(save, SUIKODEN2_SAVE.marks, SUIKODEN2_SAVE.marksBytes),
        taken: bytesOf(save, SUIKODEN2_SAVE.taken, SUIKODEN2_SAVE.takenBytes),
        bag: bagOf(save),
    };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export const readSuikoden2Raw = (memory: GameMemory): Suikoden2Raw | null => seqlockSample(() => wordAt(memory, SUIKODEN2_RAM.tick), () => readOnce(memory))?.value ?? null;
