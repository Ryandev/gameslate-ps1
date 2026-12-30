import { Bytes, guard, type AssetList } from '@gameslate/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS } from './addresses.js';
import type { Re2Room, Re2Story } from './pins.js';
import { re2PageOf, type Re2Page } from './pages.js';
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
/** The rooms a page of the game's map has, each with what of it is on that page. */
export function re2RoomsOn(floor: number, { rooms }: Re2DiscStory): Re2RealRoom[] {
    const pageAt = (room: Pick<Re2Room, 'stage' | 'room'>, level: number): Re2Page => re2PageOf({ ...room, level, isScenarioB: false, cameFrom: 0, entry: 0, hasHappened: () => false });
    return rooms.flatMap(room => {
        const storeys = STOREYS.filter(level => pageAt(room, level).floor === floor);
        const [first] = storeys;
        if (first === undefined) return [];
        const leadsUpOrDown: Re2RealRoom['leadsUpOrDown'] = to => {
            const there = pageAt(to, 0).floor;
            return there !== floor && re2PlaceOfFloor(there) === re2PlaceOfFloor(floor);
        };
        const above = room.found.find(f => f.level > first && !storeys.includes(f.level) && re2PlaceOfFloor(pageAt(room, f.level).floor) === re2PlaceOfFloor(floor));
        return [{ id: room, page: pageAt(room, first), shapes: room.shapes(), found: room.found.filter(f => storeys.includes(f.level)), leadsUpOrDown, goesUpTo: above?.level ?? null }];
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
