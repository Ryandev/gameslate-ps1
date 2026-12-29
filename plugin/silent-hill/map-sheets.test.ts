import { describe, expect, it } from 'vitest';
import { CONSTANTS } from './decomp-addresses.js';
import { shSheetFinder } from './map-sheets.js';
import { readShMapEvents } from './map-tables.js';
import { LOADS_MAP, LOADS_ROOM, madeUpMap, type MadeEvent, type MadePoint } from './maps.fixtures.js';

const { MapIdx_MAP1_S00: SCHOOL, MapIdx_MAP2_S00: TOWN, MapIdx_MAP3_S01: HOSPITAL } = CONSTANTS;
/** The middle of a room, `n` rooms along. */
const room = (n: number, sheet = 0): MadePoint => ({ x: 40 * n + 20, z: 20, sheet });
const spot = (n: number) => ({ ...room(n), sheet: 0 });
const finder = (maps: Readonly<Record<number, readonly [readonly MadePoint[], readonly MadeEvent[]]>>) =>
    shSheetFinder(new Map(Object.entries(maps).map(([map, [points, events]]) => [Number(map), readShMapEvents(madeUpMap(points, events))])));

describe('which sheet a room is on', () => {
    it('SH1-22: takes the sheet a door puts up, and carries it on through doors that leave it', () => {
        const at = finder({
            [TOWN]: [[room(0), room(3, 6)], [{ state: LOADS_MAP, toMap: SCHOOL, point: 0, param: 1 }]],
            [SCHOOL]: [
                [room(3), room(4), room(5), room(6, 5)],
                [
                    { state: LOADS_ROOM, point: 1, param: 2 },
                    { state: LOADS_ROOM, point: 0, param: 1 },
                    { state: LOADS_ROOM, point: 2, param: 3 },
                ],
            ],
        });
        expect([3, 4, 5, 6, 7].map(n => at(SCHOOL, spot(n)))).toEqual([6, 6, 6, 5, undefined]);
    });

    it('SH1-22: says nothing of a room the doors leave on two sheets', () => {
        const at = finder({ [SCHOOL]: [[room(0), room(1, 5), room(1, 6)], [{ state: LOADS_ROOM, param: 1 }, { state: LOADS_ROOM, param: 2 }]] });
        expect(at(SCHOOL, spot(1))).toBeUndefined();
    });

    it('SH1-22: has the one sheet of a place, whichever door he came by, and the one sheet of a map', () => {
        const at = finder({ [TOWN]: [[], []], [HOSPITAL]: [[room(0), room(1, 17)], [{ state: LOADS_ROOM, param: 1 }]] });
        expect(at(TOWN, spot(9))).toBe(1);
        expect(at(HOSPITAL, spot(9))).toBe(17);
    });

    it('SH1-22: leaves a map open that a door brings an unknown sheet into', () => {
        const at = finder({
            [SCHOOL]: [[room(0), room(5)], [{ state: LOADS_MAP, toMap: HOSPITAL, point: 0, param: 1 }]],
            [HOSPITAL]: [[room(0), room(1, 17)], [{ state: LOADS_ROOM, param: 1 }]],
        });
        expect(at(HOSPITAL, spot(1))).toBe(17);
        expect(at(HOSPITAL, spot(9))).toBeUndefined();
    });

    it('SH1-22: takes no other place’s sheet for a room’s', () => {
        const at = finder({ [SCHOOL]: [[room(0), room(1, 17), room(1, 6)], [{ state: LOADS_ROOM, param: 1 }, { state: LOADS_ROOM, param: 2 }]] });
        expect(at(SCHOOL, spot(1))).toBe(6);
    });
});
