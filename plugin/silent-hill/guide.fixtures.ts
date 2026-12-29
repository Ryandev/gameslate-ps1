import type { Catalogue } from '@gameslate/sdk';
import { SH_SAFE_TO_NAME } from './steps.js';

/** The catalogue for the sdk's check of what gives a held name away: what is only marked safe to name holds none. */
export function withoutShSafeNames(cat: Catalogue): Catalogue {
    const safe = JSON.stringify(SH_SAFE_TO_NAME);
    return { ...cat, items: cat.items.map(({ revealWhen, ...item }) => (revealWhen === undefined || JSON.stringify(revealWhen) === safe ? item : { ...item, revealWhen })) };
}
