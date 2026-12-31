import type { Catalogue, CatalogueSlot, Condition } from '@mabelguide/sdk';
import { ff8CardIcon, ff8GuardianIcon } from './icons.js';
import { FF8_CARDS, FF8_COMMON_CARDS, FF8_GUARDIANS, FF8_ITEMS } from './names.js';
import { ff8CardId, FF8_MENUS_ID } from './places.js';

/* What can be held, by the game's own numbers and names. A slot is drawn only while the thing is held. */

/** Always true: things here come and go, and no ordinary thing's name tells the story. Written once, for every thing says it. */
export const FF8_ALWAYS: Condition = { any: [{ at: FF8_MENUS_ID }, { not: { at: FF8_MENUS_ID } }] };
export const FF8_SAFE_TO_NAME: Condition = { ref: 'always' };
/** Five, so the longest word of a name fits its tile on a phone. */
const COLUMNS = 5;

/** The game's list runs by kind, each beginning with the thing named here. */
const STARTS = [
    ['medicine', 'Items', 'Potion'],
    ['for_guardians', 'For Guardian Forces', 'G-Potion'],
    ['ammo', 'Ammo', 'Normal Ammo'],
    ['materials', 'Materials', 'M-Stone Piece'],
    ['special', 'Special things', 'Girl Next Door'],
    ['magazines', 'Magazines', 'Weapons Mon 1st'],
] as const;
interface Held {
    readonly id: string;
    readonly label: string;
}
const KINDS = STARTS.map(([id, title, first], i) => {
    const [from, next] = [FF8_ITEMS.indexOf(first), STARTS[i + 1]?.[2]];
    const things = FF8_ITEMS.slice(from, next === undefined ? undefined : FF8_ITEMS.indexOf(next)).map((label, n): Held => ({ id: `item_${from + n}`, label }));
    return { id, title, things };
});
const guardians = FF8_GUARDIANS.map((label, i): Held => ({ id: `guardian_${i}`, label }));
const cards = FF8_CARDS.map((label, i): Held => ({ id: ff8CardId(i), label }));

export const FF8_HELD: Catalogue['items'] = [
    ...KINDS.flatMap(({ title, things }) => things.map(({ id, label }) => ({ id, label, category: title, count: id, revealWhen: FF8_SAFE_TO_NAME }))),
    ...guardians.map(({ id, label }, i) => ({ id, label, category: 'Guardian Forces', icon: ff8GuardianIcon(i), revealWhen: { has: id } })),
    /* a rare card is of somebody the player may not have met */
    ...cards.map(({ id, label }, i) => ({ id, label: `${label} Card`, category: 'Cards', icon: ff8CardIcon(i), ...(i < FF8_COMMON_CARDS ? { count: id, revealWhen: FF8_SAFE_TO_NAME } : { revealWhen: { has: id } }) })),
];
export const FF8_HELD_COUNTERS: Catalogue['counters'] = [...KINDS.flatMap(k => k.things), /* of a rare card there is only one */ ...cards.slice(0, FF8_COMMON_CARDS).map(({ id, label }) => ({ id, label: `${label} Card` }))].map(({ id, label }) => ({ id, label: `${label} held`, amount: true as const }));

const heldSlot = ({ id }: Held): CatalogueSlot => ({ id, when: { has: id } });
const grid = (id: string, title: string, things: readonly Held[]): NonNullable<Catalogue['inventoryLayouts']>[number] => ({ kind: 'slotGrid', id, title, columns: COLUMNS, count: false, slots: things.map(heldSlot) });
/** What is held now, not a set to fill. */
export const FF8_GRIDS: Catalogue['inventoryLayouts'] = [
    grid('guardian_forces', 'Guardian Forces', guardians),
    ...KINDS.map(({ id, title, things }) => grid(id, title, things)),
    grid('rare_cards', 'Rare cards', cards.slice(FF8_COMMON_CARDS)),
    grid('common_cards', 'Common cards', cards.slice(0, FF8_COMMON_CARDS)),
];
