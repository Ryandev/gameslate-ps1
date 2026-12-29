import type { Condition, MapLandmark } from '@gameslate/sdk';
import { FF7_ITEM } from './addresses.js';
import { treasurePins } from '../treasure-pins.js';
import type { FieldPoint } from './field-file.js';
import type { Ff7FieldFinds, Ff7Find, Ff7Mark, Ff7ThingKind } from './field-finds.js';
import { FF7_THING_NAMES } from './item-names.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { FF7_MARKS_SET } from './places.js';

/*
 * A field's things on the Map, each ticked by the bit of the save its own script leaves (FF7-17). A
 * pin says what kind of thing it is, which the game shows by how it lies there, and never which one.
 */
const LABELS: Readonly<Record<Ff7ThingKind, string>> = { items: 'Item', materia: 'Materia', key_items: 'Key item' };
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

function categoryOf(kind: Ff7ThingKind): Pick<MapLandmark, 'category'> {
    if (kind === 'materia') return { category: PIN_CATEGORIES.materia };
    return kind === 'items' ? { category: PIN_CATEGORIES.items } : { category: PIN_CATEGORIES.key_items };
}

export function ff7FindPins(field: number, { finds, shops }: Ff7FieldFinds, placeOf: (spot: FieldPoint) => [number, number, number]): MapLandmark[] {
    return [
        ...finds.flatMap(find => {
            const pin = { label: LABELS[find.kind], world: placeOf(find.spot), kind: 'poi', ...categoryOf(find.kind) } as const;
            if (find.mark === null) return [{ ...pin, id: `find_f${field}_p${find.person}`, context: UNTRACKED }];
            const { index, bit } = find.mark;
            return treasurePins({ ...pin, id: `find_f${field}_${index}_${bit}`, collectedBy: ff7Marked(find.mark), contents: contentsOf(find) });
        }),
        ...shops.map((shop): MapLandmark => ({
            id: `shop_f${field}_${shop.person}`,
            label: 'Shop',
            world: placeOf(shop.spot),
            kind: 'npc',
            category: PIN_CATEGORIES.shops,
        })),
    ];
}
