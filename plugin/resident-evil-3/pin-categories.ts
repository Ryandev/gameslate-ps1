/* Every kind of pin the Map gets: the pins and the pack's list of toggles both take them from here. */
export const PIN_CATEGORIES = {
    doors: 'doors',
    keys: 'keys',
    weapons: 'weapons',
    healing: 'healing',
    supplies: 'supplies',
    files: 'files',
    /** Spots the game may have left empty. */
    chances: 'chances',
} as const;
