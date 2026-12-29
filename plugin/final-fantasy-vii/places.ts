/* Imports nothing: `tools/registry-specs.ts` loads it in plain Node. */
export const FF7_MENUS_ID = 'menus';
export const FF7_WORLD_ID = 'world-map';
/** The World Map's two other grounds, each with coordinates of its own: neither has a map, so no player is placed there. */
export const FF7_SEABED_ID = 'world-seabed';
export const FF7_SNOWFIELD_ID = 'world-snowfield';

/** The places the pack names itself. A field's name is the game's text, read off the player's disc (FF7-07). */
export const FF7_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = {
    [FF7_WORLD_ID]: 'World Map',
    [FF7_SEABED_ID]: 'Under the sea',
    [FF7_SNOWFIELD_ID]: 'The snowfield',
    [FF7_MENUS_ID]: 'Menus',
};

/** The state's flag set of the save's banks of marks, as the pins and the side quests read them (`FF7_ALL_BANKS`). */
export const FF7_MARKS_SET = 'marks';
