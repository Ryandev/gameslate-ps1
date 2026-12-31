import type { Catalogue, Condition } from '@mabelguide/sdk';
import { BOF4_HELD_LISTS, BOF4_NAMES, type Bof4HeldList } from './names.js';

/* What can be held, by the game's own lists, numbers and names. A slot is drawn only while the thing is held. */

/** Always true: things here come and go, and no thing's name tells the story. */
export const BOF4_SAFE_TO_NAME: Condition = { any: [{ flag: 'inBattle' }, { not: { flag: 'inBattle' } }] };
/** Five, so the longest word of a name fits its tile on a phone. */
const COLUMNS = 5;
export const BOF4_LIST_TITLES: Readonly<Record<Bof4HeldList, string>> = { item: 'Items', weapon: 'Weapons', armor: 'Armor', other: 'Accessories', key: 'Story Items' };
/** Number 0 of a list is an empty hand, and a few numbers have no name. */
const thingsOf = (list: Bof4HeldList): { id: string; label: string }[] => BOF4_NAMES[list].flatMap((label, n) => (n === 0 || label === '' ? [] : [{ id: `${list}_${n}`, label }]));

/** What is worn, by its number: 0 is nothing. */
export const bof4WornNames = (list: Bof4HeldList): Record<string, string> => Object.fromEntries(BOF4_NAMES[list].flatMap((label, n) => (label === '' ? [] : [[String(n), label]])));

export const BOF4_CATALOGUE_ITEMS: Catalogue['items'] = BOF4_HELD_LISTS.flatMap(list => thingsOf(list).map(({ id, label }) => ({ id, label, category: BOF4_LIST_TITLES[list], count: id, revealWhen: BOF4_SAFE_TO_NAME })));
export const BOF4_HELD_COUNTERS: Catalogue['counters'] = BOF4_HELD_LISTS.flatMap(thingsOf).map(({ id, label }) => ({ id, label: `${label} held`, amount: true as const, revealWhen: BOF4_SAFE_TO_NAME }));

/** What is held now, not a set to fill. */
export const BOF4_THING_GRIDS: Catalogue['inventoryLayouts'] = BOF4_HELD_LISTS.map(list => ({
    kind: 'slotGrid' as const, id: `held_${list}`, title: BOF4_LIST_TITLES[list], columns: COLUMNS, count: false as const, slots: thingsOf(list).map(({ id }) => ({ id, when: { has: id } })),
}));
