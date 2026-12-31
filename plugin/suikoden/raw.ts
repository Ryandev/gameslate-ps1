import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import {
    SUIKODEN_AREA, SUIKODEN_FACES, SUIKODEN_FIGHT, SUIKODEN_FRAMES_A_SECOND, SUIKODEN_HERO_AT, SUIKODEN_MODE, SUIKODEN_NOBODY, SUIKODEN_NOT_PLAYING,
    SUIKODEN_PLAYING, SUIKODEN_PROGRAM, SUIKODEN_RAM, SUIKODEN_RECORD, SUIKODEN_SAVE, SUIKODEN_WORLD_AT,
} from './addresses.js';
import { SUIKODEN_PEOPLE } from './names.js';
import { WORLD_STANDS } from './world-files.js';

/* What one sample reads out of the console, before anything is made of it. */
export interface SuikodenThingHeld {
    readonly item: number;
    readonly count: number;
    /** Where on the body: 1 head, 2 body, 3 shield, 4 and 5 the others; 0 when it is only carried. */
    readonly worn: number;
}
export interface SuikodenPerson {
    readonly who: number;
    readonly level: number;
    readonly hp: number;
    readonly maxHp: number;
    /** What is left of each of the four levels of magic. */
    readonly magic: readonly number[];
    readonly weaponLevel: number;
    readonly things: readonly SuikodenThingHeld[];
}
export interface SuikodenSpot {
    readonly x: number;
    readonly y: number;
    readonly facingDeg: number;
}
export interface SuikodenGame {
    readonly mode: number;
    /** What ran before a fight or another program. */
    readonly before: number;
    readonly isOnWorld: boolean;
    readonly zone: number;
    readonly area: number;
    readonly screen: number;
    /** The hero, in halves of a tile; on the World Map, in tiles. */
    readonly hero: SuikodenSpot | null;
    /** The six in their order; nobody for an empty place. */
    readonly party: readonly (SuikodenPerson | null)[];
    /** Who walks behind and doesn't fight. */
    readonly behind: number | null;
    /** Everyone there is a record of, joined or not. */
    readonly people: readonly SuikodenPerson[];
    readonly potch: number;
    readonly bag: readonly number[];
    /** How many of each thing the vault has, by its number. */
    readonly vault: readonly number[];
    readonly castle: number;
    readonly seconds: number;
    readonly marks: readonly number[];
    /** For each person, whether they have joined and whether they are gone. */
    readonly joined: readonly number[];
}
/** A game that is played, or none yet. */
export type SuikodenRaw = SuikodenGame | 'title';

const at = (address: number): bigint => BigInt(address >>> 0);
const [RAM_START, RAM_END] = [0x80000000, 0x80200000];
const isPointer = (word: number, bytes: number): boolean => word >= RAM_START && word + bytes <= RAM_END && word % 4 === 0;
const FAILED = 'failed';
type Failed = typeof FAILED;
const WORN_PLACE = 0x7f;
const MOST_WORN = 5;

const wordAt = (memory: GameMemory, address: number): number | Failed => memory.read(at(address), 4)?.readUInt32LE(0) ?? FAILED;
const byteList = (block: Bytes, from: number, count: number): number[] => Array.from({ length: count }, (_, i) => block.readUInt8(from + i));

function personAt(save: Bytes, number: number): SuikodenPerson {
    const base = SUIKODEN_SAVE.records + number * SUIKODEN_RECORD.bytes;
    /* a slot past the count still has what was once in it */
    const count = Math.min(SUIKODEN_RECORD.itemSlots, save.readUInt8(base + SUIKODEN_RECORD.itemCount));
    return {
        who: save.readUInt32LE(base + SUIKODEN_RECORD.id),
        level: save.readUInt8(base + SUIKODEN_RECORD.level),
        hp: save.readUInt16LE(base + SUIKODEN_RECORD.hp),
        maxHp: save.readUInt16LE(base + SUIKODEN_RECORD.maxHp),
        magic: byteList(save, base + SUIKODEN_RECORD.magic, 4),
        weaponLevel: save.readUInt8(base + SUIKODEN_RECORD.weaponLevel),
        things: Array.from({ length: count }, (_, i) => base + SUIKODEN_RECORD.items + SUIKODEN_RECORD.itemBytes * i).map(slot => {
            const place = save.readUInt8(slot + 2) & WORN_PLACE;
            /* only what comes several to a slot is counted */
            return { item: save.readUInt16LE(slot), count: Math.max(1, save.readUInt8(slot + 3)), worn: place <= MOST_WORN ? place : 0 };
        }),
    };
}

/** Which record each of the party has; one the block doesn't have means it isn't there yet. */
function membersOf(save: Bytes, people: readonly SuikodenPerson[]): (number | null)[] | null {
    const records = Array.from({ length: SUIKODEN_SAVE.slots }, (_, slot) => {
        const place = save.readUInt8(SUIKODEN_SAVE.order + slot);
        if (place === SUIKODEN_NOBODY) return null;
        const who = place < SUIKODEN_SAVE.slots ? save.readUInt8(SUIKODEN_SAVE.people + place) : SUIKODEN_NOBODY;
        return people.findIndex(p => p.who === who);
    });
    return records.some(r => r === -1) || records.every(r => r === null) ? null : records;
}

/**
 * Their health as the fight has it, by the record each fighter was made from. The record itself is only written when
 * the fight is over, so while one is being set up it is still right.
 */
function healthInFight(memory: GameMemory): ReadonlyMap<number, { hp: number; maxHp: number }> | Failed {
    const context = wordAt(memory, SUIKODEN_RAM.fight);
    if (context === FAILED) return FAILED;
    const found = new Map<number, { hp: number; maxHp: number }>();
    if (!isPointer(context, SUIKODEN_FIGHT.bytes)) return found;
    const fight = memory.read(at(context), SUIKODEN_FIGHT.bytes);
    if (!fight) return FAILED;
    const count = fight.readUInt8(SUIKODEN_FIGHT.count);
    if (count > SUIKODEN_SAVE.slots) return found;
    for (let i = 0; i < count; i++) {
        const working = fight.readUInt32LE(SUIKODEN_FIGHT.working + i * SUIKODEN_FIGHT.workingBytes);
        if (!isPointer(working, SUIKODEN_FIGHT.record + 4)) continue;
        const record = wordAt(memory, working + SUIKODEN_FIGHT.record);
        if (record === FAILED) return FAILED;
        const from = SUIKODEN_FIGHT.fighters + i * SUIKODEN_FIGHT.fighterBytes;
        const number = (record - SUIKODEN_RAM.save - SUIKODEN_SAVE.records) / SUIKODEN_RECORD.bytes;
        if (Number.isInteger(number)) found.set(number, { hp: fight.readUInt16LE(from + SUIKODEN_FIGHT.hp), maxHp: fight.readUInt16LE(from + SUIKODEN_FIGHT.maxHp) });
    }
    return found;
}

/** Which way a figure is drawn; null while there is none. */
function facingOf(memory: GameMemory, figure: number): number | null | Failed {
    if (!isPointer(figure, 4)) return null;
    const first = memory.read(at(figure), 1);
    return first ? (SUIKODEN_FACES[first.readUInt8(0)] ?? null) : FAILED;
}

/** The hero in a place; null while the screen that is there isn't yet, or no longer, the one he is on. */
function heroInPlace(memory: GameMemory, screen: number): SuikodenSpot | null | Failed {
    const [root, shown] = [wordAt(memory, SUIKODEN_AREA.root), wordAt(memory, SUIKODEN_RAM.screen)];
    if (root === FAILED || shown === FAILED) return FAILED;
    if (!isPointer(root, SUIKODEN_AREA.screens + 4)) return null;
    const table = wordAt(memory, root + SUIKODEN_AREA.screens);
    if (table === FAILED) return FAILED;
    if (shown !== table + SUIKODEN_AREA.screenBytes * screen) return null;
    const hero = memory.read(at(SUIKODEN_RAM.hero), SUIKODEN_HERO_AT.bytes);
    if (!hero) return FAILED;
    const [x, y] = [hero.readUInt8(SUIKODEN_HERO_AT.x), hero.readUInt8(SUIKODEN_HERO_AT.y)];
    const facingDeg = facingOf(memory, hero.readUInt32LE(SUIKODEN_HERO_AT.figure));
    if (facingDeg === FAILED) return FAILED;
    /* for a second after a save is loaded the screen is there and he isn't on it yet */
    return facingDeg === null || (x === 0 && y === 0) ? null : middleOf(x, y, facingDeg);
}
/** He takes up two halves of a tile each way from his place. */
const middleOf = (x: number, y: number, facingDeg: number): SuikodenSpot => ({ x: x + 1, y: y + 1, facingDeg });

const HALF = 0.5;
const cornerSpot = (corner: Bytes, facingDeg: number): SuikodenSpot => ({ x: corner.readUInt16LE(0) + WORLD_STANDS.across + HALF, y: corner.readUInt16LE(2) + WORLD_STANDS.down + HALF, facingDeg });
function heroOnWorld(memory: GameMemory): SuikodenSpot | null | Failed {
    const [corner, pointer] = [memory.read(at(SUIKODEN_RAM.worldCorner), 4), wordAt(memory, SUIKODEN_RAM.world)];
    if (!corner || pointer === FAILED) return FAILED;
    if (!isPointer(pointer, SUIKODEN_WORLD_AT.bytes)) return null;
    const figure = wordAt(memory, pointer + SUIKODEN_WORLD_AT.figure);
    const facingDeg = figure === FAILED ? FAILED : facingOf(memory, figure);
    if (facingDeg === FAILED) return FAILED;
    return facingDeg === null ? null : cornerSpot(corner, facingDeg);
}
/** A fight begun on the World Map leaves its corner as it was; which way he looked is gone. */
function heroFromWorld(memory: GameMemory): SuikodenSpot | Failed {
    const corner = memory.read(at(SUIKODEN_RAM.worldCorner), 4);
    return corner ? cornerSpot(corner, LOOKS_DOWN) : FAILED;
}

const LOOKS_DOWN = 180;
function heroOf(memory: GameMemory, save: Bytes, loaded: number): SuikodenSpot | null | Failed {
    const mode = save.readUInt32LE(SUIKODEN_SAVE.mode);
    if (mode === SUIKODEN_MODE.world) return heroOnWorld(memory);
    if (save.readUInt8(SUIKODEN_SAVE.onWorld) === 1) return mode === SUIKODEN_MODE.fight ? heroFromWorld(memory) : null;
    /* the place's number changes before its file is there */
    const isLoaded = loaded === save.readUInt8(SUIKODEN_SAVE.zone) * SUIKODEN_PROGRAM.zoneStep + save.readUInt8(SUIKODEN_SAVE.area);
    if (mode === SUIKODEN_MODE.area || mode === SUIKODEN_MODE.justBegun) return !isLoaded ? null : heroInPlace(memory, save.readUInt8(SUIKODEN_SAVE.screen));
    /* as a fight begins the game keeps where he stood, but not which way he looked */
    return mode === SUIKODEN_MODE.fight ? middleOf(save.readUInt16LE(SUIKODEN_SAVE.spot), save.readUInt16LE(SUIKODEN_SAVE.spot + 2), LOOKS_DOWN) : null;
}

function readOnce(memory: GameMemory): SuikodenRaw | null {
    const running = wordAt(memory, SUIKODEN_RAM.running);
    if (running === FAILED) return null;
    if (SUIKODEN_NOT_PLAYING.has(running)) return 'title';
    if (running !== SUIKODEN_PLAYING) return null;
    const save = memory.read(at(SUIKODEN_RAM.save), SUIKODEN_SAVE.bytes);
    const [frames, own] = [wordAt(memory, SUIKODEN_RAM.frames), wordAt(memory, SUIKODEN_RAM.program)];
    if (!save || frames === FAILED || own === FAILED || !isPointer(own, SUIKODEN_PROGRAM.bytes)) return null;
    const program = memory.read(at(own), SUIKODEN_PROGRAM.bytes);
    if (!program) return null;
    const countedFrom = program.readUInt32LE(SUIKODEN_PROGRAM.countedFrom);
    const people = Array.from({ length: SUIKODEN_SAVE.recordCount }, (_, i) => personAt(save, i));
    const members = membersOf(save, people);
    const mode = save.readUInt32LE(SUIKODEN_SAVE.mode);
    const before = save.readUInt32LE(SUIKODEN_SAVE.before);
    const isOnWorld = save.readUInt8(SUIKODEN_SAVE.onWorld) === 1;
    const hero = heroOf(memory, save, program.readInt16LE(SUIKODEN_PROGRAM.loaded));
    const fight = mode === SUIKODEN_MODE.fight ? healthInFight(memory) : null;
    if (members === null || hero === FAILED || fight === FAILED) return null;
    const asIs = (record: number): SuikodenPerson | null => {
        const person = people[record];
        const now = fight?.get(record);
        /* a fighter whose most health isn't their record's isn't set up yet */
        return person === undefined ? null : now?.maxHp === person.maxHp ? { ...person, hp: now.hp } : person;
    };
    const behind = save.readUInt8(SUIKODEN_SAVE.behind);
    return {
        mode, before, isOnWorld, hero,
        zone: save.readUInt8(SUIKODEN_SAVE.zone),
        area: save.readUInt8(SUIKODEN_SAVE.area),
        screen: save.readUInt8(SUIKODEN_SAVE.screen),
        party: members.map(record => (record === null ? null : asIs(record))),
        behind: behind < SUIKODEN_PEOPLE.length ? behind : null,
        people,
        potch: save.readUInt32LE(SUIKODEN_SAVE.potch),
        bag: byteList(save, SUIKODEN_SAVE.bag, Math.min(SUIKODEN_SAVE.bagSlots, save.readUInt8(SUIKODEN_SAVE.bagCount))),
        vault: byteList(save, SUIKODEN_SAVE.vault, SUIKODEN_SAVE.marks - SUIKODEN_SAVE.vault).slice(0, VAULT_ITEMS),
        castle: save.readUInt8(SUIKODEN_SAVE.castle),
        seconds: Math.floor((save.readUInt32LE(SUIKODEN_SAVE.playtime) + ((frames - countedFrom) >>> 0)) / SUIKODEN_FRAMES_A_SECOND),
        marks: byteList(save, SUIKODEN_SAVE.marks, SUIKODEN_SAVE.marksBytes),
        joined: byteList(save, SUIKODEN_SAVE.joined, SUIKODEN_PEOPLE.length),
    };
}
const VAULT_ITEMS = 0xb3;

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readSuikodenRaw(memory: GameMemory): SuikodenRaw | null {
    const tick = (): number | null => {
        const frames = wordAt(memory, SUIKODEN_RAM.frames);
        return frames === FAILED ? null : frames;
    };
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
