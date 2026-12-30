import { checkCatalogue, createEvaluationContext, evaluate, findNextStep, knownGoalPins, namesMatcher, unseenNames, walkthroughNow, type GameState } from '@mabelguide/sdk';
import { playAsNext } from '@mabelguide/sdk/testing';
import { describe, expect, it } from 'vitest';
import { CLAIRES_DISC, LEONS_DISC, seedRe2Console } from './console.fixtures.js';
import { RE2_SAVE, RE2_STATUS } from './addresses.js';
import { RE2_ALL_GROUPS } from './evidence.js';
import { re2PinPlace } from './goals.js';
import type { Re2Sign, Re2Step, Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2Pack } from './pack.js';
import { readRe2Raw } from './raw.js';
import { readRe2Floors } from './sheets.js';
import { re2State } from './source.js';
import { re2MarkOf, re2StepPin } from './steps.js';

/* The walkthrough as the app reads it, over the made-up console: a mark goes in the save the way the game writes it. */

const { catalogue } = re2Pack;
const STORIES: readonly Re2StoryId[] = ['leon-a', 'claire-a', 'leon-b', 'claire-b'];
const walkthrough = catalogue.walkthrough ?? { chapters: [] };
const MAIN = RE2_CHAPTERS.filter(c => !c.optional).flatMap(c => c.steps);
const DETOURS = RE2_CHAPTERS.filter(c => c.optional).flatMap(c => c.steps);
const STEPS = [...MAIN, ...DETOURS];
const own = (story: Re2StoryId): Re2Step[] => STEPS.filter(s => s.stories.includes(story));
const BANKS = { pickups: RE2_SAVE.pickups, latePickups: RE2_SAVE.latePickups, story: RE2_SAVE.story, scenes: RE2_SAVE.scenes, been: RE2_SAVE.roomsSeen } as const;
const isLeons = (sign: Re2Sign): boolean => sign.kind === 'pickups' && sign.mark === 95;
const isClaires = (sign: Re2Sign): boolean => sign.kind === 'pickups' && sign.mark === 96;
/** The marks one way of doing the step leaves: of two ways, the one that story has. */
const marksOf = ({ done, orDone = [] }: Re2Step, story: Re2StoryId): readonly Re2Sign[] =>
    done.length > 0 ? done : orDone.filter(s => (story.startsWith('leon') ? !isClaires(s) : !isLeons(s))).slice(0, 1);

function stateAfter(story: Re2StoryId, signs: readonly Re2Sign[], isTitle = false): GameState {
    const psx = seedRe2Console(story.startsWith('claire') ? CLAIRES_DISC : LEONS_DISC);
    psx.setStatus((story.startsWith('claire') ? RE2_STATUS.claire : 0) | (story.endsWith('b') ? RE2_STATUS.scenarioB : 0));
    psx.setSlots(RE2_SAVE.bag.at, [[2, 15], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]]);
    for (const sign of signs) psx.setMark(BANKS[sign.kind].at, re2MarkOf(sign));
    if (isTitle) psx.setSystem(0);
    const raw = readRe2Raw(psx.memory);
    const state = raw && re2State(raw, 1, () => readRe2Floors(psx.memory), RE2_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}
const ctxOf = (state: GameState) => createEvaluationContext(catalogue, state);
const nextIn = (state: GameState): string | undefined => findNextStep(walkthrough, state, ctxOf(state))?.step.id;
const compiled = (id: string) => {
    const step = walkthrough.chapters.flatMap(c => c.steps).find(s => s.id === id);
    if (!step?.done || !step.revealWhen) throw new Error(`${id} has no conditions`);
    return { ...step, done: step.done, revealWhen: step.revealWhen };
};
const doneIds = (state: GameState, story: Re2StoryId): string[] => own(story).filter(s => evaluate(compiled(s.id).done, state, ctxOf(state)) === 'met').map(s => s.id);
const isOpen = (id: string, state: GameState): boolean => evaluate(compiled(id).revealWhen, state, ctxOf(state)) === 'met';

/** Every way the step ends in the story: all of `done`, or any one of `orDone`. */
const waysOf = ({ done, orDone = [] }: Re2Step, story: Re2StoryId): readonly (readonly Re2Sign[])[] => [
    ...(done.length > 0 ? [done] : []),
    ...orDone.filter(s => (story.startsWith('leon') ? !isClaires(s) : !isLeons(s))).map(s => [s]),
];

/** The steps of the story whose marks this one's tick waits for as well. */
const waitsOf = (step: Re2Step | undefined, story: Re2StoryId): Re2Step[] =>
    (step?.waitsFor ?? []).flatMap(w => {
        const { step: id, stories } = typeof w === 'string' ? { step: w, stories: STORIES } : w;
        return MAIN.filter(s => s.id === id && s.stories.includes(story) && stories.includes(story));
    });

/** One story from its first step on: the state as each step comes up. */
function walk(story: Re2StoryId): { readonly step: Re2Step; readonly state: GameState }[] {
    const signs: Re2Sign[] = [];
    return MAIN.filter(s => s.stories.includes(story)).map(step => {
        const state = stateAfter(story, signs);
        signs.push(...marksOf(step, story));
        return { step, state };
    });
}

/* what a player may not be told: who is met and what becomes of them, and what the fights are with */
const NEVER = /\b(Ada|Sherry|Annette|Birkin|William|Irons|Marvin|Ben|Kendo|Tyrant|T-103|Mr\. ?X|alligator|crocodile|monster|mutat\w+|boss|G-Virus|spy|betray\w*|dies|dead|death|killed|infected|self-destruct|explodes)\b/i;

describe.each(STORIES)('Resident Evil 2: what to do next, in %s', story => {
    it('RE2-21: Next is each step in turn, then the detours', () => {
        const steps = walk(story);
        expect(steps.length).toBeGreaterThan(25);
        expect(steps.map(({ state }) => nextIn(state))).toEqual(steps.map(({ step }) => step.id));
    });

    it('RE2-21: each way a step ends ticks it, and Next is the one after', () => {
        const steps = walk(story);
        const signsBefore = (i: number): Re2Sign[] => steps.slice(0, i).flatMap(({ step }) => marksOf(step, story));
        const played = steps.slice(0, -1).flatMap(({ step }, i) => waysOf(step, story).map(way => {
            const state = stateAfter(story, [...signsBefore(i), ...way]);
            return { id: step.id, isOver: doneIds(state, story).includes(step.id), next: nextIn(state), expected: steps[i + 1]?.step.id };
        }));
        expect(played.filter(p => !p.isOver || p.next !== p.expected)).toEqual([]);
        expect(new Set(played.map(p => p.id)).size).toBe(steps.length - 1);
    });

    it('RE2-46: one who goes down to the basement early is still sent to what the way on needs, step by step', () => {
        const steps = walk(story);
        const last = steps.findIndex(({ step }) => step.id === 'step_basement');
        const waits = waitsOf(steps[last]?.step, story);
        expect(waits.length).toBeGreaterThan(1);
        for (const left of waits) {
            const signs = steps.slice(0, last + 1).flatMap(({ step }) => (step === left ? [] : marksOf(step, story)));
            expect(nextIn(stateAfter(story, signs)), left.id).toBe(left.id);
        }
    });

    it('RE2-46: one who sets the clock going first is still sent to the three plugs', () => {
        const steps = walk(story);
        const at = steps.findIndex(({ step }) => step.id === 'step_three_plugs');
        const clock = steps.findIndex(({ step }) => step.id === 'step_clock');
        expect([at >= 0, clock > 0]).toEqual([story.startsWith('leon'), true]);
        const without = at < 0 ? clock : at;
        const signs = steps.slice(0, clock + 1).flatMap(({ step }, i) => (i === without ? [] : marksOf(step, story)));
        expect(nextIn(stateAfter(story, signs))).toBe(steps[without]?.step.id);
    });

    it('RE2-20, RE2-21: a step done at any time ticks itself alone', () => {
        expect(doneIds(stateAfter(story, []), story)).toEqual([]);
        for (const step of own(story).filter(s => !s.untracked)) {
            const waits = waitsOf(step, story);
            expect(doneIds(stateAfter(story, marksOf(step, story)), story), step.id).toEqual(waits.length > 0 ? [] : [step.id]);
            const all = [...waits, step];
            expect(doneIds(stateAfter(story, all.flatMap(s => marksOf(s, story))), story).sort(), step.id).toEqual(all.map(s => s.id).sort());
        }
    });

    it('RE2-20: a step that ends on several marks isn’t over with one of them missing', () => {
        const several = own(story).filter(s => s.done.length > 1);
        for (const step of several) for (const left of step.done) expect(doneIds(stateAfter(story, step.done.filter(s => s !== left)), story), step.id).toEqual([]);
    });

    it('RE2-20: only the last step has no mark, and it stays next to the end', () => {
        expect(MAIN.filter(s => s.stories.includes(story) && s.untracked).map(s => s.id)).toEqual([MAIN.filter(s => s.stories.includes(story)).at(-1)?.id]);
        const everything = stateAfter(story, STEPS.flatMap(s => marksOf(s, story)));
        expect(nextIn(everything)).toBe(MAIN.filter(s => s.stories.includes(story)).at(-1)?.id);
    });

    it('RE2-19: only the steps of the story played are there, and no chapter without one', () => {
        const state = stateAfter(story, STEPS.flatMap(s => s.done));
        const now = walkthroughNow(walkthrough, state, ctxOf(state)).chapters;
        expect(now.flatMap(c => c.steps.map(s => s.id))).toEqual(own(story).map(s => s.id));
        expect(now.map(c => c.id)).toEqual(RE2_CHAPTERS.filter(c => c.steps.some(s => s.stories.includes(story))).map(c => c.id));
    });

    it('RE2-19: a step of another story is never next, nor has its title shown', () => {
        for (const { state } of walk(story)) {
            expect(own(story).map(s => s.id)).toContain(nextIn(state));
            expect(STEPS.filter(s => !s.stories.includes(story) && isOpen(s.id, state)).map(s => s.id)).toEqual([]);
        }
    });

    it('RE2-23: a title waits until its step is come to', () => {
        const steps = walk(story);
        steps.forEach(({ step, state }, i) => {
            expect(isOpen(step.id, state), step.id).toBe(true);
            expect(steps.slice(i + 1).filter(later => isOpen(later.step.id, state)).map(later => later.step.id), step.id).toEqual([]);
        });
    });

    it('RE2-23: nothing the next step says is held back, and its things are named by it', () => {
        for (const { step, state } of walk(story)) {
            const hidden = unseenNames({ catalogue, state, ctx: ctxOf(state), level: 'left', isRevealed: () => false, unvisitedAreas: [] });
            expect(hidden.length).toBeGreaterThan(0);
            expect(hidden.filter(name => namesMatcher([name])(`${step.title} ${compiled(step.id).text}`)), step.id).toEqual([]);
        }
    });

    it('RE2-23: tells nothing on the title screen', () => {
        const state = stateAfter(story, own(story).flatMap(s => marksOf(s, story)), true);
        expect(nextIn(state)).toBeUndefined();
        expect(walkthroughNow(walkthrough, state, ctxOf(state)).chapters).toEqual([]);
        expect(STEPS.filter(s => evaluate(compiled(s.id).done, state, ctxOf(state)) === 'met' || isOpen(s.id, state))).toEqual([]);
    });
});

describe('Resident Evil 2: the walkthrough', () => {
    it('RE2-19: is one the app takes, each step once, with a place and a pin of its own', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        const ids = STEPS.map(s => s.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(knownGoalPins(walkthrough).flatMap(p => p.pinIds).sort()).toEqual(STEPS.map(re2StepPin).sort());
        /* the same marks in the same room, but for a thing that waits in it for one character only, is one step in two copies;
         * the first crank is two, for hers may be another one, by a mark that is a herb's in his story */
        const twice = STEPS.filter((s, i) => s.done.length > 0 && STEPS.findIndex(t => t.room === s.room && JSON.stringify(t.done) === JSON.stringify(s.done)) !== i);
        expect(twice.map(s => s.id).sort()).toEqual(['step_crank_ca', 'step_diamond_cb', 'step_fire_a', 'step_heart_key_l', 'step_power_key']);
    });

    it('RE2-43: no story waits for what only another has, or for a thing when another of it is in hand', () => {
        const endsOf = (story: string) => STEPS.filter(s => s.stories.some(own => own === story)).flatMap(s => [...s.done, ...(s.orDone ?? [])]);
        const [sceneAtTheDump, kennelMark] = [{ kind: 'story', mark: 52 }, { kind: 'pickups', mark: 29 }];
        expect(['leon-a', 'claire-a', 'leon-b', 'claire-b'].filter(story => endsOf(story).some(e => JSON.stringify(e) === JSON.stringify(sceneAtTheDump)))).toEqual(['leon-a', 'claire-a', 'leon-b']);
        expect(endsOf('claire-b')).toContainEqual({ kind: 'been', room: '410' });
        expect(['leon-a', 'claire-a', 'leon-b', 'claire-b'].filter(story => endsOf(story).some(e => JSON.stringify(e) === JSON.stringify(kennelMark)))).toEqual(['claire-a', 'claire-b']);
        /* the medal the partner finds never comes to the one whose story it is */
        expect(STEPS.flatMap(s => [...s.done, ...(s.orDone ?? [])])).not.toContainEqual({ kind: 'pickups', mark: 45 });
    });

    it('RE2-41: a pin of Next’s has the step’s own place in fewer words, without the floor it stands on', () => {
        expect(['1F, the room behind the briefing room', '1F, the room south of the west office', '2F, the S.T.A.R.S. office', 'B1 of the sewer, over the fan', 'B2 of the laboratory', 'Behind the station', 'The train'].map(re2PinPlace)).toEqual([
            'Behind the briefing room', 'South of the west office', 'The S.T.A.R.S. office', 'Over the fan', 'B2 of the laboratory', 'Behind the station', 'The train',
        ]);
        expect(STEPS.map(s => re2PinPlace(s.place)).filter(p => /^B?\d+F?,|^[a-z]/.test(p) || p === '')).toEqual([]);
        for (const s of STEPS) expect(s.place.toLowerCase(), s.id).toContain(re2PinPlace(s.place).toLowerCase());
    });

    it('RE2-23: says nobody’s name and no fight’s, in a title or a direction', () => {
        const words = [...RE2_CHAPTERS.map(c => c.title), ...STEPS.flatMap(s => [s.title, s.place, s.text])];
        expect(words.filter(w => NEVER.test(w))).toEqual([]);
    });

    it.each(STORIES)('RE2-23: names nothing in a title that is still held back as it comes up, in %s', variant => {
        const { seen, told } = playAsNext(catalogue, { variant });
        expect(told).toEqual([]);
        expect(seen.length).toBeGreaterThan(25);
    });
});
