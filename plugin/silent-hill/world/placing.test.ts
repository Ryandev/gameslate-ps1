import { describe, expect, it } from 'vitest';
import { CONSTANTS } from '../decomp-addresses.js';
import { LOADS_MAP, LOADS_ROOM, madeUpMap, type MadeEvent, type MadePoint } from '../maps.fixtures.js';
import { readShMapEvents } from '../map-tables.js';
import { SH_PROGRAM_BASE, shProgram } from '../sheets/program.js';
import { li, lui, MADE_UP_STREETS, ori, programBytes, sra, word, type Write } from '../sheets/sheets.fixtures.js';
import { shHeadingOffset, shPlaced, shPlacer, shSheetAffine } from './placing.js';

/** Indoors, one spot, turned a quarter. */
const CHURCH: readonly Write[] = [word(0x80067ca8, li(5)), word(0x80067cb0, li(6)), word(0x80068898, li(1024))];
/** The school's list: five dots of the console's to a metre, a room at (-2, 3), and one at (-3, 0) the other way up. */
const SCHOOL: readonly Write[] = [
    word(0x80067cd0, li(-3)), word(0x80067d2c, li(2048)), word(0x80067d78, lui(0x100)), word(0x80067d7c, ori(0)), word(0x80067e04, sra(4)),
    [0x800ae774 + 2 * (2 * 7 + 5), [15, 25]],
    [0x800ae774 + 2 * (1 * 7 + 2), [40, 0xf0]],
];
const program = shProgram([{ address: SH_PROGRAM_BASE, bytes: programBytes([...MADE_UP_STREETS, ...CHURCH, ...SCHOOL]) }]);

const events = (points: readonly MadePoint[], ...list: readonly MadeEvent[]) => readShMapEvents(madeUpMap(points, list));
const door = (point: number, param: number): MadeEvent => ({ state: LOADS_ROOM, point, param });
const TOWN = CONSTANTS.MapIdx_MAP2_S00;
const placed = (placing: ReturnType<ReturnType<typeof shPlacer>>, x: number, z: number) => placing && shPlaced(placing, { x, z });

describe('where a square of Silent Hill’s world belongs', () => {
    it('SH1-28: lays the streets as the game’s own arrow does, one frame for all of them', () => {
        const at = shPlacer(program, { map: TOWN, together: [TOWN], events: [] });
        expect(at({ x: 0, z: 0 })).toEqual({ x: 0, z: 0, quarters: 0, isByDoor: false });
        expect(at({ x: -3, z: 2 })).toEqual({ x: 0, z: 0, quarters: 0, isByDoor: false });
        const affine = shSheetAffine(program, CONSTANTS.PaperMapIdx_OldTown);
        expect(affine).toEqual([1, 0, 334, 0, -1, 234]);
        expect(shHeadingOffset(affine)).toBe(0);
    });

    it('SH1-28: gives the opening the arrow of the streets it is in', () => {
        const at = shPlacer(program, { map: CONSTANTS.MapIdx_MAP0_S00, together: [CONSTANTS.MapIdx_MAP0_S00, TOWN], events: [] });
        expect(at({ x: 1, z: 1 })).toEqual({ x: 0, z: 0, quarters: 0, isByDoor: false });
    });

    it('SH1-28: puts a yard where the door to it is, and what lies beside it there too', () => {
        const yard = { x: 2, z: 7 };
        /* from (10, 20) in the streets into (90, 300), and past the square's edge to (130, 310) */
        const list = events([{ x: 10, z: 20 }, { x: 90, z: 300 }, { x: 130, z: 310 }], door(0, 1), { point: 2 });
        const at = shPlacer(program, { map: TOWN, together: [TOWN], events: list });
        expect(at(yard)).toEqual({ x: -80, z: -280, quarters: 0, isByDoor: true });
        expect(at({ x: 3, z: 7 })).toEqual(at(yard));
        expect(at({ x: 5, z: 7 })).toBeNull();
        /* the way back says the same */
        expect(shPlacer(program, { map: TOWN, together: [TOWN], events: events([{ x: 90, z: 300 }, { x: 10, z: 20 }], door(0, 1)) })(yard)).toEqual(at(yard));
    });

    it('SH1-28: turns an indoors as the game turns its arrow there, with its door on the street’s', () => {
        const CHURCH_MAP = CONSTANTS.MapIdx_MAP2_S01;
        const list = events([{ x: 20, z: 12 }, { x: 36, z: -92 }], { state: LOADS_MAP, point: 0, param: 1, toMap: TOWN });
        const place = shPlacer(program, { map: CHURCH_MAP, together: [CHURCH_MAP], events: list })({ x: 0, z: 0 });
        expect(place).toMatchObject({ quarters: 1, isByDoor: true });
        expect(placed(place, 20, 12)).toEqual({ x: 36, z: -92 });
        /* a metre on up the room is a metre to the right in town */
        expect(placed(place, 20, 13)).toEqual({ x: 37, z: -92 });
    });

    it('SH1-28: puts the school’s scattered rooms together by its list, one of them the other way round', () => {
        const map = CONSTANTS.MapIdx_MAP1_S00;
        const at = shPlacer(program, { map, together: [map], events: [] });
        const [a, , , , d] = shSheetAffine(program, CONSTANTS.PaperMapIdx_FogSchoolBF);
        expect([a, d]).toEqual([2, -2]);
        /* the middle of the square is at the list's spot: 2 * 15 + 320 and 2 * 25 + 240 dots */
        expect(placed(at({ x: -2, z: 3 }), -60, 140)).toEqual({ x: 350 / 2, z: -290 / 2 });
        const upsideDown = at({ x: -3, z: 0 });
        expect(upsideDown?.quarters).toBe(2);
        expect(placed(upsideDown, -100, 20)).toEqual({ x: 400 / 2, z: -208 / 2 });
        expect(placed(upsideDown, -99, 20)).toEqual({ x: 199, z: -104 });
        expect(at({ x: 1, z: 2 })).toBeNull();
    });

    it('SH1-28: puts rooms no door ties to the street on the one spot the game has for them', () => {
        const map = CONSTANTS.MapIdx_MAP2_S01;
        const at = shPlacer(program, { map, together: [map], events: events([{ x: 20, z: 12 }, { x: 95, z: 15 }], { point: 0 }, door(0, 1)) });
        const spot = placed(at({ x: 0, z: 0 }), 20, 20);
        /* the arrow's (5, 6) on the screen, on the streets' own sheet */
        expect(spot).toEqual({ x: 330 - 334, z: 234 - 252 });
        /* and what a door leads to from there goes by that */
        expect(placed(at({ x: 2, z: 0 }), 95, 15)).toEqual(placed(at({ x: 0, z: 0 }), 20, 12));
    });

    it('SH1-28: has no place for a map without a paper map', () => {
        const map = CONSTANTS.MapIdx_MAP7_S00;
        expect(shPlacer(program, { map, together: [map], events: [] })({ x: 0, z: 0 })).toBeNull();
    });
});
