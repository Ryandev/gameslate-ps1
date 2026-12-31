import { FF8_MARKS_SET } from './places.js';
import type { Catalogue, GameState } from '@mabelguide/sdk';
import { FF8_ALWAYS, FF8_SAFE_TO_NAME } from './things.js';

/**
 * The catalogue for the sdk's check of what gives a held name away: what is only marked safe to name holds none, whether the
 * condition is still named, as here, or put back in its place, as the app has it.
 */
export function withoutFf8SafeNames(cat: Catalogue): Catalogue {
    const safe = [FF8_SAFE_TO_NAME, FF8_ALWAYS].map(c => JSON.stringify(c));
    return { ...cat, items: cat.items.map(({ revealWhen, ...item }) => (revealWhen === undefined || safe.includes(JSON.stringify(revealWhen)) ? item : { ...item, revealWhen })) };
}

/** Whom the story names before their own page opens, or a side quest told later; `manual.test.ts` holds the Manual itself. */
const FF8_TOLD_FIRST = ['Ellone', 'Adel'];
/* an ordinary enemy’s name, and what one card quest has to ask for: none tells the story */
export const FF8_NAMED_ANYWAY: readonly string[] = ['Cactuar', 'Tonberry', 'Ifrit', 'Alexander', 'Doomtrain', ...FF8_TOLD_FIRST, ...['Ifrit', 'MiniMog', 'Sacred', 'Chicobo', 'Alexander', 'Doomtrain'].map(n => `${n} Card`)];

/** A made-up moment by the story's count, the save's marks and what is held. */
export const stateWith = (story: number, marks: Readonly<Record<number, number>> = {}, inventory: string[] = []): GameState => ({
    phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'field-1', position: null, objectives: {}, flags: {}, counters: { story }, inventory,
    flagSets: { [FF8_MARKS_SET]: Array.from({ length: 1024 }, (_, i) => marks[i] ?? 0) },
});
