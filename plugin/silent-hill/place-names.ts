/*
 * What each place is called, in our own words and the names the guides use. A file with no imports, since
 * `tools/registry-specs.ts` loads it with plain Node.
 */
export const SH_MENUS_ID = 'menus';
/** Four maps no door leads to: named only as what every map is. */
export const UNPLACED = 'somewhere';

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

/** Every place for the registry. The two that share a name with another are told apart by nothing but their id. */
export const SH_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = SH_PLACE_NAMES;
