import { Bytes, guard, type AssetList } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS } from './addresses.js';
import type { Re2Room, Re2Story } from './pins.js';
import { RE2_LIFT_BELOW, re2PageOf, RE2_STORY, type Re2Page, type Re2Where } from './pages.js';
import { re2PlaceOfFloor } from './places.js';
import { RE2_SHAPES_PART, re2ShapesIn, type Re2Shape } from './room-shapes.js';
import type { Re2RealRoom } from './room-plan.js';
import { re2PartOf, RE2_ROOM_HEADER_BYTES, re2FoundIn, re2ScriptParts } from './scripts.js';

/** Each disc has its own character's rooms, a file each, named by the room's number. */
const FOLDER = { leon: 'PL0/RDT', claire: 'PL1/RDT' } as const;
const ROOM_FILE = /^ROOM([1-7])([0-9A-F]{2})[01]\.RDT/i;

/** A room as its file has it; what stands in the way there is read when it is asked for. */
export interface Re2DiscRoom extends Re2Room {
    readonly shapes: (this: void) => Re2Shape[];
}
export interface Re2DiscStory extends Re2Story {
    readonly rooms: readonly Re2DiscRoom[];
}

/** What stands in the way in a room, of its own part of the file. */
function shapesOf(disc: PsxDisc, lba: number, header: Bytes, size: number): Re2Shape[] {
    const part = re2PartOf(header, RE2_SHAPES_PART, size);
    return part ? re2ShapesIn(new Bytes(disc.readRange(lba, part.to - part.from, part.from))) : [];
}

const STOREYS = Array.from({ length: 16 }, (_, i) => i);
const NOTHING = { isScenarioB: false, cameFrom: 0, entry: 0, hasHappened: (): boolean => false } as const;
/** What a room's page may turn on, one at a time: a platform or the train that has moved, the scenario, the way in. */
const TIMES: readonly Omit<Re2Where, 'stage' | 'room' | 'level'>[] = [false, true].flatMap(isScenarioB => [
    { ...NOTHING, isScenarioB },
    ...Object.values(RE2_STORY).map(mark => ({ ...NOTHING, isScenarioB, hasHappened: (m: number): boolean => m === mark })),
    { ...NOTHING, isScenarioB, entry: 1 },
    { ...NOTHING, isScenarioB, cameFrom: RE2_LIFT_BELOW },
]);
type RoomId = Pick<Re2Room, 'stage' | 'room'>;

/** The room's page with this number, at any time of the story. */
function pageOn(floor: number, { stage, room }: RoomId, level: number): Re2Page | undefined {
    return TIMES.map(time => re2PageOf({ ...time, stage, room, level })).find(page => page.floor === floor);
}

const isSame = (a: RoomId, b: RoomId): boolean => a.stage === b.stage && a.room === b.room;

/**
 * The rooms a page of the game's map has, each with what of it is on that page. A room is the same in every story but for its doors, so
 * they are of all of them, and its shapes of the first that has it.
 */
export function re2RoomsOn(floor: number, stories: readonly Re2DiscStory[]): Re2RealRoom[] {
    const place = re2PlaceOfFloor(floor);
    const all = stories.flatMap(s => s.rooms);
    const ways = all.flatMap(({ stage, room, found }) => found.flatMap(f => (f.kind === 'exit' ? [{ to: f.to, arrives: { ...f.arrives, from: { stage, room } } }] : [])));
    return all.filter((room, i) => all.findIndex(r => isSame(r, room)) === i).flatMap(room => {
        const storeys = STOREYS.filter(level => pageOn(floor, room, level));
        const page = pageOn(floor, room, storeys[0] ?? NaN);
        if (!page) return [];
        const isHere = ({ level }: { readonly level: number }): boolean => storeys.includes(level);
        const leadsUpOrDown: Re2RealRoom['leadsUpOrDown'] = to => {
            const there = re2PageOf({ ...NOTHING, ...to, level: 0 }).floor;
            return there !== floor && re2PlaceOfFloor(there) === place;
        };
        const found = all.filter(r => isSame(r, room)).flatMap(r => r.found).filter(isHere);
        const arrivals = ways.filter(w => isSame(w.to, room)).map(w => w.arrives).filter(isHere);
        return [{ id: { stage: room.stage, room: room.room }, page, shapes: room.shapes(), found, arrivals, leadsUpOrDown }];
    });
}

export function readRe2Story(disc: PsxDisc): Re2DiscStory {
    const build = RE2_BUILDS.find(b => b.id === disc.buildId);
    guard(build !== undefined, `not a disc of Resident Evil 2 that has been read: ${disc.buildId}`);
    const rooms = disc.listDir(FOLDER[build.character]).flatMap(({ name, lba, size }): Re2DiscRoom[] => {
        const [, stage, room] = ROOM_FILE.exec(name) ?? [];
        if (stage === undefined || room === undefined) return [];
        const header = new Bytes(disc.readRange(lba, RE2_ROOM_HEADER_BYTES));
        const parts = re2ScriptParts(header, size).map(({ from, to }) => new Bytes(disc.readRange(lba, to - from, from)));
        return [{ stage: Number(stage) - 1, room: parseInt(room, 16), found: re2FoundIn(parts), shapes: () => shapesOf(disc, lba, header, size) }];
    });
    guard(rooms.length > 0, 'the disc has no rooms');
    return { character: build.character, rooms };
}

/** What the player is told when one of the two discs isn't there. */
export const re2MissingNote = (stories: readonly Re2Story[]): AssetList['notes'] =>
    stories.length > 1 || stories[0] === undefined ? [] : [`The Map marks things and locked doors for ${stories[0].character === 'leon' ? 'Leon' : 'Claire'} only: add the other disc too for both.`];
