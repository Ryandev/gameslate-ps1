import type { Catalogue } from '@mabelguide/sdk';
import { FFIV_SAFE_TO_NAME } from './things.js';

/* by its words, not the object: the built plugin's catalogue is a copy */
const ALWAYS = JSON.stringify(FFIV_SAFE_TO_NAME);

/** The catalogue as the app draws it: a thing whose name always shows keeps no title back. */
export function withoutFfivSafeNames(cat: Catalogue): Catalogue {
    return { ...cat, items: cat.items.map(item => (JSON.stringify(item.revealWhen) === ALWAYS ? { ...item, revealWhen: undefined } : item)) };
}
