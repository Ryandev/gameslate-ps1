import { goalPinProblems, goalPinVisible, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openSotnDisc, SOTN_ROM_PATH } from './disc.fixtures.js';
import { sotnDoorPins, STEP_DOORS } from './door-pins.js';
import { sotnGoals } from './goal-pins.js';
import { walkthrough } from './guide/walkthrough.js';
import { SOTN_ZONES } from './places.js';
import { parseAllSotnZones } from './stage.js';

const steps = walkthrough.chapters.flatMap(c => c.steps);
const doors = Object.entries(STEP_DOORS);
const stepOf = (id: string) => steps.find(s => s.id === id);
const toWorld = (x: number, y: number): MapLandmark['world'] => [x, 0, -y];
const exit = (destZoneId: string, castleX: number) => ({ castleX, castleY: 0, destZoneId, destZoneName: destZoneId });

describe('SOTN-158: the door Next goes through is marked on the map he is on', () => {
    const entrance = { spec: { id: 'castle-entrance' }, exits: [exit('alchemy-laboratory', 10), exit('marble-gallery', 20)] };
    const pins = sotnDoorPins(entrance, toWorld);
    const next = { locationId: 'alchemy-laboratory', pinId: stepOf('slogra_gaibon')?.pinId ?? '' };

    it('marks the one door the step takes, while Next is that step, and no door for no step', () => {
        const drawn = pins.filter(p => goalPinVisible(p, next));
        expect(drawn.map(p => [p.id, p.world[0]])).toEqual([['door_slogra_gaibon_alchemy-laboratory', 10]]);
        expect(pins.filter(p => goalPinVisible(p, null))).toEqual([]);
    });

    it('says nothing of where a door leads, so an area not seen yet stays unnamed', () => {
        expect(pins.length).toBeGreaterThan(1);
        expect(new Set(pins.map(p => p.label))).toEqual(new Set(['Door to take']));
        /* `area` would make it a "?" until the area behind it is visited */
        expect(pins.filter(p => 'area' in p)).toEqual([]);
    });

    it('follows each step’s way: every door leads on from the last, and the last into the step’s own place', () => {
        for (const [id, way] of doors) {
            const step = stepOf(id);
            expect(step?.pinId, id).toBeDefined();
            expect(way.at(-1)?.[1], id).toBe(step?.locationId);
            way.slice(1).forEach(([from], i) => expect(from, id).toBe(way[i]?.[1]));
        }
    });

    it.runIf(SOTN_ROM_PATH)('on the player’s disc: every one of those doors is there, once, and its mark is for a step the guide has', () => {
        const disc = openSotnDisc(SOTN_ROM_PATH ?? '');
        const dra = disc.findFile('DRA.BIN');
        if (!dra) throw new Error('no DRA.BIN');
        const zones = parseAllSotnZones(disc, disc.readRange(dra.lba, dra.size));
        const marks = [...zones.values()].flatMap(z => sotnDoorPins(z, toWorld));
        expect(marks.map(p => p.id).sort()).toEqual(doors.flatMap(([id, way]) => way.map(([, to]) => `door_${id}_${to}`)).sort());
        const known = SOTN_ZONES.map(z => ({ locationId: z.id, pinIds: sotnGoals(walkthrough).filter(g => g.locationId === z.id).map(g => g.pinId) }));
        expect(goalPinProblems(marks, known)).toEqual([]);
    }, 60_000);
});
