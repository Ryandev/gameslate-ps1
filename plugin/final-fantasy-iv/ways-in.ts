import { FFIV_WORLDS } from './places.js';

/*
 * Which World Map each place is gone into from, for the pin that Next and Missions name. Where on it the disc's own list
 * of doors says, as the maps are built (maps.disc.test.ts).
 */
const FROM: Readonly<Record<(typeof FFIV_WORLDS)[number]['id'], readonly string[]>> = {
    overworld: [
        'castle-baron', 'baron', 'mist-cave', 'mist', 'kaipo', 'water-cavern', 'waterfall', 'damcyan', 'antlion', 'mt-hobs', 'fabul', 'mysidia', 'mt-ordeals', 'troia-castle', 'magnetic-cavern', 'agart', 'cave-eblan',
        'adamant-grotto',
    ],
    underworld: ['dwarven-castle', 'babil-below', 'kokkol', 'sylvan-cave', 'sealed-cave', 'cave-of-summons'],
    moon: ['cave-bahamut', 'crystal-palace'],
};
/** Places one comes to only through another: from a World Map the way is into that one. */
const BEHIND: Readonly<Record<string, readonly string[]>> = {
    baron: ['waterway'], 'cave-eblan': ['babil', 'babil-underworld'], 'cave-of-summons': ['land-of-summons'], 'crystal-palace': ['lunar-subterrane', 'lunar-core'],
};
/** The pin of a place's nth way in, in the order of the disc's list: the first is the one the story goes in at. */
export const ffivWayInId = (world: string, place: string, nth = 1): string => `place_${world}_${place}${nth === 1 ? '' : `_${nth}`}`;

export function findFfivWayIn(place: string): { readonly locationId: string; readonly pinId: string } | undefined {
    const world = FFIV_WORLDS.find(({ id }) => FROM[id].includes(place));
    return world && { locationId: world.id, pinId: ffivWayInId(world.id, place) };
}

/** What a World Map's pin says it is the way to, for Next to mark it. Where a place has two ends, only the one gone in at. */
export function ffivWayInTo(place: string, nth: number): { readonly opensPlace?: string; readonly standsFor?: string[] } {
    if (nth > 1) return {};
    const behind = BEHIND[place];
    return { opensPlace: place, ...(behind ? { standsFor: [...behind] } : {}) };
}
