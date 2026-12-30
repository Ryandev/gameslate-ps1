import fs from 'node:fs';
import { createEvaluationContext, evaluate, goalPinProblems, goalPinVisible, knownGoalPins, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { CONSTANTS } from './decomp-addresses.js';
import { stateWith } from './guide.fixtures.js';
import { shItemId } from './items.js';
import { readShMapEvents } from './map-tables.js';
import { LOADS_MAP, LOADS_ROOM, madeUpMap, type MadeEvent, type MadePoint } from './maps.fixtures.js';
import { WALKTHROUGH } from './notes/walkthrough.js';
import { shPack } from './pack.js';
import { SH_PROGRAM_BASE, shProgram } from './sheets/program.js';
import { li, lui, MADE_UP_STREETS, ori, programBytes, sra, word, type Write } from './sheets/sheets.fixtures.js';
import { shPinsFor } from './step-pins.js';
import { SH_STEP_SPOTS, shSpotsPlace, type ShSpot } from './step-spots.js';
import { SH_STEP_SHOWN } from './steps.js';
import type { ShMark } from './story.js';

/*
 * Where Next is on the Map, from made-up lists of events. The changed resort's arrow is made to stand 5 m left of the
 * resort's own streets and 20 m above them; the shop is put at one place.
 */
const { MapIdx_MAP6_S00: RESORT, MapIdx_MAP6_S01: BOAT, MapIdx_MAP4_S01: SHOP, MapIdx_MAP1_S05: BOILER, MapIdx_MAP1_S00: SCHOOL } = CONSTANTS;
const NUMBERS: readonly Write[] = [
    ...MADE_UP_STREETS,
    word(0x800683a0, sra(12)), word(0x800683b0, li(0)),
    word(0x8006865c, li(-50)), word(0x80068664, li(10)),
    /* the boat is one spot of the sheet */
    word(0x800683e0, li(99)), word(0x80068430, li(99)), word(0x8006845c, li(0)), word(0x80068454, li(0)), word(0x800683e8, li(0)),
    /* two rooms of the school, side by side in the world, at one place each on its own sheet */
    word(0x80067cd0, li(-3)), word(0x80067d78, lui(0x20)), word(0x80067d7c, ori(0)), word(0x80067e04, sra(3)),
    [0x800ae774 + 2 * (4 * 7 + 2), [15, 25]], [0x800ae774 + 2 * (5 * 7 + 2), [15, 25]],
];
const program = shProgram([{ address: SH_PROGRAM_BASE, bytes: programBytes(NUMBERS) }]);

type Map = readonly [map: number, points: readonly MadePoint[], events: readonly MadeEvent[]];
const pinsFor = (steps: Readonly<Record<string, readonly ShSpot[]>>, ...maps: readonly Map[]) =>
    shPinsFor(steps, program, new Map(maps.map(([map, points, events]) => [map, readShMapEvents(madeUpMap(points, events))])));

const POINTS: readonly MadePoint[] = [{ x: 10, z: 20 }, { x: -30, z: -5 }, { x: 11, z: 21 }, { x: 90, z: 20 }];
const mark = (name: ShMark, map: number = RESORT): ShSpot => ({ kind: 'mark', map, mark: name });
const TWO = { step_motel: [mark('magnet'), mark('safeKey')] };
const { EventFlag_M5S03_PickupMagnet: MAGNET, EventFlag_M5S02_PickupSafeKey: SAFE_KEY } = CONSTANTS;
const RESORT_SHEET = 4;

const drawn = (pins: readonly MapLandmark[], state: GameState): string[] =>
    pins.filter(pin => pin.hiddenWhen === undefined || evaluate(pin.hiddenWhen, state, createEvaluationContext(shPack.catalogue, state)) !== 'met').map(p => p.id);
const holding = (marks: readonly ShMark[], items: readonly string[] = [], sheet = true): GameState => {
    const state = stateWith(marks, 'resort-other', items);
    return { ...state, flags: { ...state.flags, sheet_3: sheet, sheet_4: sheet } };
};

describe('where Next is on the Map', () => {
    it('SH1-23: puts a step where the event that sets its mark is, by the numbers of the game’s own arrow', () => {
        const [pin, ...more] = pinsFor({ step_motel: [mark('magnet')] }, [RESORT, POINTS, [{ sets: SAFE_KEY, point: 0 }, { sets: MAGNET, point: 1 }]])(RESORT_SHEET);
        expect(more).toEqual([]);
        expect(pin?.world).toEqual([-30 - 5, 0, -5 + 20]);
    });

    it('SH1-23: puts it where an item is asked for, or where the door to its place is', () => {
        const items = pinsFor({ step_store: [{ kind: 'item', map: RESORT, items: ['SafeKey', 'Magnet'] }] }, [RESORT, POINTS, [{ item: 99, point: 0 }, { item: CONSTANTS.InvItemId_Magnet, point: 1 }]]);
        expect(items(RESORT_SHEET)[0]?.world).toEqual([-35, 0, 15]);
        const door = pinsFor({ step_boat: [{ kind: 'door', map: RESORT, to: BOAT }] }, [
            RESORT,
            POINTS,
            [
                { state: LOADS_MAP, toMap: BOILER, point: 3 },
                /* not a door, whatever its number says */
                { state: 10, toMap: BOAT, point: 3 },
                { state: LOADS_MAP, toMap: BOAT, point: 0 },
                /* a second way, open only later */
                { state: LOADS_MAP, toMap: BOAT, point: 1, needs: 410 },
            ],
        ]);
        expect(door(RESORT_SHEET)[0]?.world).toEqual([5, 0, 40]);
    });

    it('SH1-23: takes a way that opens later where it is the only one', () => {
        const door = pinsFor({ step_boat: [{ kind: 'door', map: RESORT, to: BOAT }] }, [RESORT, POINTS, [{ state: LOADS_MAP, toMap: BOAT, point: 1, needs: 410 }, /* a scene's, from anywhere */ { state: LOADS_MAP, toMap: BOAT, point: 0, trigger: 0 }]]);
        expect(door(RESORT_SHEET)[0]?.world).toEqual([-35, 0, 15]);
    });

    it('SH1-23: takes events side by side for one spot, and fails on two, on none and on one off the paper', () => {
        const step = { step_motel: [mark('magnet')] };
        const at = (...points: number[]): Map => [RESORT, [...POINTS, { x: 900, z: 0 }], points.map(point => ({ sets: MAGNET, point }))];
        expect(pinsFor(step, at(0, 2))(RESORT_SHEET)[0]?.world).toEqual([5, 0, 40]);
        expect(() => pinsFor(step, at(0, 1))).toThrow(/more than one spot/);
        expect(() => pinsFor(step, at())).toThrow(/no event of map/);
        expect(() => pinsFor(step, at(4))).toThrow(/no event of map/);
        expect(() => pinsFor(step, at(0, 4))).toThrow(/more than one spot/);
        /* one that waits for no place says nothing of where */
        expect(() => pinsFor(step, [RESORT, POINTS, [{ sets: MAGNET, point: 0, trigger: 0 }]])).toThrow(/no event of map/);
    });

    it('SH1-23: fails on one step’s events at one place of two sheets', () => {
        const rooms = [6, 7].map((sheet, i) => ({ x: 40 * i + 20, z: 20, sheet }));
        const doors = rooms.map((_, i) => ({ state: LOADS_ROOM, param: i }));
        const goldAt = (...points: number[]) => () => pinsFor({ step_gold: [mark('goldMedallion', SCHOOL)] }, [SCHOOL, rooms, [...doors, ...points.map(point => ({ sets: CONSTANTS.EventFlag_M1S01_PickupGoldMedallion, point }))]]);
        expect(goldAt(0)()(6)[0]?.world).toEqual(goldAt(1)()(7)[0]?.world);
        expect(goldAt(0, 1)).toThrow(/more than one spot/);
    });

    it('SH1-23: marks a sheet by either of its numbers, and no other sheet', () => {
        const pinsOn = pinsFor({ step_shop_hole: [mark('axe', SHOP)] }, [SHOP, POINTS, [{ sets: CONSTANTS.EventFlag_M4S01_PickupAxe, point: 0 }]]);
        expect(Array.from({ length: 24 }, (_, n) => n).filter(n => pinsOn(n).length > 0)).toEqual([2, 3]);
        expect(pinsOn(2).map(p => p.world)).toEqual(pinsOn(3).map(p => p.world));
        /* each is there with its own number held */
        expect(pinsOn(3)[0]?.hiddenWhen).not.toEqual(pinsOn(2)[0]?.hiddenWhen);
    });

    it('SH1-24: is there only while Next is its step, and only on a sheet he has', () => {
        const pins = pinsFor({ step_motel: [mark('magnet')] }, [RESORT, POINTS, [{ sets: MAGNET, point: 0 }]])(RESORT_SHEET);
        const [pin] = pins;
        expect(pin?.goal).toEqual({ locationId: 'resort-other', pinId: 'next_step_motel' });
        if (!pin) return;
        expect(goalPinVisible(pin, { locationId: 'resort-other', pinId: 'next_step_motel' })).toBe(true);
        expect(goalPinVisible(pin, { locationId: 'resort-other', pinId: 'next_step_store' })).toBe(false);
        expect(goalPinVisible(pin, null)).toBe(false);
        expect(drawn(pins, holding([]))).toEqual(['next_step_motel']);
        expect(drawn(pins, holding([], [], false))).toEqual([]);
    });

    it('SH1-24: marks one spot of a step at a time, the first that isn’t over', () => {
        const pins = pinsFor(TWO, [RESORT, POINTS, [{ sets: MAGNET, point: 0 }, { sets: SAFE_KEY, point: 1 }]])(RESORT_SHEET);
        expect(new Set(pins.map(p => p.goal?.pinId))).toEqual(new Set(['next_step_motel']));
        expect(drawn(pins, holding([]))).toEqual(['next_step_motel']);
        expect(drawn(pins, holding(['magnet']))).toEqual(['next_step_motel_2']);
        expect(drawn(pins, holding(['safeKey']))).toEqual(['next_step_motel']);
        expect(drawn(pins, holding(['magnet', 'safeKey']))).toEqual([]);
    });

    it('SH1-24: marks where an item is used while one of them is held, then the next spot', () => {
        const steps: Record<string, readonly ShSpot[]> = { step_boat: [{ kind: 'item', map: RESORT, items: ['SafeKey', 'Magnet'] }, { kind: 'door', map: RESORT, to: BOAT }] };
        const pins = pinsFor(steps, [RESORT, POINTS, [{ item: CONSTANTS.InvItemId_Magnet, point: 0 }, { state: LOADS_MAP, toMap: BOAT, point: 1 }]])(RESORT_SHEET);
        expect(drawn(pins, holding([], [shItemId('SafeKey')]))).toEqual(['next_step_boat']);
        expect(drawn(pins, holding([], [shItemId('Magnet')]))).toEqual(['next_step_boat']);
        expect(drawn(pins, holding([]))).toEqual(['next_step_boat_2']);
    });
});

describe('the steps that have a mark', () => {
    const steps = WALKTHROUGH.flatMap(c => c.steps);
    const guide = shPack.catalogue.walkthrough;

    it('SH1-24: a step names its mark and the place that is in, and every mark is one a step names', () => {
        if (!guide) throw new Error('a walkthrough');
        const marked = guide.chapters.flatMap(c => c.steps).filter(s => s.pinId !== undefined);
        expect(marked.map(s => s.id).sort()).toEqual(Object.keys(SH_STEP_SPOTS).sort());
        for (const { id, locationId } of marked) expect(locationId, id).toBe(shSpotsPlace(SH_STEP_SPOTS[id] ?? []));
        for (const [id, spots] of Object.entries(SH_STEP_SPOTS)) {
            expect(new Set(spots.map(spot => shSpotsPlace([spot]))).size, id).toBe(1);
            /* a door is never over, so what follows one would never be marked */
            expect(spots.slice(0, -1).filter(s => s.kind === 'door'), id).toEqual([]);
        }
        const goals = Object.entries(SH_STEP_SPOTS).map(([id, spots]) => ({ id, goal: { locationId: shSpotsPlace(spots) ?? '', pinId: `next_${id}` } }));
        expect(goalPinProblems(goals, knownGoalPins(guide))).toEqual([]);
    });

    it('SH1-23: every other step has a reason why it has no mark, and the README names it', () => {
        /* read from the disc's lists of events, 2026-12-29 */
        const unmarked: Readonly<Record<string, readonly string[]>> = {
            'its event waits for no place': ['step_follow', 'step_valves', 'step_boiler_fight', 'step_lift', 'step_waterworks', 'step_surface', 'step_manhole', 'step_lake_sewers', 'step_carousel'],
            'no event sets its mark': ['step_back_door', 'step_library', 'step_town_center_fight'],
            'the doors settle no sheet for its room': ['step_sewer_key', 'step_sewer_exit'],
            'its room is on no sheet': ['step_tape', 'step_last_room'],
            'its sheet is what he picks up there': ['step_school_map', 'step_resort_map'],
            'its mark is set at the motel, not at the bar': ['step_bar'],
            'the last chapter has no paper map': (WALKTHROUGH.at(-1)?.steps ?? []).map(s => s.id),
        };
        expect([...Object.keys(SH_STEP_SPOTS), ...Object.values(unmarked).flat()].sort()).toEqual(steps.map(s => s.id).sort());
        const readme = fs.readFileSync(new URL('README.md', import.meta.url), 'utf8').replace(/\s+/g, ' ');
        const last = new Set(WALKTHROUGH.at(-1)?.steps);
        for (const step of steps) if (!last.has(step)) expect(readme.includes(`"${step.title}"`), step.title).toBe(!(step.id in SH_STEP_SPOTS));
        expect(readme).toContain(`${Object.keys(SH_STEP_SPOTS).length} of the walkthrough's ${steps.length} steps`);
    });

    it('SH1-24: a step’s own marks are what shows it over', () => {
        for (const [id, spots] of Object.entries(SH_STEP_SPOTS))
            for (const spot of spots) if (spot.kind === 'mark') expect(SH_STEP_SHOWN[id]?.marks, id).toContain(spot.mark);
    });

    it('SH1-25: a mark says the step’s title and nothing more', () => {
        const [pin] = pinsFor({ step_motel: [mark('magnet')] }, [RESORT, POINTS, [{ sets: MAGNET, point: 0 }]])(RESORT_SHEET);
        expect(pin?.label).toBe(steps.find(s => s.id === 'step_motel')?.title);
        expect(Object.keys(pin ?? {}).sort()).toEqual(['goal', 'hiddenWhen', 'id', 'kind', 'label', 'revealWhen', 'world']);
        expect(() => pinsFor({ step_none: [mark('magnet')] }, [RESORT, POINTS, [{ sets: MAGNET, point: 0 }]])(RESORT_SHEET)).toThrow(/no step step_none/);
    });
});
