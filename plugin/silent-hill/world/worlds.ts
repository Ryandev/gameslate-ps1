import { SH_PLACED_MAPS, shPlaceOf, type ShPlace } from '../places.js';

/*
 * The places drawn from the game's world. Several of the game's maps are the same squares at another time of the story,
 * or another part of one building: those are one world, and a door from one to another stays in it.
 */
export type ShWorldKind =
    /** Squares he walks from one into the next under the open sky, with yards and houses behind them. */
    | 'streets'
    /** The same with nothing at all where the houses were. */
    | 'streets-over-nothing'
    /** Floors that each have a plan on paper. */
    | 'building'
    /** The same, but its floors lie beside one another and not one over another. */
    | 'levels'
    /** Rooms a door or two in from the street, with no plan of their own: a room is a square, put where its door is. */
    | 'indoors'
    /** Grounds with no paper at all: they lie as on the disc, in parts that aren't joined. */
    | 'grounds'
    /** Rooms with no paper at all, whose doors lead where they can't: each is drawn alone, with what is a door away round it. */
    | 'nowhere';

export interface ShSharedWorld {
    readonly id: string;
    readonly places: readonly ShPlace[];
    readonly kind: ShWorldKind;
    /** Its own pixels can't be read from above: near black gratings, with holes in them, over nothing. */
    readonly isOutlineOnly?: true;
}
export const SH_SHARED_WORLDS: readonly ShSharedWorld[] = [
    { id: 'old-town', places: ['old-town-start', 'cafe', 'old-town'], kind: 'streets' },
    { id: 'old-town-indoors', places: ['old-town-indoors'], kind: 'indoors' },
    { id: 'church', places: ['church'], kind: 'indoors' },
    { id: 'school', places: ['school', 'school-after'], kind: 'building' },
    { id: 'school-other', places: ['school-other', 'school-boiler'], kind: 'building' },
    { id: 'central', places: ['central'], kind: 'streets' },
    { id: 'police', places: ['police'], kind: 'indoors' },
    { id: 'hospital', places: ['hospital', 'hospital-after'], kind: 'building' },
    { id: 'hospital-other', places: ['hospital-other', 'hospital-visit'], kind: 'building' },
    { id: 'antique-shop', places: ['antique-shop'], kind: 'indoors' },
    { id: 'central-other', places: ['central-other', 'town-center', 'rooftop'], kind: 'streets-over-nothing' },
    { id: 'sewers', places: ['sewers'], kind: 'levels' },
    { id: 'resort', places: ['resort'], kind: 'streets' },
    { id: 'resort-indoors', places: ['resort-indoors'], kind: 'indoors' },
    { id: 'motel', places: ['motel'], kind: 'indoors' },
    { id: 'resort-other', places: ['resort-other', 'lighthouse'], kind: 'streets-over-nothing', isOutlineOnly: true },
    { id: 'boat', places: ['boat'], kind: 'indoors' },
    { id: 'lake-sewers', places: ['lake-sewers'], kind: 'levels' },
    { id: 'amusement-park', places: ['amusement-park'], kind: 'grounds', isOutlineOnly: true },
    { id: 'nowhere', places: ['nowhere'], kind: 'nowhere' },
    { id: 'nowhere-end', places: ['nowhere-end'], kind: 'nowhere' },
];

export const hasShPaper = ({ kind }: Pick<ShSharedWorld, 'kind'>): boolean => kind !== 'grounds' && kind !== 'nowhere';
/** Out of doors, where the ground itself is what he walks on. */
export const isShStreets = ({ kind }: ShSharedWorld): boolean => kind === 'streets' || kind === 'streets-over-nothing' || kind === 'grounds';
/** Each square is a room of its own, and the Map shows the one he is in and those a door away. */
export const isShByRoom = ({ kind }: ShSharedWorld): boolean => kind === 'indoors' || !hasShPaper({ kind });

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
