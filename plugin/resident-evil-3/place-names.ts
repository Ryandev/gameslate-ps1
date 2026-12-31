/*
 * The names of the game's areas and of their floors. The areas' are the titles the program has for its map, in the order of its sheets. Which
 * storey each floor is was read off its screen for the Clock Tower's first two and the Dead Factory's: the README says what gives the others. Four small places, which the game shows only by themselves, have no name in its
 * files: they are called what they are, and each is a place of its own, for that gives it a page that it fills.
 */

/** A page of the game's map: the places of a sheet that are shown together. */
export interface Re3PageName {
    readonly sheet: number;
    readonly floor: number;
    readonly name: string;
}
interface Place {
    readonly name: string;
    /** From the lowest up. */
    readonly pages: readonly Re3PageName[];
}

export const RE3_PLACES = {
    uptown: { name: 'Uptown', pages: [{ sheet: 0, floor: 0, name: 'Streets' }] },
    'police-station': { name: 'Police Station', pages: [{ sheet: 5, floor: 0, name: '1F' }, { sheet: 5, floor: 1, name: '2F' }] },
    downtown: { name: 'Downtown', pages: [{ sheet: 1, floor: 0, name: 'Streets' }] },
    'downtown-upper-passage': { name: 'Downtown, upper passage', pages: [{ sheet: 1, floor: 8, name: 'Upper passage' }] },
    'downtown-side-passage': { name: 'Downtown, side passage', pages: [{ sheet: 1, floor: 9, name: 'Side passage' }] },
    'clock-tower': { name: 'Clock Tower', pages: [{ sheet: 2, floor: 0, name: '1F' }, { sheet: 2, floor: 1, name: '2F' }, { sheet: 2, floor: 2, name: '3F' }] },
    hospital: { name: 'Hospital', pages: [{ sheet: 6, floor: 0, name: 'B3' }, { sheet: 6, floor: 1, name: '1F' }, { sheet: 6, floor: 2, name: '4F' }] },
    park: { name: 'Park', pages: [{ sheet: 3, floor: 0, name: 'Park' }] },
    'park-passage': { name: 'Park, passage', pages: [{ sheet: 3, floor: 8, name: 'Passage' }] },
    'park-winding-path': { name: 'Park, winding path', pages: [{ sheet: 3, floor: 9, name: 'Winding path' }] },
    factory: { name: 'Dead Factory', pages: [{ sheet: 4, floor: 0, name: '1F' }, { sheet: 4, floor: 1, name: '2F' }] },
} as const satisfies Readonly<Record<string, Place>>;

/** What the title and the menus are filed under. */
export const RE3_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(RE3_PLACES).map(([id, { name }]) => [id, name]));
