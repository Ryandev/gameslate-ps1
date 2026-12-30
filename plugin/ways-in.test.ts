import { goalPinProblems, knownGoalPins, type Walkthrough } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { ccPack } from './chrono-cross/pack.js';
import { CC_WAYS_IN } from './chrono-cross/places.js';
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
        expect(wayInGoal(WAYS, 'harbour', 'The Pier', 'home').goal?.pinId).toBe('way_in_home_harbour');
    });

    it.each([
        ['Chrono Trigger', ctPack, CT_WAYS_IN],
        ['Xenogears', xenogearsPack, XG_WAYS_IN],
        ["Chrono Cross's own world", ccPack, CC_WAYS_IN.home, 'home'],
        ["Chrono Cross's other world", ccPack, CC_WAYS_IN.another, 'another'],
    ] as const)('NEXT-01: %s has a step for every way in it lists', (_name, pack, ways: WaysIn, world?: string) => {
        const { walkthrough } = pack.catalogue;
        if (!walkthrough) throw new Error('no walkthrough');
        const pins = Object.entries(ways).map(([place, label]) => ({ id: label, ...wayInGoal(ways, place, label, world) }));
        expect(pins.length).toBeGreaterThan(5);
        expect(goalPinProblems(pins, knownGoalPins(walkthrough))).toEqual([]);
    });

    it.each([
        /* the skyways lead to the first, and Death Peak is on the same place as Keeper's Dome */
        ['Chrono Trigger', ctPack, ['step_zeal_pendant', 'step_death_peak_revive']],
        /* planned in Nortune's D-Block; the last has places to visit first that can't be reached from its own */
        ['Xenogears', xenogearsPack, ['step_gear_dock_goliath', 'step_sidequests_and_deus']],
        /* three ways in by the guide; two ends by the choice; one beach on each side; three isles; one of two worlds first */
        [
            'Chrono Cross',
            ccPack,
            ['step_manor_grounds', 'step_cure_or_termina', 'step_return_cross', 'step_relics_home', 'step_relics_another', 'step_dragon_tear', 'step_eden_isles', 'step_starky'],
        ],
    ])('NEXT-01: %s marks no way in for a step that starts somewhere else', (_name, pack, ids) => {
        const steps = pack.catalogue.walkthrough?.chapters.flatMap(c => c.steps) ?? [];
        const named = steps.filter(s => ids.includes(s.id));
        expect(named.map(s => s.id)).toEqual(ids);
        expect(named.filter(s => s.pinId !== undefined).map(s => s.id)).toEqual([]);
    });
});
