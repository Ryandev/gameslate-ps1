import type { Catalogue, Condition, MapLandmark } from '@mabelguide/sdk';
import { FF7_ITEM } from './addresses.js';
import { treasurePins } from '../treasure-pins.js';
import type { FieldPoint } from './field-file.js';
import type { Ff7FieldFinds, Ff7Find, Ff7Mark, Ff7ThingKind } from './field-finds.js';
import { FF7_PIN_ICONS } from './icons.js';
import { FF7_THING_NAMES } from './item-names.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { FF7_MARKS_SET } from './places.js';

/*
 * A field's things on the Map, each ticked by the bit of the save its own script leaves (FF7-17). A
 * pin says what kind of thing it is, which the game shows by how it lies there, and never which one.
 */
const LABELS: Readonly<Record<Ff7ThingKind, string>> = { items: 'Item', materia: 'Materia', key_items: 'Key item' };
const SHOP = 'Shop';
/** Who lets the party rest (`people-pins.ts`). */
export const FF7_REST = 'Rest';
/** On the pin of a thing that can't tick, so that nobody waits for it to. */
const UNTRACKED = 'The game’s save doesn’t say whether you have this one, so it stays on the Map.';

const { items, weapons, armour, accessories, materia, key_items } = FF7_THING_NAMES;
/** The names by the game's own numbers: the four kinds of item are one list. */
const NAMES: Readonly<Record<Ff7ThingKind, readonly string[]>> = {
    items: [...Array.from({ length: FF7_ITEM.weapons }, (_, i) => items[i] ?? ''), ...weapons, ...armour, ...accessories],
    materia,
    key_items,
};

export const ff7Marked = ({ index, bit }: Ff7Mark): Condition => ({ bit: { set: FF7_MARKS_SET, index, mask: 1 << bit } });

function contentsOf({ kind, thing }: Ff7Find): string | null {
    const name = thing && NAMES[kind][thing.id];
    if (!name) return null;
    return thing.count > 1 ? `${name} × ${thing.count}` : name;
}

/** Its row in the Map's list, and a colour that stands off the game's dark pictures (FF7-23). */
function lookOf(kind: Ff7ThingKind): Pick<MapLandmark, 'category' | 'tint'> {
    if (kind === 'materia') return { category: PIN_CATEGORIES.materia, tint: 'green' };
    return kind === 'items' ? { category: PIN_CATEGORIES.items, tint: 'yellow' } : { category: PIN_CATEGORIES.key_items, tint: 'orange' };
}

/** A picture for each kind, taken or not. The app draws the category's own sign until they are built. */
const pictured = (label: string, icon: string): Catalogue['pinRules'] => [
    { id: `${icon}_pin`, match: { kind: 'poi', label }, icon },
    { id: `${icon}_taken_pin`, match: { kind: 'poi', labelContains: `${label}: ` }, icon },
];
export const FF7_PIN_PICTURES: Catalogue['pinRules'] = [
    ...pictured(LABELS.materia, FF7_PIN_ICONS.materia),
    /* before the items: "Key item: " has "item: " in it, and case is all that tells them apart */
    ...pictured(LABELS.key_items, FF7_PIN_ICONS.keyItem),
    ...pictured(LABELS.items, FF7_PIN_ICONS.item),
    { id: 'shop_pin', match: { label: SHOP }, icon: FF7_PIN_ICONS.shop },
    { id: 'rest_pin', match: { label: FF7_REST }, icon: FF7_PIN_ICONS.rest },
];

export const ff7ShopPin = (field: number, person: number): string => `shop_f${field}_${person}`;

export function ff7FindPins(field: number, { finds, shops }: Ff7FieldFinds, placeOf: (spot: FieldPoint) => [number, number, number]): MapLandmark[] {
    return [
        ...finds.flatMap(find => {
            const pin = { label: LABELS[find.kind], world: placeOf(find.spot), kind: 'poi', ...lookOf(find.kind) } as const;
            if (find.mark === null) return [{ ...pin, id: `find_f${field}_p${find.person}`, context: UNTRACKED }];
            const { index, bit } = find.mark;
            return treasurePins({ ...pin, id: `find_f${field}_${index}_${bit}`, collectedBy: ff7Marked(find.mark), contents: contentsOf(find) });
        }),
        ...shops.map((shop): MapLandmark => ({
            id: ff7ShopPin(field, shop.person),
            label: SHOP,
            world: placeOf(shop.spot),
            kind: 'npc',
            category: PIN_CATEGORIES.shops,
        })),
    ];
}
