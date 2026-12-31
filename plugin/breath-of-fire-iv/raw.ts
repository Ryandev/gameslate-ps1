import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { bof4DeedsIn, type Bof4Deeds } from './feats.js';
import { BOF4_CAMPS, BOF4_DRAGONS, BOF4_FIGHTER, BOF4_FOE, BOF4_LEVELS, BOF4_MODE, BOF4_NO_MAP, BOF4_NOBODY, BOF4_ONE, BOF4_RAM, BOF4_RECORD, BOF4_SAVE, BOF4_WALKER, BOF4_WALKERS } from './addresses.js';

/* What one sample reads out of the console, before anything is made of it. */
export interface Bof4Person {
    /** By the game's own order of its seven. */
    readonly who: number;
    readonly level: number;
    readonly experience: number;
    /** The experience the next level takes yet; null at the last. */
    readonly toNext: number | null;
    readonly hp: number;
    readonly maxHp: number;
    readonly ap: number;
    readonly maxAp: number;
    readonly weapon: number;
    readonly armor: number;
    readonly other: number;
    /** The numbers of the magic they know. */
    readonly magic: readonly number[];
}
export interface Bof4Walker {
    /** In cells; a cell's middle is half past its number, as on the Map. */
    readonly x: number;
    readonly height: number;
    readonly z: number;
    /** Which of the section's floors. */
    readonly floor: number;
    readonly facingDeg: number;
}
export interface Bof4Held {
    readonly list: number;
    readonly item: number;
    readonly count: number;
}
export interface Bof4LiveFoe {
    readonly slot: number;
    readonly name: string;
    readonly hp: number;
    readonly maxHp: number;
    /** As its kind has it on the disc. */
    readonly ownHp: number;
}
export interface Bof4Raw {
    readonly mode: number;
    readonly map: number;
    readonly section: number;
    /** Null while the map isn't the one whose files are there. */
    readonly leader: Bof4Walker | null;
    readonly party: readonly Bof4Person[];
    /** All seven, by the game's order, met or not. */
    readonly everybody: readonly Bof4Person[];
    readonly zenny: number;
    readonly minutes: number;
    readonly held: readonly Bof4Held[];
    /** What the party that isn't played now has in its bag. */
    readonly laidBy: readonly Bof4Held[];
    readonly marks: readonly number[];
    /** A bit for each chest that is opened, and for each hidden thing that is found. */
    readonly chests: readonly number[];
    readonly finds: readonly number[];
    /** A mark for each kind of enemy that was beaten in a fight met by chance. */
    readonly kinds: readonly number[];
    /** A mark for each thing that was ever held. */
    readonly had: readonly number[];
    readonly deeds: Bof4Deeds;
    /** Who is still up of those the party fights: nobody while no fight goes on. */
    readonly foes: readonly Bof4LiveFoe[];
}

const at = (address: number): bigint => BigInt(address >>> 0);
const MODES: ReadonlySet<number> = new Set(Object.values(BOF4_MODE));
const [FACINGS, FACING_DEG, MINUTES, MAGIC_SLOTS] = [8, 45, 60, 16];

/** As the winnings' screen counts it. The other traveller stops growing sooner, with more than the next would take. */
function toNextOf(levels: Bytes, { who, level, experience }: Pick<Bof4Person, 'who' | 'level' | 'experience'>): number | null {
    if (level >= BOF4_LEVELS.last) return null;
    const takes = Array.from({ length: level + 1 }, (_, i) => 2 * levels.readUInt16LE(who * BOF4_LEVELS.personBytes + i * BOF4_LEVELS.bytes)).reduce((sum, n) => sum + n, 0);
    return takes > experience ? takes - experience : null;
}

function personAt(save: Bytes, levels: Bytes, who: number): Bof4Person {
    const base = BOF4_SAVE.records + who * BOF4_SAVE.recordBytes;
    const [level, experience] = [save.readUInt16LE(base + BOF4_RECORD.level), save.readUInt32LE(base + BOF4_RECORD.experience)];
    return {
        who, level, experience,
        toNext: toNextOf(levels, { who, level, experience }),
        hp: save.readUInt32LE(base + BOF4_RECORD.hp),
        maxHp: save.readUInt32LE(base + BOF4_RECORD.maxHp),
        ap: save.readUInt32LE(base + BOF4_RECORD.ap),
        maxAp: save.readUInt32LE(base + BOF4_RECORD.maxAp),
        weapon: save.readUInt8(base + BOF4_RECORD.weapon),
        armor: save.readUInt8(base + BOF4_RECORD.armor),
        other: save.readUInt8(base + BOF4_RECORD.other),
        magic: Array.from({ length: MAGIC_SLOTS }, (_, i) => save.readUInt8(base + BOF4_RECORD.magic + i)).filter(n => n !== 0),
    };
}

/** The party in its order, or null while what is there is no party. In a tent the others sit about, and the game lists them elsewhere. */
function partyOf(save: Bytes, levels: Bytes, map: number): Bof4Person[] | null {
    const list = BOF4_CAMPS.has(map) ? BOF4_SAVE.camping : BOF4_SAVE.party;
    const slots = Array.from({ length: BOF4_SAVE.partySlots }, (_, i) => save.readUInt8(list + i)).filter(who => who !== BOF4_NOBODY);
    const isParty = slots.length > 0 && slots.every(who => who < BOF4_SAVE.recordCount) && new Set(slots).size === slots.length;
    return isParty ? slots.map(who => personAt(save, levels, who)) : null;
}

type Vitals = Pick<Bof4Person, 'hp' | 'maxHp' | 'ap' | 'maxAp'>;
const FIGHTERS = Array.from({ length: BOF4_FIGHTER.count }, (_, i) => i * BOF4_FIGHTER.bytes);
/** Whether a fight goes on: the last one's copies, of both sides, are left lying there. */
const isFought = (fighters: Bytes): boolean => FIGHTERS.some(from => (fighters.readUInt8(from) & BOF4_FIGHTER.fights) !== 0);
/** What the fight has of each, by who they are. */
function fightersIn(fighters: Bytes): Map<number, Vitals> {
    return new Map(FIGHTERS.flatMap((from): [number, Vitals][] => {
        const record = from + BOF4_FIGHTER.record;
        const at = (offset: number): number => fighters.readUInt32LE(record + offset);
        /* a place nobody stands in is all noughts, which would be the first of the seven */
        const who = fighters.readUInt8(record + BOF4_FIGHTER.who);
        return at(BOF4_RECORD.maxHp) === 0 ? [] : [[BOF4_DRAGONS.get(who) ?? who, { hp: at(BOF4_RECORD.hp), maxHp: at(BOF4_RECORD.maxHp), ap: at(BOF4_RECORD.ap), maxAp: at(BOF4_RECORD.maxAp) }]];
    }));
}

const heldIn = (save: Bytes, lists: readonly (readonly [from: number, slots: number])[]): Bof4Held[] => lists.flatMap(([from, slots], list) =>
    Array.from({ length: slots }, (_, i): Bof4Held => ({ list, item: save.readUInt8(from + i * 2), count: save.readUInt8(from + i * 2 + 1) })).filter(({ item, count }) => item !== 0 && count !== 0));

const bytesOf = (save: Bytes, from: number, length: number): number[] => Array.from({ length }, (_, i) => save.readUInt8(from + i));

/** One that ran, or that nobody is any more, has the lowest bit off; one that fell keeps it, with no health left. */
function foesIn(foes: Bytes): Bof4LiveFoe[] {
    return Array.from({ length: BOF4_FOE.count }, (_, slot) => slot).flatMap(slot => {
        const from = slot * BOF4_FOE.bytes;
        const [hp = 0, maxHp = 0, ownHp = 0] = [BOF4_FOE.hp, BOF4_FOE.maxHp, BOF4_FOE.ownHp].map(offset => foes.readUInt32LE(from + offset));
        if ((foes.readUInt8(from) & BOF4_FOE.fights) === 0 || hp === 0 || hp > maxHp) return [];
        const letters = bytesOf(foes, from + BOF4_FOE.name, BOF4_FOE.nameBytes);
        const end = letters.indexOf(0);
        return [{ slot, name: (end < 0 ? letters : letters.slice(0, end)).map(letter => String.fromCharCode(letter)).join('').trim(), hp, maxHp, ownHp }];
    });
}

function walkerIn(walkers: Bytes, number: number): Bof4Walker | null {
    const from = number * BOF4_WALKER.bytes;
    const facing = walkers.readUInt8(from + BOF4_WALKER.facing);
    /* a record nobody was put in yet is all noughts: one who stands in the corner of a map has something else in it */
    if (facing >= FACINGS || bytesOf(walkers, from, BOF4_WALKER.bytes).every(byte => byte === 0)) return null;
    const cells = (offset: number): number => walkers.readInt32LE(from + offset) / BOF4_ONE;
    return { x: cells(BOF4_WALKER.x) + 0.5, height: cells(BOF4_WALKER.height), z: cells(BOF4_WALKER.z) + 0.5, floor: walkers.readUInt8(from + BOF4_WALKER.floor), facingDeg: facing * FACING_DEG };
}

function readOnce(memory: GameMemory): Bof4Raw | 'title' | null {
    const [mode, where, loaded] = [memory.read(at(BOF4_RAM.mode), 2), memory.read(at(BOF4_RAM.map), 4), memory.read(at(BOF4_RAM.loaded), 2)];
    if (!mode || !where || !loaded || !MODES.has(mode.readUInt16LE(0)) || mode.readUInt16LE(0) === BOF4_MODE.loading) return null;
    if (mode.readUInt16LE(0) === BOF4_MODE.title) return 'title';
    const [walkers, leader, save] = [memory.read(at(BOF4_RAM.walkers), BOF4_WALKERS * BOF4_WALKER.bytes), memory.read(at(BOF4_RAM.leader), 1), memory.read(at(BOF4_RAM.save), BOF4_SAVE.bytes)];
    const levels = memory.read(at(BOF4_RAM.levels), BOF4_SAVE.recordCount * BOF4_LEVELS.personBytes);
    if (!walkers || !leader || !save || !levels) return null;
    const map = where.readUInt16LE(0) === BOF4_NO_MAP ? loaded.readUInt16LE(0) : where.readUInt16LE(0);
    const party = partyOf(save, levels, map);
    if (party === null) return null;
    const isFight = mode.readUInt16LE(0) === BOF4_MODE.battle;
    const fighters = isFight ? memory.read(at(BOF4_RAM.fighters), BOF4_FIGHTER.count * BOF4_FIGHTER.bytes) : undefined;
    const foes = isFight ? memory.read(at(BOF4_RAM.foes), BOF4_FOE.count * BOF4_FOE.bytes) : undefined;
    if (fighters === null || foes === null) return null;
    const goesOn = fighters !== undefined && isFought(fighters);
    const inFight = goesOn ? fightersIn(fighters) : new Map<number, Vitals>();
    const held = heldIn(save, BOF4_SAVE.held);
    const isThere = loaded.readUInt16LE(0) === map && leader.readUInt8(0) < BOF4_WALKERS;
    return {
        mode: mode.readUInt16LE(0), map, section: where.readUInt8(2),
        leader: isThere ? walkerIn(walkers, leader.readUInt8(0)) : null,
        party: party.map(person => ({ ...person, ...inFight.get(person.who) })),
        zenny: save.readUInt32LE(BOF4_SAVE.zenny),
        minutes: save.readUInt32LE(BOF4_SAVE.hours) * MINUTES + save.readUInt8(BOF4_SAVE.minutes),
        held, laidBy: heldIn(save, BOF4_SAVE.laidBy),
        everybody: Array.from({ length: BOF4_SAVE.recordCount }, (_, who) => personAt(save, levels, who)),
        marks: bytesOf(save, BOF4_SAVE.marks, BOF4_SAVE.markWords * 4),
        chests: bytesOf(save, BOF4_SAVE.chests, BOF4_SAVE.chestBytes),
        finds: bytesOf(save, BOF4_SAVE.finds, BOF4_SAVE.findBytes),
        kinds: bytesOf(save, BOF4_SAVE.kinds, BOF4_SAVE.kindBytes),
        had: bytesOf(save, BOF4_SAVE.had, BOF4_SAVE.hadBytes),
        foes: goesOn && foes ? foesIn(foes) : [],
        deeds: bof4DeedsIn(save, save.readUInt32LE(BOF4_SAVE.hours), held),
    };
}

/** One whole sample, 'title' while no game is played, or null when a read failed or it moved on while it was taken. */
export function readBof4Raw(memory: GameMemory): Bof4Raw | 'title' | null {
    const tick = (): number | null => memory.read(at(BOF4_RAM.frames), 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
