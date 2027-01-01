import { createEvaluationContext, evaluate, findNextStep, guard, guardNotNull, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedBof4Console } from './console.fixtures.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_PEOPLE } from './names.js';
import { BOF4_MASTER_MISSIONS, BOF4_MASTERS, BOF4_SHAPES, BOF4_SHAPES_SET, bof4GaveCounter, bof4ShapeFlag } from './masters.js';
import { BOF4_CHESTS_SET } from './treasure.js';
import { BOF4_LAST_CHANCES, BOF4_LAST_CHANCE_MISSIONS, BOF4_MIST_MARK, BOF4_MIST_MISSION, BOF4_SIDE_SECTION } from './on-the-side.js';
import { BOF4_MARKS_SET } from './marks.js';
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

    /* by hand, from who lives where and which step brings the player there: the step before, the step after, and what counts */
    const TOLD: readonly (readonly [name: string, before: string, after: string, counter: string])[] = [
        ['Rwolf', 'mist', 'repair', 'feat_hits'], ['Momo', 'ruins', 'king', 'feat_hours'], ['Kryrik', 'wagons', 'sailors', 'feat_hits'],
        ['The Abbess', 'snow', 'ice_peak', 'feat_kinds'], ['Njomo', 'ruins', 'king', 'feat_faeries'], ['Gyosil', 'sail', 'ashore', 'feat_fishing'],
        ['Stoll', 'wealthy_man', 'thief', 'feat_bag'], ['Una', 'castle_gate', 'chief_wanted', 'feat_combo'], ['Bunyan', 'rare_thing', 'chickens', 'feat_blow'],
        ['Lyta', 'cellars', 'told', 'feat_level'], ['Kahn', 'throne', 'out_of_marsh', 'feat_fights'],
    ];
    it('BOF4-16: tells of each master with the step that brings the player there, and no sooner, by what that master counts', () => {
        expect(TOLD.map(([name]) => name)).toEqual(BOF4_MASTER_MISSIONS.map(m => m.title));
        for (const [i, [name, before, from, counter]] of TOLD.entries()) {
            const mission = BOF4_MASTER_MISSIONS[i];
            const told = (step: string) => [mission?.revealWhen, mission?.availableWhen].map(when => when && evaluate(when, upTo(step)));
            expect([told(before), told(from)], name).toEqual([['unmet', 'unmet'], ['met', 'met']]);
            expect(mission?.progress && 'counter' in mission.progress ? mission.progress.counter : undefined, name).toBe(counter);
        }
    });

    it('BOF4-17: tells of each chest that goes away while it is there, then whether it was opened or missed', () => {
        /* by hand: the step before one can go there, the one after, the last step it is there in, and the one that shuts it */
        const THERE = { last_dam: ['mist', 'repair', 'sluice', 'lift'], last_ludia: ['smith_again', 'back_to_ludia', 'nursed', 'night_escape'], last_soma: ['mountain_path', 'sanctum', 'sanctum', 'soma'] } as const;
        const CHESTS = { last_dam: [13, 14, 15], last_ludia: [168], last_soma: [119] } as const;
        const flags = (open: readonly number[]) => Array.from({ length: 22 }, (_, i) => open.reduce((bits, c) => (c >> 3 === i ? bits | (1 << (c & 7)) : bits), 0));
        expect(BOF4_LAST_CHANCES.map(c => c.id)).toEqual(Object.keys(THERE));
        for (const id of ['last_dam', 'last_ludia', 'last_soma'] as const) {
            const mission = BOF4_LAST_CHANCE_MISSIONS.find(m => m.id === id);
            const at = (step: string, open: readonly number[] = []) => {
                const state = upTo(step);
                const has = { ...state, flagSets: { ...state.flagSets, [BOF4_CHESTS_SET]: flags(open) } };
                return [mission?.revealWhen, mission?.done, mission?.failed].map(when => when && evaluate(when, has) === 'met');
            };
            const [before, first, last, shut] = THERE[id];
            const all = CHESTS[id];
            expect([at(before), at(first), at(last), at(last, all)], id).toEqual([[false, false, false], [true, false, false], [true, false, false], [true, true, false]]);
            expect([at(shut), at(shut, all)], id).toEqual([[true, false, true], [true, true, false]]);
            for (const one of all) expect(at(shut, all.filter(c => c !== one)), `${id} but ${one}`).toEqual([true, false, true]);
        }
    });

    it('BOF4-34: has the one fight that can be passed by as a side quest, from when one can go there, ticked by the game’s own mark', () => {
        const [won, over] = [BOF4_MIST_MARK, upTo('to_chedo')];
        const is = (state: GameState) => [BOF4_MIST_MISSION.revealWhen, BOF4_MIST_MISSION.done].map(when => when && evaluate(when, state) === 'met');
        expect(catalogue.missions).toContain(BOF4_MIST_MISSION);
        expect([is(upTo('chek_again')), is(upTo('new_friend')), is(over)]).toEqual([[false, false], [true, false], [true, false]]);
        const marks = [...(over.flagSets?.[BOF4_MARKS_SET] ?? [])];
        marks[won[0] * 4 + (won[1] >> 3)] = 1 << (won[1] & 7);
        expect(is({ ...over, flagSets: { ...over.flagSets, [BOF4_MARKS_SET]: marks } })).toEqual([true, true]);
    });

    it('BOF4-17: tells of the stalls that go while there is time to go to them, and nowhere else', () => {
        const told = BOF4_STEPS.filter(s => s.text.includes('Kyoin before')).map(s => s.id);
        expect(told).toEqual(['step_sandflier']);
        expect(JSON.stringify(BOF4_SIDE_SECTION)).not.toContain('Kyoin');
    });

    it('BOF4-23: says where each shape is come by once the player can go there, and names it no sooner', () => {
        const shown = (step: string, has: readonly number[] = []) => (BOF4_SHAPES_SET.entries ?? []).filter(e => e.revealWhen && evaluate(e.revealWhen, { ...upTo(step), flags: { inBattle: false, ...Object.fromEntries(BOF4_SHAPES.map((_, i) => [bof4ShapeFlag(i), has.includes(i)])) } }) === 'met').map(e => e.id);
        expect([shown('ledge'), shown('ledge', [0]), shown('marlok', [0, 1])]).toEqual([[], ['shape_1'], ['shape_1', 'shape_2']]);
        expect(['put_off', 'dance', 'tide', 'out_of_marsh', 'fu', 'rare_thing', 'chickens'].map(step => shown(step, [0]))).toEqual([
            ['shape_1', 'shape_3'], ['shape_1', 'shape_3'], ['shape_1', 'shape_3', 'shape_5'], ['shape_1', 'shape_3', 'shape_5'], ['shape_1', 'shape_3', 'shape_5', 'shape_6'], ['shape_1', 'shape_3', 'shape_5', 'shape_6'], ['shape_1', 'shape_3', 'shape_4', 'shape_5', 'shape_6'],
        ]);
    });

    it('BOF4-23: has each list opened by a count that a card under Items shows', () => {
        /* the app opens a list only by its count, and one that no card shows is on no page */
        const drawn = catalogue.inventoryLayouts.flatMap(card => (card.kind === 'counters' ? card.counters : []));
        expect(catalogue.collectibles.map(set => set.id)).toContain('dragon_shapes');
        expect(catalogue.collectibles.filter(({ counter }) => counter === undefined || !drawn.includes(counter)).map(set => set.id)).toEqual([]);
    });
});
