import type { Catalogue, CatalogueSlot, Condition } from '@mabelguide/sdk';
import { FF7_ITEM } from './addresses.js';
import { ff7FaceIcon } from './icons.js';
import { FF7_THING_NAMES } from './item-names.js';
import { fromStory } from './story.js';

/*
 * What can be held, by the game's own numbers and names (FF7-06). A slot is drawn only while the
 * thing is held.
 */

/** The people by their number in the game. The last two only travel along for a while. */
export const FF7_PEOPLE = ['Cloud', 'Barret', 'Tifa', 'Aeris', 'Red XIII', 'Yuffie', 'Cait Sith', 'Vincent', 'Cid', 'Young Cloud', 'Sephiroth'] as const;
const WHO_JOIN = 9;
/** The story number each may be named from, so that their name isn't kept back once they have left. */
const NAMED_FROM: readonly number[] = [1, 1, 48, 140, 284, 387, 446, 523, 535, 335, 335];
export const FF7_PERSON_NAMED: readonly Condition[] = NAMED_FROM.map(fromStory);

/**
 * Always true. The app takes what isn't held now for unseen, and holds back every text that names it. Things
 * here come and go, so a Potion used up would hide each line about Potions, and no name of theirs tells the story.
 */
export const FF7_SAFE_TO_NAME: Condition = { any: [{ flag: 'bagRead' }, { not: { flag: 'bagRead' } }] };

interface Kind {
    readonly id: keyof typeof FF7_THING_NAMES;
    readonly title: string;
    readonly prefix: 'item_' | 'materia_' | 'key_';
    /** The number of the first of its names. */
    readonly first: number;
}

export const FF7_KINDS: readonly Kind[] = [
    { id: 'items', title: 'Items', prefix: 'item_', first: 0 },
    { id: 'weapons', title: 'Weapons', prefix: 'item_', first: FF7_ITEM.weapons },
    { id: 'armour', title: 'Armor', prefix: 'item_', first: FF7_ITEM.armour },
    { id: 'accessories', title: 'Accessories', prefix: 'item_', first: FF7_ITEM.accessories },
    { id: 'materia', title: 'Materia', prefix: 'materia_', first: 0 },
    { id: 'key_items', title: 'Key Items', prefix: 'key_', first: 0 },
];

const COLUMNS = 6;

/** Each thing of a kind that the game has. */
const thingsOf = ({ id, prefix, first }: Kind): { id: string; name: string }[] =>
    FF7_THING_NAMES[id].flatMap((name: string, i) => (name === '' ? [] : [{ id: `${prefix}${first + i}`, name }]));

export const FF7_ITEMS: Catalogue['items'] = [
    ...FF7_KINDS.flatMap(kind =>
        thingsOf(kind).map(({ id, name }) => ({
            id,
            label: name,
            category: kind.title,
            /* the game holds a key item or doesn't */
            ...(kind.prefix === 'key_' ? {} : { count: id, revealWhen: FF7_SAFE_TO_NAME }),
        })),
    ),
    ...FF7_PEOPLE.map((name, i) => ({ id: `char_${i}`, label: name, short: name, icon: ff7FaceIcon(i), category: 'Party', revealWhen: FF7_PERSON_NAMED[i] })),
];

export const FF7_HELD_COUNTERS: Catalogue['counters'] = FF7_KINDS.filter(k => k.prefix !== 'key_').flatMap(kind =>
    thingsOf(kind).map(({ id, name }) => ({ id, label: `${name} held`, amount: true as const })),
);

const heldSlot = ({ id }: { id: string }): CatalogueSlot => ({ id, when: { all: [{ flag: 'bagRead' }, { has: id }] } });

export const FF7_THING_GRIDS: Catalogue['inventoryLayouts'] = [
    ...FF7_KINDS.map(kind => ({
        kind: 'slotGrid' as const,
        id: kind.id,
        title: kind.title,
        columns: COLUMNS,
        /* what is held now, not a set to fill */
        count: false as const,
        slots: thingsOf(kind).map(heldSlot),
    })),
    { kind: 'slotGrid', id: 'party_members', title: 'Party Members', columns: 3, slots: Array.from({ length: WHO_JOIN }, (_, i) => ({ id: `char_${i}`, when: { flag: 'bagRead' } })) },
];
