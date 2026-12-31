import { cellViewFor, createEvaluationContext, evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { RE2_FLOOR_AT, RE2_SQUARES, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { re3MarksIn } from './assets.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import { re3WithGoals } from './goals.js';
import { re3Pack } from './pack.js';
import { re3PageNumberOf } from './pages.js';
import { re3PinsOf } from './pins.js';
import { re3BeenFlag, re3CutOf, re3HereFlag, re3Location, re3ShownFlag, type Re3Page } from './places.js';
import type { Re3Disc, Re3DiscRoom } from './rooms-disc.js';
import type { Re3Door, Re3Thing } from './scripts.js';
import { STEPS } from './steps.fixtures.js';
import { re3StepPin } from './steps.js';

/* A made-up street of square rooms in a row, and two steps of the game in it: one to take a thing, one to unlock a door. */
const SIDE = 20;
const TAKE = 'step_lighter', UNLOCK = 'step_back_door';
const takeStep = STEPS.find(s => s.id === TAKE), unlockStep = STEPS.find(s => s.id === UNLOCK);
if (takeStep?.room !== '107' || unlockStep?.room !== '101' || unlockStep.door === undefined) throw new Error('the steps have moved');
const [START, GOAL] = [1, 7];
const PLACES = [START, 2, 3, 4, 5, 6, GOAL];
const squares = SIDE * RE2_SQUARES;
const planAt = (place: number): Re2Plan => ({ across: squares, down: squares, x: (SIDE + 4) * place, y: 0, squares: new Uint8Array(squares * squares).fill(RE2_FLOOR_AT), steps: [], doorways: [] });
const page: Re3Page = { sheet: 0, floor: 0, name: 'Streets', plans: PLACES.map(piece => ({ piece, plan: planAt(piece) })) };

/** Each room's own nought is the corner of its square; a spot is given in dots from there. */
const row = (place: number) => ({ x: (SIDE + 4) * place, y: 0, worldX: 0, worldZ: 0 });
const at = (x: number, y: number) => ({ x: 450 * x, z: -450 * y, reach: 1000, level: 0 });
const BESIDE = GOAL - 1;
const door = (over: Partial<Re3Door> = {}): Re3Door => ({ ...at(18, 10), to: { stage: 0, room: GOAL }, arrives: { x: 450 * 2, y: 0, z: -4500 }, lock: null, when: [], isRun: true, ...over });
const lighter: Re3Thing = { ...at(5, 5), item: 66, mark: 12, when: [] };
const locked = door({ to: { stage: 0, room: 2 }, lock: { mark: unlockStep.door, key: 115 }, ...at(18, 10) });
const discWith = (...ways: Re3Door[]): Re3Disc => ({
    places: { standIns: new Map(), halves: [] },
    sheets: Array.from({ length: 7 }, () => Array.from({ length: 9 }, (_, place) => row(place))),
    rooms: PLACES.map((room): Re3DiscRoom => ({ stage: 0, room, shapes: [], uses: [], gives: [], takesAway: [], sets: [], creatures: [], things: room === GOAL ? [lighter] : [], doors: room === BESIDE ? ways : room === START ? [locked] : [] })),
});

/** The player in one room, others been in. */
const stateIn = (here: number, ...been: readonly number[]): GameState => {
    const seen = [here, ...been];
    const flags = Object.fromEntries(PLACES.flatMap(p => [[re3ShownFlag(0, p), seen.includes(p)], [re3BeenFlag(0, p), seen.includes(p)], [re3HereFlag(0, p), p === here]]));
    return { phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'uptown', position: null, objectives: {}, flags, counters: {} };
};
function marksOf(id: `step_${string}`, disc: Re3Disc, state: GameState) {
    const marks = re3MarksIn([page], disc, re3PinsOf(disc));
    const layer = re3Location('uptown', [page], re3CutOf([page]), { pins: p => marks.filter(m => m.page.floor === re3PageNumberOf(p)).map(m => m.mark), shifts: () => ({}) }).map?.layers[0];
    if (!layer) throw new Error('no page');
    const [view, context] = [cellViewFor(layer, state, 'found'), createEvaluationContext(re3Pack.catalogue, state)];
    return layer.landmarks.filter(p => p.goal?.pinId === re3StepPin({ id }) && (p.hiddenWhen === undefined || evaluate(p.hiddenWhen, state, context) !== 'met'))
        .map(p => ({ id: p.id, place: Math.floor(p.world[0] / (SIDE + 4)), world: p.world, isDrawn: view(p.cell) === 'shown' }));
}
const up = (id: `step_${string}`, disc: Re3Disc, state: GameState) => marksOf(id, disc, state).filter(m => m.isDrawn);

describe("Resident Evil 3: Next's mark", () => {
    it('RE3-27: is on the thing’s own pin, once its room has been in', () => {
        const marks = up(TAKE, discWith(door()), stateIn(GOAL));
        expect(marks).toHaveLength(1);
        expect(marks[0]).toMatchObject({ id: 'thing_107_12', place: GOAL });
        /* the thing lies there whatever is next, and its pin with it */
        expect(re3MarksIn([page], discWith(door()), re3PinsOf(discWith(door()))).find(m => m.mark.id === 'thing_107_12')?.mark.goal?.always).toBe(true);
    });

    it('RE3-19: a later thing that a step has the player take is ticked by its own mark or by what came of it', () => {
        const pin = (label: string) => re3WithGoals([{ page: { floor: 0, piece: 1 }, stories: ['all'], rooms: ['305'], of: { set: RE3_FLAG_SETS.latePickups, marks: [20] }, mark: { id: 'thing_305_20', label, world: [0, 0, 0], collectedBy: { flag: 'its own' } } }])[0]?.mark.collectedBy;
        const isTaken = (label: string, flags: GameState['flags'], isDrawn = true): boolean => {
            const [state, taken] = [{ ...stateIn(START), flags: { ...flags, [re3ShownFlag(0, 1)]: isDrawn } }, pin(label)];
            return taken !== undefined && evaluate(taken, state, createEvaluationContext(re3Pack.catalogue, state)) === 'met';
        };
        const above = re3BeenFlag(2, 12);
        expect([isTaken('Clock Tower Key (Bezel)', {}), isTaken('Clock Tower Key (Bezel)', { 'its own': true }), isTaken('Clock Tower Key (Bezel)', { [above]: true })]).toEqual([false, true, true]);
        expect(isTaken('Clock Tower Key (Bezel)', { [above]: true }, false)).toBe(false);
        expect(isTaken('Magnum Bullets', { [above]: true })).toBe(false);
    });

    it('RE3-27: is on the locked door itself, for a step that is a door', () => {
        const marks = up(UNLOCK, discWith(door()), stateIn(START));
        expect(marks).toHaveLength(1);
        expect(marks[0]?.id).toBe(`door_101_${unlockStep.door}`);
    });

    it('RE3-27: is on the door that leads there, from the room next to it, while its own isn’t drawn', () => {
        const marks = up(TAKE, discWith(door()), stateIn(BESIDE));
        expect(marks.map(m => m.world)).toEqual([[(SIDE + 4) * BESIDE + 18, 0, 10]]);
    });

    it('RE3-27: waits in the nearest room that is drawn, from anywhere else', () => {
        expect(up(TAKE, discWith(door()), stateIn(START)).map(m => m.place)).toEqual([START]);
        expect(up(TAKE, discWith(door()), stateIn(START, 3)).map(m => m.place)).toEqual([3]);
        expect(up(TAKE, discWith(door()), stateIn(START, 3, BESIDE)).map(m => m.place)).toEqual([BESIDE]);
    });

    it('RE3-27: takes no door that is shut from this side, or that only a scene uses', () => {
        for (const other of [door({ lock: { mark: 9, key: 255 } }), door({ reach: 10 }), door({ isRun: false })]) {
            const marks = up(TAKE, discWith(other), stateIn(BESIDE));
            expect(marks.map(m => m.place)).toEqual([BESIDE]);
            expect(marks[0]?.world).not.toEqual([(SIDE + 4) * BESIDE + 18, 0, 10]);
        }
    });

    it('RE3-27: Missions finds the step’s own mark while another stands in for it, and it says the place in our words', () => {
        expect(marksOf(TAKE, discWith(door()), stateIn(START)).map(m => m.id)).toContain(re3StepPin({ id: TAKE }));
        const own = re3MarksIn([page], discWith(door()), []).find(m => m.mark.id === re3StepPin({ id: TAKE }));
        expect(own?.mark.label).toBe(takeStep.place);
    });
});
