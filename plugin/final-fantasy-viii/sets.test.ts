import { evaluate } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedFf8Console } from './console.fixtures.js';
import { FF8_ALL_GROUPS } from './evidence.js';
import { ff8Pack } from './pack.js';
import { stateWith } from './pack.fixtures.js';
import { FF8_GUARDIANS } from './names.js';
import { readFf8Raw } from './raw.js';
import { FF8_SETS, ff8SetCounts } from './sets.js';
import { FF8_SIDES, FF8_SIDE_SECTIONS } from './side-quests.js';
import { ff8State } from './source.js';

const rows = (id: string) => FF8_SETS.find(s => s.counter === id)?.entries ?? [];

describe('FF8-32: what there is a set number of', () => {
    it('is every Guardian Force, card, magazine to find and copy of Timber Maniacs', () => {
        expect(FF8_SETS.map(s => [s.counter, s.entries?.length])).toEqual([['guardians', 16], ['cardKinds', 110], ['magazines', 15], ['maniacs', FF8_SIDES.filter(s => s.id.startsWith('maniacs_')).length]]);
        expect(rows('maniacs')).toHaveLength(13);
        expect(FF8_SETS.flatMap(s => s.entries ?? []).filter(e => e.collectedBy === undefined || e.where === undefined).map(e => e.id)).toEqual([]);
    });
    it('has no name a side quest heading has, unless the two list the same things', () => {
        /* Timber Maniacs is the same thing in both: as many here as there */
        const same = FF8_SETS.flatMap(s => { const list = FF8_SIDE_SECTIONS.find(({ section }) => section === s.title); return list === undefined ? [] : [[s.title, s.entries?.length, list.sides.length]]; });
        expect(same).toEqual([['Timber Maniacs', 13, 13]]);
        expect(FF8_SETS.map(s => s.title)).toEqual(expect.arrayContaining(['Guardian Forces', 'Weapon, combat and occult magazines to find']));
    });
    it('is counted as its rows are ticked, a kind once however many are held, and not at all while there is none', () => {
        expect(ff8SetCounts(stateWith(500))).toEqual({});
        const state = stateWith(500, {}, ['guardian_0', 'guardian_1', 'card_0', 'card_109', 'item_178']);
        expect(ff8SetCounts(state)).toEqual({ guardians: 2, cardKinds: 2, magazines: 1 });
        for (const { counter = '', entries = [] } of FF8_SETS) expect(entries.filter(e => e.collectedBy && evaluate(e.collectedBy, state) === 'met').length, counter).toBe(ff8SetCounts(state)[counter] ?? 0);
        const { inventory: _, ...unread } = state;
        expect(ff8SetCounts(unread)).toEqual({});
    });
    it('comes with the state, and with its number of all there are', () => {
        const raw = readFf8Raw(seedFf8Console().memory);
        const state = raw && ff8State(raw, 1, FF8_ALL_GROUPS);
        expect(state?.counters).toMatchObject(ff8SetCounts({ ...stateWith(0), ...state }));
        expect(state?.counters?.guardians).toBeGreaterThan(0);
        expect(ff8Pack.catalogue.counters?.find(c => c.id === 'cardKinds')?.max).toBe(110);
    });
    it('names a Guardian Force or a rare card no sooner than the side quest for it does', () => {
        const told = (id: string, story: number) => { const row = [...rows('guardians'), ...rows('cardKinds')].find(e => e.id === id); return row?.revealWhen && evaluate(row.revealWhen, stateWith(story)); };
        for (const [id, side] of [['guardian_3', 'siren'], ['guardian_12', 'bahamut'], ['guardian_15', 'eden']] as const) {
            const from = FF8_SIDES.find(s => s.id === side)?.from ?? 0;
            expect([told(id, from - 1), told(id, from)], id).toEqual(['unmet', 'met']);
        }
        expect(rows('guardians').filter(e => FF8_GUARDIANS.some(g => new RegExp(`\\b${g}\\b`).test(e.name))).map(e => e.name)).toEqual([]);
    });
});
