import { MGS_TOWER, mgsFlightNumber, mgsTowerParts } from '../places.js';
import type { MgsFloor } from './collision.js';
import type { MgsPlacePart, MgsPlaced, MgsPlace } from './place.js';
import { mgsTower, type MgsTower } from './tower.js';

/*
 * A place's floors, from the lowest: each the heights he can stand at on it, in metres. Most places are one, for from
 * above nothing in them hides anything he walks on. The two towers are their own: one flight of the stairs to a floor.
 */
export interface MgsFloorRange {
    readonly name: string;
    /** He is on it from this height, up to the next floor's. */
    readonly from: number;
    readonly to: number;
}
export interface MgsPlaceFloor extends MgsFloorRange {
    readonly id: string;
    readonly parts: readonly MgsPlacePart[];
    readonly placed: readonly MgsPlaced[];
    /** In a tower: which of its parts on the Map this flight is in, and the game's place in the shaft. */
    readonly flight?: { readonly number: number; readonly part: string; readonly partIndex: number };
    /** Nothing lower than this is drawn: in a tower it is another flight's. */
    readonly drawnFrom: number;
}

/** Clear of anything the game has. */
const [BOTTOM_M, TOP_M] = [-100, 100];
const CATWALK = [{ name: 'Ground floor', from: BOTTOM_M }, { name: 'Upper floor', from: 3.2 }] as const;
const UNDER_DUCTS = [{ name: 'Rooms', from: BOTTOM_M }, { name: 'Air duct', from: 3 }] as const;
const HANGAR = [...CATWALK, { name: 'Air duct', from: 6.8 }] as const;

/** Where a place has one floor over another, by our own cut between them. */
const FLOORS: Readonly<Record<string, readonly { readonly name: string; readonly from: number }[]>> = {
    s02a: CATWALK,
    s02b: HANGAR,
    s02c: CATWALK,
    s02d: HANGAR,
    s02e: CATWALK,
    s03a: UNDER_DUCTS,
    s03d: UNDER_DUCTS,
    s03e: UNDER_DUCTS,
    s06a: CATWALK,
    s13a: [{ name: 'Lower floor', from: BOTTOM_M }, { name: 'Upper floor', from: 6 }],
};
/** Where a place of one floor has lids over its rooms, which the game takes off as he goes in, or a roof: drawn up to here. */
const LIDS: Readonly<Record<string, number>> = { s04a: 2.95 };
/** Where he swims, how deep it is. */
const WATER_MM: Readonly<Record<string, number>> = { s00a: 3000 };
export const mgsWaterMm = ({ id }: Pick<MgsPlace, 'id'>): number => WATER_MM[id] ?? 0;
/** Parts that are only a pattern the script copies to where they stand (`placed`): on their own they stand nowhere. */
const PATTERNS: Readonly<Record<string, readonly number[]>> = { s12a: [0x76ae] };

/** Pictures that are only on what is round a place: the snow on the cliffs, cliffs that run out into black, and in B2 a washroom of the floor above, without a door. */
const SCENERY: Readonly<Record<string, readonly number[]>> = { s01a: [0xb3ad], s05a: [0xbaaf], s08a: [0x70e0, 0xd4d2, 0xd86e, 0xd86f, 0xd870, 0xd871, 0x8654] };
/** Where the highest flat floor is laid over the whole place to catch what falls: the top of its rooms, not a way through. */
const CATCHES: readonly string[] = ['s03a', 's03d', 's03e'];
export function mgsWithoutCatch({ id }: Pick<MgsPlace, 'id'>, floors: readonly MgsFloor[]): readonly MgsFloor[] {
    if (!CATCHES.includes(id)) return floors;
    const isAt = ({ corners, isFlat }: MgsFloor, height: number): boolean => isFlat && corners[0][1] === height;
    const highest = floors.reduce((most, { corners, isFlat }) => (isFlat ? Math.max(most, corners[0][1]) : most), -Infinity);
    return floors.filter(floor => !isAt(floor, highest));
}
export const mgsSceneryOf = ({ id }: Pick<MgsPlace, 'id'>): readonly number[] => SCENERY[id] ?? [];

export function mgsFloorsOf(place: Pick<MgsPlace, 'id'>): readonly MgsFloorRange[] {
    const floors = FLOORS[place.id] ?? [{ name: '', from: BOTTOM_M }];
    return floors.map((floor, i) => ({ ...floor, to: floors[i + 1]?.from ?? LIDS[place.id] ?? TOP_M }));
}

/** How far under a flight its own landing hangs. */
const LANDING_M = 1;

const metres = (mm: number): number => mm / 1000;

/** Of a place already counted as one shaft (`mgsWholeShaft`). */
function towerFloors(place: MgsPlace, { parts, flights }: MgsTower): MgsPlaceFloor[] {
    const { flightMm, partFlights, lowMm } = MGS_TOWER;
    const names = mgsTowerParts(place.id);
    const count = partFlights * (parts.length + 1);
    /* the list ends with flights that have nothing in them: the last one drawn reaches over its own landing */
    const last = flights[parts.length - 1] ?? [];
    const highest = partFlights * (parts.length - 1) + last.reduce((at, model, i) => (model === last[last.length - 1] ? at : i), 0);
    return Array.from({ length: count }, (_, flight): MgsPlaceFloor => {
        /* a flight in two parts is the same in both */
        const part = Math.min(parts.length - 1, Math.floor(flight / partFlights));
        const model = flights[part]?.[flight - part * partFlights];
        const own = place.parts.filter(p => p.name === parts[part]);
        const at = lowMm + flight * flightMm;
        const partIndex = names.filter(({ first }) => first <= flight).length - 1;
        return {
            id: `${place.id}-${flight}`,
            name: names[partIndex]?.name ?? '',
            flight: { number: mgsFlightNumber(place.id, flight), part: `${place.id}-${partIndex + 1}`, partIndex },
            from: metres(at),
            drawnFrom: metres(at) - LANDING_M,
            to: metres(at + (flight === highest ? 2 : 1) * flightMm),
            parts: own.map(p => ({ ...p, models: [] })),
            placed: [
                ...(model === undefined ? [] : [{ model, at: [0, at, 0], turn: [0, 0, 0], parts: [] } as const]),
                ...place.placed.filter(p => p.parts.some(name => name === parts[part])),
            ],
        };
    });
}

export function mgsPlaceFloors(place: MgsPlace): MgsPlaceFloor[] {
    const tower = mgsTower(place);
    if (tower) return towerFloors(place, tower);
    const parts = place.parts.filter(part => PATTERNS[place.id]?.includes(part.name) !== true);
    /* the ground of a part is where it is: a copy moved elsewhere is of its pattern */
    const grounds = new Set(parts.flatMap(part => part.models));
    const placed = place.placed.filter(thing => !grounds.has(thing.model));
    const floors = mgsFloorsOf(place);
    return floors.map((floor, i) => ({ ...floor, drawnFrom: -Infinity, id: floors.length === 1 ? place.id : `${place.id}-${i + 1}`, parts, placed }));
}
