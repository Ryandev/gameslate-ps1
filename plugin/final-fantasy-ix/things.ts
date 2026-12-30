import type { Catalogue, CatalogueSlot, Condition } from '@mabelguide/sdk';
import { FF9_ITEM_NAMES, FF9_KEY_ITEM_NAMES } from './names.js';

/* What can be held, by the game's own numbers and names. A slot is drawn only while the thing is held. */

/** Always true: things here come and go, and no ordinary thing's name tells the story. */
export const FF9_SAFE_TO_NAME: Condition = { any: [{ flag: 'bagRead' }, { not: { flag: 'bagRead' } }] };
/** Five, so the longest word of a name fits its tile on a phone. */
const COLUMNS = 5;

interface Kind {
    readonly id: string;
    readonly title: string;
    /** The numbers it takes in the one list, the last left out. */
    readonly from: number;
    readonly to: number;
}
/** The game's list runs by kind, each beginning with the thing named here. */
const firstOf = (name: string): number => FF9_ITEM_NAMES.indexOf(name);
const STARTS = [
    ['weapons', 'Weapons', 0],
    ['armlets', 'Arms', firstOf('Wrist')],
    ['hats', 'Heads', firstOf('Leather Hat')],
    ['armour', 'Armor', firstOf('Aloha T-shirt')],
    ['add_ons', 'Add-ons', firstOf('Desert Boots')],
    ['jewels', 'Jewels', firstOf('Garnet')],
    ['items', 'Items', firstOf('Potion')],
] as const;
const KINDS: readonly Kind[] = STARTS.map(([id, title, from], i) => ({ id, title, from, to: STARTS[i + 1]?.[2] ?? FF9_ITEM_NAMES.length }));
/** What is worn, by kind: all but the last, which is used. */
export const FF9_GEAR_KINDS = KINDS.slice(0, -1);

/** The kinds that go on each place gear is worn, in FF9_WORN's order: a jewel is worn as an add-on. */
const WORN_KINDS = [['weapons'], ['hats'], ['armlets'], ['armour'], ['add_ons', 'jewels']] as const;
/** The name of each thing that can be worn on a place, by its number. */
export const ff9WornNames = (place: number): Record<string, string> => {
    const ids: readonly string[] = WORN_KINDS[place] ?? [];
    return Object.fromEntries(KINDS.filter(k => ids.includes(k.id)).flatMap(({ from, to }) => FF9_ITEM_NAMES.slice(from, to).map((name, i) => [String(from + i), name])));
};

const itemsOf = ({ from, to }: Kind): { id: string; label: string }[] => FF9_ITEM_NAMES.slice(from, to).map((label, i) => ({ id: `item_${from + i}`, label }));
const keyItems = FF9_KEY_ITEM_NAMES.map((label, i) => ({ id: `key_${i}`, label, category: 'Key Items' }));

export const FF9_ITEMS: Catalogue['items'] = [
    ...KINDS.flatMap(kind => itemsOf(kind).map(({ id, label }) => ({ id, label, category: kind.title, count: id, revealWhen: FF9_SAFE_TO_NAME }))),
    ...keyItems,
];
export const FF9_HELD_COUNTERS: Catalogue['counters'] = KINDS.flatMap(itemsOf).map(({ id, label }) => ({ id, label: `${label} held`, amount: true as const }));

const heldSlot = ({ id }: { readonly id: string }): CatalogueSlot => ({ id, when: { has: id } });
export const FF9_THING_GRIDS: Catalogue['inventoryLayouts'] = [
    /* what is held now, not a set to fill. By name, as a tile has room for its picture or its name, and one picture stands for a dozen swords */
    ...[...KINDS].reverse().map(kind => ({ kind: 'slotGrid' as const, id: kind.id, title: kind.title, columns: COLUMNS, count: false as const, slots: itemsOf(kind).map(heldSlot) })),
    { kind: 'slotGrid', id: 'key_items', title: 'Key Items', columns: COLUMNS, count: false, slots: keyItems.map(heldSlot) },
];
