import { guard, type Bytes } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory } from '@mabelguide/sdk/plugin';
import { RE3_BUILD, RE3_CARRIED, RE3_FIGURE, RE3_MARKS, RE3_PLAYER, RE3_RAM, RE3_SLOT } from './addresses.js';
import { RE3_SHEETS } from './sheets.js';

export interface Re3Slot {
    readonly id: number;
    /** The number the game has beside it, and 1 where it has none. */
    readonly count: number;
}

export interface Re3Raw {
    readonly system: number;
    readonly isDoor: boolean;
    /** A screen over the game: the status screen, the options, the item box. */
    readonly isScreen: boolean;
    /** Both from 0. */
    readonly stage: number;
    readonly room: number;
    /** In the room's own units. */
    readonly x: number;
    readonly z: number;
    /** 4096 to a turn. */
    readonly facing: number;
    readonly life: number;
    readonly most: number;
    readonly marks: number;
    /** The bag and the box of whoever is played, or null when the game's two ways of saying whose they are don't agree. */
    readonly things: { readonly bag: readonly Re3Slot[]; readonly box: readonly Re3Slot[] } | null;
    /** By sheet of the map, the places that have been entered. */
    readonly roomsBeen: readonly (readonly number[])[];
    /** The sheets whose map is held. */
    readonly mapsHeld: readonly number[];
    /** The marks that are set, by the numbers the scripts have for them. */
    readonly story: readonly number[];
    readonly pickups: readonly number[];
    readonly latePickups: readonly number[];
    readonly doorsUnlocked: readonly number[];
}

const at = (guest: number): bigint => BigInt(guest >>> 0);
const BITS_IN_WORD = 32;

/** The marks that are set in a row of the game's words, which count from the top bit down. */
function marksIn(bytes: Bytes, first: number, words: number): number[] {
    return Array.from({ length: words * BITS_IN_WORD }, (_, mark) => mark).filter(mark => {
        const word = bytes.readUInt32LE(first + 4 * Math.floor(mark / BITS_IN_WORD));
        return ((word >>> (BITS_IN_WORD - 1 - (mark % BITS_IN_WORD))) & 1) === 1;
    });
}

const hasNumber = (figure: number): boolean => figure !== RE3_FIGURE.none && (figure & RE3_FIGURE.kind) !== RE3_FIGURE.endless;
/** Every slot of a row, an empty one with the number 0, which is no thing's. */
function slotsIn(carried: Bytes, first: number, slots: number): Re3Slot[] {
    return Array.from({ length: slots }, (_, i) => first + i * RE3_SLOT.bytes)
        .map(slot => ({ id: carried.readUInt8(slot + RE3_SLOT.id), count: hasNumber(carried.readUInt8(slot + RE3_SLOT.figure)) ? carried.readUInt8(slot + RE3_SLOT.count) : 1 }));
}

function thingsIn(carried: Bytes): Re3Raw['things'] {
    const set = carried.readUInt32LE(RE3_CARRIED.setInUse);
    const from = set * RE3_CARRIED.setBytes;
    const { bag, box } = RE3_CARRIED;
    if (set >= RE3_CARRIED.sets || carried.readUInt32LE(RE3_CARRIED.bagInUse) !== RE3_RAM.carried + bag.at + from) return null;
    return { bag: slotsIn(carried, bag.at + from, bag.slots), box: slotsIn(carried, box.at + from, box.slots) };
}

function readOnce(memory: GameMemory): Re3Raw | null {
    const system = memory.read(at(RE3_RAM.system), 4);
    const door = memory.read(at(RE3_RAM.door), 2);
    const player = memory.read(at(RE3_RAM.player), RE3_PLAYER.bytes);
    const room = memory.read(at(RE3_RAM.room), 4);
    const carried = memory.read(at(RE3_RAM.carried), RE3_CARRIED.bytes);
    const marks = memory.read(at(RE3_RAM.marks), RE3_MARKS.bytes);
    if (!system || !door || !player || !room || !carried || !marks) return null;
    const rowOf = ({ at: first, words }: { readonly at: number; readonly words: number }): number[] => marksIn(marks, first, words);
    return {
        system: system.readUInt32LE(0),
        isDoor: door.readUInt8(0) !== 0,
        isScreen: door.readUInt8(1) !== 0,
        stage: room.readInt16LE(0),
        room: room.readInt16LE(2),
        x: player.readInt32LE(RE3_PLAYER.x),
        z: player.readInt32LE(RE3_PLAYER.z),
        facing: player.readInt16LE(RE3_PLAYER.facing),
        life: player.readInt16LE(RE3_PLAYER.life),
        most: player.readInt16LE(RE3_PLAYER.most),
        marks: player.readUInt16LE(RE3_PLAYER.marks),
        things: thingsIn(carried),
        roomsBeen: Array.from({ length: RE3_SHEETS }, (_, sheet) => marksIn(carried, RE3_CARRIED.roomsBeen + 4 * RE3_CARRIED.wordsASheet * sheet, RE3_CARRIED.wordsASheet)),
        mapsHeld: marksIn(carried, RE3_CARRIED.mapsHeld, 1),
        story: rowOf(RE3_MARKS.story),
        pickups: rowOf(RE3_MARKS.pickups),
        latePickups: rowOf(RE3_MARKS.latePickups),
        doorsUnlocked: rowOf(RE3_MARKS.doors),
    };
}

/** One whole sample, or null when a read failed or the game moved on while it was taken. */
export function readRe3Raw(memory: GameMemory): Re3Raw | null {
    guard(memory.buildId === RE3_BUILD, `not a build of Resident Evil 3 that has been read: ${memory.buildId ?? 'no build id'}`);
    const tick = (): number | null => memory.read(at(RE3_RAM.frames), 4)?.readUInt32LE(0) ?? null;
    return seqlockSample(tick, () => readOnce(memory))?.value ?? null;
}
