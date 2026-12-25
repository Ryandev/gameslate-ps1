import { describe, expect, it } from 'vitest';
import { ctBlockPixels, ctPicture, ctScreenColour, enlarged, type CtBlockSet } from './tiles.js';

/* hand-made tiles: nothing here is the game's */
const SOLID = 0x10000;
const FRONT = 0x8000;
const RED = 0x001f;
const GREEN = 0x03e0;
const BLUE = 0x7c00;

/** A block list of whole blocks, four entries each. */
const blockList = (...entries: number[]): Uint8Array =>
    Uint8Array.from(entries.flatMap(e => [e & 0xff, e >>> 8]));

/** Tile 1 has one pixel, at its top left, of colour number 9 (planes 0 and 3); tile 0 is clear. */
function fourPlaneSet(blocks: Uint8Array): CtBlockSet {
    const tiles = new Uint8Array(64);
    tiles[32] = 0x80;
    tiles[32 + 17] = 0x80;
    const colours = new Uint16Array(128);
    colours[9] = RED;
    colours[3 * 16 + 9] = GREEN;
    return { blocks, tiles, planes: 4, colours };
}

const lit = (px: Uint32Array): number[][] =>
    [...px.entries()].filter(([, p]) => p !== 0).map(([i, p]) => [i % 16, i >>> 4, p]);

describe('CT-14: tiles off the disc', () => {
    it("reads a block's four tiles, each with its own colours, flips and place in front", () => {
        const [plain, colours, flippedX, flippedBoth] = [1, 1 | (3 << 10), 1 | 0x4000, 1 | 0xc000 | 0x2000];
        expect(lit(ctBlockPixels(fourPlaneSet(blockList(plain, colours, flippedX, flippedBoth)), 0))).toEqual([
            [0, 0, SOLID | RED],
            [8, 0, SOLID | GREEN],
            [7, 8, SOLID | RED],
            [15, 15, SOLID | FRONT | RED],
        ]);
    });

    it('reads a four-colour tile, whose colour rows are four long', () => {
        const tiles = new Uint8Array(16);
        tiles[1] = 0x01; // plane 1, the row's last pixel: colour 2
        const colours = new Uint16Array(32);
        colours[5 * 4 + 2] = BLUE;
        const set: CtBlockSet = { blocks: blockList(5 << 10, 0xffff, 0xffff, 0xffff), tiles, planes: 2, colours };
        expect(lit(ctBlockPixels(set, 0))).toEqual([[7, 0, SOLID | BLUE]]);
    });

    it('refuses a block past the list', () => {
        expect(() => ctBlockPixels(fourPlaneSet(blockList(0, 0, 0, 0)), 1)).toThrow(/block 1/);
    });
});

describe('CT-14: layers over each other', () => {
    const r = SOLID | RED;
    const g = SOLID | GREEN;
    const b = SOLID | BLUE;
    const plain = { main: 7, sub: 0, math: 0 };
    it.each([
        ['layer 1 over 2 over 3', [r, g, b], RED],
        ["layer 2's front tiles over layer 1's back ones", [r, g | FRONT, b], GREEN],
        ["layer 1's front tiles over layer 2's", [r | FRONT, g | FRONT, b], RED],
        ["layer 3's front tiles over everything", [r | FRONT, g | FRONT, b | FRONT], BLUE],
        ['the next layer where one is clear', [0, 0, b], BLUE],
        ['black where all are', [0, 0, 0], 0],
    ] as const)('%s', (_, px, want) => {
        expect(ctScreenColour([px[0], px[1], px[2]], plain)).toBe(want);
    });

    it.each([
        ['added', { main: 1, sub: 2, math: 0x01 }, [r, g, 0], RED | GREEN],
        ['added, no brighter than full', { main: 1, sub: 2, math: 0x01 }, [r, SOLID | RED, 0], RED],
        ['half and half', { main: 1, sub: 2, math: 0x41 }, [SOLID | 20, SOLID | 10, 0], 15],
        ['taken away', { main: 1, sub: 2, math: 0x81 }, [SOLID | 20, SOLID | 25, 0], 0],
        ['whole where nothing is behind', { main: 1, sub: 2, math: 0x41 }, [SOLID | 20, 0, 0], 20],
        ['untouched when the layer in front is not blended', { main: 1, sub: 2, math: 0x02 }, [r, g, 0], RED],
    ] as const)('%s', (_, rules, px, want) => {
        expect(ctScreenColour([px[0], px[1], px[2]], rules)).toBe(want);
    });
});

describe('CT-14: the picture', () => {
    it('puts the blocks at their place on a square that is clear round them, and enlarges by whole pixels', () => {
        const set = fourPlaneSet(blockList(0, 0, 0, 0, 1, 0, 0, 0));
        const frame = { sizePx: 40, leftPx: 4, topPx: 12, cols: 2, rows: 1 };
        const picture = ctPicture([{ set, blockAt: x => x }, null, null], { main: 7, sub: 0, math: 0 }, frame);
        const at = (p: typeof picture, x: number, y: number) => [...p.pixels.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
        expect(at(picture, 4 + 16, 12)).toEqual([255, 0, 0, 255]);
        expect(at(picture, 4 + 17, 12)).toEqual([0, 0, 0, 255]);
        expect(at(picture, 3, 12)).toEqual([0, 0, 0, 0]);
        expect(at(picture, 4, 28)).toEqual([0, 0, 0, 0]);

        const big = enlarged(picture);
        expect(big.width).toBe(27 * 40);
        expect(at(big, 20 * 27, 12 * 27)).toEqual([255, 0, 0, 255]);
        expect(at(big, 21 * 27 - 1, 13 * 27 - 1)).toEqual([255, 0, 0, 255]);
        expect(at(big, 21 * 27, 12 * 27)).toEqual([0, 0, 0, 255]);
        expect(at(big, 20 * 27, 13 * 27)).toEqual([0, 0, 0, 255]);
    });
});
