import { guardNotNull, type AssetOutput, type Catalogue, type CollectibleEntry, type MapLandmark } from '@mabelguide/sdk';
import { PIN_CATEGORIES } from './pin-categories.js';
import { spyro1Pins } from './pins.js';
import { spyro1Count, spyro1Visited, type Spyro1Level } from './places.js';
import type { SpyroThing } from '../spyro/things.js';

/* The lists of dragons and of eggs, a row each with its spot on the Map. They are the pins' own things, so they are read from the player's disc. */
export const SPYRO1_LISTS_ASSET = 'finds';
const FILE = `notes/${SPYRO1_LISTS_ASSET}.json`;
const [DRAGONS, EGGS] = ['dragons', 'eggs'] as const;

export const SPYRO1_LISTS: Catalogue['collectibles'] = [
    { id: DRAGONS, title: 'Dragons by level', noun: 'dragon', counter: DRAGONS, localSource: { file: FILE, key: DRAGONS } },
    { id: EGGS, title: 'Dragon eggs by level', noun: 'dragon egg', counter: EGGS, localSource: { file: FILE, key: EGGS } },
];

export type Spyro1Held = readonly [level: Spyro1Level, things: readonly SpyroThing[]];

function rowsOf(levels: readonly Spyro1Held[], category: string, noun: string): CollectibleEntry[] {
    return levels.flatMap(([level, things]) => {
        const pins = spyro1Pins(level, things, []).filter(pin => pin.category === category);
        const row = (pin: MapLandmark, n: number, collectedBy = pin.collectedBy): CollectibleEntry => {
            guardNotNull(collectedBy, () => `nothing tells of ${pin.id} in ${level.id}`);
            return { id: `${level.id}_${category}_${n}`, name: `${noun} ${n}`, locationId: level.id, locationName: level.name, pinId: pin.id, collectedBy, revealWhen: { flag: spyro1Visited(level) } };
        };
        return pins.flatMap((pin, i) => {
            /* where one pin stands for two, each has a row */
            const isTwo = pin.collectedBy !== undefined && 'counter' in pin.collectedBy;
            return isTwo ? [1, 2].map(n => row(pin, n, { counter: spyro1Count(DRAGONS, level), gte: n })) : [row(pin, i + 1)];
        });
    });
}

export const spyro1Lists = (levels: readonly Spyro1Held[]): AssetOutput[] => [{
    kind: 'notes', id: SPYRO1_LISTS_ASSET,
    json: JSON.stringify({ [DRAGONS]: rowsOf(levels, PIN_CATEGORIES.dragons, 'Dragon'), [EGGS]: rowsOf(levels, PIN_CATEGORIES.eggs, 'Egg') }),
}];
