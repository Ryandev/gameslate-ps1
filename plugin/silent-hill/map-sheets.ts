import { CONSTANTS } from './decomp-addresses.js';
import type { ShMapEvent, ShPoint } from './map-tables.js';
import { shPlaceOf } from './places.js';
import { shOwnSheet } from './sheet-maps.js';
import { shSheetsOf } from './sheet-numbers.js';

/*
 * Which sheet a spot is on. The game keeps no such list: it puts a sheet on show as he comes through a door, and
 * leaves it up until another door changes it. So the doors are followed from room to room, each room being one
 * 40 m block of the world, the size the map screen counts the school's and the hospital's rooms in (`sheets/arrow.ts`).
 */
const ROOM_M = 40;

export type ShMaps = ReadonlyMap<number, readonly ShMapEvent[]>;

const roomOf = (map: number, { x, z }: Pick<ShPoint, 'x' | 'z'>): string => `${map}:${Math.floor(x / ROOM_M)}:${Math.floor(z / ROOM_M)}`;
const mapOfRoom = (room: string): number => Number(room.split(':')[0]);

interface Door {
    /** Null: a scene takes him there from wherever he is. */
    readonly from: string | null;
    readonly to: string;
    readonly toMap: number;
    /** The new place's own number for the sheet the door puts up; undefined when it leaves the one there is, or puts up another place's. */
    readonly sheet: number | undefined;
    readonly leaves: boolean;
}

const ownSheet = (map: number, sheet: number): number | undefined => {
    const place = shPlaceOf(map);
    return place === undefined ? undefined : shOwnSheet(place, sheet);
};

function doorsOf(maps: ShMaps): Door[] {
    return [...maps].flatMap(([map, events]) =>
        events.flatMap(({ at, to, state, toMap }): Door[] => {
            if (to === null) return [];
            const next = state === CONSTANTS.SysState_LoadOverlay ? toMap : map;
            return [{ from: at && roomOf(map, at), to: roomOf(next, to), toMap: next, sheet: ownSheet(next, to.sheet), leaves: to.sheet === 0 }];
        }),
    );
}

/** Every sheet each room can be on, as the doors set it or carry it over. */
function sheetsByRoom(doors: readonly Door[]): ReadonlyMap<string, ReadonlySet<number>> {
    const rooms = new Map<string, Set<number>>();
    /* true when it wasn't known: the doors are gone round until nothing is new */
    const add = (room: string, sheet: number): boolean => {
        const known = rooms.get(room) ?? new Set();
        rooms.set(room, known);
        return known.size < known.add(sheet).size;
    };
    for (const { to, sheet } of doors) if (sheet !== undefined) add(to, sheet);
    for (let isNew = true; isNew; ) {
        isNew = false;
        for (const { from, to, toMap, leaves } of doors)
            if (leaves && from !== null)
                for (const carried of [...(rooms.get(from) ?? [])]) {
                    const sheet = ownSheet(toMap, carried);
                    if (sheet !== undefined && add(to, sheet)) isNew = true;
                }
    }
    return rooms;
}

const onlyOne = (sheets: Iterable<number>): number | undefined => {
    const [only, ...more] = new Set(sheets);
    return more.length === 0 ? only : undefined;
};

type OnMap<Found> = (map: number, point: Pick<ShPoint, 'x' | 'z'>) => Found;

/** Every sheet a spot of a map can be on: several for a lift or a stair, none where the doors leave it open. */
export function shSheetsFinder(maps: ShMaps): OnMap<readonly number[]> {
    const doors = doorsOf(maps);
    const rooms = sheetsByRoom(doors);
    const inMap = (map: number): number[] => [...rooms].flatMap(([room, sheets]) => (mapOfRoom(room) === map ? [...sheets] : []));
    /* a door into the map from a room no sheet is known of could bring any */
    const isOpen = (map: number): boolean => doors.some(({ from, toMap, leaves }) => toMap === map && leaves && from !== null && mapOfRoom(from) !== map && !rooms.has(from));
    return (map, point) => {
        const place = shPlaceOf(map);
        const own = place === undefined ? [] : shSheetsOf(place);
        if (own.length <= 1) return own;
        const here = rooms.get(roomOf(map, point));
        if (here) return [...here];
        const only = isOpen(map) ? undefined : onlyOne(inMap(map));
        return only === undefined ? [] : [only];
    };
}

/**
 * The sheet a spot of a map is on, or undefined where the doors leave it open: a room they lead to on two sheets,
 * or one that none leads to in a map that has several.
 */
export function shSheetFinder(maps: ShMaps): OnMap<number | undefined> {
    const sheetsAt = shSheetsFinder(maps);
    return (map, point) => onlyOne(sheetsAt(map, point));
}
