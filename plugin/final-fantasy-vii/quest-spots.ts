/*
 * Whom or what a side quest turns on, by the game's own numbers: the field, and the person or the line in it whose script sets the quest's
 * mark (`side-missions.ts`), or who has to be asked. Those that end with a thing to find, or a great fight, have that thing's pin.
 */
export interface Ff7QuestSpot {
    readonly field: number;
    readonly person: number;
    /** Which of the spots the scripts put them on, 0 for the first. */
    readonly spot?: number;
    /** Nobody is let in before this story number. */
    readonly from?: number;
    /** Where they are instead from this story number on. */
    readonly later?: { readonly field: number; readonly person: number; readonly from: number };
}

export const FF7_QUEST_SPOTS: Readonly<Record<string, Ff7QuestSpot>> = {
    'party-vincent': { field: 302, person: 11 },
    'breed-stables': { field: 344, person: 4 },
    'breed-green-blue': { field: 345, person: 4 },
    'weapon-aeris': { field: 609, person: 7 },
    'weapon-red-xiii': { field: 544, person: 22 },
    'weapon-vincent': { field: 81, person: 12 },
    'quest-flyers': { field: 580, person: 11 },
    'quest-great-gospel': { field: 79, person: 4, from: 566 },
    'quest-piano': { field: 287, person: 17 },
    'quest-chocobo-sage': { field: 80, person: 8 },
    'quest-curse-ring': { field: 717, person: 12 },
    /* each of the three shops has the bird until the town is gone: this is the weapon shop, and then what is left of the town */
    'quest-contain': { field: 717, person: 11, later: { field: 714, person: 3, from: 1120 } },
    'quest-kalm-traveller': { field: 342, person: 5 },
    'quest-special-battle': { field: 500, person: 18 },
};

/** Those whose place has the pin of another. */
const SAME_PLACE: Readonly<Record<string, string>> = { 'breed-black': 'breed-green-blue', 'breed-gold': 'breed-green-blue' };

const FIGHTS: Readonly<Record<string, { readonly field: number; readonly pinId: string }>> = {
    'boss-rapps': { field: 597, pinId: 'boss_rapps' },
    'quest-wutai': { field: 597, pinId: 'boss_rapps' },
    'boss-pagoda': { field: 586, pinId: 'boss_pagoda' },
    'boss-gelnika-turks': { field: 89, pinId: 'boss_turks_wreck' },
};

export const ff7QuestPinId = (id: string): string => `side_${id.replaceAll('-', '_')}`;

export interface Ff7QuestPlace {
    readonly field: number;
    readonly pinId: string;
    /** The place counts from this story number on, or up to it. */
    readonly from?: number;
    readonly until?: number;
}

/** The field and the pin a quest opens on the Map, one for each place it is at in turn; none for one that can be anywhere. */
export function ff7QuestPlaces(id: string): readonly Ff7QuestPlace[] {
    const at = SAME_PLACE[id] ?? id;
    const spot = FF7_QUEST_SPOTS[at];
    if (spot === undefined) return FIGHTS[id] ? [FIGHTS[id]] : [];
    const pinId = ff7QuestPinId(at);
    const { field, from, later } = spot;
    return later === undefined ? [{ field, pinId, ...(from === undefined ? {} : { from }) }] : [{ field, pinId, until: later.from }, { field: later.field, pinId, from: later.from }];
}
