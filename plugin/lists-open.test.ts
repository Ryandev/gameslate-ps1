import type { Catalogue } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from './live.js';

/*
 * The app opens a list of things to find from two places only (core, packages/web/src): a counter Items
 * draws, in its row or on a card (panels/InventoryPanel.tsx, widgets/InventoryLayouts.tsx), and a row of
 * a list already open that names another (widgets/ChecklistStack.tsx). A list with neither is in the
 * pack and on no page.
 */
type Lists = Pick<Catalogue, 'counterRow' | 'inventoryLayouts' | 'counters' | 'collectibles'>;

function listsNothingOpens(cat: Lists): string[] {
    const drawn = [
        ...(cat.counterRow ?? []).flatMap(cell => (cell.kind === 'count' ? [cell.counter] : [])),
        ...cat.inventoryLayouts.flatMap(layout => (layout.kind === 'counters' ? layout.counters : [])),
    ];
    /* as the sdk's findCounterChecklist: the list a counter names, else the first that it totals */
    const reached = new Set(
        drawn.map(id => cat.counters.find(c => c.id === id)?.opens?.checklist ?? cat.collectibles.find(set => set.counter === id)?.id),
    );
    /* a set grows while it is walked, so a list opened from a list opened from a counter counts too */
    for (const id of reached) for (const row of cat.collectibles.find(set => set.id === id)?.entries ?? []) reached.add(row.opens?.checklist);
    return cat.collectibles.map(set => set.id).filter(id => !reached.has(id));
}

describe('lists of things to find', () => {
    it('LISTS-01: finds a list that no count and no row leads to, and none that a drawn one does', () => {
        const row = (checklist?: string) => ({ id: 'thing', name: 'Thing', collectedBy: { has: 'thing' }, ...(checklist === undefined ? {} : { opens: { checklist } }) });
        const set = (id: string, counter?: string, opens?: string) => ({ id, title: id, noun: id, ...(counter === undefined ? {} : { counter }), entries: [row(opens)] });
        const found = listsNothingOpens({
            counterRow: [{ kind: 'count', counter: 'inRow' }],
            inventoryLayouts: [{ kind: 'counters', id: 'cards', title: 'Cards', counters: ['onCard'] }],
            counters: [{ id: 'inRow', label: 'In the row' }, { id: 'onCard', label: 'On a card', opens: { checklist: 'named' } }, { id: 'notDrawn', label: 'On no page' }],
            collectibles: [set('counted', 'inRow', 'fromRow'), set('fromRow'), set('named'), set('unseen', 'notDrawn'), set('fromUnseen')],
        });
        expect(found).toEqual(['unseen', 'fromUnseen']);
    });

    it.each(plugin.packs.map(pack => [pack.id, pack.catalogue] as const))('LISTS-01: a player can open each one of %s', (id, catalogue) => {
        expect(listsNothingOpens(catalogue).map(set => `${id}: nothing in the app opens the list "${set}"`)).toEqual([]);
    });
});
