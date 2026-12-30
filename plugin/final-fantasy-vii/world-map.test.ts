import type { AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { packLzs, u32 } from './field.fixtures.js';
import { emptyVram, VRAM } from '../psx-vram.js';
import { readFf7WorldBlock, readFf7WorldPictures, worldColourAt } from './world-files.js';
import { ff7WorldMap, paintFf7World } from './world-map.js';
import { MADE_COLOURS, MADE_TEXTURES, meshBytes, worldMapBytes, worldPicturesBytes, type MadeGround } from './world.fixtures.js';

const SEA: MadeGround = { texture: MADE_TEXTURES.sea, walk: 3 };
const LAND: MadeGround = { texture: MADE_TEXTURES.land, walk: 0 };
const PEAK: MadeGround = { texture: MADE_TEXTURES.peak, walk: 2 };
const [ACROSS, BLOCK, MESH] = [9, 256, 64];

/* sea, but for land on mesh 6 (second row, third across) of block 11 (second row, third across) */
/* the whole world is painted for each: room for a loaded machine, not a budget */
const WORLD_MS = 180_000;

const world = worldMapBytes((block, mesh) => meshBytes(block === 11 && mesh === 6 ? LAND : SEA));

type Image = Extract<AssetOutput, { kind: 'image' }>;
const paint = (map: Uint8Array): Image => {
    const picture = paintFf7World(map, worldPicturesBytes());
    if (picture.kind !== 'image') throw new Error('no picture');
    return picture;
};
const pixel = ({ pixels, width }: Image, x: number, y: number): number[] => [...pixels.subarray(4 * (y * width + x), 4 * (y * width + x) + 4)];
const eight = (five: number): number => (five << 3) | (five >> 2);
const [blue, green, red] = [[0, 0, eight(20), 255], [0, eight(20), 0, 255], [eight(20), 0, 0, 255]];

describe('Final Fantasy VII: the World Map', () => {
    it('FF7-10: draws each mesh in its place, in its texture’s own colours', { timeout: WORLD_MS }, () => {
        const picture = paint(world);
        expect([picture.width, picture.height, picture.id]).toEqual([ACROSS * BLOCK, 7 * BLOCK, 'world-map']);
        const [left, top] = [2 * BLOCK + 2 * MESH, BLOCK + MESH];
        for (const [x, y] of [[left, top], [left + MESH - 1, top + MESH - 1], [left + 9, top + 40]] as const) expect(pixel(picture, x, y)).toEqual(green);
        for (const [x, y] of [[left - 1, top], [left, top - 1], [left + MESH, top], [left, top + MESH], [0, 0], [ACROSS * BLOCK - 1, 7 * BLOCK - 1]] as const) expect(pixel(picture, x, y)).toEqual(blue);
    });

    it('stands the higher ground over the lower, by the way its normals point, whatever order it comes in', { timeout: WORLD_MS }, () => {
        const over = (up: number, first: MadeGround, also: MadeGround): number[] => pixel(paint(worldMapBytes(() => meshBytes(first, 1, also, up))), 5, 5);
        /* up is where the numbers fall, and then where they rise */
        expect(over(-4096, LAND, { ...PEAK, height: -500 })).toEqual(red);
        expect(over(-4096, LAND, { ...PEAK, height: 500 })).toEqual(green);
        expect(over(4096, LAND, { ...PEAK, height: 500 })).toEqual(red);
        expect(over(4096, { ...LAND, height: 900 }, { ...PEAK, height: 500 })).toEqual(green);
    });

    it('FF7-10: puts the player where the game’s own numbers are, north up', () => {
        const { drawing, location } = ff7WorldMap(world);
        const layer = location.map?.layers[0];
        if (!layer) throw new Error('no layer');
        const [a, b, c, d, e, f] = layer.affine;
        /* the middle of the land mesh; the state's z runs north */
        const [x, z] = [2.625 * 32768, -1.375 * 32768];
        const [u, v] = [a * x + b * z + c, d * x + e * z + f];
        expect(u / drawing.width).toBeCloseTo((2 * BLOCK + 2.5 * MESH) / (ACROSS * BLOCK), 6);
        expect(v / drawing.height).toBeCloseTo((BLOCK + 1.5 * MESH) / (7 * BLOCK), 6);
        expect(layer.landmarks).toHaveLength(3);
    });

    it('draws the outline of the land and the steep ground, and no sea', () => {
        const { layers } = ff7WorldMap(worldMapBytes((block, mesh) => meshBytes(block !== 0 ? SEA : mesh === 0 ? LAND : mesh === 5 ? PEAK : SEA))).drawing;
        const cell = 1000 / (9 * 32);
        const boxes = layers.map(l => (l.paths[0] ?? '').split('Z').filter(p => p !== ''));
        /* 8 rows of cells each, one run to a row */
        expect(boxes.map(b => b.length)).toEqual([8, 8]);
        expect(boxes[0]?.[0]).toBe(`M0 0H${Math.round(80 * cell) / 10}V${Math.round(10 * cell) / 10}H0`);
        expect(boxes[1]?.[0]).toMatch(new RegExp(`^M${Math.round(80 * cell) / 10} ${Math.round(80 * cell) / 10}H`));
    });

    const oneBlock = (mesh: Uint8Array): Uint8Array => worldMapBytes(() => mesh, 1);
    it.each([
        ['a world cut short', () => readFf7WorldBlock(world.subarray(0, 0xb800 + 5), 1), /before block 1/],
        ['a mesh that isn’t there', () => readFf7WorldBlock(new Uint8Array(0xb800), 0), /mesh 0 of block 0 is at 0/],
        ['a mesh past its block', () => readFf7WorldBlock(oneBlock(meshBytes(SEA)).map((b, i) => (i > 64 && i < 68 ? 0xff : b)), 0), /runs past it/],
        ['a mesh cut short', () => readFf7WorldBlock(oneBlock(meshBytes(SEA).subarray(0, 50)), 0), /doesn't fit 50 bytes/],
        ['a corner that isn’t there', () => readFf7WorldBlock(oneBlock(meshBytes(SEA).map((b, i) => (i === 4 ? 9 : b))), 0), /has no corner 9/],
        ['ground with no up', () => readFf7WorldBlock(oneBlock(meshBytes(SEA, 1, undefined, 0)), 0), /no side that is up/],
        ['pictures with too few parts', () => readFf7WorldPictures(packLzs(u32(2, 0, 0))), /they are 2 parts/],
        ['a part outside the file', () => readFf7WorldPictures(packLzs(u32(4, 16, 9000, 16, 16))), /part 0 of the World Map's pictures/],
    ])('FF7-05: stops at %s', (_, read, why) => {
        expect(read).toThrow(why);
    });
    it('reads each of a word’s pixels, 4 or 8 bits each', () => {
        const words = emptyVram();
        const table = { tableX: 16, tableY: 500, pageX: 64, pageY: 256 };
        words.set([0x4321, 0x8765], 257 * VRAM.width + 64);
        words.set(Array.from({ length: 256 }, (_, i) => 1000 + i), 500 * VRAM.width + 16);
        const row = (depth: number, n: number): number[] => Array.from({ length: n }, (_, u) => worldColourAt(words, { ...table, depth }, u, 1));
        expect(row(0, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(i => 1000 + i));
        expect(row(1, 4)).toEqual([0x21, 0x43, 0x65, 0x87].map(i => 1000 + i));
        expect(row(2, 2)).toEqual([0x4321, 0x8765]);
    });

    it('gives no colour of another picture put where the ground’s goes', { timeout: WORLD_MS }, () => {
        expect(MADE_COLOURS.peak).not.toBe(31);
        expect(pixel(paint(worldMapBytes(() => meshBytes(PEAK))), 3, 3)).toEqual(red);
    });
});
