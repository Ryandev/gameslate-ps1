import { goalPinProblems, knownGoalPins, type Walkthrough } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { ctPack } from './chrono-trigger/pack.js';
import { CT_WAYS_IN } from './chrono-trigger/places.js';
import { wayInGoal, withWaysIn, type WaysIn } from './ways-in.js';
import { xenogearsPack } from './xenogears/pack.js';
import { XG_WAYS_IN } from './xenogears/places.js';

const WAYS: WaysIn = { harbour: 'The Pier' };
const guide: Walkthrough = {
    chapters: [
        {
            id: 'one',
            title: 'One',
            steps: [
                { id: 'a', title: 'A', text: 'Go.', locationId: 'harbour' },
                { id: 'b', title: 'B', text: 'Go.', locationId: 'harbour', pinId: 'captain' },
                { id: 'c', title: 'C', text: 'Go.', locationId: 'cave' },
            ],
        },
    ],
};

describe("NEXT-01: Next's mark on a world map", () => {
    it('NEXT-01: a step has the pin of its way in, unless it names a pin of its own or its place has none', () => {
        expect(withWaysIn(guide, WAYS).chapters[0]?.steps.map(s => s.pinId)).toEqual(['way_in_harbour', 'captain', undefined]);
    });

    it('NEXT-01: only the entrance of that name stands for the place, and it is always drawn', () => {
        expect(wayInGoal(WAYS, 'harbour', 'The Pier').goal).toEqual({
            locationId: 'harbour',
            pinId: 'way_in_harbour',
            always: true,
        });
        expect(wayInGoal(WAYS, 'harbour', 'Back Gate')).toEqual({});
        expect(wayInGoal(WAYS, 'cave', 'The Pier')).toEqual({});
    });

    it.each([
        ['Chrono Trigger', ctPack, CT_WAYS_IN],
        ['Xenogears', xenogearsPack, XG_WAYS_IN],
    ])('NEXT-01: %s has a step for every way in it lists', (_name, pack, ways) => {
        const { walkthrough } = pack.catalogue;
        if (!walkthrough) throw new Error('no walkthrough');
        const pins = Object.entries(ways).map(([place, label]) => ({ id: label, ...wayInGoal(ways, place, label) }));
        expect(pins.length).toBeGreaterThan(5);
        expect(goalPinProblems(pins, knownGoalPins(walkthrough))).toEqual([]);
    });

    it.each([
        /* the first has its start in Zeal, the second at the End of Time */
        ['Chrono Trigger', ctPack, ['step_zeal_pendant', 'step_death_peak_revive']],
        /* planned in Nortune's D-Block; the last has places to visit first that can't be reached from its own */
        ['Xenogears', xenogearsPack, ['step_gear_dock_goliath', 'step_sidequests_and_deus']],
    ])('NEXT-01: %s marks no way in for a step that starts somewhere else', (_name, pack, ids) => {
        const steps = pack.catalogue.walkthrough?.chapters.flatMap(c => c.steps) ?? [];
        const named = steps.filter(s => ids.includes(s.id));
        expect(named.map(s => s.id)).toEqual(ids);
        expect(named.filter(s => s.pinId !== undefined).map(s => s.id)).toEqual([]);
    });
});
