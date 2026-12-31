/*
 * What each number in a slot is, in the order of the program's own list of names, whose names these are. Two numbers have no name there and
 * are left out. Where it has one name for several numbers, as for the bazooka by what is in it, they are one thing here too; but each mix
 * of herbs is a thing of its own, for they don't do the same.
 */
const inOrder = (first: number, names: readonly string[]): [number, string][] => names.map((name, i) => [first + i, name]);

export const RE1_ITEMS: ReadonlyMap<number, string> = new Map([
    ...inOrder(1, ['combat-knife', 'beretta', 'shotgun', 'beretta', 'colt-python', 'flamethrower', 'bazooka', 'bazooka', 'bazooka', 'rocket-launcher']),
    ...inOrder(11, ['clip', 'shells', 'lockpick', 'magnum-rounds', 'fuel', 'explosive-rounds', 'acid-rounds', 'flame-rounds', 'empty-bottle', 'water']),
    ...inOrder(21, ['umb-no-2', 'umb-no-4', 'umb-no-7', 'umb-no-13', 'yellow-6', 'np-003', 'v-jolt', 'broken-shotgun', 'square-crank', 'hex-crank']),
    ...inOrder(31, ['emblem', 'gold-emblem', 'blue-jewel', 'red-jewel', 'music-notes', 'wolf-medal', 'eagle-medal', 'herbicide', 'battery', 'mo-disk']),
    ...inOrder(41, ['wind-crest', 'flare', 'slides', 'moon-crest', 'star-crest', 'sun-crest', 'ink-ribbon', 'lighter', 'crest-half', 'crest-half']),
    ...inOrder(51, ['sword-key', 'armor-key', 'shield-key', 'helmet-key', 'master-key', 'closet-key', '002-key', '003-key', 'control-room-key', 'power-room-key']),
    ...inOrder(61, ['desk-key', 'blank-book', 'doom-book-2', 'doom-book-1', 'first-aid-spray', 'serum', 'red-herb', 'green-herb', 'blue-herb']),
    ...inOrder(70, ['mixed-herb-green-red', 'mixed-herb-green-green', 'mixed-herb-green-blue', 'mixed-herb-green-red-blue', 'mixed-herb-green-green-green', 'mixed-herb-green-green-blue']),
    [77, 'com-radio'],
]);

/** Papers to read, by the names the game's list has. Two are one paper: which of them is read turns on the story. */
export const RE1_PAPERS: ReadonlyMap<number, string> = new Map(
    inOrder(95, ['Researcher’s Will', 'Researcher’s Will', 'Keeper’s Diary', 'Orders', 'Pass Number', 'Plant 42 Report', 'Fax', 'Scrapbook', 'Security System', 'Researcher’s Letter', '“V-Jolt” Report', 'Barry’s Picture', 'Pass Code 01', 'Pass Code 02', 'Pass Code 03', 'Botany Book']),
);
/** And the maps, each of a floor or of a whole part. */
export const RE1_AREA_MAPS: ReadonlyMap<number, string> = new Map(
    inOrder(78, ['Map of the Mansion, 1F', 'Map of the Mansion, 2F', 'Map of the Courtyard', 'Map of the Courtyard, B1', 'Map of the Guardhouse', 'Map of the Laboratory']),
);
