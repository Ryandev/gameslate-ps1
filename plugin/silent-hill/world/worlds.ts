import { SH_PLACED_MAPS, shPlaceOf, type ShPlace } from '../places.js';

/*
 * The places drawn from the game's world. Several of the game's maps are the same squares at another time of the story,
 * or another part of one building: those are one world, and a door from one to another stays in it.
 */
export interface ShSharedWorld {
    readonly id: string;
    readonly places: readonly ShPlace[];
    /** Streets have a road with no floor of its own, and houses with nothing in them. */
    readonly isStreets: boolean;
}
export const SH_SHARED_WORLDS: readonly ShSharedWorld[] = [
    { id: 'old-town', places: ['old-town-start', 'cafe', 'old-town'], isStreets: true },
    { id: 'school', places: ['school', 'school-after'], isStreets: false },
    { id: 'school-other', places: ['school-other', 'school-boiler'], isStreets: false },
];

export interface ShMapOfPlace {
    readonly map: number;
    readonly place: ShPlace;
}
const PLACED: readonly ShMapOfPlace[] = SH_PLACED_MAPS.flatMap(map => {
    const place = shPlaceOf(map);
    return place === undefined ? [] : [{ map, place }];
});

export const shWorldOf = (place: ShPlace): ShSharedWorld | undefined => SH_SHARED_WORLDS.find(world => world.places.includes(place));
export const shMapsOf = ({ places }: ShSharedWorld): readonly ShMapOfPlace[] => PLACED.filter(({ place }) => places.includes(place));

/** The maps of a map's world, itself among them; none for a place that isn't drawn from the world. */
export function shTogether(map: number): readonly ShMapOfPlace[] {
    const place = shPlaceOf(map);
    const world = place === undefined ? undefined : shWorldOf(place);
    return world ? shMapsOf(world) : [];
}
