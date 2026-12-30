import { cellViewFor, evaluate, guardNotNull, isValidAssetOutput, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { CONSTANTS } from '../decomp-addresses.js';
import type { ShMaps } from '../map-sheets.js';
import { readShMapEvents } from '../map-tables.js';
import { LOADS_ROOM, madeUpMap, type MadeEvent, type MadePoint } from '../maps.fixtures.js';
import { SH_PROGRAM_BASE, shProgram } from '../sheets/program.js';
import { programBytes, timBytes } from '../sheets/sheets.fixtures.js';
import { readShBlock, readShPieces } from './block.js';
import { shSquareId, type ShSet, type ShSquare, type ShWorld } from './block-sets.js';
import { shBesideRoom, shRoomDoors, shRoomsOf } from './nowhere.js';
import { shPlaced, shRoomPlacer, shSquareOf } from './placing.js';
import { madeUpBlock, madeUpPieces, room } from './world.fixtures.js';
import { shDrawnWorld, shFloorLayer, shRoomId } from './world-map.js';
import { SH_SHARED_WORLDS } from './worlds.js';

/*
 * Four rooms of 10 m in the middle of their squares, all made up, with a floor to stand on that is drawn. Doors go both ways between the
 * first and the second, whose own up is the first's right; one goes only one way from the second to the third.
 */
const UNITS = 256;
const [LOW, HIGH] = [15 * UNITS, 25 * UNITS];
const FLOOR = { corners: [[LOW, 0, LOW], [LOW, 0, HIGH], [HIGH, 0, LOW], [HIGH, 0, HIGH]], faces: [{ corners: [0, 1, 2, 3], material: 0 }] } as const;
const shared = readShPieces(madeUpPieces({ materials: ['FLOOR'], models: { FLOOR: [FLOOR] } }));
const block = readShBlock(madeUpBlock({ ...room(15, 15, 25, 25), placed: [{ name: 'FLOOR', shared: true }] }));
const SQUARES: readonly ShSquare[] = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: -3, z: 2 }, { x: 5, z: 5 }];
const set: ShSet = { name: 'ERS', squares: SQUARES, block: () => block, shared: () => shared };
const world: ShWorld = {
    program: shProgram([{ address: SH_PROGRAM_BASE, bytes: programBytes([]) }]),
    setOf: () => set,
    picture: () => timBytes(4, 16, 16, [0, 0x7fff], () => 1),
};
const [UP, RIGHT, DOWN] = [0, 0x40, 0x80];
/* he looks into the room: down from the first's top door, up from the second's bottom one, which is on the first's right */
const POINTS: readonly MadePoint[] = [
    { x: 24.75, z: 20, facing: 0xc0 }, { x: 60, z: 15.25, facing: UP },
    { x: 56, z: 20, facing: RIGHT }, { x: -100, z: 99, facing: DOWN },
];
const door = (point: number, param: number): MadeEvent => ({ state: LOADS_ROOM, point, param });
const eventsOf = (...list: readonly MadeEvent[]) => readShMapEvents(madeUpMap(POINTS, list));
const maps: ShMaps = new Map([
    [CONSTANTS.MapIdx_MAP7_S00, eventsOf(door(0, 1), door(1, 0), door(2, 3))],
    [CONSTANTS.MapIdx_MAP7_S01, eventsOf(door(0, 1))],
    [CONSTANTS.MapIdx_MAP7_S02, eventsOf()],
    [CONSTANTS.MapIdx_MAP7_S03, eventsOf()],
]);
const worldOf = (id: string) => {
    const found = SH_SHARED_WORLDS.find(w => w.id === id);
    guardNotNull(found, `a world ${id}`);
    return found;
};
const nowhere = worldOf('nowhere');
const drawn = shDrawnWorld(world, nowhere, maps);
const layers = drawn.floors.map(floor => ({ floor, layer: shFloorLayer(floor, { place: 'nowhere', name: 'Nowhere', isHeld: { flag: 'sheet_0' }, landmarks: [] }) }));
const stateIn = (at: string | null): GameState => ({
    phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'nowhere', position: null, objectives: {}, counters: {}, flags: at === null ? {} : { [`in_nowhere_${at}`]: true },
});
const shown = (at: string | null, level: 'found' | 'all' = 'found') => layers.flatMap(({ floor, layer }) => floor.squares.map(s => s.cell).filter(cell => cellViewFor(layer, stateIn(at), level)(cell) === 'shown'));

describe('rooms that can’t be laid out', () => {
    it('SH1-33: has a door between two rooms once, and only one that goes both ways', () => {
        const doors = shRoomDoors(nowhere, maps);
        expect(doors.map(({ from, to }) => [shSquareId(shSquareOf(from)), shSquareId(shSquareOf(to))])).toEqual([['0:0', '1:0'], ['1:0', '0:0']]);
    });

    it('SH1-33: turns the next room so that he goes on through the door the way he was going', () => {
        const [out, back] = shRoomDoors(nowhere, maps);
        guardNotNull(out, 'a door');
        guardNotNull(back, 'and back');
        const here = shRoomPlacer({ x: 0, z: 0 });
        guardNotNull(here, 'the room');
        const next = shBesideRoom(out, here);
        expect(shPlaced(next, out.to)).toEqual(shPlaced(here, out.from));
        /* 5 m on up the next room is 5 m further right on the Map */
        const [door, on] = [shPlaced(next, out.to), shPlaced(next, { x: out.to.x, z: out.to.z + 5 })];
        expect([on.x - door.x, on.z - door.z]).toEqual([5, 0]);
        const there = shRoomPlacer({ x: 1, z: 0 });
        guardNotNull(there, 'the other');
        expect([next.quarters, shBesideRoom(back, there).quarters]).toEqual([1, 3]);
    });

    it('SH1-33: draws each room in the middle by itself, and again beside those it has a door to', () => {
        /* the one alone is smaller than two are, so it has a floor and a frame of its own */
        expect(drawn.floors.map(f => f.squares.map(s => s.cell))).toEqual([['-3:2'], ['0:0', '0:0_1:0', '1:0', '1:0_0:0']]);
        for (const floor of drawn.floors) {
            for (const { square, cell, placing } of floor.squares)
                if (!cell.includes('_')) expect(shPlaced(placing, { x: square.x * 40 + 20, z: square.z * 40 + 20 })).toEqual({ x: 0, z: 0 });
            const outputs = drawn.draw(floor);
            for (const output of outputs) expect(isValidAssetOutput(output), output.kind).toBe(true);
            const cells = new Set(outputs.flatMap(o => (o.kind === 'floorplan' ? o.drawing.layers.flatMap(l => l.cells ?? []) : [])));
            expect([...cells].sort()).toEqual(floor.squares.map(s => s.cell).sort());
        }
    });

    it('SH1-33: shows the room he is in and those a door away, whatever may be shown, and nothing from outside', () => {
        for (const level of ['found', 'all'] as const) {
            expect(shown('0_0', level)).toEqual(['0:0', '0:0_1:0']);
            expect(shown('-3_2', level)).toEqual(['-3:2']);
            expect(shown(null, level)).toEqual([]);
        }
        /* and lists only the floor that room is on */
        const listed = (at: string | null) => layers.filter(({ layer }) => layer.revealWhen && evaluate(layer.revealWhen, stateIn(at)) === 'met').map(({ floor }) => floor.part);
        expect([listed(null), listed('1_0'), listed('-3_2')]).toEqual([[], [2], [1]]);
        expect(layers.map(({ layer }) => layer.rooms)).toEqual([[{ x: -3, z: 2 }], [{ x: 0, z: 0 }, { x: 1, z: 0 }]].map(on => on.map(s => shRoomId(nowhere, 0, s))));
    });

    it('SH1-33: takes the rooms no other map names for a map that names none', () => {
        expect(shRoomsOf(nowhere, world, maps).map(shSquareId)).toEqual(['0:0', '1:0', '-3:2']);
        expect(shRoomsOf(worldOf('nowhere-end'), world, maps).map(shSquareId)).toEqual(['5:5']);
    });
});
