import { goalPinMarked, goalPinProblems, goalPinVisible, knownGoalPins, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { paintFf7Field } from './background.js';
import { datBytes, letters, mimBytes, peopleBytes, triggerBytes, u16 } from './field.fixtures.js';
import { readFf7Field } from './field-file.js';
import { ff7PersonSpots } from './field-finds.js';
import { ff7Floor } from './map.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { ff7Pack } from './pack.js';
import { FF7_STEP_GOALS, ff7GoalPin, ff7WorldGoalPins } from './step-goals.js';
import { FF7_STEP_PLACE } from './steps.js';
import { ff7WorldMap } from './world-map.js';
import { MADE_TEXTURES, meshBytes, worldMapBytes } from './world.fixtures.js';

const placed = (x: number, y: number, z: number): number[] => [0xa5, 0, 0, ...u16(x, y, z, 0)];
const line = (...ends: readonly number[]): number[] => [0xd0, ...u16(...ends)];
const nobody = [[]];

const steps = WALKTHROUGH.flatMap(c => c.steps);
const titleOf = (id: string): string | undefined => steps.find(s => s.id === id)?.title;
const guide = ff7Pack.catalogue.walkthrough;

/** Why each other step has no mark. */
const UNMARKED: Readonly<Record<string, readonly string[]>> = {
    'its place has no spot to go to: a fight, a flight or a scene': ['step_top_floor_fights', 'step_junon_cannon', 'step_lifestream', 'step_red_submarine', 'step_rocket_pod', 'step_crater_flyover'],
    'more than one spot would do': ['step_climb_wall', 'step_saucer_first', 'step_great_glacier', 'step_raid_landing'],
    'it is on the seabed, which has no map, or a giant that walks': ['step_seabed_huge_materia', 'step_ancient_key', 'step_diamond_weapon'],
};

describe('Final Fantasy VII: Next’s mark on the Map', () => {
    it('FF7-37: nine steps in ten have a mark, and every other one has its reason', () => {
        const without = steps.map(s => s.id).filter(id => !(id in FF7_STEP_GOALS));
        expect(without.sort()).toEqual(Object.values(UNMARKED).flat().sort());
        expect(Object.keys(FF7_STEP_GOALS).length / steps.length).toBeGreaterThanOrEqual(0.89);
    });

    it('FF7-37: a step names its mark and the place that is in', () => {
        if (!guide) throw new Error('a walkthrough');
        const marked = guide.chapters.flatMap(c => c.steps).filter(s => s.pinId !== undefined);
        expect(marked.map(s => s.id).sort()).toEqual(Object.keys(FF7_STEP_GOALS).sort());
        const pins = Object.entries(FF7_STEP_GOALS).map(([step, goal]) => {
            const place = FF7_STEP_PLACE[step];
            /* a way in is on the World Map, and everything else in a field */
            expect(typeof place, step).toBe('into' in goal ? 'string' : 'number');
            return { id: ff7GoalPin(step), goal: { locationId: typeof place === 'number' ? `field-${place}` : `${place}`, pinId: ff7GoalPin(step) } };
        });
        expect(goalPinProblems(pins, knownGoalPins(guide))).toEqual([]);
    });

    it('FF7-37: a person has each spot the scripts put them on, a line its middle, and one with neither none', () => {
        const script = peopleBytes([[[...placed(1, 2, 3), ...placed(1, 2, 3)], placed(4, 5, 6)], [line(0, 0, 0, 10, 20, 30)], nobody]);
        expect(ff7PersonSpots(script)).toEqual([[[1, 2, 3], [4, 5, 6]], [[5, 10, 15]], []]);
    });

    const pinsOf = (field: number, parts: Parameters<typeof datBytes>[0]): MapLandmark[] => {
        const read = readFf7Field(datBytes(parts));
        return ff7Floor(field, read, paintFf7Field(read.tiles, mimBytes())).layer.landmarks.filter(p => p.goal);
    };
    const wayOut = { triggers: triggerBytes([{ slot: 0, line: [9, 9, 9, 9, 9, 9], toField: 5 }, { slot: 1, line: [0, 200, 40, 100, 200, 40], toField: 77 }]) };
    const openShop = [0x49, 0, 8, 3];

    it('FF7-37: a way out, a fight and a shop take the mark themselves, so that a tap still opens them', () => {
        expect(pinsOf(120, wayOut)).toMatchObject([{ id: 'exit_f120_1', label: 'To Field 77', kind: 'exit', area: 'field-77', goal: { locationId: 'field-120', pinId: 'exit_f120_1', always: true } }]);
        const person = (at: number, ...orders: (readonly ArrayLike<number>[])[]): Uint8Array => peopleBytes([...Array.from({ length: at }, () => nobody), ...orders]);
        expect(pinsOf(125, { script: person(7, [line(0, 0, 0, 2, 4, 6)]) })).toMatchObject([{ id: 'boss_guard_scorpion', label: 'Guard Scorpion', goal: { pinId: 'boss_guard_scorpion', always: true } }]);
        expect(pinsOf(148, { script: person(9, [placed(1, 1, 1), openShop]) })).toMatchObject([{ id: 'shop_f148_9', goal: { pinId: 'shop_f148_9', always: true } }]);
    });

    it('FF7-37: a person without a name of their own has a mark of its own, at the spot the step says, with the step’s words', () => {
        const pins = pinsOf(146, { script: peopleBytes([...Array.from({ length: 17 }, () => nobody), [placed(1, 1, 1), placed(7, 8, 9)]]) });
        expect(pins.map(p => [p.id, p.label, p.world])).toEqual([['goal_step_board_train', titleOf('step_board_train'), [7, 9, 8]]]);
    });

    it('FF7-37: a person with a pin of their own takes the mark on it', () => {
        const hello = [...letters('Tom').slice(0, -1), 0xe7, 0xb2, ...letters('Hello')];
        const tom = [[0xa1, 0, ...placed(1, 2, 3)], [0x40, 0, 0]];
        expect(pinsOf(242, { script: peopleBytes([...Array.from({ length: 26 }, () => nobody), tom], [hello]) })).toMatchObject([{ id: 'who_f242_26_0', label: 'Tom', goal: { pinId: 'who_f242_26_0', always: true } }]);
    });

    it('FF7-37: a field no step is in has none, and one without what its step goes to stops', () => {
        expect(pinsOf(300, {})).toEqual([]);
        expect(() => pinsOf(120, {})).toThrow(/field 120 has nothing where step_reactor1_down is/);
        expect(() => pinsOf(183, {})).toThrow(/field 183 has nothing where step_church is/);
        expect(() => ff7WorldGoalPins([])).toThrow(/no way into 335, where step_kalm_arrive goes/);
    });

    it('FF7-37: a mark of its own is drawn only while Next is its step, and any other pin always, marked only then', () => {
        const [own] = pinsOf(183, { script: peopleBytes([...Array.from({ length: 6 }, () => nobody), [placed(1, 2, 3)]]) });
        const [door] = pinsOf(120, wayOut);
        if (!own || !door) throw new Error('two marks');
        const next = { locationId: 'field-183', pinId: 'goal_step_church' };
        expect([goalPinVisible(own, next), goalPinVisible(own, null), goalPinVisible(door, next), goalPinVisible(door, null)]).toEqual([true, false, true, true]);
        expect([goalPinMarked(own, next), goalPinMarked(door, next), goalPinMarked(door, { locationId: 'field-120', pinId: 'exit_f120_1' })]).toEqual([true, false, true]);
    });

    it('FF7-37: the World Map has a mark at the way in a step asks for', () => {
        const into = Object.values(FF7_STEP_GOALS).flatMap(g => ('into' in g ? [g.into] : []));
        expect(into.length).toBeGreaterThan(0);
        const pins = ff7WorldGoalPins(into.map((field, i) => ({ field, x: 100 * i, z: 50 })));
        expect(pins.map(p => p.world)).toEqual(into.map((_, i) => [100 * i, 0, -50]));
        const { layers } = ff7WorldMap(worldMapBytes(() => meshBytes({ texture: MADE_TEXTURES.land, walk: 0 })), [], pins).location.map ?? { layers: [] };
        expect(layers[0]?.landmarks.filter(p => p.goal).map(p => p.id)).toEqual(pins.map(p => p.id));
    });
});
