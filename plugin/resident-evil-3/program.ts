import { Bytes, guard, guardNotNull } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import type { PsxDisc } from '../psx-iso.js';
import { RE3_PROGRAM } from './addresses.js';

/*
 * Where each room is on the game's map, by the game's own rule: most rooms by their own number, a room as it is later in the story in
 * the place of the first, and two rooms by halves.
 */

export interface Re3RoomId {
    readonly stage: number;
    readonly room: number;
}
/** A place of a sheet of the map, and how far along x a spot is moved before it is laid there. */
export interface Re3Place {
    readonly sheet: number;
    readonly place: number;
    readonly moved: number;
}
interface Half {
    readonly room: Re3RoomId;
    readonly place: number;
    readonly from: number;
    readonly moved: number;
}
export interface Re3Places {
    readonly standIns: ReadonlyMap<string, Omit<Re3Place, 'moved'>>;
    readonly halves: readonly Half[];
}

/** The two short stages at the end are the first two over again, for the game beside the main one. */
export const RE3_STAGES = 5;
const ROW = { bytes: 4, end: 0xff } as const;
/** The step that asks whether a number is less than one of its own, and the one that adds one: the high half of each, less its registers. */
const STEP = { less: 0x28, add: 0x24, bits: 0xfc } as const;

export type Re3Program = (address: number, bytes: number) => Bytes;
export function re3ProgramOf({ exe }: Pick<PsxDisc, 'exe'>): Re3Program {
    const bytes = new Bytes(exe.bytes);
    const before = exe.bytes.length - exe.textSize - exe.loadAddress;
    return (address, length) => bytes.subarray(before + address, before + address + length);
}

function numberIn(program: Re3Program, address: number, step: number): number {
    const word = program(address, 4);
    guard((word.readUInt8(3) & STEP.bits) === step, () => `the program has another step at ${address.toString(16)}`);
    return word.readInt16LE(0);
}

const keyOf = ({ stage, room }: Re3RoomId): string => `${stage}.${room}`;

export function readRe3Places(program: Re3Program): Re3Places {
    const standIns = new Map<string, Omit<Re3Place, 'moved'>>();
    for (let i = 0; ; i++) {
        guard(i < RE3_PROGRAM.mostPlaces, 'the table of rooms has no end');
        const row = program(RE3_PROGRAM.places + i * ROW.bytes, ROW.bytes);
        if (row.readUInt8(0) === ROW.end) break;
        standIns.set(keyOf({ stage: row.readUInt8(0), room: row.readUInt8(1) }), { sheet: row.readUInt8(2), place: row.readUInt8(3) });
    }
    const half = (name: keyof typeof RE3_PROGRAM.halves, place: number): Half => {
        const { from, moved } = RE3_PROGRAM.halves[name];
        return { room: { stage: Number(name[0]) - 1, room: parseInt(name.slice(1), 16) }, place, from: numberIn(program, from, STEP.less), moved: numberIn(program, moved, STEP.add) };
    };
    return { standIns, halves: [half('20f', 0x10), half('415', 0x11)] };
}

/** The same from the running game, or null when a read failed. The program stays where it is, so the first whole reading is kept. */
export function re3PlacesReader(memory: GameMemory): () => Re3Places | null {
    const { places, mostPlaces, halves } = RE3_PROGRAM;
    const parts = [{ from: places, bytes: mostPlaces * ROW.bytes }, ...Object.values(halves).flatMap(h => [h.from, h.moved]).map(from => ({ from, bytes: 4 }))];
    let kept: Re3Places | null = null;
    return () => {
        if (kept) return kept;
        const read = parts.flatMap(({ from, bytes }) => {
            const part = memory.read(BigInt(from), bytes);
            return part ? [{ from, part }] : [];
        });
        if (read.length < parts.length) return null;
        kept = readRe3Places((address, bytes) => {
            const found = read.find(({ from, part }) => address >= from && address + bytes <= from + part.length);
            guardNotNull(found, () => `no part of the program was read at ${address.toString(16)}`);
            return found.part.subarray(address - found.from, address - found.from + bytes);
        });
        return kept;
    };
}

/** The place of a spot of a room. */
export function re3PlaceOf({ standIns, halves }: Re3Places, id: Re3RoomId, x: number): Re3Place {
    const half = halves.find(h => h.room.stage === id.stage && h.room.room === id.room && x >= h.from);
    if (half) return { sheet: id.stage, place: half.place, moved: half.moved };
    const room = { stage: id.stage % RE3_STAGES, room: id.room };
    return { ...(standIns.get(keyOf(room)) ?? { sheet: room.stage, place: room.room }), moved: 0 };
}
