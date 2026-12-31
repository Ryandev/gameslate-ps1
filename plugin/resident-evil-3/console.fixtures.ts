import { consolePsx } from '../fake-psx.js';
import { RE3_BUILD, RE3_CARRIED, RE3_MARKS, RE3_PLAYER, RE3_PROGRAM, RE3_RAM, RE3_SLOT, RE3_SYSTEM } from './addresses.js';

/* A console with made-up values in it: no save, dump or table of the game's is here. What could be read from two places differs between
 * them, so a test tells which was read. */

export const LIFE = { now: 150, most: 200 } as const;
/** Where the player is: a room that the made-up table has stand on another sheet. */
export const HERE = { stage: 2, room: 7, sheet: 5, place: 9 } as const;
/** A room that has its own number's place, and one that is in two halves, the second from `from` on. */
export const PLAIN = { stage: 0, room: 4 } as const;
export const HALVES = { stage: 1, room: 0xf, from: -300, second: 0x10 } as const;
const STEPS = { less: 0x28620000, add: 0x24e70000 } as const;

export type Console = ReturnType<typeof seedRe3Console>;
type Slot = readonly [id: number, count: number, figure?: number];
/** Two lowest bits 2: a figure of a kind that has its number told. */
const SEEN_FIGURE = 0x5a;

/** Someone in one room, hurt but Fine, a few things in their bag, and others in the box and in the other one's set. */
export function seedRe3Console() {
    const psx = consolePsx(RE3_BUILD);
    const { write, writeU32 } = psx;
    const player = (offset: number, size: 1 | 2 | 4, value: number): void => write(RE3_RAM.player + offset, size, value);
    const setSystem = (bits: number): void => writeU32(RE3_RAM.system, bits);
    const setDoor = (step: number): void => write(RE3_RAM.door, 1, step);
    const setScreen = (step: number): void => write(RE3_RAM.door + 1, 1, step);
    const setRoom = (stage: number, room: number): void => {
        write(RE3_RAM.room, 2, stage);
        write(RE3_RAM.room + 2, 2, room);
    };
    const markAt = (word: number, mark: number): void => {
        const at = word + 4 * (mark >> 5);
        writeU32(at, ((psx.memory.read(BigInt(at), 4)?.readUInt32LE(0) ?? 0) | (1 << (31 - (mark & 31)))) >>> 0);
    };
    /** As the game marks them: from the top bit of each word down. */
    const enter = (sheet: number, place: number): void => markAt(RE3_RAM.carried + RE3_CARRIED.roomsBeen + 8 * sheet, place);
    const holdMap = (sheet: number): void => markAt(RE3_RAM.carried + RE3_CARRIED.mapsHeld, sheet);
    const mark = (row: 'story' | 'pickups' | 'latePickups' | 'doors', number: number): void => markAt(RE3_RAM.marks + RE3_MARKS[row].at, number);
    const setSlot = (part: 'bag' | 'box', set: number, slot: number, [id, count, figure = SEEN_FIGURE]: Slot): void => {
        const at = RE3_RAM.carried + set * RE3_CARRIED.setBytes + RE3_CARRIED[part].at + slot * RE3_SLOT.bytes;
        write(at + RE3_SLOT.id, 1, id);
        write(at + RE3_SLOT.count, 1, count);
        write(at + RE3_SLOT.figure, 1, figure);
        write(at + 3, 1, 0x5a);
    };
    /** Whose set is in use, by the game's two ways of saying it. */
    const play = (set: number, bagOf = set): void => {
        writeU32(RE3_RAM.carried + RE3_CARRIED.setInUse, set);
        writeU32(RE3_RAM.carried + RE3_CARRIED.bagInUse, RE3_RAM.carried + RE3_CARRIED.bag.at + bagOf * RE3_CARRIED.setBytes);
    };

    /* the program: one room that stands elsewhere, the end of the table, and the four steps for the halves */
    [HERE.stage, HERE.room, HERE.sheet, HERE.place, 0xff].forEach((byte, i) => write(RE3_PROGRAM.places + i, 1, byte));
    const { '20f': first, '415': other } = RE3_PROGRAM.halves;
    writeU32(first.from, STEPS.less + (HALVES.from & 0xffff));
    writeU32(first.moved, STEPS.add + 500);
    writeU32(other.from, STEPS.less + 900);
    writeU32(other.moved, STEPS.add + 1100);

    setSystem(RE3_SYSTEM.playing);
    writeU32(RE3_RAM.frames, 4242);
    setRoom(HERE.stage, HERE.room);
    player(RE3_PLAYER.x, 4, -1200);
    player(RE3_PLAYER.x + 4, 4, -77);
    player(RE3_PLAYER.z, 4, 3400);
    player(RE3_PLAYER.facing, 2, 1024);
    player(RE3_PLAYER.life, 2, LIFE.now);
    player(RE3_PLAYER.most, 2, LIFE.most);
    play(0);
    ([[3, 15], [21, 30], [21, 12], [129, 2]] as const).forEach((slot, i) => setSlot('bag', 0, i, slot));
    setSlot('bag', 0, RE3_CARRIED.bag.slots - 1, [114, 1]);
    setSlot('box', 0, 0, [33, 3]);
    setSlot('box', 0, RE3_CARRIED.box.slots - 1, [23, 7]);
    setSlot('bag', 1, 0, [14, 99]);
    setSlot('box', 1, 0, [35, 8]);
    /* each row its own, and the last mark of each */
    [2, 255].forEach(n => mark('pickups', n));
    [3, 254].forEach(n => mark('latePickups', n));
    [4, 253].forEach(n => mark('story', n));
    [6, 63].forEach(n => mark('doors', n));
    return { ...psx, player, setSystem, setDoor, setScreen, setRoom, enter, holdMap, mark, setSlot, play };
}
