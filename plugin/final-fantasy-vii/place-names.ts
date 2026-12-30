/*
 * What the Map calls a field. The game's menu shows a place's name, set by the field's own script; a
 * field that sets none keeps the last one there. Such a field goes by the field beside it, whose
 * name comes from the player's disc, or by our own words where the game names nothing near it.
 */
const GOES_BY: ReadonlyMap<number, number> = new Map([
    [68, 73], [69, 73], [127, 126], [134, 133], [135, 133], [136, 133], [147, 146], [244, 243],
    [261, 260], [272, 271], [275, 274], [276, 282], [279, 282], [280, 282], [281, 282], [283, 282],
    [285, 282], [286, 282], [287, 282], [288, 282], [289, 282], [294, 282], [295, 282], [306, 304],
    [325, 324], [405, 406], [430, 429], [435, 434], [438, 439], [442, 441], [466, 467], [476, 479],
    [480, 479], [481, 482], [485, 484], [498, 497], [504, 502], [508, 505], [528, 527], [545, 544],
    [552, 551], [575, 579], [581, 579], [582, 579], [613, 612], [631, 632], [639, 638], [642, 641],
    [643, 641], [644, 641], [648, 647], [669, 668], [707, 706], [715, 712], [716, 712], [767, 766],
    [773, 411], [774, 551], [777, 766], [779, 731], [780, 304], [781, 146], [783, 304], [784, 282],
    [785, 304],
]);

const OUR_WORDS: ReadonlyMap<number, string> = new Map([
    [187, 'Aeris’s garden'],
    [188, 'Aeris’s house, downstairs'],
    [189, 'Aeris’s house, downstairs'],
    [190, 'Aeris’s house, upstairs'],
    [277, 'Truck'],
    [278, 'Truck'],
    [468, 'Corel'],
    [469, 'Corel'],
    [470, 'Corel'],
    [483, 'Corel'],
    [513, 'Lift'],
    [723, 'Lifestream'],
    [724, 'Lifestream'],
    [742, 'Midgar'],
]);

/** What the World Map calls a place whose first field has a narrower name: the town, not the corner of it one enters. */
export const FF7_WORLD_WORDS: ReadonlyMap<number, string> = new Map([
    [170, 'Midgar'],
    [353, 'Fort Condor'],
    [428, 'Junon'],
]);

/** The six rooms both reactors share: which of the two is a thing the story tells. */
const REACTOR_ROOMS: ReadonlySet<number> = new Set([121, 122, 123, 124, 125, 131]);

/** Of a field that has two names, the one the player meets first, by its place in the script. The other would tell what is to come. */
const MET_FIRST: ReadonlyMap<number, number> = new Map([[80, 0], [139, 1], [149, 1], [523, 0]]);
/** The fields whose two names are settled above. */
export const FF7_TWICE_NAMED: readonly number[] = [...REACTOR_ROOMS, ...MET_FIRST.keys()];

/** The fields that go by another's name, and whose. */
export const FF7_NAMED_AFTER: readonly (readonly [number, number])[] = [...GOES_BY];

/**
 * Names the disc misspells, or sets unlike the ones beside them, and what the Map says instead (FF7-24).
 * `fields.disc.test.ts` holds each to the disc, and looks for more of the same.
 */
export const FF7_SPELLINGS: ReadonlyMap<string, string> = new Map([
    ['Bottom of Nothern Cave', 'Bottom of Northern Cave'],
    ['Inside Nothern Cave', 'Inside Northern Cave'],
    ['Canon', 'Cannon'],
    ['Shin-Ra Building 70f', 'Shinra Bldg. 70f.'],
    ['Shinra Bldg.66f.', 'Shinra Bldg. 66f.'],
    ['Shinra Bldg.67f.', 'Shinra Bldg. 67f.'],
    ['Shinra Bldg.68f.', 'Shinra Bldg. 68f.'],
    ['Corneo Hall,1f.', 'Corneo Hall, 1f.'],
    ['Corneo Hall,2f.', 'Corneo Hall, 2f.'],
    ['Junon branch,(ext.)', 'Junon Branch (ext.)'],
    ['Nibel Reactor(Int.)', 'Nibel Reactor (Int.)'],
    ['Mideel,Clinic', 'Mideel, Clinic'],
    ['Mideel,House1', 'Mideel, House 1'],
    ['Mideel,House2', 'Mideel, House 2'],
    ['Mideel,Item Store', 'Mideel, Item Store'],
    ['Mideel,Materia Store', 'Mideel, Materia Store'],
    ['Mideel,Weapon Store', 'Mideel, Weapon Store'],
    ['Wutai. Da-chao Statue', 'Wutai, Da-chao Statue'],
    ['church in the slums', 'Church in the slums'],
    ['deck', 'Deck'],
    ['sector 0', 'Sector 0'],
    ['top of the mountain', 'Top of the mountain'],
]);

/** A field's name, the first one where the story changes it; its number where nothing names it. `namesOf` reads what a field's script sets. */
export function ff7PlaceName(field: number, namesOf: (field: number) => readonly string[]): string {
    const own = namesOf(field);
    const beside = GOES_BY.get(field);
    const names = own.length > 0 || beside === undefined ? own : namesOf(beside);
    if (REACTOR_ROOMS.has(field)) return 'Mako Reactor';
    const onDisc = names[MET_FIRST.get(field) ?? 0];
    if (onDisc !== undefined) return FF7_SPELLINGS.get(onDisc) ?? onDisc;
    return OUR_WORDS.get(field) ?? `Field ${field}`;
}
