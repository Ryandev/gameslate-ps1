import { guard } from '@mabelguide/sdk';
import { re3FloorOf } from './pages.js';
import { re3AreaOf, type Re3Area } from './places.js';

/*
 * Where the rooms our own words name are on the game's map. Most are at the place of their number; the rest are the rooms the program's own
 * table sends to another sheet, and `steps.disc.test.ts` holds these few lines to that table.
 */

export interface Re3NamedRoom {
    readonly sheet: number;
    readonly place: number;
}
const between = (room: number, from: number, to: number): boolean => room >= from && room <= to;
const SENT: Readonly<Record<string, Re3NamedRoom>> = { 200: { sheet: 0, place: 0x26 }, 218: { sheet: 0, place: 0x27 }, '21A': { sheet: 0, place: 0x28 }, 510: { sheet: 3, place: 0x16 } };
const STATION = 5, HOSPITAL = 6;

/** The stage of a room's file, from 0: its number has it from 1. */
export const re3StageOf = (name: string): number => Number(name.slice(0, 1)) - 1;

/** By the number of the room's file: the part from 1, then the room in hex. */
export function re3RoomNamed(name: string): Re3NamedRoom {
    const [stage, room] = [re3StageOf(name), parseInt(name.slice(1), 16)];
    guard(/^[1-5][0-9A-F]{2}$/.test(name), () => `${name} is no room's number`);
    const sent = SENT[name];
    if (sent) return sent;
    if (stage === 0 && between(room, 0x10, 0x1a)) return { sheet: STATION, place: room - 0x10 };
    if (stage === 3 && between(room, 2, 0xb)) return { sheet: HOSPITAL, place: room };
    return { sheet: stage, place: room };
}

export function re3AreaOfRoom(name: string): Re3Area {
    const { sheet, place } = re3RoomNamed(name);
    const area = re3AreaOf(sheet, re3FloorOf(sheet, place));
    guard(area !== undefined, () => `${name} is in none of the areas`);
    return area;
}
