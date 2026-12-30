import type { Catalogue, CatalogueSlot, Condition } from '@mabelguide/sdk';
import { SUIKODEN_ITEMS } from './names.js';

/* What can be held, by the game's own numbers and names. A slot is drawn only while the thing is held. */

/** Always true: things here come and go, and no ordinary thing's name tells the story. */
export const SUIKODEN_SAFE_TO_NAME: Condition = { any: [{ flag: 'bagRead' }, { not: { flag: 'bagRead' } }] };
/** Five, so the longest word of a name fits its tile on a phone. */
const COLUMNS = 5;

/** Which numbers each kind takes: from the first of a pair to the last. */
const KINDS = [
    ['story', 'Story Items', [[80, 90], [155, 155], [170, 170], [173, 178]]],
    ['medicine', 'Medicines and Talismans', [[25, 26], [71, 73]]],
    ['crystals', 'Rune Crystals', [[62, 66], [135, 153], [164, 169]]],
    ['pieces', 'Rune Pieces', [[57, 61], [74, 79]]],
    ['heads', 'Helmets', [[1, 8], [42, 44]]],
    ['bodies', 'Armor', [[9, 24]]],
    ['shields', 'Shields', [[67, 70]]],
    ['others', 'Accessories', [[27, 41], [45, 56]]],
    ['castle', 'For the Castle', [[91, 113], [156, 163], [171, 172]]],
    ['antiques', 'Antiques', [[114, 134], [154, 154]]],
] as const;
const WORN_KINDS: ReadonlySet<string> = new Set(['heads', 'bodies', 'shields', 'others']);

const numbersOf = (ranges: readonly (readonly [number, number])[]): number[] => ranges.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => from + i));
const nameOf = (item: number): string => SUIKODEN_ITEMS[item] ?? '';
const itemsOf = (ranges: readonly (readonly [number, number])[]): { id: string; label: string }[] => numbersOf(ranges).map(item => ({ id: `item_${item}`, label: nameOf(item) }));

/** The name of each thing that can be worn, by its number. */
export const SUIKODEN_WORN_NAMES: Record<string, string> = Object.fromEntries(KINDS.filter(([id]) => WORN_KINDS.has(id)).flatMap(([, , ranges]) => numbersOf(ranges).map(item => [String(item), nameOf(item)])));

export const SUIKODEN_CATALOGUE_ITEMS: Catalogue['items'] = KINDS.flatMap(([, title, ranges]) =>
    itemsOf(ranges).map(({ id, label }) => ({ id, label, category: title, count: id, revealWhen: SUIKODEN_SAFE_TO_NAME })));
export const SUIKODEN_HELD_COUNTERS: Catalogue['counters'] = KINDS.flatMap(([, , ranges]) => itemsOf(ranges)).map(({ id, label }) => ({ id, label: `${label} held`, amount: true as const, revealWhen: SUIKODEN_SAFE_TO_NAME }));

const heldSlot = ({ id }: { readonly id: string }): CatalogueSlot => ({ id, when: { has: id } });
/** What is held now, not a set to fill. */
export const SUIKODEN_THING_GRIDS: Catalogue['inventoryLayouts'] = KINDS.map(([id, title, ranges]) => ({ kind: 'slotGrid' as const, id, title, columns: COLUMNS, count: false as const, slots: itemsOf(ranges).map(heldSlot) }));
