import { CONSTANTS } from './decomp-addresses.js';

/*
 * The game's 43 maps as places, in our own words and the names the guides use. A map is one of the
 * decomp's `MapIdx_` numbers (`include/bodyprog/map/map.h`); what each is comes from the places,
 * people and things in its own folder there (`src/maps/`). A place in its changed form is a place of
 * its own, since it shows how far the story is.
 */
export const SH_MENUS_ID = 'menus';
/** Four maps no door leads to: named only as what every map is. */
const UNPLACED = 'somewhere';

export const SH_PLACE_NAMES = {
    [SH_MENUS_ID]: 'Title screen',
    [UNPLACED]: 'Silent Hill',
    'old-town-start': 'Old Silent Hill',
    cafe: 'The café',
    'old-town': 'Old Silent Hill',
    'old-town-indoors': 'Indoors, Old Silent Hill',
    school: 'Midwich Elementary School',
    'school-other': 'Midwich Elementary School, changed',
    'school-boiler': 'The boiler room',
    'school-after': 'Midwich Elementary School',
    church: 'Balkan Church',
    central: 'Central Silent Hill',
    police: 'Police station',
    hospital: 'Alchemilla Hospital',
    'hospital-other': 'Alchemilla Hospital, changed',
    'hospital-after': 'Alchemilla Hospital',
    'antique-shop': 'Green Lion antique shop',
    'central-other': 'Central Silent Hill, changed',
    'town-center': 'Town Center',
    'hospital-visit': 'Alchemilla Hospital, changed',
    rooftop: 'The rooftop',
    sewers: 'The sewers',
    resort: 'Resort area',
    'resort-indoors': 'Indoors, resort area',
    motel: 'Motel',
    'resort-other': 'Resort area, changed',
    boat: 'The boat',
    lighthouse: 'Lighthouse',
    'lake-sewers': 'The sewers by the lake',
    'amusement-park': 'Amusement park',
    nowhere: 'Nowhere',
    'nowhere-end': 'Nowhere, below',
} as const;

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

export const isShPlace = (id: string): id is ShPlace => Object.hasOwn(SH_PLACE_NAMES, id);
