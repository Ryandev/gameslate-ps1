import { createEvaluationContext, evaluate, findNextStep, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedSuikodenConsole } from './console.fixtures.js';
import { SUIKODEN_ALL_GROUPS } from './evidence.js';
import { SUIKODEN_PEOPLE } from './names.js';
import { suikodenPack } from './pack.js';
import { SUIKODEN_PLACES } from './places.js';
import { readSuikodenRaw } from './raw.js';
import { suikodenSource, suikodenState } from './source.js';
import { SUIKODEN_STEPS, SUIKODEN_STORY, SUIKODEN_WALKTHROUGH, type SuikodenStep } from './story.js';
import { SUIKODEN_MARCH, SUIKODEN_MARKS_FROM } from './visited.js';

const { catalogue } = suikodenPack;
const shown = SUIKODEN_WALKTHROUGH.chapters.flatMap(chapter => chapter.steps);

/** The made-up game with these steps' marks set, and no other. */
function after(steps: readonly SuikodenStep[]): GameState {
    const raw = readSuikodenRaw(seedSuikodenConsole().memory);
    if (raw === null || raw === 'title') throw new Error('the made-up console gives no game');
    const marks = raw.marks.map(() => 0);
    for (const { offset, bit } of steps) marks[offset - SUIKODEN_MARKS_FROM] = (marks[offset - SUIKODEN_MARKS_FROM] ?? 0) | (1 << bit);
    const state = suikodenState({ ...raw, marks }, 1, SUIKODEN_ALL_GROUPS);
    if (!state) throw new Error('the made-up game gives no state');
    return state;
}
const nextIn = (state: GameState): string | undefined => findNextStep(SUIKODEN_WALKTHROUGH, state, createEvaluationContext(catalogue, state))?.step.id;
const said = ({ title, text }: SuikodenStep): string => `${title}. ${text}`;

describe('Suikoden’s story', () => {
    it('SUIKO-14: names each step in turn as its marks are set, and nothing once the story is over', () => {
        expect(catalogue.walkthrough).toBe(SUIKODEN_WALKTHROUGH);
        expect(suikodenSource.capabilities).toContain('objectives');
        expect(SUIKODEN_STEPS.length).toBeGreaterThan(100);
        const wrong = SUIKODEN_STEPS.flatMap((step, i) => (nextIn(after(SUIKODEN_STEPS.slice(0, i))) === step.id ? [] : [step.id]));
        expect(wrong).toEqual([]);
        expect(nextIn(after(SUIKODEN_STEPS))).toBeUndefined();
        expect(new Set(SUIKODEN_STEPS.map(s => `${s.offset} ${s.bit}`)).size).toBe(SUIKODEN_STEPS.length);
        expect(new Set(SUIKODEN_STEPS.map(s => s.id)).size).toBe(SUIKODEN_STEPS.length);
    });

    it('SUIKO-14: goes on past a step whose mark the next one’s scripts don’t ask for', () => {
        const stuck = SUIKODEN_STEPS.flatMap((step, i) => {
            const state = after(SUIKODEN_STEPS.slice(0, i + 2).filter(s => s !== step));
            return step.orNext && nextIn(state) !== SUIKODEN_STEPS[i + 2]?.id ? [step.id] : [];
        });
        expect(stuck).toEqual([]);
        expect(SUIKODEN_STEPS.filter(s => s.orNext).length).toBeGreaterThan(20);
    });

    it('SUIKO-14: tells of a step, and of its chapter, only once the one before is over', () => {
        for (const [i, step] of SUIKODEN_STEPS.entries()) {
            const now = after(SUIKODEN_STEPS.slice(0, i));
            const open = shown.filter(s => s.revealWhen === undefined || evaluate(s.revealWhen, now) === 'met').map(s => s.id);
            expect(open, step.id).toEqual(SUIKODEN_STEPS.slice(0, i + 1).map(s => s.id));
            const chapters = SUIKODEN_WALKTHROUGH.chapters.filter(c => c.revealWhen === undefined || evaluate(c.revealWhen, now) === 'met').length;
            expect(chapters, step.id).toBe(SUIKODEN_STORY.findIndex(c => c.steps.includes(step)) + 1);
        }
    });

    it('SUIKO-14: knows nothing of any step on the title, or while the marks aren’t proven', () => {
        const raw = readSuikodenRaw(seedSuikodenConsole().memory);
        const unproven = raw && suikodenState(raw, 1, new Set([...SUIKODEN_ALL_GROUPS].filter(g => g !== 'marks')));
        const title = suikodenState('title', 1, SUIKODEN_ALL_GROUPS);
        for (const state of [unproven, title]) {
            if (!state) throw new Error('no state');
            expect([...new Set(shown.flatMap(s => (s.done ? [evaluate(s.done, state)] : [])))]).toEqual(['unknown']);
        }
    });

    it('SUIKO-14: gives every step a place the Map has, the headquarters’ first one for theirs', () => {
        const places = new Set(SUIKODEN_PLACES.map(p => p.id));
        expect(shown.filter(s => s.locationId === undefined || !places.has(s.locationId)).map(s => s.id)).toEqual([]);
        const homes = SUIKODEN_STEPS.filter(s => s.at === null);
        expect(homes.filter(s => s.shown)).toEqual([]);
        expect(homes.length).toBeGreaterThan(20);
        expect(shown.filter(s => s.locationId === 'headquarters-1').map(s => s.id)).toEqual(homes.map(s => s.id));
    });

    it('SUIKO-14: shows a place as the story has changed it only where the change tells nothing', () => {
        /* a place that has another form, by its name: the later towns, and the village that is seen three ways */
        const changed = new Set(SUIKODEN_PLACES.filter(p => /\(later\)|^Village of the Elves, /.test(p.name)).map(p => p.id));
        expect(changed.size).toBeGreaterThan(8);
        /* the city and the palace at the end are the same ones in the evening */
        expect(shown.filter(s => changed.has(s.locationId ?? '')).map(s => s.id)).toEqual(['step_palace_gate', 'step_palace']);
        expect(shown.find(s => s.id === 'step_elves_again')?.locationId).toBe('vc4');
    });

    it('SUIKO-14: says how to be ready, and not what is about to happen', () => {
        const TELLS = /about to|waits? for you|fight waits|can’t be won|bars the way|that night is|fight your way|hurry|attacked|messenger|visitor|bad news/i;
        expect([...SUIKODEN_STORY.map(c => c.title), ...SUIKODEN_STEPS.map(said)].filter(words => TELLS.test(words))).toEqual([]);
        const saidBy = (id: string): string => SUIKODEN_STEPS.filter(s => s.id === id).map(said).join();
        expect(saidBy('step_bad_news')).toMatch(/those you seldom use too: a sharp weapon/);
        expect(saidBy('step_march')).toMatch(/may still wait to be asked in your own headquarters/);
        const { offset, bit } = SUIKODEN_STEPS.find(s => s.id === 'step_march') ?? { offset: 0, bit: 0 };
        expect([offset, bit]).toEqual(SUIKODEN_MARCH);
    });

    it('SUIKO-14: names nobody but those it has to, each from a step of their own', () => {
        /* the disc's own words hold that each was named by then: story.disc.test.ts */
        const from = new Map<string, string>();
        /* the temple of Qlon is a place, and a hero is anybody */
        const people = SUIKODEN_PEOPLE.filter(name => name !== 'Qlon' && name !== 'Hero').map(name => name.split(' ')[0] ?? name);
        for (const step of SUIKODEN_STEPS) for (const name of people) if (new RegExp(`\\b${name}\\b`).test(said(step)) && !from.has(name)) from.set(name, step.id);
        expect(Object.fromEntries(from)).toEqual({
            Viktor: 'step_lenankamp', Odessa: 'step_odessa_asks', Mathiu: 'step_mathiu', Tai: 'step_dice', Lepant: 'step_call_on_lepant', Flik: 'step_flik_in_kaku', Kimberly: 'step_forgers', Tesla: 'step_forgers',
            Liukan: 'step_soniere', Kun: 'step_boats', Humphrey: 'step_dragon_plan', Joshua: 'step_joshua', Kasumi: 'step_moravia', Krin: 'step_moravia',
        });
        /* Next shows a title before anything is opened */
        expect([...SUIKODEN_STORY, ...SUIKODEN_STEPS].map(one => one.title).filter(t => people.some(name => new RegExp(`\\b${name}\\b`).test(t)))).toEqual([]);
    });
});
