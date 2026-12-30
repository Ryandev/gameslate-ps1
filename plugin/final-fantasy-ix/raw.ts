import type { Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { FF9_FIGHTER, FF9_MARKS, FF9_PARTY, FF9_PERSON, FF9_PROGRAM, FF9_RAM, FF9_SCRIPTS, FF9_SYSTEM, FF9_WORN } from './addresses.js';

/* What one sample reads out of the console, before anything is made of it. */
export interface Ff9Person {
    /** Whose record it is: Zidane's is the first. */
    readonly who: number;
    /** Somebody else has it for a while. */
    readonly isGuest: boolean;
    readonly level: number;
    readonly exp: number;
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    readonly stones: number;
    readonly maxStones: number;
    /** What is worn, by the game's number: weapon, head, arm, body and add-on; null for a place with nothing on it. */
    readonly worn: readonly (number | null)[];
}
export interface Ff9Spot {
    readonly x: number;
    /** Up is up, unlike the game's own. */
    readonly height: number;
    readonly z: number;
    readonly facingDeg: number;
}
export interface Ff9Raw {
    readonly program: number;
    /** The menu is open or the game is paused. */
    readonly isHeld: boolean;
    /** The program a fight was begun from. */
    readonly programBefore: number;
    readonly field: number;
    /** Which of the field's cameras is in use; 0 in any other program. */
    readonly camera: number;
    readonly seconds: number;
    /** Those in the party, in their order and as they are now, in a fight too; nobody for an empty place. */
    readonly party: readonly (Ff9Person | null)[];
    /** Everyone's record, there before they join. */
    readonly people: readonly Ff9Person[];
    readonly gil: number;
    /** How many of each item is held, by its number. */
    readonly items: ReadonlyMap<number, number>;
    readonly keyItems: readonly number[];
    /** The scripts' marks, the story's count first. */
    readonly marks: readonly number[];
    readonly story: number;
    /** The one the player moves; null in any other program than a field or the World Map, before they are placed, or while the place is changing. */
    readonly player: Ff9Spot | null;
}

const at = (guest: number): bigint => BigInt(guest >>> 0);
const [RAM_START, RAM_END] = [0x80000000, 0x80200000];
const isPointer = (word: number, bytes: number): boolean => word >= RAM_START && word + bytes <= RAM_END && word % 4 === 0;

const NOTHING_WORN = 0xff;
const FAILED = 'failed';
type Failed = typeof FAILED;

function personAt(party: Bytes, who: number): Ff9Person {
    const base = FF9_PARTY.people + who * FF9_PARTY.personBytes;
    return {
        who,
        isGuest: (party.readUInt8(base + FF9_PERSON.flags) & FF9_PERSON.guest) !== 0,
        level: party.readUInt8(base + FF9_PERSON.level),
        exp: party.readUInt32LE(base + FF9_PERSON.exp),
        hp: party.readUInt16LE(base + FF9_PERSON.hp),
        mp: party.readInt16LE(base + FF9_PERSON.mp),
        stones: party.readUInt8(base + FF9_PERSON.stones),
        maxHp: party.readUInt16LE(base + FF9_PERSON.maxHp),
        maxMp: party.readInt16LE(base + FF9_PERSON.maxMp),
        maxStones: party.readUInt8(base + FF9_PERSON.maxStones),
        worn: FF9_WORN.map((_, place) => party.readUInt8(base + FF9_PERSON.worn + place)).map(thing => (thing === NOTHING_WORN ? null : thing)),
    };
}

/** Whose record a party's pointer is to; a pointer to anywhere else means the block isn't there yet. */
function membersOf(party: Bytes): (Ff9Person | null)[] | null {
    const members = Array.from({ length: FF9_PARTY.slotCount }, (_, slot) => {
        const pointer = party.readUInt32LE(FF9_PARTY.slots + 4 * slot);
        if (pointer === 0) return null;
        const who = (pointer - FF9_RAM.party - FF9_PARTY.people) / FF9_PARTY.personBytes;
        return Number.isInteger(who) && who >= 0 && who < FF9_PARTY.personCount ? personAt(party, who) : FAILED;
    });
    const read = members.filter(m => m !== FAILED);
    return read.length === members.length ? read : null;
}

/**
 * Their health as the fight has it. It has no gap where the party has an empty place, so each is found by whose
 * record they point at. While one is being set up nobody is in it yet, and the record is still right.
 */
function asTheyFight(members: readonly (Ff9Person | null)[], fighters: Bytes): (Ff9Person | null)[] {
    const starts = Array.from({ length: FF9_PARTY.slotCount }, (_, i) => i * FF9_FIGHTER.bytes);
    return members.map(member => {
        if (member === null) return null;
        const person = FF9_RAM.party + FF9_PARTY.people + member.who * FF9_PARTY.personBytes + FF9_PERSON.maxHp;
        const from = starts.find(start => fighters.readUInt32LE(start + FF9_FIGHTER.person) === person);
        return from === undefined ? member : { ...member, hp: fighters.readUInt16LE(from + FF9_FIGHTER.hp), mp: fighters.readInt16LE(from + FF9_FIGHTER.mp) };
    });
}

function itemsIn(party: Bytes): Map<number, number> {
    const held = new Map<number, number>();
    for (let slot = 0; slot < FF9_PARTY.itemSlots; slot++) {
        const [id, count] = [party.readUInt8(FF9_PARTY.items + 2 * slot), party.readUInt8(FF9_PARTY.items + 2 * slot + 1)];
        if (count > 0) held.set(id, (held.get(id) ?? 0) + count);
    }
    return held;
}

/** Two bits each: the first says it is held, the second that it has been used. */
const keyItemsIn = (party: Bytes): number[] =>
    Array.from({ length: 4 * FF9_PARTY.keyItemBytes }, (_, id) => id).filter(id => ((party.readUInt8(FF9_PARTY.keyItems + (id >> 2)) >> (2 * (id & 3))) & 1) === 1);

/** Null too while the scripts are still those of the place just left: the spot is one in there. */
function playerIn(memory: GameMemory, place: number): Ff9Spot | null | Failed {
    const pointer = memory.read(at(FF9_RAM.scriptsPointer), 4);
    if (!pointer) return FAILED;
    const scripts = pointer.readUInt32LE(0);
    if (!isPointer(scripts, FF9_SCRIPTS.from + FF9_SCRIPTS.bytes)) return null;
    const held = memory.read(at(scripts + FF9_SCRIPTS.from), FF9_SCRIPTS.bytes);
    if (!held) return FAILED;
    if (held.readInt16LE(FF9_SCRIPTS.place) !== place) return null;
    const controlled = held.readUInt8(FF9_SCRIPTS.controlled);
    const { node, thing, most } = FF9_SCRIPTS;
    let next = held.readUInt32LE(FF9_SCRIPTS.first);
    for (let i = 0; i < most && isPointer(next, node.bytes); i++) {
        const link = memory.read(at(next), node.bytes);
        if (!link) return FAILED;
        const where = link.readUInt32LE(node.thing);
        next = link.readUInt32LE(node.next);
        if (!isPointer(where, thing.bytes)) continue;
        const body = memory.read(at(where), thing.bytes);
        if (!body) return FAILED;
        if (body.readUInt8(thing.kind) !== thing.body || body.readUInt8(thing.id) !== controlled) continue;
        const down = body.readInt32LE(thing.y);
        if (down === thing.unplaced) return null;
        return { x: body.readInt32LE(thing.x), height: 0 - down, z: body.readInt32LE(thing.z), facingDeg: ((body.readUInt16LE(thing.facing) % thing.turn) * 360) / thing.turn };
    }
    return null;
}

const isHeldIn = (doing: number): boolean => (doing & FF9_PARTY.paused) !== 0 || (doing & (FF9_PARTY.menuOpen | FF9_PARTY.menuShutOff)) === FF9_PARTY.menuOpen;

function readOnce(memory: GameMemory): Ff9Raw | null {
    const system = memory.read(at(FF9_RAM.system), FF9_SYSTEM.bytes);
    const party = memory.read(at(FF9_RAM.party), FF9_PARTY.bytes);
    const marks = memory.read(at(FF9_RAM.marks), FF9_MARKS.bytes);
    if (!system || !party || !marks) return null;
    const program = system.readUInt8(FF9_SYSTEM.program);
    const [field, world] = [party.readInt16LE(FF9_PARTY.field), party.readInt16LE(FF9_PARTY.world)];
    const player = program === FF9_PROGRAM.field ? playerIn(memory, field) : program === FF9_PROGRAM.world ? playerIn(memory, world) : null;
    const camera = program === FF9_PROGRAM.field ? memory.read(at(FF9_RAM.camera), 1) : null;
    const isFight = program === FF9_PROGRAM.battle;
    const fighters = isFight ? memory.read(at(FF9_RAM.fighters), FF9_PARTY.slotCount * FF9_FIGHTER.bytes) : null;
    const members = membersOf(party);
    if (player === FAILED || members === null || (program === FF9_PROGRAM.field && !camera) || (isFight && !fighters)) return null;
    return {
        program,
        isHeld: isHeldIn(party.readUInt32LE(FF9_PARTY.doing)),
        programBefore: system.readUInt8(FF9_SYSTEM.before),
        field,
        camera: camera?.readUInt8(0) ?? 0,
        seconds: Math.floor(system.readUInt32LE(FF9_SYSTEM.frames) / FF9_SYSTEM.framesPerSecond),
        party: fighters ? asTheyFight(members, fighters) : members,
        people: Array.from({ length: FF9_PARTY.personCount }, (_, who) => personAt(party, who)),
        gil: party.readUInt32LE(FF9_PARTY.gil),
        items: itemsIn(party),
        keyItems: keyItemsIn(party),
        marks: Array.from({ length: FF9_MARKS.bytes }, (_, i) => marks.readUInt8(i)),
        story: marks.readUInt16LE(FF9_MARKS.story),
        player,
    };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readFf9Raw(memory: GameMemory): Ff9Raw | null {
    const tick = (): number | null => memory.read(at(FF9_RAM.frames), 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
