import { Bytes, guard, type AssetList } from '@gameslate/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS } from './addresses.js';
import type { Re2Room, Re2Story } from './pins.js';
import { RE2_ROOM_HEADER_BYTES, re2FoundIn, re2ScriptParts } from './scripts.js';

/** Each disc has its own character's rooms, a file each, named by the room's number. */
const FOLDER = { leon: 'PL0/RDT', claire: 'PL1/RDT' } as const;
const ROOM_FILE = /^ROOM([1-7])([0-9A-F]{2})[01]\.RDT/i;

export function readRe2Story(disc: PsxDisc): Re2Story {
    const build = RE2_BUILDS.find(b => b.id === disc.buildId);
    guard(build !== undefined, `not a disc of Resident Evil 2 that has been read: ${disc.buildId}`);
    const rooms = disc.listDir(FOLDER[build.character]).flatMap(({ name, lba, size }): Re2Room[] => {
        const [, stage, room] = ROOM_FILE.exec(name) ?? [];
        if (stage === undefined || room === undefined) return [];
        const header = new Bytes(disc.readRange(lba, RE2_ROOM_HEADER_BYTES));
        const parts = re2ScriptParts(header, size).map(({ from, to }) => new Bytes(disc.readRange(lba, to - from, from)));
        return [{ stage: Number(stage) - 1, room: parseInt(room, 16), found: re2FoundIn(parts) }];
    });
    guard(rooms.length > 0, 'the disc has no rooms');
    return { character: build.character, rooms };
}

/** What the player is told when one of the two discs isn't there. */
export const re2MissingNote = (stories: readonly Re2Story[]): AssetList['notes'] =>
    stories.length > 1 || stories[0] === undefined ? [] : [`The Map marks things and locked doors for ${stories[0].character === 'leon' ? 'Leon' : 'Claire'} only: add the other disc too for both.`];
