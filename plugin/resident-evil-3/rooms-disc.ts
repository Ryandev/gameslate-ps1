import { Bytes, extent, guard, guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { readRe3Places, re3ProgramOf, RE3_STAGES, type Re3Places, type Re3RoomId } from './program.js';
import { RE3_SHAPES_PART, re3ShapesIn, type Re3Shape } from './room-shapes.js';
import { re3ScriptsIn, RE3_SCRIPTS_PART, type Re3Script } from './scripts.js';
import { readRe3Sheets, type Re3Sheets } from './sheets.js';

/*
 * The rooms on the player's disc, a file each, named by the room's number. A file is a pack of parts, and the room's own is one of them.
 */
const FOLDER = 'CD_DATA/STAGE';
const ROOM_FILE = /^R([1-7])([0-9A-F]{2})\.ARD/i;
const MAP_FILE = 'CD_DATA/ETC/MAP_U.MAP';
const SECTOR = 0x800;
/** The pack's list: how many parts, and the size and kind of each. Each part begins on a sector. */
const PACK = { count: 4, first: 8, bytes: 8, most: (SECTOR - 8) / 8, kindBits: 0xffff, room: 0 } as const;
const HEADER = { parts: 8, count: 23 } as const;

export interface Re3DiscRoom extends Re3RoomId, Re3Script {
    readonly shapes: readonly Re3Shape[];
}

function roomPart(pack: Bytes): Bytes {
    const count = pack.readUInt32LE(PACK.count);
    guard(count > 0 && count <= PACK.most, () => `a pack of ${count} parts`);
    let from = SECTOR;
    for (let i = 0; i < count; i++) {
        const [size, kind] = [pack.readUInt32LE(PACK.first + i * PACK.bytes), pack.readUInt32LE(PACK.first + 4 + i * PACK.bytes)];
        guard(from + size <= pack.length, 'a part of a pack goes past its end');
        if ((kind & PACK.kindBits) === PACK.room) return pack.subarray(from, from + size);
        from += Math.ceil(size / SECTOR) * SECTOR;
    }
    throw new Error('a pack has no room in it');
}

export function re3RoomIn(pack: Uint8Array): Omit<Re3DiscRoom, keyof Re3RoomId> {
    const room = roomPart(new Bytes(pack));
    const parts = Array.from({ length: HEADER.count }, (_, i) => room.readUInt32LE(HEADER.parts + 4 * i));
    const partOf = (part: number): Bytes => {
        const from = parts[part] ?? 0;
        guard(from > 0 && from < room.length, () => `a room has no part ${part}`);
        return room.subarray(from, extent([room.length, ...parts.filter(at => at > from)], 'where a part may end').min);
    };
    return { ...re3ScriptsIn(partOf(RE3_SCRIPTS_PART)), shapes: re3ShapesIn(partOf(RE3_SHAPES_PART)) };
}

export interface Re3Disc {
    readonly places: Re3Places;
    readonly sheets: Re3Sheets;
    readonly rooms: readonly Re3DiscRoom[];
}

export function readRe3Disc(disc: PsxDisc): Re3Disc {
    const program = re3ProgramOf(disc);
    const map = disc.findFile(MAP_FILE);
    guardNotNull(map, 'the disc has no file of the map');
    const rooms = Array.from({ length: RE3_STAGES }, (_, stage) => stage).flatMap(stage =>
        disc.listDir(`${FOLDER}${stage + 1}`).flatMap(({ name, lba, size }): Re3DiscRoom[] => {
            const number = ROOM_FILE.exec(name)?.[2];
            return number === undefined ? [] : [{ stage, room: parseInt(number, 16), ...re3RoomIn(disc.readRange(lba, size)) }];
        }));
    guard(rooms.length > 0, 'the disc has no rooms');
    return { places: readRe3Places(program), sheets: readRe3Sheets(disc.readRange(map.lba, map.size), program), rooms };
}
