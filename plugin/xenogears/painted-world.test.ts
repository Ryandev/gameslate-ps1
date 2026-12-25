import { describe, expect, it } from 'vitest';
import type { XgDiscFs } from './addresses.js';
import { packXg } from './fake-field.js';
import { xgPxAt, type XgNorthUpFit } from './map.js';
import { paintXgWorld } from './painted-world.js';

const RED = 0x001f;
const GREEN = 0x03e0;
const BLUE = 0x7c00;
const WHITE = 0x7fff;
const GROUND = 52;

/** The ground's textures: the first tile of the first page, a colour a quarter, and the second tile all of the first colour. */
function pictures(): Uint8Array {
    const [across, down] = [256, 16];
    const colours = 12 + 512;
    const tim = new Uint8Array(8 + colours + 12 + across * down);
    const view = new DataView(tim.buffer);
    view.setUint32(0, 0x10, true);
    view.setUint32(4, 9, true);
    const block = (at: number, bytes: number, ...where: number[]): void => {
        view.setUint32(at, bytes, true);
        where.forEach((n, i) => view.setUint16(at + 4 + i * 2, n, true));
    };
    block(8, colours, 0, 0x1e0, 256, 1);
    [RED, GREEN, BLUE, WHITE].forEach((c, i) => view.setUint16(8 + 12 + i * 2, c, true));
    block(8 + colours, 12 + across * down, 0x200, 0, across / 2, down);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) tim[8 + colours + 12 + y * across + x] = (y >= 8 ? 2 : 0) + (x >= 8 ? 1 : 0);
    const archive = new Uint8Array(8 + tim.length);
    new DataView(archive.buffer).setUint32(0, 1, true);
    new DataView(archive.buffer).setUint32(4, 8, true);
    archive.set(tim, 8);
    return packXg(archive);
}

describe("Xenogears' World Map painted", () => {
    it('XG-22: each square of the world has its own tile, turned as the disc says, where the outline has it', () => {
        const ground = new Uint8Array(256 * 2048);
        const word = (sector: number, cell: number, square: number, value: number): void =>
            new DataView(ground.buffer).setUint32(sector * 2048 + cell * 0x144 + square * 4, value, true);
        /* the first block's squares: as it is, turned over sideways, upside down, and the second tile */
        [0, 0x2000, 0x4000, 0x1_0000].forEach((value, i) => word(0, 0, i, value));
        /* the block to the right, its lower right cell, second row and column */
        word(1, 3, 9 + 1, 0x6000);
        const disc: XgDiscFs = { discNumber: 1, fatCount: 0, fileEntry: () => null, fileSize: () => 0, readFile: (_, file) => (file === GROUND ? ground : pictures()) };
        /* close up: a square, 128 of the world's units, is 32 pixels */
        const fit: XgNorthUpFit = { scale: 0.25, dx: 10, dz: 10 };
        const { width, pixels } = paintXgWorld(disc, fit);
        const tile = (sx: number, sy: number): string =>
            [[32, 32], [96, 32], [32, 96], [96, 96]].map(([x = 0, z = 0]) => {
                const [u, v] = xgPxAt(fit, [sx * 128 + x, 0, 0 - (sy * 128 + z)]);
                const e = (Math.floor(v) * width + Math.floor(u)) * 4;
                const [r = 0, g = 0, b = 0] = pixels.subarray(e, e + 4);
                return r > 200 && g > 200 && b > 200 ? 'w' : r > g && r > b ? 'r' : g > b ? 'g' : 'b';
            }).join('');
        expect([tile(0, 0), tile(1, 0), tile(2, 0), tile(3, 0)]).toEqual(['rgbw', 'grwb', 'bwrg', 'rrrr']);
        expect(tile(16 + 8 + 1, 8 + 1)).toBe('wbgr');
        /* past the world there is nothing */
        expect(pixels[3]).toBe(0);
    });
});
