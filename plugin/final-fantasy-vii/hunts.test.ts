import { createEvaluationContext, evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { stateAt } from './guide.fixtures.js';
import { FF7_HUNTS, withFf7Hunts } from './hunts.js';
import { ff7Pack } from './pack.js';
import { FF7_LEARNED_SET, FF7_MARKS_SET } from './places.js';

const { catalogue } = ff7Pack;
const LATE = 1998;

function found(id: string, state: GameState): string[] {
    const set = catalogue.collectibles.find(s => s.id === id);
    const ctx = createEvaluationContext(catalogue, state);
    return (set?.entries ?? []).filter(e => e.collectedBy && evaluate(e.collectedBy, state, ctx) === 'met').map(e => e.name);
}
const withLearned = (bytes: readonly number[]): GameState => ({ ...stateAt(LATE), flagSets: { [FF7_LEARNED_SET]: [...bytes] } });
const withMark = (index: number, bit: number, held: readonly string[] = []): GameState => ({
    ...stateAt(LATE, undefined, held),
    flagSets: { [FF7_MARKS_SET]: Array.from({ length: 1280 }, (_, i) => (i === index ? 1 << bit : 0)) },
});

describe('Final Fantasy VII: things to hunt, with what is left', () => {
    it('FF7-43: has every enemy skill, summon and last limit break, each with where and how', () => {
        expect(FF7_HUNTS.map(({ id, entries }) => [id, entries?.length])).toEqual([['enemy_skills', 24], ['summon_materia', 16], ['last_limit_breaks', 8]]);
        for (const entry of FF7_HUNTS.flatMap(s => s.entries ?? [])) expect(entry.where?.length, entry.name).toBeGreaterThan(30);
    });

    it('FF7-43: ticks an enemy skill by its own bit, in the order the game keeps them', () => {
        expect(found('enemy_skills', withLearned([0, 0, 0, 0, 0]))).toEqual([]);
        expect(found('enemy_skills', withLearned([1, 1 << 6, 1 << 7, 0xff, 0xff]))).toEqual(['Frog Song', 'Trine', 'Pandora’s Box']);
        expect(found('enemy_skills', withLearned([0xff, 0xff, 0xff, 0, 0]))).toHaveLength(24);
    });

    it('FF7-43: ticks a last limit break by who has learned it', () => {
        expect(found('last_limit_breaks', withLearned([0xff, 0xff, 0xff, 0, 0]))).toEqual([]);
        expect(found('last_limit_breaks', withLearned([0, 0, 0, 1 << 4, 1]))).toEqual(['Cosmo Memory (Red XIII)', 'Highwind (Cid)']);
        expect(found('last_limit_breaks', withLearned([0, 0, 0, 0xff & ~(1 << 6), 1]))).toHaveLength(8);
    });

    it('FF7-43: ticks a summon that is held, was taken, or went into the Master Summon', () => {
        const names = catalogue.collectibles.find(s => s.id === 'summon_materia')?.entries?.map(e => e.name) ?? [];
        for (const [i, name] of names.entries()) {
            const id = catalogue.items.find(item => item.id.startsWith('materia_') && item.label.replace('of Round', 'of the Round') === name)?.id;
            if (id === undefined) throw new Error(`no materia ${name}`);
            expect(found('summon_materia', stateAt(LATE, undefined, [id])), name).toEqual([names[i]]);
        }
        expect(found('summon_materia', withMark(134, 3))).toEqual(['Shiva']);
        expect(found('summon_materia', withMark(0, 0, ['materia_90']))).toEqual(names);
        expect(found('summon_materia', withMark(0, 0))).toEqual([]);
    });

    it('FF7-43: opens a summon that lies in one place on the Map', () => {
        const entries = catalogue.collectibles.find(s => s.id === 'summon_materia')?.entries ?? [];
        expect(entries.filter(e => e.pinId === undefined).map(e => e.name)).toEqual(['Choco/Mog', 'Leviathan', 'Bahamut ZERO']);
        expect(entries.find(e => e.name === 'Shiva')).toMatchObject({ locationId: 'field-431', pinId: 'find_f431_134_3' });
    });

    it('FF7-43: each hunt has a card in Items that counts it and opens it, for the app opens a list from nowhere else', () => {
        const drawn = catalogue.inventoryLayouts.flatMap(l => (l.kind === 'counters' ? l.counters : []));
        for (const { id, counter, entries } of catalogue.collectibles) {
            expect(drawn, id).toContain(counter);
            expect(catalogue.counters.find(c => c.id === counter)?.max, id).toBe(entries?.length);
        }
    });

    it('FF7-43: counts what is found, and says nothing where a part of it isn’t read', () => {
        const countsOf = (state: GameState) => withFf7Hunts(state).counters ?? {};
        const marks = Array.from({ length: 1280 }, () => 0);
        const whole: GameState = { ...stateAt(LATE, undefined, ['materia_74']), counters: { storyProgress: LATE }, flagSets: { [FF7_LEARNED_SET]: [0b11, 0, 1, 0b100, 1], [FF7_MARKS_SET]: marks } };
        expect(countsOf(whole)).toMatchObject({ skillsLearned: 3, summonsFound: 1, lastLimitsLearned: 2, storyProgress: LATE });
        const { inventory: _bag, ...noBag } = whole;
        expect(countsOf(noBag)).not.toHaveProperty('summonsFound');
        expect(countsOf({ ...whole, flagSets: { [FF7_MARKS_SET]: marks } })).not.toHaveProperty('skillsLearned');
    });

    it('FF7-43: lists a thing once it can be had, and in the end every one', () => {
        const listed = (id: string, story: number): number => {
            const state = stateAt(story);
            const entries = catalogue.collectibles.find(s => s.id === id)?.entries ?? [];
            return entries.filter(e => e.when && evaluate(e.when, state, createEvaluationContext(catalogue, state)) === 'met').length;
        };
        const ids = ['enemy_skills', 'summon_materia', 'last_limit_breaks'];
        expect(ids.map(id => listed(id, 334))).toEqual([0, 0, 0]);
        expect(ids.map(id => listed(id, 469))).toEqual([10, 5, 1]);
        expect(ids.map(id => listed(id, LATE))).toEqual([24, 16, 8]);
    });

    it('FF7-43: tells of no hunt before it can begin', () => {
        const told = (story: number): string[] => catalogue.collectibles.filter(s => s.revealWhen && evaluate(s.revealWhen, stateAt(story), createEvaluationContext(catalogue, stateAt(story))) === 'met').map(s => s.id);
        expect([1, 335, 385, 469].map(story => told(story).length)).toEqual([0, 1, 2, 3]);
    });
});
