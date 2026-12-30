import { guardNotNull } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { CONSTANTS } from '../decomp-addresses.js';
import type { ShMaps } from '../map-sheets.js';
import { readShMapEvents } from '../map-tables.js';
import { LOADS_MAP, LOADS_ROOM, madeUpMap, type MadeEvent, type MadePoint } from '../maps.fixtures.js';
import { SH_PROGRAM_BASE, shProgram } from '../sheets/program.js';
import { li, lui, MADE_UP_STREETS, ori, programBytes, sra, word } from '../sheets/sheets.fixtures.js';
import { shSquareId } from './block-sets.js';
import { shWorldFloors } from './floors.js';
import { shPlacer } from './placing.js';
import { shWorldOf } from './worlds.js';

/* The school's list, made up: five of the console's dots to a metre, and a room at (-2, 3). */
const SCHOOL = [word(0x80067cd0, li(-3)), word(0x80067d2c, li(2048)), word(0x80067d78, lui(0x100)), word(0x80067d7c, ori(0)), word(0x80067e04, sra(4)), [0x800ae774 + 2 * (2 * 7 + 5), [15, 25]]] as const;
const program = shProgram([{ address: SH_PROGRAM_BASE, bytes: programBytes([...MADE_UP_STREETS, ...SCHOOL]) }]);
const madeUp = (maps: readonly (readonly [map: number, points: readonly MadePoint[], events: readonly MadeEvent[]])[]): ShMaps => new Map(maps.map(([map, points, events]) => [map, readShMapEvents(madeUpMap(points, events))]));
const world = (place: Parameters<typeof shWorldOf>[0]) => {
    const shared = shWorldOf(place);
    guardNotNull(shared, place);
    return shared;
};

describe('which floors of a world a square is on, and where', () => {
    it('SH1-28: puts a square where the map he is in it on has it, not the first map that names it', () => {
        const [OPENING, TOWN] = [CONSTANTS.MapIdx_MAP0_S00, CONSTANTS.MapIdx_MAP2_S00];
        const yard = { x: 2, z: 7 };
        /* the opening's door from (10, 20) goes to another map's yard; that map's own door to it is at (50, 20) */
        const maps = madeUp([
            [OPENING, [{ x: 10, z: 20 }, { x: 90, z: 300 }], [{ state: LOADS_MAP, toMap: TOWN, point: 0, param: 1 }]],
            [TOWN, [{ x: 50, z: 20 }, { x: 90, z: 300 }], [{ state: LOADS_ROOM, point: 0, param: 1 }]],
        ]);
        const placingIn = (map: number) => shPlacer(program, { map, together: [OPENING, TOWN], events: maps.get(map) ?? [] })(yard);
        expect([placingIn(OPENING), placingIn(TOWN)]).toMatchObject([{ x: -80 }, { x: -40 }]);
        const [floor] = shWorldFloors(world('old-town'), [{ x: 0, z: 0 }, { x: 1, z: 0 }, yard], program, maps);
        expect(floor?.squares.find(s => shSquareId(s.square) === '2:7')?.placing).toEqual(placingIn(TOWN));
    });

    it('SH1-29: draws a room on every floor a map has it on, a lift’s on all its door brings him to', () => {
        const [FIRST, SECOND] = [CONSTANTS.MapIdx_MAP1_S00, CONSTANTS.MapIdx_MAP1_S01];
        const into = (sheet: number): MadePoint => ({ x: -60, z: 140, sheet });
        const sheetsOf = (maps: ShMaps) => shWorldFloors(world('school'), [{ x: -2, z: 3 }], program, maps).filter(f => f.squares.some(s => s.yard === null)).map(f => f.sheet);
        const door = (param: number): MadeEvent => ({ state: LOADS_ROOM, param });
        expect(sheetsOf(madeUp([[FIRST, [{ x: 10, z: 10 }, into(6)], [door(1)]], [SECOND, [{ x: 10, z: 10 }, into(7)], [door(1)]]]))).toEqual([6, 7]);
        expect(sheetsOf(madeUp([[FIRST, [{ x: 10, z: 10 }, into(5), into(6)], [door(1), door(2)]]]))).toEqual([5, 6]);
    });

    it('SH1-30: shows a room on more than two sheets, as a lift is, only while he is in it', () => {
        const lift = { x: -2, z: 3 };
        const into = (sheet: number): MadePoint => ({ x: -60, z: 140, sheet });
        const yardsOn = (sheets: readonly number[]) => {
            const doors = sheets.map((_, i): MadeEvent => ({ state: LOADS_ROOM, param: i + 1 }));
            const maps = madeUp([[CONSTANTS.MapIdx_MAP1_S00, [{ x: 10, z: 10 }, ...sheets.map(into)], doors]]);
            return shWorldFloors(world('school'), [lift], program, maps).flatMap(f => f.squares.map(s => [f.sheet, s.yard]));
        };
        expect(yardsOn([5, 6])).toEqual([[5, null], [6, null]]);
        expect(yardsOn([5, 6, 7])).toEqual([[5, [lift]], [6, [lift]], [7, [lift]]]);
    });
});
