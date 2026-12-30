import { Bytes, isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { HERE, seedRe2Console } from './console.fixtures.js';
import { outlinesOf } from './grid-paths.js';
import { RE2_HALVES, re2RoomsDrawn } from './map-rules.js';
import { re2CellsOf } from './places.js';
import { re2BoundsOf, re2PlacedOn, re2RealDots, re2RealDrawing } from './room-drawings.js';
import { re2Joined } from './room-joins.js';
import { re2PlanOf, RE2_FLOOR_AT, RE2_FURNITURE, RE2_NOTHING, RE2_WALL, type Re2Plan, type Re2RealRoom } from './room-plan.js';
import { isInShape, re2ShapesIn, type Re2Shape } from './room-shapes.js';
import type { Re2Exit } from './scripts.js';
import { readRe2Floors, re2SpotOn, RE2_UNITS_A_PIXEL, type Re2Floors } from './sheets.js';

/* a made-up room of 40 by 40 on its page, the game's own scale: from -28000 on, a pixel for 450 */
const SIDE = 40;
const seeded = readRe2Floors(seedRe2Console().memory);
if (!seeded) throw new Error('no floors');
const floors: Re2Floors = seeded.map(f => ({ ...f, pieces: f.pieces.map(p => ({ ...p, x: 20, y: 20, width: SIDE, height: SIDE, arrowX: 14, arrowY: 54 })) }));
const at = (pixels: number): number => -28000 + pixels * RE2_UNITS_A_PIXEL;
const TALL = [0, 1, 2, 3];
const shape = (left: number, front: number, width: number, depth: number, more: Partial<Re2Shape> = {}): Re2Shape =>
    ({ x: at(left), z: at(front), width: width * RE2_UNITS_A_PIXEL, depth: depth * RE2_UNITS_A_PIXEL, figure: 'box', stops: true, way: null, storeys: TALL, ...more });
const walls = [shape(-10, -10, 60, 12), shape(-10, 38, 60, 12), shape(-10, -10, 12, 60), shape(38, -10, 12, 60)];
const door = (left: number, front: number, level = 0): Re2Exit => ({ kind: 'exit', x: at(left), z: at(front), level, reach: 1000, when: [], to: { stage: 1, room: 9 }, key: null, arrives: { x: 0, z: 0, level: 0 } });
const from = (left: number, front: number) => ({ x: at(left), z: at(front), level: 0, from: { stage: 1, room: 9 } });
const roomWith = (shapes: readonly Re2Shape[], found: readonly Re2Exit[] = [door(4, 10)], more: Partial<Re2RealRoom> = {}): Re2RealRoom => ({ id: { stage: 0, room: 0 }, page: HERE, shapes, found, arrivals: [], leadsUpOrDown: () => false, ...more });
function planned(room: Re2RealRoom) {
    const plan = re2PlanOf(room, floors);
    if (!plan) throw new Error('no plan');
    /** What is at a spot of the room. */
    const squareOf = (left: number, front: number): number | undefined => {
        const spot = re2SpotOn(floors, room.page, { x: at(left), z: at(front) });
        return spot ? plan.squares[Math.floor((spot.y - plan.y) * 4) * plan.across + Math.floor((spot.x - plan.x) * 4)] : undefined;
    };
    return { plan, squareOf };
}

describe('Resident Evil 2: a room from its own file', () => {
    it('RE2-48: tells floor, furniture, wall and what is outside', () => {
        const { squareOf } = planned(roomWith([...walls, shape(15, 15, 6, 6, { storeys: [0] })]));
        expect([squareOf(8, 8), squareOf(18, 18), squareOf(1.5, 20), squareOf(-3, 20)]).toEqual([RE2_FLOOR_AT, RE2_FURNITURE, RE2_WALL, RE2_NOTHING]);
    });

    it('RE2-48: a tall block inside is wall all through', () => {
        expect(planned(roomWith([...walls, shape(10, 10, 16, 16)])).squareOf(18, 18)).toBe(RE2_WALL);
    });

    it('RE2-48: a room nothing holds in on one side ends where its piece of the page does', () => {
        const { squareOf } = planned(roomWith(walls.slice(1)));
        expect([squareOf(20, 1), squareOf(20, -5), squareOf(20, 20)]).toEqual([RE2_FLOOR_AT, RE2_NOTHING, RE2_FLOOR_AT]);
    });

    it('RE2-48: draws no floor for a room that is solid all over', () => {
        expect(re2PlanOf(roomWith([shape(-10, -10, 60, 60)]), floors)).toBeNull();
    });

    it('RE2-48: there is no floor where the player doesn’t fit, and none past there', () => {
        const wallWith = (gap: number) => [shape(2, 20, 18, 4), shape(20 + gap, 20, 18 - gap, 4)];
        const behind = (gap: number) => planned(roomWith([...walls, ...wallWith(gap)], [door(20, 8)])).squareOf(20.5, 32);
        expect([behind(1), behind(4)]).toEqual([RE2_NOTHING, RE2_FLOOR_AT]);
    });

    it('RE2-48: looks for floor where a door lets the player in, too', () => {
        const parted = roomWith([...walls, shape(2, 18, 36, 4)], [door(10, 8)]);
        expect(planned(parted).squareOf(20, 30)).not.toBe(RE2_FLOOR_AT);
        expect(planned({ ...parted, arrivals: [from(10, 32)] }).squareOf(20, 30)).toBe(RE2_FLOOR_AT);
    });

    it('RE2-48: what a door lets the player in well inside of isn’t there any more, and a wall they stand against is', () => {
        const rubble = roomWith([...walls, shape(2, 18, 36, 14)], [door(10, 8)]);
        expect(planned({ ...rubble, arrivals: [from(20, 25)] }).squareOf(20, 25)).toBe(RE2_FLOOR_AT);
        expect(planned({ ...rubble, arrivals: [from(20, 19), from(20, 35)] }).squareOf(20, 25)).not.toBe(RE2_FLOOR_AT);
    });

    it('RE2-48: a door a script opens from no spot in the room is where the player comes in by it', () => {
        const { plan } = planned({ ...roomWith(walls, [door(500, 500)]), arrivals: [from(20, 5), { ...from(5, 20), from: { stage: 3, room: 3 } }] });
        const spot = re2SpotOn(floors, HERE, { x: at(20), z: at(2) });
        expect(plan.doorways.map(d => [Math.round(plan.x + (d.x + d.width / 2) / 4), Math.round(plan.y + (d.y + d.height / 2) / 4 - 1)])).toEqual([[Math.round(spot?.x ?? NaN), Math.round(spot?.y ?? NaN)]]);
    });

    it('RE2-48: a door used from a speck of an area is one a script opens too, though the speck is in the room', () => {
        const speck = { ...door(20, 20), reach: 1 };
        const plain = planned({ ...roomWith(walls, [door(500, 500)]), arrivals: [from(20, 5)] }).plan.doorways;
        expect(plain).toHaveLength(1);
        expect(planned({ ...roomWith(walls, [speck]), arrivals: [from(20, 5)] }).plan.doorways).toEqual(plain);
    });

    it('RE2-48: a way from a room to itself has no doorway, whatever its reach', () => {
        const itself = { ...door(20, 4), to: { stage: 0, room: 0 } };
        const room = { ...roomWith(walls, [door(4, 20), itself, { ...itself, reach: 1 }]), arrivals: [{ ...from(20, 36), from: { stage: 0, room: 0 } }] };
        expect(planned(room).plan.doorways).toEqual(planned(roomWith(walls, [door(4, 20)])).plan.doorways);
    });

    it('RE2-48: one crawls in a tunnel, and nothing beside it is floor', () => {
        const { squareOf } = planned(roomWith([shape(4, 16, 32, 6, { stops: false, way: 'tunnel' })], [door(10, 19)]));
        expect([squareOf(20, 19), squareOf(20, 30)]).toEqual([RE2_FLOOR_AT, RE2_NOTHING]);
    });

    it('RE2-48: has a slanted figure slanted, by the corner it fills', () => {
        const corners = [[9, 9], [1, 9], [9, 1], [1, 1]] as const;
        const filled = (['far-right', 'far-left', 'near-right', 'near-left', 'diamond'] as const).map(figure => {
            const slant = shape(0, 0, 10, 10, { figure });
            return corners.map(([x, z]) => isInShape(slant, [at(x), at(z)]));
        });
        expect(filled).toEqual([[true, true, true, false], [true, true, false, true], [true, false, true, true], [false, true, true, true], [false, false, false, false]]);
    });

    it('RE2-48: tells the floor of one storey from the next, with the steps between', () => {
        const steps = shape(2, 18, 36, 4, { stops: false, way: 'stairs', storeys: [0, 1] });
        const { plan, squareOf } = planned(roomWith([...walls, steps], [door(10, 4), door(10, 34, 1)]));
        expect([squareOf(20, 10), squareOf(20, 30)]).toEqual([RE2_FLOOR_AT, RE2_FLOOR_AT + 1]);
        expect(plan.steps).toHaveLength(1);
    });

    it('RE2-48: puts a doorway in the wall by where it is used from', () => {
        const { plan } = planned(roomWith(walls));
        const [way] = plan.doorways;
        expect([plan.doorways.length, way && plan.squares[Math.floor(way.y + way.height / 2) * plan.across + Math.floor(way.x + way.width / 2)]]).toEqual([1, RE2_WALL]);
    });

    it('RE2-48: a doorway is where along the wall it is used from, on a front wall and on a side one', () => {
        const middleOf = (left: number, front: number): number[] => {
            const { plan } = planned(roomWith(walls, [door(left, front)]));
            const [way] = plan.doorways;
            const spot = re2SpotOn(floors, HERE, { x: at(left), z: at(front) });
            if (!way || !spot) throw new Error('no doorway');
            return [Math.round(plan.x + (way.x + way.width / 2) / 4 - spot.x), Math.round(plan.y + (way.y + way.height / 2) / 4 - spot.y)];
        };
        /* in the wall, two pixels thick, that begins two from the room's side */
        expect([middleOf(20, 4), middleOf(4, 20)]).toEqual([[0, 3], [-3, 0]]);
    });

    it('RE2-48: a way to another floor on a flight of stairs has them for floor, and no door', () => {
        const room = roomWith([...walls, shape(4, 26, 20, 8, { way: 'door-stairs' }), shape(4.3, 26, 20, 8)], [door(20, 8), door(6, 30)]);
        const { plan, squareOf } = planned({ ...room, leadsUpOrDown: () => true });
        expect([plan.steps.length, plan.doorways.length, squareOf(20, 30)]).toEqual([1, 1, RE2_FLOOR_AT]);
        /* the same shapes where the way leads to a room of this floor are no stairs */
        expect(planned(room).plan.steps).toHaveLength(0);
    });

    it('RE2-48: a long platform a way up is used from is no stairs', () => {
        const room = roomWith([...walls, shape(4, 26, 30, 8, { way: 'door-stairs' })], [door(20, 8), door(6, 30)]);
        expect(planned({ ...room, leadsUpOrDown: () => true }).plan.steps).toHaveLength(0);
    });

    it('RE2-48: tells whom a figure stops, and the stairs that are a door from other boxes', () => {
        const wayAndStop = (kind: number, whom: number): unknown[] => {
            const part = Buffer.alloc(32);
            part.writeUInt32LE(2, 4);
            part.writeUInt8(kind, 24);
            part.writeUInt8(whom, 25);
            return re2ShapesIn(new Bytes(part)).flatMap(s => [s.stops, s.way]);
        };
        expect(wayAndStop(0x80, 0xfb)).toEqual([false, null]);
        expect(wayAndStop(0x80, 0xdc)).toEqual([true, null]);
        expect(wayAndStop(0x00, 0xdc)).toEqual([true, 'door-stairs']);
        expect(wayAndStop(0x00, 0xfc)).toEqual([true, null]);
        expect(wayAndStop(0x8d, 0xff)).toEqual([false, 'tunnel']);
    });

    it('RE2-48: takes a round figure as round', () => {
        const [round, long] = [shape(0, 0, 10, 10, { figure: 'round' }), shape(0, 0, 20, 10, { figure: 'long-round' })];
        expect([isInShape(round, [at(0.5), at(0.5)]), isInShape(round, [at(5), at(5)]), isInShape(long, [at(0.5), at(0.5)]), isInShape(long, [at(5), at(0.5)])]).toEqual([false, true, false, true]);
    });

    it('RE2-48: reads the shapes of a room by its list, and refuses a list longer than its part', () => {
        const part = Buffer.alloc(48);
        part.writeUInt32LE(3, 4);
        part.writeInt16LE(-500, 16);
        part.writeUInt16LE(40000, 20);
        part.writeUInt8(0x86, 24);
        part.writeUInt8(0x04, 25);
        part.writeUInt32LE(0b11, 28);
        part.writeUInt8(0x0b, 40);
        part.writeUInt8(0x04, 41);
        expect(re2ShapesIn(new Bytes(part))).toMatchObject([{ x: -500, width: 40000, figure: 'round', stops: true, way: null, storeys: [0, 1] }, { stops: false, way: 'stairs' }]);
        part.writeUInt32LE(9, 4);
        expect(() => re2ShapesIn(new Bytes(part))).toThrow("don't fit");
    });

    it('RE2-48: an outline keeps its corners, and has one of its own for a hole', () => {
        const ring = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < 9 && y < 9 && !(x > 2 && x < 6 && y > 2 && y < 6);
        const loops = outlinesOf({ across: 9, down: 9 }, ring).map(loop => loop.length);
        expect(loops).toHaveLength(2);
        expect(loops.every(corners => corners === 4 || corners === 5)).toBe(true);
    });
});

describe('Resident Evil 2: rooms side by side', () => {
    /* a page of one row's height: `.` floor, `f` furniture, `#` wall */
    const KINDS: Readonly<Record<string, number>> = { ' ': RE2_NOTHING, '#': RE2_WALL, f: RE2_FURNITURE, '.': RE2_FLOOR_AT };
    const rowOf = (x: number, row: string): Re2Plan => ({ x, y: 0, across: row.length, down: 40, squares: Uint8Array.from({ length: row.length * 40 }, (_, i) => KINDS[row[i % row.length] ?? ' '] ?? 0), steps: [], doorways: [] });
    const joined = (...plans: readonly Re2Plan[]): string[] =>
        re2Joined(plans.map((plan, piece) => ({ piece, plan }))).map(({ plan }) => [...plan.squares.slice(20 * plan.across, 21 * plan.across)].map(s => Object.keys(KINDS).find(k => KINDS[k] === s)).join(''));

    it('RE2-49: a spot two rooms have is the smaller one’s, and floor before furniture', () => {
        expect(joined(rowOf(0, '##..........'), rowOf(2, '....##'))).toEqual(['##......####', '....##']);
        /* the second starts eight squares in */
        expect(joined(rowOf(0, '##..........'), rowOf(2, 'ff..##'))).toEqual(['##........##', '##..##']);
    });

    it('RE2-49: a crack between two rooms is wall, and a gap wider than a room’s two walls is not', () => {
        expect(joined(rowOf(0, '..##    '), rowOf(2, '    ##..')).join('|')).toBe('..######|######..');
        expect(joined(rowOf(0, `..##${' '.repeat(20)}`), rowOf(8, `${' '.repeat(20)}##..`)).every(row => row.includes(' '))).toBe(true);
    });
});

describe('Resident Evil 2: a page of real rooms', () => {
    it('RE2-49: of the coaches that share a piece, draws the one the piece is the shape of', () => {
        const small = roomWith([shape(-10, -10, 60, 28), shape(-10, 24, 60, 30), shape(-10, -10, 24, 60), shape(24, -10, 30, 60), shape(16, 20, 3, 3, { storeys: [0] })], [door(20, 21)]);
        const plans = re2PlacedOn([small, roomWith(walls), small], floors);
        expect(plans.map(p => p.plan.squares.includes(RE2_FURNITURE))).toEqual([false]);
        expect(re2PlacedOn([small], floors).map(p => p.plan.squares.includes(RE2_FURNITURE))).toEqual([true]);
    });

    it('RE2-49: tells how much of the page a room takes up, its walls with it', () => {
        const { x, y, width, height } = re2BoundsOf(planned(roomWith(walls)).plan);
        const [near, far] = [re2SpotOn(floors, HERE, { x: at(2), z: at(2) }), re2SpotOn(floors, HERE, { x: at(38), z: at(38) })];
        if (!near || !far) throw new Error('no spots');
        const wall = 2;
        const edges = [near.x - wall - x, far.y - wall - y, x + width - far.x - wall, y + height - near.y - wall];
        expect(edges.every(e => Math.abs(e) <= 1)).toBe(true);
    });

    const room = roomWith([...walls, shape(15, 15, 6, 6, { storeys: [0] })]);

    it('RE2-49: gives floor, furniture, walls and doors apart, each look of the room a cell of its own', () => {
        const drawing = re2RealDrawing(HERE.floor, re2PlacedOn([room], floors), { x: 0, y: 0, width: 100, height: 100 });
        expect(isValidAssetOutput({ kind: 'floorplan', id: 'page', drawing })).toBe(true);
        /* wall, floor, furniture, edge and door, for each cell */
        for (const { id } of re2CellsOf(HERE.floor, HERE.piece)) expect(drawing.layers.filter(l => l.cells?.includes(id))).toHaveLength(5);
    });

    it('RE2-15: the room of two halves is brightest with the player in it, once both were been in too', () => {
        const { floor, piece, beenFirst, beenSecond, inFirst, inSecond } = RE2_HALVES;
        const placed = re2PlacedOn([room], floors).map(p => ({ ...p, piece }));
        const drawing = re2RealDrawing(floor, placed, { x: 0, y: 0, width: 100, height: 100 });
        const coloursOf = (page: { floor: number; piece: number }, ...changes: number[]): unknown[] => {
            const drawn = re2RoomsDrawn(floors, page, { isScenarioB: false, isClaires: false, hasSeen: () => false, holdsMap: () => true, hasChanged: c => changes.includes(c) })[floor]?.[piece]?.drawn;
            const cell = re2CellsOf(floor, piece).find(c => c.drawn.look === drawn?.look && c.drawn.isSecond === drawn.isSecond)?.id;
            return drawing.layers.filter(l => cell !== undefined && l.cells?.includes(cell)).map(l => l.fill ?? l.stroke);
        };
        const [there, elsewhere] = [{ floor, piece }, { floor, piece: 0 }];
        const brightest = coloursOf(there);
        expect(brightest).toHaveLength(5);
        for (const half of [inFirst, inSecond]) expect(coloursOf(there, beenFirst, beenSecond, half)).toEqual(brightest);
        expect(coloursOf(elsewhere, beenFirst, beenSecond)).not.toEqual(brightest);
    });

    it('RE2-50: its pins have only its floor to stand on', () => {
        const dots = re2RealDots(planned(room).plan);
        expect(dots.length).toBeGreaterThan(500);
        const table = re2SpotOn(floors, HERE, { x: at(18), z: at(18) });
        expect(dots.some(d => Math.hypot(d.x - (table?.x ?? NaN), d.y - (table?.y ?? NaN)) < 2)).toBe(false);
    });
});
