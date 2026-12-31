import { createEvaluationContext, evaluate, findNextStep, guard, guardNotNull, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedBof4Console } from './console.fixtures.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_PEOPLE } from './names.js';
import { BOF4_MASTER_MISSIONS, BOF4_MASTERS, bof4GaveCounter } from './masters.js';
import { BOF4_CHESTS_SET } from './treasure.js';
import { BOF4_LAST_CHANCE_MISSIONS, BOF4_LUDIA_CHEST, BOF4_SIDE_SECTION } from './on-the-side.js';
import { bof4Pack } from './pack.js';
import { BOF4_PLACES } from './places.js';
import { readBof4Raw } from './raw.js';
import { bof4Source, bof4State } from './source.js';
import { BOF4_STEPS, BOF4_STORY, BOF4_WALKTHROUGH, type Bof4Step } from './story.js';

const { catalogue } = bof4Pack;
const shown = BOF4_WALKTHROUGH.chapters.flatMap(chapter => chapter.steps);

/** The made-up game, which is the same but for its marks. */
const GAME = (() => {
    const raw = readBof4Raw(seedBof4Console().memory);
    guard(raw !== null && raw !== 'title', 'the made-up console gives no game');
    return raw;
})();
/** That game with these steps' marks set, and no other. */
function after(steps: readonly Bof4Step[]): GameState {
    const marks = GAME.marks.map(() => 0);
    for (const { mark: [part, bit] } of steps) marks[part * 4 + (bit >> 3)] = (marks[part * 4 + (bit >> 3)] ?? 0) | (1 << (bit & 7));
    const state = bof4State({ ...GAME, marks }, 1, BOF4_ALL_GROUPS);
    guardNotNull(state, 'the made-up game gives no state');
    return state;
}
/** Room for the thousands of pairs of steps, on a machine that does other work too: not a budget. */
const EVERY_PAIR_MS = 180_000;
const nextIn = (state: GameState): string | undefined => findNextStep(BOF4_WALKTHROUGH, state, createEvaluationContext(catalogue, state))?.step.id;
const said = ({ title, text }: { readonly title: string; readonly text: string }): string => `${title}. ${text}`;

describe('Breath of Fire IV’s story', () => {
    it('BOF4-14: names each step in turn as its marks are set, and nothing once the story is over', () => {
        expect(catalogue.walkthrough).toBe(BOF4_WALKTHROUGH);
        expect(bof4Source.capabilities).toContain('objectives');
        expect(BOF4_STEPS.length).toBeGreaterThan(100);
        const wrong = BOF4_STEPS.flatMap((step, i) => (nextIn(after(BOF4_STEPS.slice(0, i))) === step.id ? [] : [step.id]));
        expect(wrong).toEqual([]);
        expect(nextIn(after(BOF4_STEPS))).toBeUndefined();
        expect(new Set(BOF4_STEPS.map(s => s.mark.join())).size).toBe(BOF4_STEPS.length);
        expect(new Set(BOF4_STEPS.map(s => s.id)).size).toBe(BOF4_STEPS.length);
    });

    it('BOF4-14: a step done before its turn leaves Next where it is', () => {
        /* the last of a chapter ends it, so it counts here only where it says that it can come early */
        const lasts = new Set(BOF4_STORY.map(c => c.steps.at(-1)));
        const early = BOF4_STEPS.filter(s => !lasts.has(s) || s.after);
        const moved = early.flatMap(step => BOF4_STEPS.slice(0, BOF4_STEPS.indexOf(step)).flatMap((now, i) => (nextIn(after([...BOF4_STEPS.slice(0, i), step])) === now.id ? [] : [`${step.id} at ${now.id}`])));
        expect(moved).toEqual([]);
        expect(BOF4_STEPS.filter(s => s.after).map(s => s.id)).toEqual(['step_smith', 'step_tide']);
    }, EVERY_PAIR_MS);

    it('BOF4-14: tells of a step, and of its chapter, only once the one before is over', () => {
        for (const [i, step] of BOF4_STEPS.entries()) {
            const now = after(BOF4_STEPS.slice(0, i));
            const open = shown.filter(s => s.revealWhen === undefined || evaluate(s.revealWhen, now) === 'met').map(s => s.id);
            expect(open, step.id).toEqual(BOF4_STEPS.slice(0, i + 1).map(s => s.id));
            const chapters = BOF4_WALKTHROUGH.chapters.filter(c => c.revealWhen === undefined || evaluate(c.revealWhen, now) === 'met').length;
            expect(chapters, step.id).toBe(BOF4_STORY.findIndex(c => c.steps.includes(step)) + 1);
        }
    });

    it('BOF4-14: knows nothing of any step while the marks aren’t shown', () => {
        const state = bof4State(GAME, 1, new Set([...BOF4_ALL_GROUPS].filter(g => g !== 'marks')));
        guardNotNull(state, 'no state');
        expect([...new Set(shown.flatMap(s => (s.done ? [evaluate(s.done, state)] : [])))]).toEqual(['unknown']);
    });

    it('BOF4-14: gives every step and every master a place the Map has', () => {
        const places = new Set(BOF4_PLACES.map(p => p.id));
        expect([...shown.map(s => s.locationId ?? ''), ...BOF4_MASTERS.map(m => m.at)].filter(id => !places.has(id))).toEqual([]);
    });

    it('BOF4-15: says how to be ready, and not what is about to happen', () => {
        const TELLS = /about to|waits? for you|fight waits|dies|dead|death|betray|killed?\b|really is|turns out|attacked|messenger|bad news/i;
        const words = [...BOF4_STORY.map(c => c.title), ...BOF4_STEPS.map(said)];
        expect(words.filter(w => TELLS.test(w))).toEqual([]);
        /* the two the player also plays, or meets, are never named here: who is who is the story */
        expect(words.filter(w => /Fou-Lu|Emperor(?!’s Tomb)|Ershin is|Deis|Elina/.test(w))).toEqual([]);
    });

    it('BOF4-15: names each of the party no sooner than they are in it', () => {
        const from = new Map<string, string>();
        for (const step of BOF4_STEPS) for (const name of BOF4_PEOPLE) if (new RegExp(`\\b${name}\\b`).test(said(step)) && !from.has(name)) from.set(name, step.id);
        expect(Object.fromEntries(from)).toEqual({ Cray: 'step_wreck', Ryu: 'step_mist', Ershin: 'step_mist' });
        expect([...BOF4_STORY, ...BOF4_STEPS].map(one => one.title).filter(t => BOF4_PEOPLE.some(name => new RegExp(`\\b${name}\\b`).test(t)))).toEqual([]);
    });
});

describe('Breath of Fire IV’s Ref', () => {
    const openIn = (section: typeof BOF4_SIDE_SECTION, state: GameState): string[] => section.entries.filter(e => e.revealWhen && evaluate(e.revealWhen, state) === 'met').map(e => e.id);
    const upTo = (id: string): GameState => after(BOF4_STEPS.slice(0, BOF4_STEPS.findIndex(s => s.id === `step_${id}`) + 1));

    it('BOF4-16: tells of no master and no trip in a new game, and of all in the end', () => {
        expect(openIn(BOF4_SIDE_SECTION, after([]))).toEqual([]);
        expect(openIn(BOF4_SIDE_SECTION, after(BOF4_STEPS))).toEqual(BOF4_SIDE_SECTION.entries.map(e => e.id));
        const known = (state: GameState): number => BOF4_MASTER_MISSIONS.filter(m => m.revealWhen && evaluate(m.revealWhen, state) === 'met').length;
        expect([known(after([])), known(after(BOF4_STEPS))]).toEqual([0, BOF4_MASTERS.length]);
    });

    it('BOF4-16: ticks each gift of a master as it is given, and the master with the last', () => {
        for (const [i, mission] of BOF4_MASTER_MISSIONS.entries()) {
            const gifts = mission.steps?.length ?? 0;
            expect(gifts).toBeGreaterThan(1);
            for (let given = 0; given <= gifts; given++) {
                const state = { ...after(BOF4_STEPS), counters: { [bof4GaveCounter(i)]: given } };
                expect(mission.steps?.filter(s => evaluate(s.done, state) === 'met').length, mission.title).toBe(given);
                expect(evaluate(mission.done, state), mission.title).toBe(given === gifts ? 'met' : 'unmet');
            }
        }
    });

    it('BOF4-17: tells of the chest that goes away while it is there, then whether it was opened or missed', () => {
        const [chest] = BOF4_LAST_CHANCE_MISSIONS;
        const chests = Array.from({ length: 22 }, (_, i) => (i === BOF4_LUDIA_CHEST >> 3 ? 1 << (BOF4_LUDIA_CHEST & 7) : 0));
        const at = (step: string, opened = false) => {
            const state = upTo(step);
            const has = { ...state, flagSets: { ...state.flagSets, ...(opened ? { [BOF4_CHESTS_SET]: chests } : { [BOF4_CHESTS_SET]: chests.map(() => 0) }) } };
            return [chest?.revealWhen, chest?.done, chest?.failed].map(when => when && evaluate(when, has) === 'met');
        };
        expect([at('causeway'), at('nursed'), at('nursed', true)]).toEqual([[false, false, false], [true, false, false], [true, true, false]]);
        expect([at('night_escape'), at('night_escape', true)]).toEqual([[true, false, true], [true, true, false]]);
    });
});
