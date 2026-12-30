import { consolePsx } from '../fake-psx.js';
import { RE2_BUILDS, RE2_FLOORS, RE2_PLAYER, RE2_RAM, RE2_SAVE, RE2_SLOT, RE2_STATUS, RE2_SYSTEM, type Re2Build } from './addresses.js';

/* A console with made-up values in it: no save, dump or table of the game's is here. What could be read from
 * two places differs between them, so a test tells which was read. */

export const LEONS_DISC = 0;
export const CLAIRES_DISC = 1;
/** The player's health now, and the save's copy of it from the last save. */
export const LIFE = { live: 150, saved: 20, most: 200 } as const;
/** Where the player is: a room, its mark, and the page and the piece of it that are the game's for that room. */
export const HERE = { stage: 1, room: 3, mark: 33, floor: 2, piece: 3 } as const;
/** A stairway upstairs and down, by the height the player stands at. */
export const STAIRS = { stage: 0, room: 0x16, upstairs: { level: 4, floor: 3, piece: 13 }, below: { level: 0, floor: 2, piece: 17 } } as const;
/** Every page has this many pieces, the most a page of the game's has. */
export const PIECES_A_PAGE = 18;
/** The mark of a piece: the game's own for the page the player is on, others anywhere else. */
export const markOf = (floor: number, piece: number): number => (floor === HERE.floor ? 30 + piece : 100 + floor);
const ROOMS_AT = 0x80120000;

export function buildOf(disc: number): Re2Build {
    const build = RE2_BUILDS[disc];
    if (build === undefined) throw new Error(`no disc ${disc}`);
    return build;
}

export type Console = ReturnType<typeof seedRe2Console>;

type Slot = readonly [id: number, count: number, size?: number];

/** Leon in one room, hurt but Fine, a few things in his bag and others in the box. */
export function seedRe2Console(disc = LEONS_DISC) {
    const build = buildOf(disc);
    const psx = consolePsx(build.id);
    const { write, writeU32 } = psx;
    const data = (address: number): number => address - build.dataBelow;
    const save = (offset: number, size: 1 | 2 | 4, value: number): void => write(data(RE2_RAM.save) + offset, size, value);
    const player = (offset: number, size: 1 | 2 | 4, value: number): void => write(data(RE2_RAM.player) + offset, size, value);
    const setSystem = (bits: number): void => writeU32(data(RE2_RAM.system), bits);
    const setStatus = (bits: number): void => writeU32(data(RE2_RAM.status), bits);
    const setRoom = (stage: number, room: number): void => {
        save(RE2_SAVE.stage, 2, stage);
        save(RE2_SAVE.room, 2, room);
    };
    /** Mark n of a bank, as the game sets it: from the top bit of each word down. */
    const setMark = (bank: number, mark: number): void => {
        const at = data(RE2_RAM.save) + bank + 4 * (mark >> 5);
        writeU32(at, ((psx.memory.read(BigInt(at), 4)?.readUInt32LE(0) ?? 0) | (1 << (31 - (mark & 31)))) >>> 0);
    };
    const setSlots = (first: number, slots: readonly Slot[]): void =>
        slots.forEach(([id, count, size = 0], i) => {
            save(first + i * RE2_SLOT.bytes + RE2_SLOT.id, 1, id);
            save(first + i * RE2_SLOT.bytes + RE2_SLOT.count, 1, count);
            save(first + i * RE2_SLOT.bytes + RE2_SLOT.size, 1, size);
        });

    /* the pages: every piece at a place of its own */
    for (let floor = 0; floor < RE2_FLOORS.count; floor++) {
        const rooms = ROOMS_AT + floor * RE2_FLOORS.mostRooms * RE2_FLOORS.roomBytes;
        const entry = RE2_RAM.floors - build.tablesBelow + floor * RE2_FLOORS.bytes;
        writeU32(entry, rooms);
        write(entry + 4, 1, PIECES_A_PAGE);
        write(entry + 5, 1, floor);
        for (let i = 0; i < PIECES_A_PAGE; i++) {
            const row = rooms + i * RE2_FLOORS.roomBytes;
            /* where the piece is drawn, and where its arrow is counted from */
            write(row + 4, 2, 7);
            write(row + 6, 2, 9);
            write(row + 8, 2, 60 + i);
            write(row + 10, 2, 130 + i);
            write(row + 12, 1, markOf(floor, i));
        }
    }

    setSystem(RE2_SYSTEM.inRoom);
    writeU32(build.frames, 4242);
    if (disc === CLAIRES_DISC) setStatus(RE2_STATUS.claire);
    setRoom(HERE.stage, HERE.room);
    player(RE2_PLAYER.x, 4, -28000 + 450 * 20);
    player(RE2_PLAYER.z, 4, -28000 + 450 * 10);
    player(RE2_PLAYER.facing, 2, 1024);
    player(RE2_PLAYER.life, 2, LIFE.live);
    player(RE2_PLAYER.maxLife, 2, LIFE.most);
    /* the save's own copies of the health and the poison, from the last typewriter */
    save(0x21a, 2, LIFE.saved);
    save(0x210, 2, 900);
    /* a shotgun lies in two slots, its second half with the same number and count */
    setSlots(RE2_SAVE.bag.at, [[2, 15], [20, 30], [20, 12], [7, 5, 1], [7, 5, 2], [89, 1]]);
    save(RE2_SAVE.bag.at + 10 * RE2_SLOT.bytes, 1, 47);
    save(RE2_SAVE.bag.at + 10 * RE2_SLOT.bytes + 1, 1, 1);
    setSlots(RE2_SAVE.box.at, [[30, 3], [21, 14]]);
    save(RE2_SAVE.box.at + 63 * RE2_SLOT.bytes, 1, 38);
    save(RE2_SAVE.box.at + 63 * RE2_SLOT.bytes + 1, 1, 2);
    return { ...psx, build, save, player, setSystem, setStatus, setRoom, setMark, setSlots };
}
