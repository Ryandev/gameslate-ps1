import type { CollectibleEntry, GamePack, ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { BOF4_NO_SOURCE_WHERE } from './breath-of-fire-iv/masters.js';
import { specToChecklistFacts, specToGuideFacts } from './entry-facts.js';
import plugin from './live.js';
import { XG_NO_SOURCE_WHERE } from './xenogears/items.js';

/* Sets whose rows aren't things found somewhere: a spell is cast, not found. */
const SETS_WITHOUT_A_PLACE = new Set(['alucard_spells']);

/* A game's rows that no source places, each with why; a row that gets its Where must come off (below). */
const NO_SOURCE_WHERE: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    xenogears: XG_NO_SOURCE_WHERE,
    'breath-of-fire-iv': BOF4_NO_SOURCE_WHERE,
};

const rows = (pack: GamePack) =>
    (pack.catalogue.collectibles ?? []).flatMap(set =>
        (set.entries ?? []).map(entry => ({ set: set.id, entry })),
    );

const heldItem = (e: CollectibleEntry): string | undefined =>
    e.collectedBy && 'has' in e.collectedBy && typeof e.collectedBy.has === 'string'
        ? e.collectedBy.has
        : undefined;

describe('entry facts', () => {
    it.each([
        [{ where: 'Here.' }, { where: 'Here.' }, { where: 'Here.' }],
        [
            { where: 'Here.', needs: ['a', 'b'] },
            { where: 'Here.', needItems: ['a', 'b'] },
            { where: 'Here.', needs: ['a', 'b'] },
        ],
        [
            { where: 'Here.', needsText: 'A or B' },
            { where: 'Here.', needs: [['A or B']] },
            { where: 'Here.', needsText: 'A or B' },
        ],
        [
            { where: 'Here.', reward: [{ count: 2, text: 'More' }] },
            { where: 'Here.', reward: [{ count: 2, text: 'More' }] },
            { where: 'Here.', reward: [{ count: 2, text: 'More' }] },
        ],
    ])('splits %o into a checklist row and a guide entry', (spec, row, guide) => {
        expect(specToChecklistFacts(spec)).toEqual(row);
        expect(specToGuideFacts(spec)).toEqual(guide);
    });

    it('FACTS-01: a checklist row is named for the thing, its place in Where, never in its name', () => {
        const problems: string[] = [];
        let checked = 0;
        for (const pack of plugin.packs) {
            for (const { set, entry } of rows(pack)) {
                const at = `${pack.id} ${set}/${entry.id}`;
                if (SETS_WITHOUT_A_PLACE.has(set)) continue;
                checked++;
                /* a row no source places is left with no Where (FACTS-05), each listed with why */
                const unplaced = entry.id in (NO_SOURCE_WHERE[pack.id] ?? {});
                if (!entry.where && !unplaced) problems.push(`${at}: no where`);
                if (entry.where && unplaced) problems.push(`${at}: has a where, and is listed as having none`);
                if (entry.where && entry.name.includes(entry.where))
                    problems.push(`${at}: its where is in its name`);
                if (entry.locationName && entry.name.includes(entry.locationName))
                    problems.push(`${at}: "${entry.locationName}" is in its name`);
            }
        }
        expect(checked).toBeGreaterThan(100);
        expect(problems).toEqual([]);
    });

    it('FACTS-02: a row and its item details give the same Where, Needs and Reward', () => {
        const problems: string[] = [];
        let compared = 0;
        for (const pack of plugin.packs) {
            const guide = new Map<string, ReferenceEntry>(
                (pack.catalogue.itemGuide ?? []).flatMap(g => (g.item ? [[g.item, g]] : [])),
            );
            for (const { set, entry } of rows(pack)) {
                const item = heldItem(entry);
                const g = item ? guide.get(item) : undefined;
                if (!g) continue;
                compared++;
                const row = {
                    where: entry.where,
                    needs: entry.needItems,
                    needsText: entry.needs?.map(alt => alt.join(' ')).join(' or '),
                    reward: entry.reward,
                };
                const details = {
                    where: g.where,
                    needs: g.needs,
                    needsText: g.needsText,
                    reward: g.reward,
                };
                if (JSON.stringify(row) !== JSON.stringify(details))
                    problems.push(`${pack.id} ${set}/${entry.id}`);
            }
        }
        expect(compared).toBeGreaterThan(100);
        expect(problems).toEqual([]);
    });
});
