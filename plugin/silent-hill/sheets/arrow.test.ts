import { describe, expect, it } from 'vitest';
import { shArrow, type ShPlayerSpot } from './arrow.js';
import { shProgram } from './program.js';
import { li, lui, ori, programBytes, slti, sra, word, type Write } from './sheets.fixtures.js';

/* Made-up numbers at the addresses the routine has its own, written out here. */
const DIVIDE = (upper: number, lower: number, shift: number, by: number): Write[] => {
    const times = Math.round(2 ** 41 / by);
    return [word(upper, lui(times >>> 16)), word(lower, ori(times & 0xffff)), word(shift, sra(9))];
};
const program = shProgram([{
    address: 0x80024b60,
    bytes: programBytes([
        /* the old town, map 1: one spot whatever the block */
        word(0x80067cb4, li(-60)), word(0x80067cbc, li(33)),
        /* map 2: the block (-3, 2), numbered 1723, a quarter turned; the rest not reached */
        word(0x80067c54, li(1723)), word(0x80067c64, li(1)), word(0x80067c78, li(2)),
        word(0x80067c90, li(10)), word(0x80067c94, li(20)), word(0x80067c9c, li(1024)),
        /* the sewers: 4096 >> 12, one a metre, turned a quarter back */
        word(0x80068800, sra(12)), word(0x80068804, li(7)), word(0x8006880c, li(-1024)),
        /* the resort, map 34: the third block either side, counted from 1 */
        word(0x800683e0, li(-3)), word(0x80068430, li(3)), word(0x8006845c, li(5)), word(0x80068454, li(6)), word(0x800683e8, li(8)),
        /* the school: 1024 of the game's to a pixel, four a metre; the block (-3, 0) is upside down */
        ...DIVIDE(0x80067d78, 0x80067d7c, 0x80067e04, 1024),
        word(0x80067cd0, li(-3)), word(0x80067d2c, li(2048)),
        [0x800ae774 + 2 * (4 * 7 + 3), [50, 0x100 - 25]],
        [0x800ae774 + 2 * (1 * 7 + 2), [0x100 - 40, 30]],
        /* the two hospitals have lists of their own */
        ...DIVIDE(0x80067e38, 0x80067e3c, 0x80067edc, 2048), [0x800ae7e4 + 2 * (6 + 2), [11, 12]],
        ...DIVIDE(0x80067f00, 0x80067f04, 0x80067f9c, 2048), [0x800ae820 + 2 * (4 * 8 + 4), [13, 14]],
        word(0x80067a6c, slti(4)),
    ]),
}]);
const at = (spot: Partial<ShPlayerSpot>) => shArrow(program, { sheet: 1, map: 1, x: 1, z: 1, headingDeg: 0, ...spot });
/** A place on the screen of 320 by 240, from its middle, on our sheet. */
const screen = (x: number, y: number, headingDeg = 0) => ({ x: 320 + 2 * x, y: 240 + 2 * y, headingDeg });

describe("the player's arrow", () => {
    it('stands on one spot where the game has one for the whole map', () => {
        expect(at({})).toEqual(screen(-60, 33));
        expect(at({ x: -900, z: 900, headingDeg: 45 })).toEqual(screen(-60, 33, 45));
    });

    it('stands on the spot of its block, turned with it, and nowhere in a block the game has none for', () => {
        expect(at({ map: 2, x: -100, z: 90, headingDeg: 300 })).toEqual(screen(10, 20, 30));
        for (const [x, z] of [[-79, 90], [-121, 90], [-100, 79], [-100, 121]] as const) expect(at({ map: 2, x, z })).toBeNull();
    });

    it('counts a place on the line itself in the block below, as the game does', () => {
        expect(at({ map: 2, x: -80, z: 90 })).toEqual(screen(10, 20, 90));
        expect(at({ map: 2, x: -120, z: 90 })).toBeNull();
        expect(at({ map: 2, x: -100, z: 120 })).toBeNull();
        expect(at({ sheet: 17, x: 20, z: 1 })).not.toBeNull();
        expect(at({ sheet: 17, x: 20, z: 0 })).toBeNull();
        expect(at({ sheet: 17, x: 0, z: 20 })).toBeNull();
    });

    it('moves to scale in the sewers, across for along', () => {
        expect(at({ sheet: 13, x: 20, z: -30, headingDeg: 90 })).toEqual(screen(30, -13, 0));
        expect(at({ sheet: 13, x: 20, z: -30, headingDeg: 10 })?.headingDeg).toBe(280);
    });

    it('tells the one block apart that the resort draws elsewhere', () => {
        expect(at({ sheet: 4, map: 34, x: -90, z: 90 })).toEqual(screen(5, 6));
        for (const [x, z] of [[-70, 90], [-130, 90], [-90, 70], [-90, 130], [90, 90]] as const) expect(at({ sheet: 4, map: 34, x, z })).toEqual(screen(5, 8));
    });

    it('moves around the middle of its room in the school, up the sheet for +z', () => {
        expect(at({ sheet: 6, x: 20, z: 60 })).toEqual(screen(50, -25));
        expect(at({ sheet: 6, x: 23, z: 65 })).toEqual(screen(62, -45));
    });

    it('turns the one room that is drawn upside down', () => {
        expect(at({ sheet: 6, x: -97, z: 25, headingDeg: 10 })).toEqual(screen(-52, 50, 190));
    });

    it("has a list of rooms for each hospital, and doesn't read past one", () => {
        expect(at({ sheet: 17, x: 20, z: 20 })).toEqual(screen(11, 12));
        expect(at({ sheet: 21, x: 20, z: 20 })).toEqual(screen(13, 14));
        /* past the end across and down, where the next list's rows lie */
        for (const [x, z] of [[-60, 20], [180, 20], [20, -100], [20, 180]] as const) expect(at({ sheet: 17, x, z })).toBeNull();
        /* a block with an empty row */
        expect(at({ sheet: 17, x: 60, z: 20 })).toBeNull();
    });

    it('is not drawn off the paper, without a sheet, or on a map the sheet has nothing for', () => {
        expect(at({ sheet: 13, x: 0, z: 500 })).toBeNull();
        expect(at({ sheet: 13, x: 500, z: 0 })).toBeNull();
        expect(at({ sheet: 0 })).toBeNull();
        expect(at({ sheet: 24 })).toBeNull();
        expect(at({ map: 0 })).toBeNull();
        expect(at({ sheet: 2, map: 1 })).toBeNull();
        expect(at({ sheet: 4, map: 1 })).toBeNull();
    });
});
