import type { Catalogue, CatalogueSlot, Condition } from '@mabelguide/sdk';
import { shNamedFromStep } from './guide.js';
import { SH_ITEM_NAMES, SH_ITEMS, SH_SHEETS, shItemId, type ShItem, type ShItemKind } from './items.js';
import { SH_SAFE_TO_NAME } from './steps.js';

/** What can be held, drawn only while it is. A key or a puzzle's part is named once the story has come to it. */

/** Only in a second game. */
const LATER_ONLY: ReadonlySet<ShItem> = new Set<ShItem>(['Katana', 'Chainsaw', 'RockDrill', 'HyperBlaster', 'GasolineTank', 'ChannelingStone']);

const GRIDS: readonly { readonly id: ShItemKind; readonly title: string }[] = [
    { id: 'weapons', title: 'Weapons' },
    { id: 'supplies', title: 'Supplies' },
    { id: 'keys', title: 'Keys' },
    { id: 'things', title: 'Other things' },
];
const COLUMNS = 4;

function namedWhen(item: ShItem): { revealWhen?: Condition } {
    if (LATER_ONLY.has(item)) return { revealWhen: { flag: 'finishedBefore' } };
    const { kind, label } = SH_ITEMS[item];
    return kind === 'supplies' || kind === 'weapons' ? { revealWhen: SH_SAFE_TO_NAME } : shNamedFromStep(label);
}

const titleOf = (kind: ShItemKind): string | undefined => GRIDS.find(g => g.id === kind)?.title;

export const SH_CATALOGUE_ITEMS: Catalogue['items'] = [
    ...SH_ITEM_NAMES.map(item => ({
        id: shItemId(item),
        label: SH_ITEMS[item].label,
        category: titleOf(SH_ITEMS[item].kind),
        ...(SH_ITEMS[item].counted ? { count: shItemId(item) } : {}),
        ...namedWhen(item),
    })),
    ...SH_SHEETS.map(({ id, label }) => ({ id, label, category: 'Maps', revealWhen: SH_SAFE_TO_NAME })),
];

export const SH_HELD_COUNTERS: Catalogue['counters'] = SH_ITEM_NAMES.filter(i => SH_ITEMS[i].counted).map(item => ({
    id: shItemId(item),
    label: `${SH_ITEMS[item].label} held`,
    amount: true as const,
}));

const heldSlot = (id: string): CatalogueSlot => ({ id, when: { all: [{ flag: 'bagRead' }, { has: id }] } });
/* what is held now, not a set to fill: no "3 of 12" */
const grid = (id: string, title: string, slots: readonly string[]): Catalogue['inventoryLayouts'][number] => ({
    kind: 'slotGrid',
    id,
    title,
    columns: COLUMNS,
    count: false,
    slots: slots.map(heldSlot),
});

export const SH_GRIDS: Catalogue['inventoryLayouts'] = [
    ...GRIDS.map(({ id, title }) => grid(id, title, SH_ITEM_NAMES.filter(i => SH_ITEMS[i].kind === id).map(shItemId))),
    grid('maps', 'Maps', SH_SHEETS.map(s => s.id)),
];
