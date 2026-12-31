import type { Catalogue } from '@mabelguide/sdk';
import { FF8_SAFE_TO_NAME } from './things.js';

/** The catalogue for the sdk's check of what gives a held name away: what is only marked safe to name holds none. */
export function withoutFf8SafeNames(cat: Catalogue): Catalogue {
    const safe = JSON.stringify(FF8_SAFE_TO_NAME);
    return { ...cat, items: cat.items.map(({ revealWhen, ...item }) => (revealWhen === undefined || JSON.stringify(revealWhen) === safe ? item : { ...item, revealWhen })) };
}

/* an ordinary enemy’s name, and what one card quest has to ask for: none tells the story */
export const FF8_NAMED_ANYWAY: readonly string[] = ['Cactuar', 'Tonberry', 'Ifrit', 'Alexander', 'Doomtrain', ...['Ifrit', 'MiniMog', 'Sacred', 'Chicobo', 'Alexander', 'Doomtrain'].map(n => `${n} Card`)];
