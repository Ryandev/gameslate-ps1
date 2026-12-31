import { Bytes, extent, guard } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { re1ShapesIn, type Re1Shape } from './room-shapes.js';
import { re1SheetOf, type Re1Place } from './rooms-named.js';
import { re1ScriptsIn, type Re1Door, type Re1Script } from './scripts.js';

/*
 * The rooms on the player's disc, a file each for either of the two who are played. A stage's number in the file goes on past the ninth in
 * letters; the mansion's two are there twice, the later ones as they are once the player is back.
 */
const FOLDER = 'PSXUSA/STAGE';
const STAGES = '123456789ABCDE';
const ROOM_FILE = /^ROOM[1-9A-E]([0-9A-F]{2})([01])\.RDT/i;
const HEADER = { cameras: 1, parts: 0x48, count: 19 } as const;
const PART = { shapes: 1, onEntry: 6, meanwhile: 7, events: 8 } as const;

/** A door, and the room it leads to by its place: a file says only in which stage, and has 0 for its own. */
export interface Re1PlacedDoor extends Omit<Re1Door, 'to'> {
    readonly to: Re1Place;
}
type RoomFile = Omit<Re1Script, 'doors'> & { readonly doors: readonly Re1Door[]; readonly cameras: number; readonly shapes: readonly Re1Shape[] };
export interface Re1DiscRoom extends Re1Place, Omit<RoomFile, 'doors'> {
    /** From 0; past the seventh each is one of the first over again. */
    readonly stage: number;
    readonly doors: readonly Re1PlacedDoor[];
    /** Whose file it is: 0 or 1, as the save has who is played. */
    readonly who: number;
}

/** A room's file, or null for the one of the disc that has nothing in it. */
export function re1RoomIn(file: Uint8Array): RoomFile | null {
    const room = new Bytes(file);
    const parts = Array.from({ length: HEADER.count }, (_, i) => room.readUInt32LE(HEADER.parts + 4 * i));
    if (parts[PART.onEntry] === 0) return null;
    const partOf = (part: number): Bytes => {
        const from = parts[part] ?? 0;
        guard(from > 0 && from < room.length, () => `a room has no part ${part}`);
        return room.subarray(from, extent([room.length, ...parts.filter(at => at > from)], 'where a part may end').min);
    };
    return { cameras: room.readUInt8(HEADER.cameras), shapes: re1ShapesIn(partOf(PART.shapes)), ...re1ScriptsIn(partOf(PART.onEntry), partOf(PART.meanwhile), partOf(PART.events)) };
}

export function readRe1Rooms(disc: PsxDisc): Re1DiscRoom[] {
    const rooms = [...STAGES].flatMap((letter, stage) =>
        disc.listDir(`${FOLDER}${letter}`).flatMap(({ name, lba, size }): Re1DiscRoom[] => {
            const [, number, who] = ROOM_FILE.exec(name) ?? [];
            if (number === undefined) return [];
            const room = re1RoomIn(disc.readRange(lba, size));
            const placed = (door: Re1Door): Re1PlacedDoor => ({ ...door, to: { sheet: re1SheetOf(door.to.stage === 0 ? stage : door.to.stage - 1), place: door.to.room } });
            return room ? [{ ...room, stage, sheet: re1SheetOf(stage), place: parseInt(number, 16), who: Number(who), doors: room.doors.map(placed) }] : [];
        }));
    guard(rooms.length > 0, 'the disc has no rooms');
    return rooms;
}
