import { consolePsx } from '../fake-psx.js';
import { RE1_BUILD, RE1_PLAYER, RE1_RAM, RE1_SAVED } from './addresses.js';

/* A console with made-up values in it: no save, dump or table of the game's is here. What could be read from two places differs between
 * them, so a test tells which was read. */

export const LIFE = { now: 90, most: 96 } as const;
/** The return's stage of the second part: the same rooms as the first time. */
export const HERE = { stage: 6, sheet: 1, place: 5 } as const;

/** Someone in one room, Fine, a few things in their bag, others in the box and in the other one's bag. */
export function seedRe1Console() {
    const psx = consolePsx(RE1_BUILD);
    const { write, writeU32 } = psx;
    const player = (offset: number, size: 1 | 2 | 4, value: number): void => write(RE1_RAM.player + offset, size, value);
    const saved = (offset: number, value: number): void => write(RE1_RAM.saved + offset, 1, value);
    const setSystem = (bits: number): void => writeU32(RE1_RAM.system, bits);
    const setStatus = (bits: number): void => writeU32(RE1_RAM.system + 4, bits);
    const setRoom = (stage: number, room: number): void => {
        saved(RE1_SAVED.stage, stage);
        saved(RE1_SAVED.room, room);
    };
    /** As the game marks them: from the top bit of each word down. */
    const mark = (row: keyof typeof RE1_SAVED.marks, number: number, isOn = true): void => {
        const at = RE1_RAM.saved + RE1_SAVED.marks[row].at + 4 * (number >> 5);
        const bit = 1 << (31 - (number & 31));
        const word = psx.memory.read(BigInt(at), 4)?.readUInt32LE(0) ?? 0;
        writeU32(at, (isOn ? word | bit : word & ~bit) >>> 0);
    };
    const setSlot = (part: 'bag' | 'box', slot: number, id: number, count: number): void => {
        saved(RE1_SAVED[part].at + 2 * slot, id);
        saved(RE1_SAVED[part].at + 2 * slot + 1, count);
    };

    setSystem(0x80000000);
    setStatus(0);
    writeU32(RE1_RAM.frames, 4242);
    setRoom(HERE.stage, HERE.place);
    player(RE1_PLAYER.who, 1, 1);
    player(RE1_PLAYER.inUse, 1, 1);
    player(RE1_PLAYER.x, 4, 4500);
    player(RE1_PLAYER.x + 4, 4, -77);
    player(RE1_PLAYER.z, 4, -9000);
    player(RE1_PLAYER.facing, 2, 1024);
    player(RE1_PLAYER.life, 2, LIFE.now);
    player(RE1_PLAYER.most, 1, LIFE.most);
    ([[2, 15], [11, 30], [11, 12], [13, 1]] as const).forEach(([id, count], i) => setSlot('bag', i, id, count));
    setSlot('bag', RE1_SAVED.bag.slots - 1, 65, 1);
    /* past the last of either's is no square */
    setSlot('bag', RE1_SAVED.jillsBag.slots, 3, 7);
    setSlot('box', 0, 68, 1);
    setSlot('box', RE1_SAVED.box.slots - 1, 47, 3);
    /* every thing is still there but the third and the last, and the two that wait to be put down */
    for (let i = 0; i < RE1_SAVED.marks.left.bits; i++) if (![1, 172, 2, 255].includes(i)) mark('left', i);
    [6, 63].forEach(n => mark('locks', n));
    [4, 127].forEach(n => mark('story', n));
    [0, 0x25].forEach(n => mark('been', n));
    return { ...psx, player, saved, setSystem, setStatus, setRoom, mark, setSlot };
}
export type Re1Console = ReturnType<typeof seedRe1Console>;
