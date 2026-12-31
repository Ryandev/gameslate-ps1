import { createEvaluationContext, evaluate, findNextStep, guardNotNull, padProblems, resolveNamedConditions, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedFf8Console } from './console.fixtures.js';
import { FF8_ALL_GROUPS } from './evidence.js';
import { FF8_HOW_TO } from './how-to.js';
import { FF8_CARDS, FF8_GUARDIANS, FF8_ITEMS } from './names.js';
import { ff8Pack } from './pack.js';
import { FF8_CARDS_WON_SET, FF8_MARKS_SET, ff8FieldLocation, ff8WayInPinId } from './places.js';
import { readFf8Raw } from './raw.js';
import { FF8_SIDE_MISSIONS, FF8_SIDES } from './side-quests.js';
import { ff8State } from './source.js';
import { FF8_CHAPTERS, FF8_STEPS, FF8_TOWNS_SHUT } from './steps.js';
import { FF8_WAYS, ff8WorldUntil } from './world-ways.js';

const catalogue = resolveNamedConditions(ff8Pack.catalogue);
const drawn = catalogue.walkthrough?.chapters.flatMap(c => c.steps) ?? [];

/** The made-up console's state at `story`, with nothing held and no mark set but these. */
function stateAt(story: number, held: readonly string[] = [], marks: Readonly<Record<number, number>> = {}, cardsWon: Readonly<Record<number, number>> = {}): GameState {
    const raw = readFf8Raw(seedFf8Console().memory);
    const state = raw && ff8State(raw, 1, FF8_ALL_GROUPS);
    guardNotNull(state, 'the made-up console gives no state');
    const only = (set: string, these: Readonly<Record<number, number>>): number[] => (state.flagSets?.[set] ?? []).map((_, i) => these[i] ?? 0);
    return { ...state, inventory: [...held], flagSets: { [FF8_MARKS_SET]: only(FF8_MARKS_SET, marks), [FF8_CARDS_WON_SET]: only(FF8_CARDS_WON_SET, cardsWon) }, counters: { ...state.counters, storyProgress: story } };
}
const says = (condition: Condition | undefined, state: GameState): string | undefined => condition && evaluate(condition, state, createEvaluationContext(catalogue, state));
const nextAt = (state: GameState): string | undefined => catalogue.walkthrough && findNextStep(catalogue.walkthrough, state, createEvaluationContext(catalogue, state))?.step.id;
const { missions } = catalogue;
const missionOf = (id: string) => missions.find(m => m.id === `side_${id}`);

describe('Final Fantasy VIII’s story in steps', () => {
    it('FF8-15: is done step by step as the story’s count rises, and by nothing else', () => {
        expect(drawn).toHaveLength(FF8_STEPS.length);
        FF8_STEPS.forEach(({ id, until }, at) => {
            const before = FF8_STEPS[at - 1]?.until ?? 0;
            expect(until, id).toBeGreaterThan(before);
            expect(nextAt(stateAt(before)), id).toBe(id);
            expect(nextAt(stateAt(until - 1)), id).toBe(id);
        });
        expect(nextAt(stateAt(FF8_STEPS.at(-1)?.until ?? 0))).toBeUndefined();
    });

    it('FF8-15: tracks no step and points to none where the count isn’t read', () => {
        const { storyProgress: _, ...counters } = stateAt(2000).counters ?? {};
        const unread = { ...stateAt(2000), counters };
        expect(drawn.map(s => says(s.done, unread)).filter(s => s !== 'unknown')).toEqual([]);
        expect(nextAt(unread)).toBeUndefined();
    });

    it('FF8-15: names no place in a chapter that the story hasn’t come to: the app shows each title from the start', () => {
        const titles = FF8_CHAPTERS.map(c => c.title.toLowerCase());
        for (const place of ['Fishermans Horizon', 'Esthar', 'Missile Base', 'Lunar', 'Ragnarok', 'Trabia', 'Ultimecia']) {
            expect(titles.filter(t => t.includes(place.toLowerCase())), place).toEqual([]);
        }
    });

    it('FF8-16: each step one walks, sails or flies to names its way in, open while the step is next', () => {
        const walks = FF8_STEPS.filter(s => s.way !== undefined);
        expect(walks.length).toBeGreaterThan(20);
        for (const { id, way, place, until } of walks) {
            const before = FF8_STEPS[FF8_STEPS.findIndex(s => s.id === id) - 1]?.until ?? 0;
            expect(drawn.find(s => s.id === id), id).toMatchObject({ locationId: place === 'world' ? ff8WorldUntil(until) : ff8FieldLocation(place), pinId: ff8WayInPinId(way ?? -1) });
            const known = FF8_WAYS.find(w => w.way === way);
            guardNotNull(known, `${id} has no way in`);
            expect(known.seen ?? Infinity, id).toBeLessThanOrEqual(before);
            expect(known.gone ?? Infinity, id).toBeGreaterThanOrEqual(until);
        }
    });

    it('FF8-15: has short words, and none that tells who is fought', () => {
        const enemies = FF8_STEPS.flatMap(s => (s.fight ? s.fight.name.split(/, then | and |, /) : [])).map(n => n.replace(/^(?:Two|two|The) /, ''));
        expect(enemies.length).toBeGreaterThan(25);
        for (const step of drawn) {
            expect(step.title.length, step.id).toBeLessThanOrEqual(52);
            expect(step.title, step.id).not.toMatch(/[.!?—'"]$/);
            const words = `${step.title} ${step.text}`;
            expect(words, step.id).not.toMatch(/['"—]|--/);
            expect((step.text ?? '').split(/[.!?](?: |$)/).filter(Boolean).length, step.id).toBeLessThanOrEqual(6);
            expect(enemies.filter(name => words.includes(name)), step.id).toEqual([]);
        }
    });

    it('FF8-15: says who is in a story fight only once the player has come to it', () => {
        const section = catalogue.reference.find(s => s.id === 'story-fights');
        expect(section?.entries).toHaveLength(FF8_STEPS.filter(s => s.fight).length);
        for (const entry of section?.entries ?? []) {
            const from = FF8_STEPS[FF8_STEPS.findIndex(s => `fight_${s.id}` === entry.id) - 1]?.until ?? NaN;
            expect([from - 1, from].map(story => says(entry.revealWhen, stateAt(story))), entry.id).toEqual(['unmet', 'met']);
        }
    });
});

describe('Final Fantasy VIII’s side quests', () => {
    const ticked = (state: GameState): string[] => missions.filter(m => says(m.done, state) === 'met').map(m => m.id);

    it('FF8-17: each ticks by its own mark in the save, and by no other', () => {
        expect(missions.filter(m => says(m.done, stateAt(4500)) !== 'unmet').map(m => m.id)).toEqual([]);
        for (const { id, marks = [], needsAll } of FF8_SIDES) {
            const every = Object.fromEntries(marks.map(({ variable }) => [variable, marks.filter(m => m.variable === variable).reduce((all, m) => all | m.bit, 0)]));
            if (marks.length > 0) expect(ticked(stateAt(0, [], every)), id).toEqual([`side_${id}`]);
            const [first] = marks;
            if (first && marks.length > 1) expect(ticked(stateAt(0, [], { [first.variable]: first.bit })), id).toEqual(needsAll ? [] : [`side_${id}`]);
        }
    });

    it('FF8-17: a Guardian Force ticks once it has joined, and a rare card while it is held and once it was won', () => {
        expect(ticked(stateAt(0, [`guardian_${FF8_GUARDIANS.indexOf('Siren')}`]))).toEqual(['side_siren']);
        expect(ticked(stateAt(0, ['guardian_0']))).toEqual([]);
        expect(ticked(stateAt(0, ['guardian_0', 'guardian_1']))).toEqual(['side_desk']);
        const rare = FF8_CARDS.indexOf('Zell') - 77;
        expect(ticked(stateAt(0, [], {}, { [rare >> 3]: 1 << (rare & 7) }))).toEqual(['side_card_zell']);
        expect(ticked(stateAt(0, [`card_${FF8_CARDS.indexOf('Zell')}`]))).toEqual(['side_card_zell']);
        expect(ticked(stateAt(0, [`item_${FF8_ITEMS.indexOf('Weapons Mon Apr')}`]))).toEqual(['side_weapons_april']);
    });

    it('FF8-17: titles nothing by a thing that can be held: the app would hold the whole line back until it is', () => {
        const things = catalogue.items.map(i => i.label).filter(n => n.length > 3);
        expect(things.length).toBeGreaterThan(300);
        const naming = missions.flatMap(({ title }) => things.filter(n => title.toLowerCase().includes(n.toLowerCase())).map(n => `${title}: ${n}`));
        expect(naming).toEqual([]);
        expect(new Set(missions.map(m => m.title)).size).toBe(missions.length);
    });

    it('FF8-17: names a place the story comes to later only in what is opened, never in Where', () => {
        /* the ship itself has one, told from the day it can be boarded */
        expect(FF8_SIDES.filter(s => /\blater\b|White SeeD Ship/.test(s.where)).map(s => s.where)).toEqual(['White SeeD Ship, the deck']);
    });

    it('FF8-17: is told only from where the story lets the player do it, and reads as missed once it is shut', () => {
        for (const { id, from, lostFrom } of FF8_SIDES) {
            const mission = missionOf(id);
            expect([from - 1, from].map(s => says(mission?.revealWhen, stateAt(s))), id).toEqual(['unmet', 'met']);
            if (lostFrom === undefined) expect(mission?.failed, id).toBeUndefined();
            else {
                expect(lostFrom, id).toBeGreaterThan(from);
                expect([lostFrom - 1, lostFrom].map(s => says(mission?.failed, stateAt(s))), id).toEqual(['unmet', 'met']);
            }
        }
        /* neither a Guardian Force nor the throne in the ruins is ever out of reach */
        expect(FF8_SIDE_MISSIONS.missions.filter(m => m.section === 'Guardian Forces' && m.failed).map(m => m.id)).toEqual([]);
        expect(missionOf('occult_1')?.failed).toEqual({ counter: 'storyProgress', gte: FF8_TOWNS_SHUT });
    });

    it('FF8-17: leads to a way in that is on the World Map of that time, from the day it is there', () => {
        const led = FF8_SIDES.filter(s => s.way !== undefined);
        expect(led.length).toBeGreaterThan(40);
        for (const { id, way, from } of led) {
            const known = FF8_WAYS.find(w => w.way === way);
            guardNotNull(known, `${id} has no way in`);
            /* a place first come to on foot has its way in later */
            const first = Math.max(from, known.seen ?? Infinity);
            const open = (story: number) => missionOf(id)?.pins?.find(p => !p.when || says(p.when, stateAt(story)) === 'met');
            expect(open(first), id).toEqual(expect.objectContaining({ pinId: ff8WayInPinId(known.way), locationId: ff8WorldUntil(first + 1) }));
            if (first > from) expect(open(first - 1), id).toBeUndefined();
            /* none once the way in is gone */
            if (known.gone !== undefined) expect(open(known.gone), id).toBeUndefined();
            else expect(open(4500)?.locationId, id).toBe('world-map-3');
        }
    });

    it('FF8-19: How to Play’s rows name buttons the pad has', () => {
        expect(padProblems([FF8_HOW_TO])).toEqual([]);
        expect(catalogue.reference[0]).toEqual(FF8_HOW_TO);
    });
});
