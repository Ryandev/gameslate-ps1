import type { Catalogue, CatalogueSlot, Condition } from '@mabelguide/sdk';
import { FFIV_THINGS, type FfivKindId } from './names.js';
import { ffivItemId, type FfivMemberKey } from './source.js';

/* What can be held, by the game's own numbers and names. A slot is drawn only while the thing is held. */

/** Always true: things here come and go, and no ordinary thing's name tells the story. */
export const FFIV_SAFE_TO_NAME: Condition = { any: [{ flag: 'bagRead' }, { not: { flag: 'bagRead' } }] };
/** Five, so the longest word of a name fits its tile on a phone. */
const COLUMNS = 5;

const KINDS: readonly (readonly [FfivKindId, string])[] = [
    ['story', 'Story Items'], ['items', 'Items'], ['swords', 'Swords and Knives'], ['spears', 'Spears, Axes and Hammers'], ['claws', 'Claws, Whips and Things to Throw'],
    ['rods', 'Rods, Staves and Harps'], ['bows', 'Bows and Arrows'], ['shields', 'Shields'], ['heads', 'Helmets'], ['bodies', 'Armor'], ['arms', 'Gauntlets and Rings'],
];
const thingsOf = (kind: FfivKindId) => FFIV_THINGS.filter(thing => thing.kind === kind);

/** What can be in each place on somebody, by its number: a table for each place, for one of everything would be written out 25 times. */
const HANDS: readonly FfivKindId[] = ['swords', 'spears', 'claws', 'rods', 'bows', 'shields'];
const namesOf = (kinds: readonly FfivKindId[]): Record<string, string> => Object.fromEntries(FFIV_THINGS.filter(t => kinds.includes(t.kind)).map(t => [String(t.item), t.label]));
export const FFIV_WORN_NAMES: Readonly<Partial<Record<FfivMemberKey, Record<string, string>>>> = {
    right: namesOf(HANDS), left: namesOf(HANDS), head: namesOf(['heads']), body: namesOf(['bodies']), arms: namesOf(['arms']),
};

export const FFIV_CATALOGUE_ITEMS: Catalogue['items'] = KINDS.flatMap(([kind, title]) =>
    thingsOf(kind).map(({ item, label }) => ({ id: ffivItemId(item), label, category: title, count: ffivItemId(item), revealWhen: FFIV_SAFE_TO_NAME })));
export const FFIV_HELD_COUNTERS: Catalogue['counters'] = FFIV_THINGS.map(({ item, label }) => ({ id: ffivItemId(item), label: `${label} held`, amount: true as const, revealWhen: FFIV_SAFE_TO_NAME }));

const heldSlot = (item: number): CatalogueSlot => ({ id: ffivItemId(item), when: { has: ffivItemId(item) } });
/** What is held now, not a set to fill. */
export const FFIV_THING_GRIDS: Catalogue['inventoryLayouts'] = KINDS.map(([kind, title]) => ({ kind: 'slotGrid' as const, id: kind, title, columns: COLUMNS, count: false as const, slots: thingsOf(kind).map(t => heldSlot(t.item)) }));
