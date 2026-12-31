import { Bytes, createEvaluationContext, evaluate, playerWorldPosition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { re2Pack } from '../resident-evil-2/pack.js';
import { RE2_FLOOR_AT, RE2_FURNITURE, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { re3FloorOf } from './pages.js';
import { RE3_PLACES } from './place-names.js';
import { re3BeenFlag, re3HereFlag, re3Location, re3RoomNumber, re3ShownFlag } from './places.js';
import { re3PlaceOf, readRe3Places } from './program.js';
import { re3PlanOf, type Re3Spot } from './room-plan.js';
import { isInRe3Shape, re3ShapesIn, re3TopAt, type Re3Shape } from './room-shapes.js';
import type { Re3Disc } from './rooms-disc.js';
import { re3RoomsOnSheet } from './rooms-on-map.js';
import type { Re3Door } from './scripts.js';
import type { Re3Laid } from './sheets.js';

/* the file's own numbers for the figures, and its two marks */
const KIND = { round: 0, box: 1, long: 2, deep: 3, diamond: 4, half: 6, ramp: 9, stairs: 10 } as const;
const STOPS = 0x40, TURNED = 0x10;
interface Row {
    readonly box: readonly [x: number, z: number, width: number, depth: number];
    readonly kind?: number;
    readonly turned?: number;
    readonly top?: number;
    readonly storey?: number;
}
function shapes(...rows: readonly Row[]): Re3Shape[] {
    const bytes = new Uint8Array(16 + 16 * rows.length);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, rows.length, true);
    rows.forEach(({ box: [x, z, width, depth], kind = KIND.box | STOPS, turned = 0, top = -28_800, storey = 0 }, i) => {
        const at = 16 + 16 * i;
        [x, z, x + width, z + depth].forEach((v, j) => view.setInt16(at + 2 * j, v, true));
        view.setUint8(at + 8, kind);
        view.setUint8(at + 11, turned);
        view.setInt8(at + 12, storey);
        view.setInt16(at + 14, top, true);
    });
    return re3ShapesIn(new Bytes(bytes));
}
const only = (row: Row): Re3Shape => {
    const [shape] = shapes(row);
    if (!shape) throw new Error('no shape');
    return shape;
};

/** A room of 9,000 units by 9,000 from (0, 0), with walls round it. */
const WALLS: readonly Row[] = [{ box: [-900, -900, 10_800, 900] }, { box: [-900, 9000, 10_800, 900] }, { box: [-900, 0, 900, 9000] }, { box: [9000, 0, 900, 9000] }];
const laid: Re3Laid = { toSheet: (x, z) => [100 + x / 450, 100 - z / 450], toRoom: (x, y) => [(x - 100) * 450, (100 - y) * 450] };
const IN: Re3Spot = { x: 1000, y: 0, z: 1000 };
const planOf = (rows: readonly Row[], starts: readonly Re3Spot[] = [IN], ways: readonly { x: number; z: number }[] = []): Re2Plan => {
    const plan = re3PlanOf({ shapes: shapes(...WALLS, ...rows), starts, uses: [], ways, laid, isHere: () => true });
    if (!plan) throw new Error('no floor');
    return plan;
};
const squareAt = (plan: Re2Plan, x: number, z: number): number => {
    const [sheetX, sheetY] = laid.toSheet(x, z);
    return plan.squares[Math.floor((sheetY - plan.y) * 4) * plan.across + Math.floor((sheetX - plan.x) * 4)] ?? 0;
};

describe('the shapes of a room', () => {
    it.each([
        ['round', KIND.round, [500, 500], [50, 50]],
        ['box', KIND.box, [50, 50], [1050, 500]],
        ['diamond', KIND.diamond, [500, 100], [200, 200]],
    ] as const)('RE3-02: a %s has what is in it and not what is beside', (_, kind, [x, z], [offX, offZ]) => {
        const shape = only({ box: [0, 0, 1000, 1000], kind: kind | STOPS });
        expect([isInRe3Shape(shape, x, z), isInRe3Shape(shape, offX, offZ)]).toEqual([true, false]);
    });

    it('RE3-02: a long round one is round only at its ends', () => {
        const [along, over] = shapes({ box: [0, 0, 3000, 1000], kind: KIND.long | STOPS }, { box: [0, 0, 1000, 3000], kind: KIND.deep | STOPS });
        if (!along || !over) throw new Error('no shapes');
        expect([[1000, 20], [20, 20]].map(([x = 0, z = 0]) => [isInRe3Shape(along, x, z), isInRe3Shape(over, z, x)])).toEqual([[true, true], [false, false]]);
    });

    it.each([[0, [900, 900], [100, 100]], [1, [100, 900], [900, 100]], [2, [900, 100], [100, 900]], [3, [100, 100], [900, 900]]] as const)('RE3-02: half a box of corner %i fills that corner', (corner, [x, z], [offX, offZ]) => {
        const shape = only({ box: [0, 0, 1000, 1000], kind: KIND.half | STOPS | (corner << 4) });
        expect([isInRe3Shape(shape, x, z), isInRe3Shape(shape, offX, offZ)]).toEqual([true, false]);
    });

    it.each([[0, 1000, 500], [1, 0, 500], [2, 500, 1000], [3, 500, 0]] as const)('RE3-02: stairs of way %i are highest at their far end', (way, x, z) => {
        const stairs = only({ box: [0, 0, 1000, 1000], kind: KIND.stairs | (way << 4), top: -1800 });
        expect([re3TopAt(stairs, x, z), re3TopAt(stairs, 1000 - x, 1000 - z), re3TopAt(stairs, 500, 500)]).toEqual([-1800, 0, -900].map(h => expect.closeTo(h, 5) as number));
    });

    it('RE3-02: one turned an eighth lies askew from its near left corner', () => {
        const shape = only({ box: [0, 0, 2000, 400], turned: TURNED });
        expect([isInRe3Shape(shape, 1200, -1000), isInRe3Shape(shape, 1000, 200)]).toEqual([true, false]);
    });

    it('RE3-02: one that stops nobody and is no slope is ground to stand on', () => {
        const step = shapes(...[KIND.box, 11, 7].map((kind): Row => ({ box: [0, 0, 900, 900], kind, top: -300 })));
        expect(step.map(s => [s.figure, s.stops])).toEqual([['box', false]]);
    });
});

describe('the plan of a room', () => {
    it('RE3-03: the floor goes up to the walls, and a table that stands in it is furniture, a pillar isn’t', () => {
        const plan = planOf([{ box: [4000, 4000, 900, 900], top: -900 }, { box: [6500, 6500, 900, 900] }]);
        expect([squareAt(plan, 200, 200), squareAt(plan, 8800, 8800)]).toEqual([RE2_FLOOR_AT, RE2_FLOOR_AT]);
        expect(squareAt(plan, 4450, 4450)).toBe(RE2_FURNITURE);
        expect(squareAt(plan, 6950, 6950)).toBeLessThan(RE2_FURNITURE);
        expect(squareAt(plan, -300, 4000)).toBeLessThan(RE2_FURNITURE);
    });

    it('RE3-03: what is over the player’s head is not in their way, and what they come in well inside of has gone', () => {
        const [bridge, rubble]: [Row, Row] = [{ box: [3000, 0, 900, 9000], storey: 3 }, { box: [300, 300, 1500, 1500] }];
        const plan = planOf([bridge, rubble]);
        expect([squareAt(plan, 3400, 4000), squareAt(plan, 8000, 4000), squareAt(plan, 1000, 1000)]).toEqual([RE2_FLOOR_AT, RE2_FLOOR_AT, RE2_FLOOR_AT]);
    });

    it('RE3-03: up the stairs the floor is a storey higher, and the stairs have their steps', () => {
        const stairs: Row = { box: [3000, 0, 1800, 9000], kind: KIND.stairs, top: -1800 };
        const upstairs: Row = { box: [4800, 0, 4200, 9000], top: -1800 };
        const plan = planOf([stairs, upstairs]);
        expect([squareAt(plan, 1000, 4000), squareAt(plan, 7000, 4000)]).toEqual([RE2_FLOOR_AT, RE2_FLOOR_AT + 1]);
        expect(plan.steps).toHaveLength(1);
    });

    it('RE3-03: a landing with nothing round it ends there', () => {
        /* no wall on the right: over the landing's edge there is nothing, on and on */
        const far: readonly Row[] = [{ box: [-900, -900, 30_000, 900] }, { box: [-900, 9000, 30_000, 900] }, { box: [-900, 0, 900, 9000] }];
        const landing: Row = { box: [0, 0, 5000, 9000], top: -5400 };
        const plan = re3PlanOf({ shapes: shapes(...far, landing), starts: [{ x: 1000, y: -5400, z: 1000 }, { x: 8000, y: 0, z: 1000 }], uses: [], ways: [], laid, isHere: x => x < 7000 });
        if (!plan) throw new Error('no floor');
        expect([squareAt(plan, 4000, 4000) >= RE2_FLOOR_AT, squareAt(plan, 6000, 4000) >= RE2_FLOOR_AT]).toEqual([true, false]);
    });

    it('RE3-03: stairs down to where there is no floor are walked to their end, and no further', () => {
        /* out past the foot of the stairs nothing stops the player, all the way out of the room */
        const [above, stairs]: [Row, Row] = [{ box: [0, 0, 3000, 2000], top: -1800 }, { box: [3000, 0, 1800, 2000], kind: KIND.stairs | (1 << 4), top: -1800 }];
        const sides: readonly Row[] = [{ box: [-900, -900, 5700, 900] }, { box: [-900, 2000, 5700, 900] }, { box: [-900, 0, 900, 2000] }, { box: [9000, 5000, 900, 900] }];
        const plan = re3PlanOf({ shapes: shapes(...sides, above, stairs), starts: [{ x: 1000, y: -1800, z: 1000 }, { x: 1200, y: 0, z: 20_000 }], uses: [], ways: [], laid, isHere: () => true });
        if (!plan) throw new Error('no floor');
        expect([squareAt(plan, 1000, 1000) >= RE2_FLOOR_AT, squareAt(plan, 4500, 1000) >= RE2_FLOOR_AT, squareAt(plan, 6500, 1000) >= RE2_FLOOR_AT]).toEqual([true, true, false]);
    });

    it('RE3-03: what lies behind a gate has its floor where something is used there', () => {
        const [gate, far]: [Row, Re3Spot] = [{ box: [4000, 0, 900, 9000] }, { x: 7000, y: 0, z: 4000 }];
        const room = { shapes: shapes(...WALLS, gate), starts: [IN], uses: [], ways: [], laid, isHere: () => true };
        expect([room, { ...room, uses: [far] }].map(r => {
            const plan = re3PlanOf(r);
            return plan && squareAt(plan, 7000, 4000) >= RE2_FLOOR_AT;
        })).toEqual([false, true]);
    });

    it('RE3-04: a way to another room has its doorway in the nearest wall, and none is drawn without one', () => {
        const [one, none] = [planOf([], [IN], [{ x: 4500, z: 200 }]), planOf([])];
        expect([one.doorways.length, none.doorways.length]).toEqual([1, 0]);
        const [doorway] = one.doorways;
        expect(Math.abs(one.x + ((doorway?.x ?? 0) + (doorway?.width ?? 0) / 2) / 4 - 110)).toBeLessThan(0.5);
    });

    it('RE3-03: a room nothing leads into has no plan, and so is a half that is elsewhere', () => {
        const room = { shapes: shapes(...WALLS), starts: [IN], uses: [], ways: [], laid, isHere: (x: number) => x < 4500 };
        expect(re3PlanOf({ ...room, starts: [] })).toBeNull();
        const half = re3PlanOf(room);
        if (!half) throw new Error('no floor');
        expect([squareAt(half, 4000, 4000) >= RE2_FLOOR_AT, squareAt(half, 5000, 4000) >= RE2_FLOOR_AT]).toEqual([true, false]);
    });
});

describe('where a room is', () => {
    /* a made-up program: two rooms that stand for others, and the steps that have the two halves */
    const program = (address: number, length: number): Bytes => {
        const bytes = new Uint8Array(length);
        const rows = [[0, 7, 5, 1], [0, 8, 5, 2], [0xff, 0, 0, 0]];
        if (address >= 0x800a0430) bytes.set(rows[(address - 0x800a0430) / 4] ?? []);
        else bytes.set([0x10, 0x01, 0x02, address < 0x80073000 ? 0x24 : 0x28]);
        return new Bytes(bytes);
    };

    it('RE3-05: a room is in its own place, in another’s that the program names, or by halves', () => {
        const places = readRe3Places(program);
        const at = (stage: number, room: number, x = 0) => re3PlaceOf(places, { stage, room }, x);
        expect(at(0, 3)).toEqual({ sheet: 0, place: 3, moved: 0 });
        expect([at(0, 7), at(5, 7)]).toEqual([{ sheet: 5, place: 1, moved: 0 }, { sheet: 5, place: 1, moved: 0 }]);
        expect([at(1, 0xf, 0x10f).place, at(1, 0xf, 0x110)]).toEqual([0xf, { sheet: 1, place: 0x10, moved: 0x110 }]);
    });

    it('RE3-05: a program with another step where the halves are is refused', () => {
        expect(() => readRe3Places((address, length) => (address < 0x800a0000 ? new Bytes(new Uint8Array(length)) : program(address, length)))).toThrow('another step');
    });

    it('RE3-06: a sheet with floors has them apart, and a room that lies over others is by itself', () => {
        expect([re3FloorOf(0, 5), re3FloorOf(2, 0xa), re3FloorOf(2, 0xc), re3FloorOf(6, 9), re3FloorOf(6, 4), re3FloorOf(6, 5)]).toEqual([0, 1, 2, 0, 1, 2]);
        expect(new Set([re3FloorOf(1, 0), re3FloorOf(1, 0xf), re3FloorOf(1, 0x12)]).size).toBe(3);
    });
});

it('RE3-06: a room that is shown by itself is a place of its own, named in plain words', () => {
    const alone = Object.values(RE3_PLACES).filter(p => p.pages.some(page => page.floor >= 8));
    expect(alone.map(p => p.pages.length)).toEqual([1, 1, 1, 1]);
    expect(alone.filter(p => !/^[A-Z][a-z]+, [a-z]+( [a-z]+)*$/.test(p.name))).toEqual([]);
});

describe('the rooms of a sheet', () => {
    const door = (to: number, spot: Pick<Re3Door, 'x' | 'z'>, arrives: Re3Spot, reach = 900): Re3Door => ({ ...spot, reach, level: 0, to: { stage: 0, room: to }, arrives, lock: null, when: [], isRun: true });
    const room = (id: number, rows: readonly Row[], doors: readonly Re3Door[]) => ({ stage: 0, room: id, shapes: shapes(...WALLS, ...rows), doors, uses: [], things: [], gives: [], takesAway: [], sets: [], creatures: [] });
    /* two rooms side by side: the second is 9,900 units to the right */
    const sheets = [[{ x: 100, y: 100, worldX: 0, worldZ: 0 }, { x: 122, y: 100, worldX: 0, worldZ: 0 }]];
    const places = { standIns: new Map(), halves: [] };
    const high = { x: 1000, y: -1800, z: 1000 };
    const planIn = (rooms: Re3Disc['rooms'], place: number): Re2Plan | undefined => re3RoomsOnSheet({ places, sheets, rooms }, 0).find(r => r.place.place === place)?.plan;
    const floorOf = (plan: Re2Plan | undefined): number => plan?.squares.filter(s => s >= RE2_FLOOR_AT).length ?? 0;

    it('RE3-03: a scene that says only (0, 0) says nothing of where the floor is', () => {
        /* (0, 0) is past this room's walls, with nothing there to stop the player */
        const AWAY = 12_000;
        const moved = [...WALLS, { box: [500, 500, 1500, 1500], top: -1800 } as const, { box: [-15_000, 0, 900, 900] } as const].map(({ box: [x, z, width, depth], ...row }: Row): Row => ({ ...row, box: [x + AWAY, z, width, depth] }));
        const second = { ...room(1, [], []), shapes: shapes(...moved) };
        const first = room(0, [], [door(1, { x: 8800, z: 1000 }, { ...high, x: high.x + AWAY })]);
        const scene = room(0, [], [...first.doors, door(1, { x: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0)]);
        const alone = floorOf(planIn([first, second], 1));
        expect(alone).toBeGreaterThan(5000);
        expect(floorOf(planIn([scene, second], 1))).toBe(alone);
    });

    it('RE3-04: a door has a doorway on both its sides, and one a scene uses from far off has none', () => {
        const [near, far] = [{ x: 8800, z: 4500 }, { x: 1000, z: 4500 }].map(spot => [room(0, [], [door(1, spot, { x: 200, y: 0, z: 4500 })]), room(1, [], [door(0, { x: 200, z: 8000 }, { x: 8000, y: 0, z: 8000 }, 50)])]);
        const doorways = (rooms: Re3Disc['rooms']): (number | undefined)[] => [0, 1].map(place => planIn(rooms, place)?.doorways.length);
        expect([doorways(near ?? []), doorways(far ?? [])]).toEqual([[1, 1], [0, 0]]);
    });
});

it('RE3-07: a room is one drawing at a time: known of, been in, or with the player in it, and none before', () => {
    const plan = planOf([]);
    const { map } = re3Location('uptown', [{ sheet: 0, floor: 0, name: 'Streets', plans: [{ piece: 4, plan }] }], { x: 0, y: 0, width: 9, height: 9 }, { pins: () => [], shifts: () => ({}) });
    const [shown, been, here] = [re3ShownFlag(0, 4), re3BeenFlag(0, 4), re3HereFlag(0, 4)];
    const drawn = (...flags: readonly string[]): string[] => {
        const state = { flags: Object.fromEntries([shown, been, here].map(f => [f, flags.includes(f)])) } as unknown as GameState;
        const context = createEvaluationContext(re2Pack.catalogue, state);
        return Object.entries(map?.layers[0]?.drawnWhen ?? {}).filter(([, when]) => evaluate(when, state, context) === 'met').map(([cell]) => cell);
    };
    expect([drawn(), drawn(shown), drawn(shown, been), drawn(shown, been, here)]).toEqual([[], ['room-4-outline'], ['room-4-been'], ['room-4-here']]);
});

it('RE3-35: the player is moved to where their room lies on the floor, and drawn nowhere in a room that is not on it', () => {
    const plans = [4, 5].map(piece => ({ piece, plan: planOf([]) }));
    const { map } = re3Location('uptown', [{ sheet: 1, floor: 0, name: 'Streets', plans }], { x: 0, y: 0, width: 9, height: 9 }, { pins: () => [], shifts: () => ({ [re3RoomNumber(1, 4)]: [30, -7] }) });
    const layer = map?.layers[0];
    const spotIn = (place: number) => layer && playerWorldPosition(layer, { x: 2, y: 0, z: 3, headingDeg: 90, roomId: re3RoomNumber(1, place) });
    expect(spotIn(4)).toEqual({ x: 32, y: 0, z: -4, headingDeg: 90 });
    expect(spotIn(5)).toBeUndefined();
});
