import { createEvaluationContext, evaluate, findNextStep, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedSuikoden2Console } from './console.fixtures.js';
import { SUIKODEN2_ALL_GROUPS } from './evidence.js';
import { suikoden2Pack } from './pack.js';
import { SUIKODEN2_PEOPLE } from './people.js';
import { SUIKODEN2_MARKS_SET, SUIKODEN2_PLACES } from './places.js';
import { readSuikoden2Raw } from './raw.js';
import { suikoden2Source, suikoden2State } from './source.js';
import { SUIKODEN2_ROADS, SUIKODEN2_STEPS, SUIKODEN2_STORY, SUIKODEN2_WALKTHROUGH, type Suikoden2Step } from './story.js';

const { catalogue } = suikoden2Pack;
const shown = SUIKODEN2_WALKTHROUGH.chapters.flatMap(chapter => chapter.steps);
type Mark = Pick<Suikoden2Step, 'index' | 'mask'>;
type Road = keyof typeof SUIKODEN2_ROADS;

const raw = readSuikoden2Raw(seedSuikoden2Console().memory);
if (raw === null || raw === 'title') throw new Error('the made-up console gives no game');
const [begun, noMarks] = [suikoden2State(raw, 1, SUIKODEN2_ALL_GROUPS), raw.marks.map(() => 0)];
if (!begun) throw new Error('the made-up game gives no state');

/** The made-up game with these marks set, and no other. */
function after(set: readonly Mark[]): GameState {
    const marks = [...noMarks];
    for (const { index, mask } of set) marks[index] = (marks[index] ?? 0) | mask;
    return { ...begun, flagSets: { ...begun?.flagSets, [SUIKODEN2_MARKS_SET]: marks } } as GameState;
}
const nextIn = (state: GameState): string | undefined => findNextStep(SUIKODEN2_WALKTHROUGH, state, createEvaluationContext(catalogue, state))?.step.id;
const said = ({ title, text }: Suikoden2Step): string => `${title}. ${text}`;

/** The steps of one road. The answer that opens it is given in one scene with the end of the step before it. */
const stepsOf = (road: Road): Suikoden2Step[] => SUIKODEN2_STEPS.filter(s => s.road === undefined || s.road === road);
const FORK = 'step_tinto_night';
const marksOf = (road: Road, steps: readonly Suikoden2Step[]): Mark[] => steps.flatMap(s => (s.id === FORK ? [s, SUIKODEN2_ROADS[road]] : [s]));
const ROADS: readonly Road[] = ['stayed', 'left'];
const isSame = (a: Mark, b: Mark): boolean => a.index === b.index && a.mask === b.mask;
/** Every mark that ends a step: its own, its second end, and for the two whose marks are wiped those of the camp's last. */
const endsOf = (step: Suikoden2Step): Mark[] => {
    const cliff = SUIKODEN2_STEPS.find(s => s.id === 'step_cliff');
    return [step, ...(step.or ? [step.or] : []), ...(step.isWiped && cliff ? endsOf(cliff) : [])];
};

describe('SUIKO2-15: the story', () => {
    it.each(ROADS)('names each step in turn as its mark is set, and nothing once the story is over (%s)', road => {
        const steps = stepsOf(road);
        expect(catalogue.walkthrough).toBe(SUIKODEN2_WALKTHROUGH);
        expect(suikoden2Source.capabilities).toContain('objectives');
        expect(steps.length).toBeGreaterThan(180);
        expect(steps.flatMap((step, i) => (nextIn(after(marksOf(road, steps.slice(0, i)))) === step.id ? [] : [step.id]))).toEqual([]);
        expect(nextIn(after(marksOf(road, steps)))).toBeUndefined();
    });

    it('has a mark and an id of its own for each step', () => {
        expect(new Set(SUIKODEN2_STEPS.map(s => `${s.index} ${s.mask}`)).size).toBe(SUIKODEN2_STEPS.length);
        expect(new Set(SUIKODEN2_STEPS.map(s => s.id)).size).toBe(SUIKODEN2_STEPS.length);
        expect(SUIKODEN2_STEPS.filter(s => Object.values(SUIKODEN2_ROADS).some(r => r.index === s.index && r.mask === s.mask))).toEqual([]);
    });

    it.each(ROADS)('stays on a step when the mark of any later one is set early, but for one passed by, whose second end that is (%s)', road => {
        const steps = stepsOf(road);
        const wrong: string[] = [];
        for (const [i, step] of steps.entries()) {
            for (const later of steps.slice(i + 1)) {
                const next = nextIn(after([...marksOf(road, steps.slice(0, i)), ...marksOf(road, [later])]));
                /* those the later mark ends stand together before it, so none in between is lost (below) */
                const due = steps.slice(i).find(s => s !== later && !endsOf(s).some(end => isSame(end, later)))?.id;
                if (next !== due) wrong.push(`${step.id}: ${later.id} gives ${next}, not ${due}`);
            }
        }
        expect(wrong).toEqual([]);
        expect(steps.filter(s => s.isWiped).map(s => s.id)).toEqual(['step_sleep', 'step_woods']);
    }, 120_000);

    it.each(ROADS)('ends a step that was passed by with the next that can’t be, or with what shuts it for good, and nothing further on (%s)', road => {
        const steps = stepsOf(road);
        const passable = steps.filter(s => s.or);
        expect(passable.length).toBeGreaterThan(20);
        const shuts: string[] = [];
        for (const step of passable) {
            const next = steps.slice(steps.indexOf(step) + 1).find(s => !s.or || s === steps.at(-1));
            if (!step.or || !next) throw new Error(step.id);
            const { or } = step;
            if (!isSame(or, next)) shuts.push(step.id);
            /* the end of a step further on would lose those between */
            expect(steps.filter(s => s !== next && isSame(or, s)).map(s => s.id), step.id).toEqual([]);
            const others = marksOf(road, steps.slice(0, steps.indexOf(step)));
            expect(nextIn(after(others)), step.id).toBe(step.id);
            expect(nextIn(after([...others, step.or])), step.id).not.toBe(step.id);
        }
        expect(shuts).toEqual(['step_letter', 'step_susu', 'step_radat_look']);
    });

    it.each(ROADS)('goes on from a step passed by, and leaves no other behind, however far the rest has come (%s)', road => {
        const steps = stepsOf(road);
        const stuck = steps.filter(s => !s.isWiped).filter(step => {
            const rest = marksOf(road, steps.filter(s => s !== step)).concat(step.id === FORK ? [SUIKODEN2_ROADS[road]] : []);
            return nextIn(after(step.or ? [...rest, step.or] : rest)) !== (step.or ? undefined : step.id);
        });
        expect(stuck.map(s => s.id)).toEqual([]);
        /* all of them passed by at once */
        expect(nextIn(after([...marksOf(road, steps.filter(s => !s.or || s === steps.at(-1))), ...steps.flatMap(s => s.or ?? [])]))).toBeUndefined();
    });

    it.each(ROADS)('tells of a step, and of its chapter, only once the one before is over (%s)', road => {
        const steps = stepsOf(road);
        for (const [i, step] of steps.entries()) {
            const now = after(marksOf(road, steps.slice(0, i)));
            const met = ({ when, revealWhen }: { when?: Parameters<typeof evaluate>[0]; revealWhen?: Parameters<typeof evaluate>[0] }): boolean =>
                [when, revealWhen].every(c => c === undefined || evaluate(c, now) === 'met');
            expect(shown.filter(met).map(s => s.id), step.id).toEqual(steps.slice(0, i + 1).map(s => s.id));
            expect(SUIKODEN2_WALKTHROUGH.chapters.filter(met).length, step.id).toBe(SUIKODEN2_STORY.findIndex(c => c.steps.includes(step)) + 1);
        }
    });

    it('knows nothing of any step on the title, or while the marks aren’t proven', () => {
        const unproven = suikoden2State(raw, 1, new Set([...SUIKODEN2_ALL_GROUPS].filter(g => g !== 'marks')));
        const title = suikoden2State('title', 1, SUIKODEN2_ALL_GROUPS);
        for (const state of [unproven, title]) {
            if (!state) throw new Error('no state');
            expect([...new Set(shown.flatMap(s => (s.done ? [evaluate(s.done, state)] : [])))]).toEqual(['unknown']);
        }
    });

    it('gives every step a place the Map has, as it was first seen', () => {
        const places = new Map(SUIKODEN2_PLACES.map(p => [p.id, p.name]));
        expect(shown.filter(s => !places.has(s.locationId ?? '')).map(s => s.id)).toEqual([]);
        expect(shown.filter(s => /\(later/.test(places.get(s.locationId ?? '') ?? '')).map(s => s.id)).toEqual([]);
        const homes = SUIKODEN2_STEPS.filter(s => s.at === null);
        expect(homes.length).toBeGreaterThan(40);
        expect(shown.filter(s => s.locationId === 'vk02').map(s => s.id)).toEqual(homes.map(s => s.id));
        expect(places.get('vk02')).toBe('Headquarters');
    });

    it('says how to be ready, and not what is about to happen', () => {
        const TELLS = /about to|waits? for you|fight waits|attack(ed|s)\b|messenger|visitor|bad news|betray|\bdies?\b|death|dead|kill|traitor|vampire|ghost|Princess|enemy commander|be ready to run|comes out of it/i;
        const last = new Set(['step_called']);
        expect([...SUIKODEN2_STORY.map(c => c.title), ...SUIKODEN2_STEPS.filter(s => !last.has(s.id)).map(said)].filter(words => TELLS.test(words))).toEqual([]);
        const textOf = (id: string): string => SUIKODEN2_STEPS.filter(s => s.id === id).map(said).join();
        /* what shuts for good is said while it is open */
        expect(textOf('step_spies')).toMatch(/alley of Muse: do it before you set out/);
        expect(textOf('step_ruined_castle')).toMatch(/all six chests on your way: they can’t be had later/);
        expect(textOf('step_first_battle')).toMatch(/may be gone for good: save before each/);
        expect(textOf('step_council')).toMatch(/all 108 Stars, have them with you before you tell him yes/);
        expect(textOf('step_tinto_night')).toMatch(/^Try to sleep\. Save first\. .*one answer loses somebody for good\.$/);
        expect(textOf('step_neclord')).toMatch(/miners keep something for you, but not for long/);
        expect(textOf('step_last_answer')).toMatch(/ends the story here/);
    });

    it('never names the two friends, and names nobody else but those it has to, each from a step of their own and in no title', () => {
        const words = [...SUIKODEN2_STORY.map(c => c.title), ...SUIKODEN2_STEPS.map(said)];
        expect(words.filter(text => /Jowy|Nanami|Pilika|Genkaku|Joei|Atreides/.test(text))).toEqual([]);
        /* a hero is anybody, and luck is no name */
        const people = [...new Set([...SUIKODEN2_PEOPLE.filter(name => name !== '' && name !== 'Hero').map(name => (name === 'Tai Ho' ? name : (name.split(' ')[0] ?? name))), 'Luca', 'Neclord', 'Anabelle', 'Makai', 'Gorudo', 'Granmeyer', 'Gustav', 'Jillia', 'Solon', 'Lucia', 'Culgan', 'Seed', 'Leon', 'Kiba'])];
        const from = new Map<string, string>();
        for (const step of SUIKODEN2_STEPS) for (const name of people) if (new RegExp(`\\b${name}\\b`).test(said(step)) && !from.has(name)) from.set(name, step.id);
        expect(Object.fromEntries(from)).toEqual({
            Leona: 'step_ask_flour', Viktor: 'step_favour', Tsai: 'step_tsai', Alex: 'step_bargain', Anabelle: 'step_anabelle', 'Tai Ho': 'step_dice', Shu: 'step_shu', Apple: 'step_shu', Richmond: 'step_detective', Amada: 'step_captain',
            Makai: 'step_makai', Ridley: 'step_ridley_door', Miklotov: 'step_camus_asks', Freed: 'step_freed', Chaco: 'step_chaco', Koyu: 'step_drakemouth',
        });
        expect([...SUIKODEN2_STORY, ...SUIKODEN2_STEPS].map(one => one.title).filter(t => people.some(name => new RegExp(`\\b${name}\\b`).test(t)))).toEqual([]);
    });
});
