import type { Catalogue } from '@mabelguide/sdk';
import { FF9_SAFE_TO_NAME } from './things.js';

/** The catalogue for the sdk's check of what gives a held name away: what is only marked safe to name holds none. */
export function withoutFf9SafeNames(cat: Catalogue): Catalogue {
    const safe = JSON.stringify(FF9_SAFE_TO_NAME);
    return { ...cat, items: cat.items.map(({ revealWhen, ...item }) => (revealWhen === undefined || JSON.stringify(revealWhen) === safe ? item : { ...item, revealWhen })) };
}
