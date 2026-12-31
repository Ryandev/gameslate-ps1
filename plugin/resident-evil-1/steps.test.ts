import { checkCatalogue, createEvaluationContext, evaluate, findNextStep, namesMatcher, walkthroughNow, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { RE1_TRACKED } from './evidence.js';
import { RE1_FLAG_SETS } from './flag-sets.js';
import { momentOf } from './guide.fixtures.js';
import { ALL, been, JILL, undid, type Re1Sign, type Re1Step, type Re1StoryId } from './notes/shape.js';
import { RE1_CHAPTERS } from './notes/walkthrough.js';
import { re1Pack } from './pack.js';

/* The walkthrough as the app reads it, over the made-up console: a mark goes in the save the way the game writes it. */

const { catalogue } = re1Pack;
const walkthrough = catalogue.walkthrough ?? { chapters: [] };
const MAIN = RE1_CHAPTERS.filter(c => !c.optional).flatMap(c => c.steps);
const DETOURS = RE1_CHAPTERS.filter(c => c.optional).flatMap(c => c.steps);
const STEPS = [...MAIN, ...DETOURS];
const mainOf = (story: Re1StoryId): Re1Step[] => MAIN.filter(s => s.stories.includes(story));
const compiled = walkthrough.chapters.flatMap(c => c.steps);
const doneIn = (state: GameState): string[] => {
    const ctx = createEvaluationContext(catalogue, state);
    return compiled.filter(s => s.when !== undefined && evaluate(s.when, state, ctx) === 'met' && s.done !== undefined && evaluate(s.done, state, ctx) === 'met').map(s => s.id);
};
const nextIn = (state: GameState): string | undefined => findNextStep(walkthrough, state, createEvaluationContext(catalogue, state))?.step.id;
const waitsOf = (step: Re1Step | undefined, story: Re1StoryId): Re1Step[] => mainOf(story).filter(s => step?.waitsFor?.some(w => w === s.id) ?? false);
const marksOf = (steps: readonly Re1Step[]): Re1Sign[] => steps.flatMap(s => s.done);

/* what a player may not be told: who is met, what becomes of them, and what the fights are with */
const NEVER = /\b(Barry|Rebecca|Wesker|Enrico|Richard|Forest|Kenneth|Brad|Jill|Chris|Tyrant|Yawn|Neptune|Hunters?|snake|shark|spider|zombie\w*|traitor|betray\w*|dies|dead|death|killed|self-destruct|explo\w+)\b/i;

describe.each(ALL)('Resident Evil: what to do next, in %s', story => {
    it('RE1-23: Next is each step in turn, from a new game to the last fight, and stays there', () => {
        const steps = mainOf(story);
        expect(steps.length).toBeGreaterThan(40);
        const next = steps.map((_, i) => nextIn(momentOf({ story, signs: marksOf(steps.slice(0, i)) })));
        expect(next).toEqual(steps.map(s => s.id));
        expect(steps.filter(s => s.untracked !== undefined).map(s => s.id)).toEqual(['step_last_fight']);
        expect(nextIn(momentOf({ story, signs: marksOf(STEPS.filter(s => s.stories.includes(story))) }))).toBe('step_last_fight');
    });

    it('RE1-23: a step done at any time ticks itself alone, but for one that waits for what a later part needs', () => {
        expect(doneIn(momentOf({ story }))).toEqual([]);
        for (const step of STEPS.filter(s => s.stories.includes(story) && s.untracked === undefined)) {
            const waits = waitsOf(step, story);
            expect(doneIn(momentOf({ story, signs: step.done })), step.id).toEqual(waits.length === 0 ? [step.id] : []);
            expect(doneIn(momentOf({ story, signs: marksOf([...waits, step]) })).sort(), step.id).toEqual([...waits, step].map(s => s.id).sort());
        }
    });

    it('RE1-23: whoever ends a part with something it needs left behind is still sent there', () => {
        const steps = mainOf(story);
        const waiting = steps.filter(s => waitsOf(s, story).length > 0);
        expect(waiting.length).toBeGreaterThanOrEqual(3);
        for (const last of waiting) for (const left of waitsOf(last, story))
            expect(nextIn(momentOf({ story, signs: marksOf(steps.slice(0, steps.indexOf(last) + 1).filter(s => s !== left)) })), left.id).toBe(left.id);
    });

    it('RE1-23: by what a player is told, Next passes over no step, and the two that end by a mark of the story tick by what comes of them too', () => {
        const steps = mainOf(story);
        const isJill = JILL.includes(story);
        expect(steps.map((_, i) => nextIn(momentOf({ story, signs: marksOf(steps.slice(0, i)) }, RE1_TRACKED)))).toEqual(steps.map(s => s.id));
        const codes = waitsOf(steps.find(s => s.id === 'step_lift_power'), story);
        const told = doneIn(momentOf({ story, signs: [...marksOf(codes), undid(9), been('513')] }, RE1_TRACKED));
        expect(told).toEqual(expect.arrayContaining(['step_lift_power', ...(isJill ? ['step_lockpick'] : [])]));
    });

    it('RE1-23: whoever goes up the last lift without opening the cell isn’t sent back to it or for its codes, and still is from the passage before', () => {
        const without = marksOf(mainOf(story).filter(s => s.id !== 'step_cell' && s.room !== '303'));
        expect(nextIn(momentOf({ story, signs: without }))).toBe('step_cell');
        expect(nextIn(momentOf({ story, signs: [...without, been('50d')] }))).toBe('step_flare');
        /* the codes are only for the cell: whoever skipped them with it isn't sent back for one */
        const codes = waitsOf(mainOf(story).find(s => s.id === 'step_lift_power'), story);
        expect(codes).toHaveLength(3);
        const neither = marksOf(mainOf(story).filter(s => s.id !== 'step_cell' && s.room !== '303' && !codes.includes(s)));
        expect(nextIn(momentOf({ story, signs: neither }))).toBe('step_first_code');
        expect(nextIn(momentOf({ story, signs: [...neither, been('50d')] }))).toBe('step_flare');
        /* the heliport's own room can be entered from the fountain, long before there is a cell */
        expect(doneIn(momentOf({ story, signs: [been('303')] }))).toEqual([]);
    });

    it('RE1-24: only the steps of the game played are there, and no part without one', () => {
        const state = momentOf({ story });
        const now = walkthroughNow(walkthrough, state, createEvaluationContext(catalogue, state));
        expect(now?.chapters.flatMap(c => c.steps.map(s => s.id)).sort()).toEqual(STEPS.filter(s => s.stories.includes(story)).map(s => s.id).sort());
        expect(now?.chapters.filter(c => c.steps.length === 0)).toEqual([]);
    });
});

/** Every question about a mark that the pack asks, wherever in it. */
function marksAskedIn(part: unknown): Extract<Condition, { bit: unknown }>[] {
    if (typeof part !== 'object' || part === null) return [];
    if ('bit' in part) return [part as Extract<Condition, { bit: unknown }>];
    return Object.values(part).flatMap(marksAskedIn);
}

describe('Resident Evil: the walkthrough', () => {
    it('RE1-11: every mark the pack asks about is answered by what a player is told', () => {
        const asked = marksAskedIn(catalogue);
        expect([...new Set(asked.map(c => c.bit.set))].sort()).toEqual(Object.values(RE1_FLAG_SETS).sort());
        for (const story of ALL) {
            const state = momentOf({ story }, RE1_TRACKED);
            const ctx = createEvaluationContext(catalogue, state);
            expect(asked.filter(c => evaluate(c, state, ctx) === 'unknown').map(c => c.bit), story).toEqual([]);
        }
    });

    it('RE1-23: is one the app takes, each step in the place its room is in', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(new Set(STEPS.map(s => s.id)).size).toBe(STEPS.length);
    });

    it('RE1-24: names nobody and nothing that is fought, and no part before it is come to', () => {
        expect(STEPS.flatMap(s => [s.title, s.place, s.text]).concat(RE1_CHAPTERS.map(c => c.title)).filter(text => NEVER.test(text))).toEqual([]);
        const start = momentOf({ story: 'jill' });
        const ctx = createEvaluationContext(catalogue, start);
        const open = walkthrough.chapters.filter(c => c.revealWhen === undefined || evaluate(c.revealWhen, start, ctx) === 'met').map(c => c.id);
        expect(open).toEqual(['chapter_mansion']);
        expect(compiled.filter(s => s.when !== undefined && evaluate(s.when, start, ctx) === 'met' && s.revealWhen !== undefined && evaluate(s.revealWhen, start, ctx) === 'met').map(s => s.id)).toEqual(['step_first_shot']);
    });

    it('RE1-24: a thing that a step names may be named from that step on, on every page', () => {
        for (const item of catalogue.items) {
            const names = namesMatcher([item.label]);
            for (const step of STEPS.filter(s => names(`${s.title} ${s.text}`))) for (const story of step.stories) {
                const before = step.after === undefined ? mainOf(story).slice(0, mainOf(story).indexOf(step)) : STEPS.filter(s => s.id === step.after);
                const state = momentOf({ story, signs: marksOf(before) });
                expect(item.revealWhen && evaluate(item.revealWhen, state, createEvaluationContext(catalogue, state)), `${item.id} in ${step.id}, ${story}`).toBe('met');
            }
        }
    });
});
