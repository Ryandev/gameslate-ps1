import { createEvaluationContext, evaluate, type CollectibleEntry, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { stateAt } from './guide.fixtures.js';
import { FF7_HUNTS, withFf7Hunts } from './hunts.js';
import { ff7Pack } from './pack.js';
import { FF7_LEARNED_SET, FF7_MARKS_SET } from './places.js';
import { FF7_STORY_POINTS } from './story.js';

const { catalogue } = ff7Pack;
const LATE = 1998;

/** The rows of a list at this point of the story. */
function rowsAt(id: string, state: GameState, ctx = createEvaluationContext(catalogue, state)): CollectibleEntry[] {
    return (catalogue.collectibles.find(s => s.id === id)?.entries ?? []).filter(e => e.when && evaluate(e.when, state, ctx) === 'met');
}
function found(id: string, state: GameState): string[] {
    const ctx = createEvaluationContext(catalogue, state);
    return rowsAt(id, state).filter(e => e.collectedBy && evaluate(e.collectedBy, state, ctx) === 'met').map(e => e.name);
}
const withLearned = (bytes: readonly number[]): GameState => ({ ...stateAt(LATE), flagSets: { [FF7_LEARNED_SET]: [...bytes], [FF7_MARKS_SET]: Array.from({ length: 1280 }, () => 0) } });
const withMarks = (story: number, marks: Readonly<Record<number, number>>, held: readonly string[] = []): GameState => ({
    ...stateAt(story, undefined, held),
    flagSets: { [FF7_MARKS_SET]: Array.from({ length: 1280 }, (_, i) => marks[i] ?? 0) },
});
const withMark = (index: number, bit: number, held: readonly string[] = []): GameState => withMarks(LATE, { [index]: 1 << bit }, held);

describe('Final Fantasy VII: things to hunt, with what is left', () => {
    it('FF7-43: has every enemy skill, summon and last limit break, each with where and how', () => {
        const names = FF7_HUNTS.map(({ id, entries = [] }) => [id, new Set(entries.map(e => e.name)).size]);
        expect(names).toEqual([['enemy_skills', 24], ['summon_materia', 16], ['last_limit_breaks', 8]]);
        const ids = FF7_HUNTS.flatMap(s => (s.entries ?? []).map(e => e.id));
        expect(new Set(ids).size).toBe(ids.length);
        for (const entry of FF7_HUNTS.flatMap(s => s.entries ?? [])) expect(entry.where?.length, entry.name).toBeGreaterThan(20);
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
        const names = rowsAt('summon_materia', stateAt(LATE)).map(e => e.name);
        expect(names).toHaveLength(16);
        for (const [i, name] of names.entries()) {
            const id = catalogue.items.find(item => item.id.startsWith('materia_') && item.label.replace('of Round', 'of the Round') === name)?.id;
            if (id === undefined) throw new Error(`no materia ${name}`);
            expect(found('summon_materia', stateAt(LATE, undefined, [id])), name).toEqual([names[i]]);
        }
        expect(found('summon_materia', withMark(134, 3))).toEqual(['Shiva']);
        expect(found('summon_materia', withMark(0, 0, ['materia_90']))).toEqual(names);
        expect(found('summon_materia', withMark(0, 0))).toEqual([]);
        /* the collector in Kalm gives a Master Summon for a harp: whoever has that one has found none by it */
        expect(found('summon_materia', withMark(393, 5, ['materia_90']))).toEqual([]);
    });

    it('FF7-43: opens a summon that lies in one place on the Map', () => {
        const entries = catalogue.collectibles.find(s => s.id === 'summon_materia')?.entries ?? [];
        const withPin = new Set(entries.filter(e => e.pinId !== undefined).map(e => e.name));
        expect([...new Set(entries.map(e => e.name))].filter(name => !withPin.has(name))).toEqual(['Choco/Mog', 'Leviathan', 'Bahamut ZERO']);
        expect(entries.find(e => e.name === 'Shiva')).toMatchObject({ locationId: 'field-431', pinId: 'find_f431_134_3' });
    });

    it('FF7-43: each hunt has a card in Items that counts it and opens it, for the app opens a list from nowhere else', () => {
        const drawn = catalogue.inventoryLayouts.flatMap(l => (l.kind === 'counters' ? l.counters : []));
        for (const { id, counter, entries } of catalogue.collectibles) {
            expect(drawn, id).toContain(counter);
            expect(catalogue.counters.find(c => c.id === counter)?.max, id).toBe(new Set(entries?.map(e => e.name)).size);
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
        const listed = (id: string, story: number): number => rowsAt(id, stateAt(story)).length;
        const ids = ['enemy_skills', 'summon_materia', 'last_limit_breaks'];
        expect(ids.map(id => listed(id, 334))).toEqual([0, 0, 0]);
        expect(ids.map(id => listed(id, 469))).toEqual([10, 5, 0]);
        expect(ids.map(id => listed(id, LATE))).toEqual([24, 16, 8]);
    });

    it('FF7-43: has one row for each thing at every point of the story, whatever is beaten', () => {
        const beaten: readonly Readonly<Record<number, number>>[] = [{}, { 1166: 1 << 1, 123: 1 }];
        for (const story of FF7_STORY_POINTS) for (const marks of beaten) {
            const state = withMarks(story, marks);
            const ctx = createEvaluationContext(catalogue, state);
            for (const { id } of FF7_HUNTS) {
                const names = rowsAt(id, state, ctx).map(e => e.name);
                expect(new Set(names).size, `${id} at ${story}`).toBe(names.length);
            }
        }
    });

    it.each([
        ['Bad Breath', 998, {}, ['Gaea’s Cliff'], ['Northern Crater']],
        ['Bad Breath', 999, {}, ['Nowhere just now'], ['Gaea']],
        ['Bad Breath', 1604, {}, ['Northern Crater'], ['Gaea']],
        ['Magic Breath', 1604, {}, ['Northern Crater'], ['Gaea']],
        ['Death Sentence', 513, {}, ['Cave of the Gi'], []],
        ['Death Sentence', 514, {}, ['Nowhere just now'], ['Cave']],
        ['Death Sentence', LATE, {}, ['Forgotten Capital'], ['Cave']],
        ['Trine', 523, {}, ['Mt. Nibel'], ['pagoda']],
        ['Trine', 700, {}, ['pagoda', 'Gaea’s Cliff'], ['Mt. Nibel']],
        ['Trine', 700, { 1166: 1 << 1 }, ['Gaea’s Cliff'], ['pagoda', 'Mt. Nibel']],
        ['Trine', LATE, {}, ['pagoda'], ['Gaea', 'Mt. Nibel']],
        ['Trine', LATE, { 1166: 1 << 1 }, ['can’t be had any more'], ['pagoda', 'Gaea', 'Mt. Nibel']],
        ['Shadow Flare', 1580, {}, ['Ultimate Weapon'], ['Northern Crater']],
        ['Shadow Flare', LATE, { 123: 1 }, ['Northern Crater'], ['Ultimate Weapon']],
        ['Laser', LATE, {}, ['by buggy', 'Northern Crater'], ['While you are held']],
        ['Frog Song', LATE, {}, ['Gongaga', 'Northern Crater'], []],
    ] as const)('FF7-43: says of %s at %i where it can be had then', (name, story, marks, says, not) => {
        const [row] = rowsAt('enemy_skills', withMarks(story, marks)).filter(e => e.name === name);
        for (const words of says) expect(row?.where).toContain(words);
        for (const words of not) expect(row?.where).not.toContain(words);
    });

    it('FF7-43: gives the price of the day for Cloud’s last limit break, and says when Aeris’ is gone', () => {
        const row = (name: string, story: number) => rowsAt('last_limit_breaks', stateAt(story)).find(e => e.name.includes(name));
        expect(row('Cloud', 565)).toBeUndefined();
        expect(row('Cloud', 1007)?.needs).toEqual([['Battle points: 51,200']]);
        /* the airship's pilot takes nobody anywhere before 1033 */
        for (const story of [1008, 1031]) expect(row('Cloud', story)?.where).toBe('Nowhere just now. Another way to it comes later.');
        expect(row('Cloud', 1033)?.where).toContain('32,000');
        expect(row('Cloud', 1033)?.needs).toBeUndefined();
        expect(row('Aeris', 565)).toBeUndefined();
        expect(row('Aeris', 566)?.where).toContain('Gongaga');
        expect(row('Aeris', 641)?.where).toContain('can’t be had any more');
        /* nothing opens the Map on a place that is shut */
        const summon = (name: string, story: number) => rowsAt('summon_materia', stateAt(story)).find(e => e.name === name);
        expect(summon('Neo Bahamut', 999)?.pinId).toBeDefined();
        expect(summon('Neo Bahamut', 1000)?.pinId).toBeUndefined();
    });

    it('FF7-43: tells of no hunt before it can begin', () => {
        const told = (story: number): string[] => catalogue.collectibles.filter(s => s.revealWhen && evaluate(s.revealWhen, stateAt(story), createEvaluationContext(catalogue, stateAt(story))) === 'met').map(s => s.id);
        expect([1, 335, 385, 523].map(story => told(story).length)).toEqual([0, 1, 2, 3]);
    });
});
