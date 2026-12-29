import { CONSTANTS } from './decomp-addresses.js';
import { SH_MENUS_ID, SH_PLACE_NAMES, UNPLACED } from './place-names.js';
import type { ShMark } from './story.js';

export { SH_MENUS_ID, SH_PLACE_NAMES };

/*
 * The game's 43 maps as places (`place-names.ts`). A map is one of the
 * decomp's `MapIdx_` numbers (`include/bodyprog/map/map.h`); what each is comes from the places,
 * people and things in its own folder there (`src/maps/`). A place in its changed form is a place of
 * its own, since it shows how far the story is.
 */
export type ShPlace = keyof typeof SH_PLACE_NAMES;

const MAPS: readonly (readonly [map: number, place: ShPlace])[] = [
    [CONSTANTS.MapIdx_MAP0_S00, 'old-town-start'],
    [CONSTANTS.MapIdx_MAP0_S01, 'cafe'],
    [CONSTANTS.MapIdx_MAP0_S02, 'old-town-indoors'],
    [CONSTANTS.MapIdx_MAP1_S00, 'school'],
    [CONSTANTS.MapIdx_MAP1_S01, 'school'],
    [CONSTANTS.MapIdx_MAP1_S02, 'school-other'],
    [CONSTANTS.MapIdx_MAP1_S03, 'school-other'],
    [CONSTANTS.MapIdx_MAP1_S04, UNPLACED],
    [CONSTANTS.MapIdx_MAP1_S05, 'school-boiler'],
    [CONSTANTS.MapIdx_MAP1_S06, 'school-after'],
    [CONSTANTS.MapIdx_MAP2_S00, 'old-town'],
    [CONSTANTS.MapIdx_MAP2_S01, 'church'],
    [CONSTANTS.MapIdx_MAP2_S02, 'central'],
    [CONSTANTS.MapIdx_MAP2_S03, UNPLACED],
    [CONSTANTS.MapIdx_MAP2_S04, 'police'],
    [CONSTANTS.MapIdx_MAP3_S00, 'hospital'],
    [CONSTANTS.MapIdx_MAP3_S01, 'hospital'],
    [CONSTANTS.MapIdx_MAP3_S02, 'hospital-other'],
    [CONSTANTS.MapIdx_MAP3_S03, 'hospital-other'],
    [CONSTANTS.MapIdx_MAP3_S04, 'hospital-other'],
    [CONSTANTS.MapIdx_MAP3_S05, 'hospital-other'],
    [CONSTANTS.MapIdx_MAP3_S06, 'hospital-after'],
    [CONSTANTS.MapIdx_MAP4_S00, UNPLACED],
    [CONSTANTS.MapIdx_MAP4_S01, 'antique-shop'],
    [CONSTANTS.MapIdx_MAP4_S02, 'central-other'],
    [CONSTANTS.MapIdx_MAP4_S03, 'town-center'],
    [CONSTANTS.MapIdx_MAP4_S04, 'hospital-visit'],
    [CONSTANTS.MapIdx_MAP4_S05, 'rooftop'],
    [CONSTANTS.MapIdx_MAP4_S06, UNPLACED],
    [CONSTANTS.MapIdx_MAP5_S00, 'sewers'],
    [CONSTANTS.MapIdx_MAP5_S01, 'resort'],
    [CONSTANTS.MapIdx_MAP5_S02, 'resort-indoors'],
    [CONSTANTS.MapIdx_MAP5_S03, 'motel'],
    [CONSTANTS.MapIdx_MAP6_S00, 'resort-other'],
    [CONSTANTS.MapIdx_MAP6_S01, 'boat'],
    [CONSTANTS.MapIdx_MAP6_S02, 'lighthouse'],
    [CONSTANTS.MapIdx_MAP6_S03, 'lake-sewers'],
    [CONSTANTS.MapIdx_MAP6_S04, 'amusement-park'],
    [CONSTANTS.MapIdx_MAP6_S05, UNPLACED],
    [CONSTANTS.MapIdx_MAP7_S00, 'nowhere'],
    [CONSTANTS.MapIdx_MAP7_S01, 'nowhere'],
    [CONSTANTS.MapIdx_MAP7_S02, 'nowhere'],
    [CONSTANTS.MapIdx_MAP7_S03, 'nowhere-end'],
];

const PLACE_OF_MAP: ReadonlyMap<number, ShPlace> = new Map(MAPS);

/** The place a map number is, or undefined for one the game hasn't got. */
export const shPlaceOf = (map: number): ShPlace | undefined => PLACE_OF_MAP.get(map);

/** The maps that are a place of the story. The game has four more, which no door leads to. */
export const SH_PLACED_MAPS: readonly number[] = MAPS.flatMap(([map, place]) => (place === UNPLACED ? [] : [map]));

export const isShPlace = (id: string): id is ShPlace => Object.hasOwn(SH_PLACE_NAMES, id);

/**
 * The mark that shows each place was been to, for a device that wasn't there: the first the story can't go on
 * without, found in that place or past it. The save never takes a mark back. A place without one is the last there is.
 */
export const SH_PLACE_REACHED: Partial<Readonly<Record<ShPlace, ShMark>>> = {
    'old-town-start': 'reachedCafe',
    cafe: 'reachedCafe',
    'old-town': 'backDoorOpen',
    'old-town-indoors': 'backDoorOpen',
    school: 'silverMedallion',
    'school-other': 'classroomKey',
    'school-boiler': 'churchMarked',
    'school-after': 'churchMarked',
    church: 'drawbridgeKey',
    central: 'basementKey',
    hospital: 'basementKey',
    'hospital-other': 'examinationRoomKey',
    'hospital-after': 'antiqueShopKey',
    'antique-shop': 'askedForWay',
    'central-other': 'askedForWay',
    'town-center': 'askedForWay',
    'hospital-visit': 'askedForWay',
    rooftop: 'reachedWaterworks',
    sewers: 'sewerKey',
    resort: 'lighthouseMarked',
    'resort-other': 'lighthouseMarked',
    boat: 'lighthouseMarked',
    lighthouse: 'lighthouseDone',
    'lake-sewers': 'hagithKey',
    'amusement-park': 'hagithKey',
    nowhere: 'hagithKey',
};
