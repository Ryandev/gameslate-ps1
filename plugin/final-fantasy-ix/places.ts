/* The places' ids, apart from what reads them: the state, the maps and the pages all name them. */
export const FF9_GAME_ID = 'final-fantasy-ix';
export const FF9_WORLD_ID = 'world-map';
export const FF9_MENUS_ID = 'menus';
export const ff9FieldLocation = (field: number): string => `field-${field}`;
/** The room a field's side is for: the field's own number, and another for each camera after its first. */
export const ff9Room = (field: number, camera: number): number => camera * 10_000 + field;
/** The save's marks of what has been taken, as the state's flag set. */
export const FF9_MARKS_SET = 'marks';

/** How the disc shortens a place to leave room for the part of it. */
const SHORTENED: Readonly<Record<string, string>> = {
    'A. Castle': 'Alexandria Castle', 'I. Castle': 'Ipsen’s Castle', 'L. Castle': 'Lindblum Castle', 'Mdn. Sari': 'Madain Sari', 'N. Gate': 'North Gate', 'S. Gate': 'South Gate', 'Pand.': 'Pandemonium', Marsh: 'Qu’s Marsh', Mountain: 'Observatory Mountain', Gulug: 'Mount Gulug', Gizamaluke: 'Gizamaluke’s Grotto', Palace: 'Desert Palace', 'Mage Village': 'Black Mage Village', 'Quan’s': 'Quan’s Dwelling',
};
/** The whole place a field's name is of: "A. Castle/Library" is in Alexandria Castle. */
export function ff9PlaceOf(name: string): string {
    const place = name.split('/')[0] ?? name;
    return SHORTENED[place] ?? place;
}

/** The pin on the World Map of the way into the place the World Map's scripts give this number. */
export const ff9WayInPinId = (number: number): string => `place_${number}`;
