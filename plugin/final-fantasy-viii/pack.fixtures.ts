import type { Catalogue } from '@mabelguide/sdk';
import { FF8_ALWAYS, FF8_SAFE_TO_NAME } from './things.js';

/**
 * The catalogue for the sdk's check of what gives a held name away: what is only marked safe to name holds none, whether the
 * condition is still named, as here, or put back in its place, as the app has it.
 */
export function withoutFf8SafeNames(cat: Catalogue): Catalogue {
    const safe = [FF8_SAFE_TO_NAME, FF8_ALWAYS].map(c => JSON.stringify(c));
    return { ...cat, items: cat.items.map(({ revealWhen, ...item }) => (revealWhen === undefined || safe.includes(JSON.stringify(revealWhen)) ? item : { ...item, revealWhen })) };
}

/* an ordinary enemy’s name, and what one card quest has to ask for: none tells the story */
export const FF8_NAMED_ANYWAY: readonly string[] = ['Cactuar', 'Tonberry', 'Ifrit', 'Alexander', 'Doomtrain', ...['Ifrit', 'MiniMog', 'Sacred', 'Chicobo', 'Alexander', 'Doomtrain'].map(n => `${n} Card`)];
