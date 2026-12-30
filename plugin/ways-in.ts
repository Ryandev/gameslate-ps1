import type { MapLandmark, Walkthrough } from '@mabelguide/sdk';

/*
 * Next's mark on a game's own world map (NEXT-01): a step names a place, whose map has no pin for the
 * step, and the player looks for the place from the world map. The way in to it there gets the mark.
 */

/** A step's place, and the name its way in has on the world map, as the disc spells it. */
export type WaysIn = Readonly<Record<string, string>>;

/** `world` is one of a game's own world maps, where it has two with the same places on both. */
export const wayInPinId = (placeId: string, world?: string): string =>
    world === undefined ? `way_in_${placeId}` : `way_in_${world}_${placeId}`;

/** The walkthrough with a pin for each step whose place has a way in listed. */
export function withWaysIn(walkthrough: Walkthrough, ways: WaysIn): Walkthrough {
    return {
        ...walkthrough,
        chapters: walkthrough.chapters.map(chapter => ({
            ...chapter,
            steps: chapter.steps.map(step =>
                step.locationId !== undefined && step.pinId === undefined && step.locationId in ways
                    ? { ...step, pinId: wayInPinId(step.locationId) }
                    : step,
            ),
        })),
    };
}

/** What a world map's pin to `placeId` adds: Next's mark when it is that place's way in, and else nothing. */
export function wayInGoal(ways: WaysIn, placeId: string, label: string, world?: string): Pick<MapLandmark, 'goal'> {
    return ways[placeId] === label
        ? { goal: { locationId: placeId, pinId: wayInPinId(placeId, world), always: true } }
        : {};
}
