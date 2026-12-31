/* The places' ids, apart from what reads them: the state, the maps and the pages all name them. */
export const FF8_GAME_ID = 'final-fantasy-viii';
export const FF8_WORLD_ID = 'world-map';
/** The World Map as the story has it: one for each time it changes the ground. */
export const FF8_WORLD_STAGES = [0, 1, 2, 3] as const;
export const ff8WorldAt = (stage: number): string => (stage === 0 ? FF8_WORLD_ID : `${FF8_WORLD_ID}-${Math.min(stage, FF8_WORLD_STAGES.length - 1)}`);
/** The story's counts at which the game draws the World Map anew: the scripts change its ground beside each. */
export const FF8_WORLD_REDRAWN_AT = [483, 570, 1750] as const;
export const ff8WorldOf = (story: number): string => ff8WorldAt(FF8_WORLD_REDRAWN_AT.filter(at => at <= story).length);
export const ff8FieldLocation = (field: number): string => `field-${field}`;
/** Fields are numbered from here; a lower number is a way onto the World Map. */
export const FF8_FIRST_FIELD = 72;
export const ff8IsWorldField = (field: number): boolean => field < FF8_FIRST_FIELD;
/** The first ones are their makers' own rooms for trying things, where no game goes. */
export const FF8_FIRST_PLACE = 102;
/** Two of those are the game's own pages: the one a new game begins on, and Game Over. */
export const ff8IsNoPlace = (field: number): boolean => field >= FF8_FIRST_FIELD && field < FF8_FIRST_PLACE;
/** What the scripts keep in the save, as the state's flag set. */
export const FF8_MARKS_SET = 'marks';
export const ff8CardId = (card: number): string => `card_${card}`;
export const FF8_MENUS_ID = 'menus';
/** The World Map's own number for a way in or out, on its pin. */
export const ff8WayInPinId = (way: number): string => `way_in_${way}`;
