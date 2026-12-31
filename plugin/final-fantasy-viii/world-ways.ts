import { guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { ff8FieldLocation, ff8WayInPinId, ff8WorldAt } from './places.js';
import { FF8_STEPS, FF8_TOWNS_SHUT } from './steps.js';
import type { Ff8Landing } from './world-files.js';

/*
 * The ways into places from the World Map. The disc has a list of them: which field each goes to, and where on the
 * World Map it is. What is ours is when a place is open and may be named, which its scripts ask of the story's count.
 */
const WAY_BYTES = 24;
const FIELD_AT = 6;

interface Way {
    readonly way: number;
    /** The story's count from which the player has heard of it; without one it is named once they have been there. */
    readonly seen?: number;
    /** The count from which it is gone. */
    readonly gone?: number;
    /** The field it goes to, where the list's own first one isn't the place's. */
    readonly field?: number;
    /** Called by its whole name, for another place has the first half. */
    readonly isWhole?: true;
}
/** The Garden flies off, and the towns are shut before the last journey: those not on the last disc go with `FF8_TOWNS_SHUT`. */
const [GARDEN_OFF, BASE_BLOWN, FOREST_LEFT, OTHER_GARDEN_OFF] = [570, 490, 315, 490];
const shut = { gone: FF8_TOWNS_SHUT };
const CHOCOBO_FORESTS = [33, 34, 35, 36, 37, 38, 39];
export const FF8_WAYS: readonly Way[] = [
    { way: 0, seen: 0, gone: GARDEN_OFF },
    { way: 1, seen: 40, ...shut },
    { way: 2, seen: 17 },
    { way: 3, seen: 60, ...shut },
    { way: 4, seen: 235, ...shut },
    { way: 5, seen: 290, gone: FOREST_LEFT },
    { way: 6, seen: 315, gone: OTHER_GARDEN_OFF },
    { way: 7, seen: 345, isWhole: true, ...shut },
    { way: 8, seen: 350, ...shut },
    { way: 9, seen: 351 },
    { way: 11, seen: 455, gone: BASE_BLOWN },
    { way: 12, seen: 640, field: 610, ...shut },
    { way: 14, seen: 750, ...shut },
    { way: 16, seen: 750 },
    { way: 17, seen: 1300, ...shut },
    { way: 18, seen: 900, ...shut },
    { way: 19, seen: 760, ...shut },
    { way: 20, seen: 750, ...shut },
    { way: 21, seen: 3167 },
    { way: 22 },
    { way: 24, seen: 1600, ...shut },
    { way: 25, seen: 1650, ...shut },
    { way: 26, seen: 1900, ...shut },
    { way: 27, seen: 3600, isWhole: true, ...shut },
    { way: 29, seen: 2000, ...shut },
    { way: 30, seen: 3167, ...shut },
    { way: 31, seen: 2000 },
    ...CHOCOBO_FORESTS.map(way => ({ way, seen: 750 })),
];

/** The story's counts at which the World Map is drawn anew. */
const REDRAWN_AT = [483, 570, 1750] as const;
const isBefore = (at: number): string => `before${at}`;
/** A catalogue's names for "the World Map isn't drawn anew yet", which every way in asks. */
export const FF8_WORLD_CONDITIONS: Readonly<Record<string, Condition>> = Object.fromEntries([...REDRAWN_AT, FF8_TOWNS_SHUT].map(at => [isBefore(at), { not: { counter: 'storyProgress', gte: at } }]));
/** True until the story is at `at`. */
export const ff8Before = (at: number): Condition => (isBefore(at) in FF8_WORLD_CONDITIONS ? { ref: isBefore(at) } : { not: { counter: 'storyProgress', gte: at } });
/** The World Map a step on it is on, by the count at which the step is over. */
export const ff8WorldUntil = (until: number): string => ff8WorldAt(REDRAWN_AT.filter(at => at < until).length);
/** The World Maps that have a way in, each with the count it is left behind at; the last has none, unless the way in goes. */
export function ff8WorldsBy(way: number): { readonly id: string; readonly before: number | undefined }[] {
    const gone = FF8_WAYS.find(w => w.way === way)?.gone;
    const worlds = [...REDRAWN_AT, undefined].map((before, stage) => ({ id: ff8WorldAt(stage), before: before ?? gone }));
    return worlds.filter((_, stage) => gone === undefined || (REDRAWN_AT[stage - 1] ?? 0) < gone);
}

const fromStory = (gte: number): Condition => ({ counter: 'storyProgress', gte });

/** The field each way in goes to, by the way's number. */
export function readFf8WayFields(entrances: Uint8Array): number[] {
    const view = new DataView(entrances.buffer, entrances.byteOffset, entrances.byteLength);
    return Array.from({ length: Math.floor(entrances.length / WAY_BYTES) }, (_, i) => view.getUint16(i * WAY_BYTES + FIELD_AT, true));
}

/** The other fields the story goes to by this way: Next's mark is on it while a step is in one of them. */
const stepsBy = (way: number, field: number): number[] => [...new Set(FF8_STEPS.flatMap(s => (s.way === way && s.place !== 'world' && s.place !== field ? [s.place] : [])))];

export interface Ff8WayPlaces {
    readonly entrances: Uint8Array;
    readonly landings: readonly (Ff8Landing | null)[];
    readonly nameOf: (field: number) => string;
    /** Whether these discs have the field: a pin opens only a place there is. */
    readonly isHere: (field: number) => boolean;
}
export function ff8WorldPins({ entrances, landings, nameOf, isHere }: Ff8WayPlaces): MapLandmark[] {
    const fields = readFf8WayFields(entrances);
    return FF8_WAYS.flatMap(({ way, seen, gone, field = fields[way], isWhole }): MapLandmark[] => {
        const at = landings[way];
        guardNotNull(field, `the World Map has no way in ${way}`);
        if (!at || !isHere(field)) return [];
        const name = nameOf(field);
        const standsFor = stepsBy(way, field).filter(isHere).map(ff8FieldLocation);
        return [{
            id: ff8WayInPinId(way), label: isWhole ? name : (name.split('- ')[0] ?? name), world: [at.x, at.height, at.z], kind: 'exit', opensPlace: ff8FieldLocation(field),
            ...(seen === undefined ? { area: ff8FieldLocation(field) } : seen === 0 ? {} : { revealWhen: fromStory(seen) }),
            ...(gone === undefined ? {} : { hiddenWhen: fromStory(gone) }),
            ...(standsFor.length > 0 ? { standsFor } : {}),
        }];
    });
}
