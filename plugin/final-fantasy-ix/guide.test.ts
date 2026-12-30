import { createEvaluationContext, evaluate, findNextStep, padProblems, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedFf9Console } from './console.fixtures.js';
import { FF9_ALL_GROUPS } from './evidence.js';
import { FF9_ITEM_NAMES, FF9_KEY_ITEM_NAMES } from './names.js';
import { FF9_HOW_TO } from './how-to.js';
import { ff9Pack } from './pack.js';
import { FF9_MARKS_SET, FF9_WORLD_ID, ff9FieldLocation, ff9WayInPinId } from './places.js';
import { readFf9Raw } from './raw.js';
import { FF9_SIDE, FF9_SIDE_MISSIONS } from './side-quests.js';
import { ff9State } from './source.js';
import { FF9_STEPS } from './steps.js';

const { catalogue } = ff9Pack;
const drawn = catalogue.walkthrough?.chapters.flatMap(c => c.steps) ?? [];

/** The made-up console's state at `story`, with nothing held and no mark set but these. */
function stateAt(story: number, held: readonly string[] = [], marks: Readonly<Record<number, number>> = {}): GameState {
    const raw = readFf9Raw(seedFf9Console().memory);
    const state = raw && ff9State(raw, 1, FF9_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    const bytes = (state.flagSets?.[FF9_MARKS_SET] ?? []).map((_, i) => marks[i] ?? 0);
    return { ...state, inventory: [...held], flagSets: { [FF9_MARKS_SET]: bytes }, counters: { ...state.counters, storyProgress: story } };
}
const nextAt = (state: GameState): string | undefined => catalogue.walkthrough && findNextStep(catalogue.walkthrough, state, createEvaluationContext(catalogue, state))?.step.id;
const statusOf = (id: string, state: GameState): string | undefined => {
    const mission = FF9_SIDE_MISSIONS.missions.find(m => m.id === id);
    return mission && evaluate(mission.done, state, createEvaluationContext(catalogue, state));
};
const item = (name: string): string => `item_${FF9_ITEM_NAMES.indexOf(name)}`;
const key = (name: string): string => `key_${FF9_KEY_ITEM_NAMES.indexOf(name)}`;

describe('Final Fantasy IX’s story in steps', () => {
    it('FF9-13: is done step by step as the story’s count rises, and by nothing else', () => {
        expect(drawn).toHaveLength(FF9_STEPS.length);
        FF9_STEPS.forEach(({ id, until }, at) => {
            const before = FF9_STEPS[at - 1]?.until ?? 0;
            expect(until, id).toBeGreaterThan(before);
            expect(nextAt(stateAt(before)), id).toBe(id);
            expect(nextAt(stateAt(until - 1)), id).toBe(id);
        });
        expect(nextAt(stateAt(FF9_STEPS.at(-1)?.until ?? 0))).toBeUndefined();
    });

    it('FF9-25: each step one walks, sails or flies to names its way in, which is what the app marks', () => {
        const walks = FF9_STEPS.filter(s => s.way !== undefined);
        expect(walks.length).toBeGreaterThan(30);
        for (const { id, way, place } of walks) expect(drawn.find(s => s.id === id), id).toMatchObject({ locationId: place === 'world' ? FF9_WORLD_ID : ff9FieldLocation(place), pinId: ff9WayInPinId(way ?? 0) });
        expect(drawn.filter(s => s.pinId !== undefined)).toHaveLength(walks.length);
    });

    it('FF9-13: tracks no step and points to none where the count isn’t read', () => {
        const state = stateAt(5000);
        const { storyProgress: _, ...counters } = state.counters ?? {};
        const unread = { ...state, counters };
        expect(drawn.map(s => s.done && evaluate(s.done, unread, createEvaluationContext(catalogue, unread))).filter(s => s !== 'unknown')).toEqual([]);
        expect(nextAt(unread)).toBeUndefined();
    });

    it('FF9-13: has short words, and none that tells who is fought', () => {
        const enemies = FF9_STEPS.flatMap(s => (s.fight ? s.fight.name.split(/, | and /) : [])).filter(name => !['Baku'].includes(name));
        expect(enemies.length).toBeGreaterThan(20);
        for (const step of drawn) {
            expect(step.title.length, step.id).toBeLessThanOrEqual(52);
            expect(step.title, step.id).not.toMatch(/[.!?—'"]$/);
            const words = `${step.title} ${step.text}`;
            expect(words, step.id).not.toMatch(/['"—]|--/);
            expect((step.text ?? '').split(/[.!?](?: |$)/).filter(Boolean).length, step.id).toBeLessThanOrEqual(6);
            expect(enemies.filter(name => words.includes(name)), step.id).toEqual([]);
        }
    });

    it('FF9-14: says where a story fight is and who is there only once the player has come to it', () => {
        const section = catalogue.reference.find(s => s.id === 'story-fights');
        expect(section?.entries).toHaveLength(FF9_STEPS.filter(s => s.fight).length);
        for (const entry of section?.entries ?? []) {
            const at = FF9_STEPS.findIndex(s => `fight_${s.id}` === entry.id);
            const from = FF9_STEPS[at - 1]?.until;
            const shown = (story: number) => entry.revealWhen && evaluate(entry.revealWhen, stateAt(story), createEvaluationContext(catalogue, stateAt(story)));
            if (from === undefined) expect(entry.revealWhen).toBeUndefined();
            else expect([shown(from - 1), shown(from)], entry.id).toEqual(['unmet', 'met']);
        }
    });
});

describe('Final Fantasy IX’s side quests', () => {
    it('FF9-15: each ticks by its own thing in the save, and by no other', () => {
        const none = stateAt(12_000);
        expect(FF9_SIDE_MISSIONS.missions.filter(m => statusOf(m.id, none) !== 'unmet').map(m => m.id)).toEqual([]);
        const ticked = (state: GameState) => FF9_SIDE_MISSIONS.missions.filter(m => statusOf(m.id, state) === 'met').map(m => m.id);
        expect(ticked(stateAt(0, [key('Cancer')]))).toEqual(['side_coin_cancer']);
        expect(ticked(stateAt(0, [], { 355: 1 << 3 }))).toEqual(['side_coin_cancer']);
        expect(ticked(stateAt(0, [], { 356: 1 << 4 }))).toEqual(['side_coin_ophiuchus']);
        expect(ticked(stateAt(0, [], { 194: 0x20 }))).toEqual(['side_friendly_feather_circle']);
        expect(ticked(stateAt(0, [], { 185: 1 << 2 }))).toEqual(['chocograph_11']);
        expect(ticked(stateAt(0, [], { 358: 0x0f }))).toEqual([]);
        expect(ticked(stateAt(0, [], { 358: 0xff }))).toEqual(['side_mountain_stones']);
        expect(ticked(stateAt(0, [key('Kirman Coffee')]))).toEqual(['side_coffee_kirman']);
        /* a deed of its own each: neither the other sword nor the grease in the bag is one */
        expect(ticked(stateAt(0, [item('Excalibur II'), item('Excalibur'), key('Superslick')]))).toEqual([]);
        const [handedOver, taken, mended] = [stateAt(0, [], { 920: 0x01 }), stateAt(0, [], { 966: 0x04 }), stateAt(0, [], { 505: 0x40 })];
        expect([handedOver, taken, mended].map(ticked)).toEqual([['side_excalibur'], ['side_excalibur_2'], ['side_mognet_central']]);
        /* he has all three */
        expect(ticked(stateAt(0, [], { 302: 8 })).sort()).toEqual(['side_coffee_burman', 'side_coffee_kirman', 'side_coffee_moccha', 'side_morrid_model']);
    });

    it('FF9-15: titles nothing by a thing in the bag: the app would hold the whole line back until it is held', () => {
        const things = [...FF9_ITEM_NAMES, ...FF9_KEY_ITEM_NAMES].filter(n => n.length > 3);
        const naming = (ff9Pack.catalogue.missions ?? []).flatMap(({ title }) => things.filter(n => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(title)).map(n => `${title}: ${n}`));
        expect(naming).toEqual([]);
    });

    it('FF9-15: is told only from where the story lets the player do it, and a chocograph once it is found', () => {
        for (const { id, from, lostFrom } of FF9_SIDE) {
            const mission = FF9_SIDE_MISSIONS.missions.find(m => m.id === `side_${id}`);
            const at = (story: number) => mission?.revealWhen && evaluate(mission.revealWhen, stateAt(story), createEvaluationContext(catalogue, stateAt(story)));
            expect([at(from - 1), at(from)], id).toEqual(['unmet', 'met']);
            if (lostFrom !== undefined) expect(lostFrom, id).toBeGreaterThan(from);
        }
        const chocograph = FF9_SIDE_MISSIONS.missions.find(m => m.id === 'chocograph_9');
        const found = (marks: Record<number, number>) => chocograph?.revealWhen && evaluate(chocograph.revealWhen, stateAt(0, [], marks), createEvaluationContext(catalogue, stateAt(0)));
        expect([found({ 188: 0xfe }), found({ 188: 1 })]).toEqual(['unmet', 'met']);
    });

    it('FF9-15: says nothing of what a chocograph’s treasure is, but that some teach the chocobo', () => {
        const rewards = FF9_SIDE_MISSIONS.missions.filter(m => m.id.startsWith('chocograph_')).map(m => m.reward);
        expect(rewards).toHaveLength(24);
        expect(new Set(rewards)).toEqual(new Set([undefined, 'Choco learns to go where he could not']));
    });

    it('FF9-15: leads to the coin by the statue where it lies by then: the first place is gone with the town', () => {
        const pins = FF9_SIDE_MISSIONS.missions.find(m => m.id === 'side_coin_leo')?.pins ?? [];
        const open = (story: number) => pins.filter(p => !p.when || evaluate(p.when, stateAt(story)) === 'met').map(p => p.locationId);
        expect([open(7100)[0], open(11_150)[0]]).toEqual(['field-1817', 'field-2400']);
    });

    it('FF9-16: How to Play’s rows name buttons the pad has', () => {
        expect(padProblems([FF9_HOW_TO])).toEqual([]);
    });
});
