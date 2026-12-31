/* Imports nothing: `tools/registry-specs.ts` loads it in plain Node. */
export const FF7_MENUS_ID = 'menus';
export const FF7_WORLD_ID = 'world-map';
/** A field by its number, until a disc gives the fields their places (README, "When the disc is there"). */
export const ff7FieldLocation = (field: number): string => `field-${field}`;
/** The World Map's two other grounds, each with coordinates of its own: neither has a map, so no player is placed there. */
export const FF7_SEABED_ID = 'world-seabed';
export const FF7_SNOWFIELD_ID = 'world-snowfield';

/**
 * Fields 1 to 64 are the World Map: a way out to one of them leaves the player there, at a spot of its
 * own. The disc names their files WM0 to WM63, one empty sector each (`fields.disc.test.ts`).
 */
const WORLD_FIELDS = { first: 1, last: 64 } as const;
export const ff7IsWorldField = (field: number): boolean => WORLD_FIELDS.first <= field && field <= WORLD_FIELDS.last;

/**
 * Where the World Map's name for a place waits longer than the place's own does, and from which story number
 * (FF7-32). A memory told in Kalm is played in Nibelheim's own fields, long before the way there opens; two
 * others are named with the ones before them on the road.
 */
export const FF7_WORLD_NAMED_LATER: ReadonlyMap<number, number> = new Map([[284, 523], [311, 523], [313, 523], [450, 427], [629, 677]]);
/** Such a name's area: no one is ever in it, so only the story opens it. The registry has its number. */
export const ff7WorldFromId = (story: number): string => `world-from-${story}`;

/** The places the pack names itself. A field's name is the game's text, read off the player's disc (FF7-07). */
export const FF7_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = {
    [FF7_WORLD_ID]: 'World Map',
    [FF7_SEABED_ID]: 'Under the sea',
    [FF7_SNOWFIELD_ID]: 'The snowfield',
    [FF7_MENUS_ID]: 'Menus',
    ...Object.fromEntries([...FF7_WORLD_NAMED_LATER.values()].map(story => [ff7WorldFromId(story), 'World Map, later on'])),
};

/** The state's flag set of the save's banks of marks, as the pins and the side quests read them (`FF7_ALL_BANKS`). */
export const FF7_MARKS_SET = 'marks';
/** What the party has learned: three bytes of enemy skills, then two of whose last limit break is known, by the person's number. */
export const FF7_LEARNED_SET = 'learned';
export const FF7_LEARNED = { skills: 0, lastLimits: 24, bytes: 5 } as const;
