import { createEvaluationContext, evaluate, goalPinProblems, guardNotNull, knownGoalPins, resolveNamedConditions, type Condition } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import type { Ff8Finds, Ff8Spot } from './finds.js';
import { FF8_PEOPLE_WORDS } from './manual-text.js';
import { ff8Pack } from './pack.js';
import { stateWith } from './pack.fixtures.js';
import { ff8FieldLocation, FF8_WORLD_ID } from './places.js';
import { ff8NextPins, ff8QuestPins, ff8StepPinId, FF8_QUEST_MARKS } from './quest-marks.js';
import { FF8_SIDES } from './side-quests.js';
import { FF8_STEPS, FF8_TOWNS_SHUT } from './steps.js';

const catalogue = resolveNamedConditions(ff8Pack.catalogue);
const stateIn = (field: number, story: number) => ({ ...stateWith(story), locationId: ff8FieldLocation(field) });
const isMet = (condition: Condition | undefined, state: ReturnType<typeof stateIn>): boolean => condition !== undefined && evaluate(condition, state, createEvaluationContext(catalogue, state)) === 'met';
const spot = (over: Partial<Ff8Spot>): Ff8Spot => ({ key: 'other_1', at: [1, 2, 3], marks: [], counts: [], players: [], ...over });
const findsOf = (...spots: Ff8Spot[]): Ff8Finds => ({ spots, drawPoints: [], savePoints: [], finds: [], exits: [], fights: [], counters: [] });

describe('FF8-30: where a side quest is done, on the Map', () => {
    it('has an id for each mark, and each in a field', () => {
        expect(FF8_QUEST_MARKS.length).toBeGreaterThan(35);
        expect(new Set(FF8_QUEST_MARKS.map(m => m.pin.id)).size).toBe(FF8_QUEST_MARKS.length);
    });
    it('shows while whoever it is for is there, from the day the quest can be done, and not once it is out of reach', () => {
        for (const { field, stays, pin } of FF8_QUEST_MARKS) {
            const isShown = (story: number): boolean => isMet(pin.revealWhen, stateIn(field, story)) && !isMet(pin.hiddenWhen, stateIn(field, story));
            const edges = stays.flatMap(({ from, until }) => [from - 1, from, ...(until === undefined ? [] : [until - 1, until])]).filter(s => s >= 0);
            for (const story of [...edges, 4999]) expect(isShown(story), `${pin.id} at ${story}`).toBe(stays.some(({ from, until = Infinity }) => story >= from && story < until));
            const side = FF8_SIDES.find(s => pin.id === `${pin.id.startsWith('who_') ? 'who' : 'quest'}_${s.id}_f${field}` || pin.id === `who_${s.id}_later_f${field}`);
            guardNotNull(side, `${pin.id} is of no quest`);
            const first = pin.id.includes('_later_') ? side.later?.from : side.from;
            expect(Math.min(...stays.map(s => s.from)), pin.id).toBeGreaterThanOrEqual(first ?? Infinity);
            if (side.lostFrom !== undefined) expect(isShown(side.lostFrom), pin.id).toBe(false);
        }
    });
    it('is where somebody who moves about is opened by “Show on Map”, at each count of the story', () => {
        const opens = (id: string, story: number) => catalogue.missions.find(m => m.id === `side_${id}`)?.pins?.find(p => p.when === undefined || isMet(p.when, stateIn(170, story)))?.pinId;
        expect([481, 482, 570, 571].map(s => opens('card_minimog', s))).toEqual(['who_card_minimog_f165', 'who_card_minimog_f167', 'who_card_minimog_f167', 'who_card_minimog_f171']);
        expect([555, 556, 571, 631, 659].map(s => opens('card_seifer', s))).toEqual(['who_card_seifer_f251', 'who_card_seifer_f258', undefined, 'who_card_seifer_f258', undefined]);
        expect([2503, 2504, 2505, 2550].map(s => opens('card_alexander', s))).toEqual(['who_card_alexander_f861', undefined, 'who_card_alexander_f862', undefined]);
    });
    it('is gone with the towns when disc 4 begins, for all but whoever comes along', () => {
        const people = FF8_QUEST_MARKS.filter(m => m.pin.category === 'people');
        const shownAt = (story: number): string[] => people.filter(({ field, pin }) => isMet(pin.revealWhen, stateIn(field, story)) && !isMet(pin.hiddenWhen, stateIn(field, story))).map(m => m.pin.id);
        expect(shownAt(FF8_TOWNS_SHUT - 1).length).toBeGreaterThan(8);
        expect(shownAt(FF8_TOWNS_SHUT)).toEqual(['who_card_squall_f834']);
        /* the list keeps their line, for the card club brings the cards on that disc */
        const mission = catalogue.missions.find(m => m.id === 'side_card_zell');
        expect([mission?.failed, mission?.pins?.filter(p => p.pinId.startsWith('who_') && (p.when === undefined || isMet(p.when, stateIn(170, FF8_TOWNS_SHUT))))]).toEqual([undefined, []]);
    });
    it('stands where whoever it is for stands at that count of the story', () => {
        const [mark] = FF8_QUEST_MARKS.filter(m => (m.stays[0]?.from ?? 0) > 1 && m.pin.category === 'quests');
        guardNotNull(mark, 'none begins later');
        const from = mark.stays[0]?.from ?? 0;
        const bits = Array.from({ length: 8192 }, (_, bit) => bit).filter(bit => mark.isHere(spot({ marks: [bit] })));
        const moves: Ff8Spot['moves'] = [{ from: from - 1, at: [4, 5, 6] }, { from: from + 1, at: [7, 8, 9] }];
        expect(ff8QuestPins(mark.field, findsOf(spot({ marks: bits, moves }))).find(p => p.pin.id === mark.pin.id)?.at).toEqual([4, 5, 6]);
    });
    it('names nobody whose own page is still closed', () => {
        const early = FF8_QUEST_MARKS.flatMap(({ field, pin }) => FF8_PEOPLE_WORDS.filter(p => {
            const name = p.face === undefined ? (p.name.split(' ').at(-1) ?? p.name) : (p.name.split(' ')[0] ?? p.name);
            return p.from !== undefined && new RegExp(`\\b${name}\\b(?! Card| City)`).test(`${pin.label} ${pin.context ?? ''}`) && isMet(pin.revealWhen, stateIn(field, p.from - 1));
        }).map(p => `${pin.id}: ${p.name}`));
        expect(early).toEqual([]);
    });
    it('is what “Show on Map” opens in any place but the World Map, where it is the way in', () => {
        const drawn = new Set(FF8_QUEST_MARKS.map(m => m.pin.id));
        const opened = FF8_SIDES.map(side => {
            const story = side.from;
            const mission = catalogue.missions.find(m => m.id === `side_${side.id}`);
            return { side, pin: mission?.pins?.find(p => p.when === undefined || isMet(p.when, stateIn(170, story)))?.pinId };
        });
        expect(opened.filter(({ pin }) => pin !== undefined).length / opened.length).toBeGreaterThan(0.8);
        expect(opened.filter(({ pin }) => pin !== undefined && !drawn.has(pin) && !/^(?:find|boss|way_in)_/.test(pin)).map(({ side }) => side.id)).toEqual([]);
        expect(opened.filter(({ side, pin }) => pin?.startsWith('way_in_') && side.marks?.some(m => !m.isUnplaced)).map(({ side }) => side.id)).toEqual([]);
    });
    it('is drawn only where the disc’s scripts set its mark', () => {
        const [mark] = FF8_QUEST_MARKS.filter(m => m.pin.category === 'quests');
        guardNotNull(mark, 'no quest has a mark');
        const bits = Array.from({ length: 8192 }, (_, bit) => bit).filter(bit => mark.isHere(spot({ marks: [bit] })));
        expect(bits).toHaveLength(1);
        expect(ff8QuestPins(mark.field, findsOf(spot({ marks: bits }))).map(p => p.pin.id)).toContain(mark.pin.id);
        expect(ff8QuestPins(mark.field, findsOf(spot({ marks: [(bits[0] ?? 0) + 1] })))).toEqual([]);
    });
    it('says before it shuts that a quest will', () => {
        const shut = FF8_SIDES.filter(s => s.lostFrom !== undefined);
        expect(shut.length).toBeGreaterThan(10);
        expect(shut.filter(s => !/Only (?:until|while) /.test(catalogue.missions.find(m => m.id === `side_${s.id}`)?.detail ?? '')).map(s => s.id)).toEqual([]);
        /* each end in the words that are true of it */
        const ENDS: Readonly<Record<number, string>> = { 216: 'Only until your first ride on a train.', 280: 'Only until you leave the train for the city.', 450: 'Only while you are in the prison.', 655: 'Only until the trouble in the town is over.', 1900: 'Only while the dream lasts.', 3855: 'Only until disc 4 begins.' };
        expect(new Set(shut.map(s => `${s.lostFrom}`))).toEqual(new Set(Object.keys(ENDS)));
        expect(shut.filter(({ id, lostFrom = 0 }) => !catalogue.missions.find(m => m.id === `side_${id}`)?.detail?.endsWith(ENDS[lostFrom] ?? '-')).map(s => s.id)).toEqual([]);
    });
});

describe('FF8-31: where Next is, on the Map', () => {
    it('is a mark in every step’s place', () => {
        expect(FF8_STEPS.filter(s => ff8StepPinId(s) === undefined).map(s => s.id).filter(id => !['step_orphanage_sea', 'step_ram'].includes(id))).toEqual([]);
        const steps = catalogue.walkthrough?.chapters.flatMap(c => c.steps) ?? [];
        expect(steps.filter(s => s.pinId !== undefined).length / steps.length).toBeGreaterThan(0.9);
        expect(steps.filter(s => s.pinId?.startsWith('next_') && s.locationId?.startsWith(FF8_WORLD_ID))).toEqual([]);
    });
    it('is at what ends the step, or else in the middle of the place, and says which', () => {
        const pins = (...spots: Ff8Spot[]) => ff8NextPins(136, findsOf(...spots), [9, 9, 9]);
        expect(pins(spot({ counts: [20] }))).toMatchObject([{ at: [1, 2, 3], pin: { id: 'next_step_to_cavern', context: 'The story goes on here.', goal: { locationId: 'field-136', pinId: 'next_step_to_cavern' } } }]);
        expect(pins(spot({ counts: [21] }))).toMatchObject([{ at: [9, 9, 9], pin: { context: 'The story goes on in this place.' } }]);
        expect(ff8NextPins(136, findsOf(), null)).toEqual([]);
        expect(ff8NextPins(137, findsOf(), [9, 9, 9])).toEqual([]);
    });
    it('has a mark of its own for every goal the walkthrough names', () => {
        const landmarks = FF8_STEPS.flatMap(s => (s.place === 'world' ? [] : ff8NextPins(s.place, findsOf(), [0, 0, 0]).map(p => ({ ...p.pin, world: p.at }))));
        expect(landmarks.length).toBeGreaterThan(70);
        const { walkthrough } = catalogue;
        guardNotNull(walkthrough, 'no walkthrough');
        expect(goalPinProblems(landmarks, knownGoalPins(walkthrough))).toEqual([]);
    });
});
