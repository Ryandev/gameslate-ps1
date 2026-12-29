/* `.ts`: `tools/registry-specs.ts` runs this file under plain Node, which finds no `.js` */
import type { WaysIn } from '../ways-in.js';
import { CT_ROOM_PLACES, CT_WORLD_PIN_NAMES } from './rooms.ts';

/*
 * All 8 Era World Maps (`0x1F0..0x1F7`) and the places that hold all 496 Field map IDs
 * (`0x000..0x1EF`, `rooms.ts`) in Chrono Trigger (`SLUS-01363`).
 */

export type CtEraId =
    | '1000-ad'
    | '600-ad'
    | '2300-ad'
    | '65000000-bc'
    | '12000-bc-dark-ages'
    | '12000-bc-zeal'
    | '1999-ad'
    | '12000-bc-antiquity'
    | 'end-of-time';

export interface CtEraWorldSpec {
    readonly id: Exclude<CtEraId, 'end-of-time'>;
    readonly mapId: number;
    readonly eraIndex: number; // 0..7 (`mapId - 0x1F0`)
    readonly name: string;
    readonly shortLabel: string;
}

export interface CtFieldLocationSpec {
    readonly id: string;
    readonly name: string;
    readonly era: CtEraId;
    readonly kind: 'town' | 'dungeon' | 'time_gate';
    readonly mapIds: readonly number[];
}

export const CT_ERA_WORLDS: readonly CtEraWorldSpec[] = [
    {
        id: '1000-ad',
        mapId: 0x1f0,
        eraIndex: 0,
        name: '1000 A.D. — Present',
        shortLabel: '1000 A.D.',
    },
    {
        id: '600-ad',
        mapId: 0x1f1,
        eraIndex: 1,
        name: '600 A.D. — Middle Ages',
        shortLabel: '600 A.D.',
    },
    {
        id: '2300-ad',
        mapId: 0x1f2,
        eraIndex: 2,
        name: '2300 A.D. — Future',
        shortLabel: '2300 A.D.',
    },
    {
        id: '65000000-bc',
        mapId: 0x1f3,
        eraIndex: 3,
        name: '65,000,000 B.C. — Prehistory',
        shortLabel: '65,000,000 B.C.',
    },
    {
        id: '12000-bc-dark-ages',
        mapId: 0x1f4,
        eraIndex: 4,
        name: '12,000 B.C. — Dark Ages',
        shortLabel: '12,000 B.C.',
    },
    {
        id: '12000-bc-zeal',
        mapId: 0x1f5,
        eraIndex: 5,
        name: '12,000 B.C. — Kingdom of Zeal',
        shortLabel: 'Zeal (12,000 B.C.)',
    },
    {
        id: '1999-ad',
        mapId: 0x1f7,
        eraIndex: 7,
        name: '1999 A.D. — Apocalypse',
        shortLabel: '1999 A.D.',
    },
    {
        id: '12000-bc-antiquity',
        mapId: 0x1f6,
        eraIndex: 6,
        name: '12,000 B.C. — Last Village',
        shortLabel: 'Last Village (12,000 B.C.)',
    },
];

export const CT_FIELD_LOCATIONS: readonly CtFieldLocationSpec[] = CT_ROOM_PLACES.map(
    ({ rooms, ...place }) => ({ ...place, mapIds: rooms.map(([mapId]) => mapId) }),
);

export interface CtResolvedPlace {
    readonly id: string;
    readonly name: string;
    readonly era: CtEraId;
    readonly eraLabel: string;
    readonly isOverworld: boolean;
}

const ERA_LABELS: Readonly<Record<CtEraId, string>> = {
    '1000-ad': '1000 A.D.',
    '600-ad': '600 A.D.',
    '2300-ad': '2300 A.D.',
    '65000000-bc': '65,000,000 B.C.',
    '12000-bc-dark-ages': '12,000 B.C.',
    '12000-bc-zeal': 'Zeal (12,000 B.C.)',
    '1999-ad': '1999 A.D.',
    '12000-bc-antiquity': 'Last Village (12,000 B.C.)',
    'end-of-time': 'End of Time',
};

const MAP_ID_TO_PLACE = new Map<number, CtResolvedPlace>();
for (const w of CT_ERA_WORLDS) {
    MAP_ID_TO_PLACE.set(w.mapId, {
        id: w.id,
        name: w.name,
        era: w.id,
        eraLabel: w.shortLabel,
        isOverworld: true,
    });
}
for (const loc of CT_FIELD_LOCATIONS) {
    const resolved: CtResolvedPlace = {
        id: loc.id,
        name: loc.name,
        era: loc.era,
        eraLabel: ERA_LABELS[loc.era],
        isOverworld: false,
    };
    for (const m of loc.mapIds) {
        MAP_ID_TO_PLACE.set(m, resolved);
    }
}

/** The place a map id belongs to, or undefined when no place lists it. */
export function findCtPlaceForMapId(mapId: number): CtResolvedPlace | undefined {
    return MAP_ID_TO_PLACE.get(mapId & 0x01ff);
}

/** As `findCtPlaceForMapId`, but a live map id no place lists throws: the table or the read is wrong. */
export function getCtPlaceForMapId(mapId: number): CtResolvedPlace {
    const place = findCtPlaceForMapId(mapId);
    if (!place) throw new Error(`chrono-trigger: map 0x${mapId.toString(16)} is in no place`);
    return place;
}

const ROOM_TITLES: ReadonlyMap<number, string> = new Map(CT_ROOM_PLACES.flatMap(p => p.rooms));

/** What a field room is called on the Map's levels and doors. */
export function ctRoomTitle(mapId: number): string {
    const title = ROOM_TITLES.get(mapId & 0x01ff);
    if (title === undefined) throw new Error(`chrono-trigger: map 0x${mapId.toString(16)} has no title`);
    return title;
}

/**
 * What a world's map calls the place a door on it opens on: a building or a place, never the room
 * or floor behind the door, nor which of two alike it is, which the pin's own spot shows.
 */
export function ctWorldPinName(mapId: number): string {
    const [name = ''] = ctRoomTitle(mapId).split(',');
    return CT_WORLD_PIN_NAMES.get(mapId) ?? name.replace(/( West| East)? Entrance$/, '');
}

export const CT_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = Object.fromEntries([
    ...CT_ERA_WORLDS.map(w => [w.id, w.name] as const),
    ...CT_FIELD_LOCATIONS.map(l => [l.id, l.name] as const),
]);

const PLACE_NAME_BY_ID: Readonly<Record<string, string>> = CT_REGISTRY_LOCATIONS;

export function ctLocationName(locationId: string | undefined): string {
    if (!locationId || locationId === 'menus') return 'Menus';
    return PLACE_NAME_BY_ID[locationId] ?? locationId;
}

/*
 * The way in to a step's place on its era's map, where it is where the step starts (NEXT-01). Left out: the
 * Cursed Woods and the Giant's Claw, whose steps begin elsewhere, and a place with more ways in than one.
 */
export const CT_WAYS_IN: WaysIn = {
    'leene-square': 'Millennial Fair',
    'guardia-castle-600': 'Guardia Castle',
    cathedral: 'Cathedral',
    'guardia-castle-1000': 'Guardia Castle',
    'arris-dome': 'Arris Dome',
    'keepers-dome-death-peak': "Keeper's Dome",
    'ozzies-fort': "Ozzie's Fort",
    'geno-dome': 'Geno Dome',
};
