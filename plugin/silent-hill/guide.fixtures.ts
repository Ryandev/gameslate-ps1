import type { Catalogue, GameState } from '@mabelguide/sdk';
import { seedShConsole, sheetsOf } from './console.fixtures.js';
import { SH_ALL_GROUPS } from './evidence.js';
import type { ShPlace } from './places.js';
import { readShRaw } from './raw.js';
import { shState } from './source.js';
import { SH_SAFE_TO_NAME } from './steps.js';
import { SH_STORY_MARKS, type ShMark } from './story.js';

/** The catalogue for the sdk's check of what gives a held name away: what is only marked safe to name holds none. */
export function withoutShSafeNames(cat: Catalogue): Catalogue {
    const safe = JSON.stringify(SH_SAFE_TO_NAME);
    return { ...cat, items: cat.items.map(({ revealWhen, ...item }) => (revealWhen === undefined || JSON.stringify(revealWhen) === safe ? item : { ...item, revealWhen })) };
}

/** The made-up console's state with these marks set and no other, in this place, holding this. */
export function stateWith(marks: readonly ShMark[], place: ShPlace = 'old-town-start', holding: readonly string[] = [], groups = SH_ALL_GROUPS): GameState {
    const psx = seedShConsole();
    const raw = readShRaw(psx.memory);
    const state = raw && shState(raw, 1, sheetsOf(psx), groups);
    if (!state) throw new Error('the made-up console gives no state');
    const flags = { ...state.flags, ...Object.fromEntries(Object.keys(SH_STORY_MARKS).filter(m => m in state.flags).map(m => [m, marks.some(on => on === m)])) };
    return { ...state, locationId: place, inventory: [...holding], flags };
}
