/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import { describe, expect, it } from 'vitest';
import { heightAt } from '../height-shading.js';
import { vsGround } from './ground.js';

/* one block a tile: sixteen cells, a signed byte each, rows of x from the lowest z */
type Block = readonly number[];
const NONE = -128;
const level = (steps: number): Block => Array.from({ length: 16 }, () => steps);

/** A collision section of `width` tiles by the rest, each tile its own block and base height. */
function section(width: number, base: number, tiles: ReadonlyArray<{ block: Block; high?: number }>): Uint8Array {
    const height = tiles.length / width;
    const out = new Uint8Array(8 + tiles.length * 4 + tiles.length * 16);
    const view = new DataView(out.buffer);
    [width, height, base, tiles.length].forEach((n, i) => view.setInt16(i * 2, n, true));
    tiles.forEach(({ block, high = 0 }, t) => {
        view.setUint16(8 + t * 2, (high << 11) | t, true);
        /* the ceiling's layer names the first block, whose cells are floor: it must not be read */
        view.setUint16(8 + (tiles.length + t) * 2, 5 << 11, true);
        block.forEach((n, i) => view.setInt8(8 + tiles.length * 4 + t * 16 + i, n));
    });
    return out;
}
const whole = () => 0;
type Ground = ReturnType<typeof vsGround>;
const heightsAt = (g: Ground, x: number, z: number) =>
    g.triangles.map(t => heightAt(t, x, z)).filter(h => h !== null);
const area = (g: Ground) =>
    g.triangles.reduce((sum, [a, b, c]) => sum + Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2, 0);

describe('Vagrant Story ground', () => {
    it('HEIGHT-01, HEIGHT-06: a level tile is two triangles, 16 units a step over the room\'s base', () => {
        /* 3 steps, and 2 x 4 more from the tile's own base: 11 x 16, less -10 x 8 */
        const g = vsGround(section(1, -10, [{ block: level(3), high: 2 }]), whole);
        expect(g.triangles).toHaveLength(2);
        expect(area(g)).toBe(128 * 128);
        expect(new Set(g.triangles.flat().map(v => v[1]))).toEqual(new Set([11 * 16 + 80]));
        /* four cells a side, each at the ground's height */
        expect(g.edges).toHaveLength(16);
        expect(new Set(g.edges.flat().map(v => v[1]))).toEqual(new Set([256]));
    });

    it('HEIGHT-06: a pit, a wall\'s column and a blocked tile are no ground', () => {
        const holed = level(0).map((n, i) => (i === 5 ? NONE : i === 6 ? 127 : n));
        const g = vsGround(section(2, 0, [{ block: holed }, { block: level(0) }]), tx => (tx === 1 ? 5 : 0));
        expect(area(g)).toBe(14 * 32 * 32);
        expect(heightsAt(g, 48, 40)).toEqual([]);
        expect(heightsAt(g, 80, 40)).toEqual([]);
        expect(heightsAt(g, 200, 40)).toEqual([]);
        /* round the tile and round the hole of two cells */
        expect(g.edges).toHaveLength(16 + 6);
    });

    it('a wall\'s column counts the tile\'s own base height too', () => {
        const g = vsGround(section(1, 0, [{ block: level(0).map((n, i) => (i === 0 ? 119 : n)), high: 2 }]), whole);
        expect(area(g)).toBe(15 * 32 * 32);
    });

    it.each([
        [1, [16, 24], [120, 100]],
        [2, [16, 100], [100, 16]],
        [3, [120, 100], [16, 24]],
        [4, [100, 16], [16, 100]],
    ] as const)('HEIGHT-06: a half tile (shape %i) is ground on its own side of the diagonal', (shape, on, off) => {
        const g = vsGround(section(1, 0, [{ block: level(1) }]), () => shape);
        expect(area(g)).toBe((128 * 128) / 2);
        expect(heightsAt(g, on[0], on[1])).toEqual([16]);
        expect(heightsAt(g, off[0], off[1])).toEqual([]);
        /* two sides of four cells, and four cells' diagonals */
        expect(g.edges).toHaveLength(12);
    });

    it('HEIGHT-06: a shape the game has no case for is no ground, nor is a block past the section', () => {
        const tiles = [{ block: level(0) }];
        expect(vsGround(section(1, 0, tiles), () => 6).triangles).toEqual([]);
        expect(vsGround(section(1, 0, tiles), () => 7).triangles).toEqual([]);
        expect(vsGround(section(1, 0, tiles).subarray(0, 8 + 4), whole)).toEqual({ triangles: [], edges: [] });
    });

    it('HEIGHT-06: cells under 64 units apart slope into each other, 64 apart is a ledge', () => {
        const step = (steps: number) => vsGround(section(2, 0, [{ block: level(0) }, { block: level(steps) }]), whole);
        /* 3 steps, 48 units: halfway up where the tiles meet, level a cell away */
        const slope = step(3);
        expect(heightsAt(slope, 127.999, 60)[0]).toBeCloseTo(24, 1);
        expect(heightsAt(slope, 95, 60)[0]).toBeCloseTo(0);
        expect(heightsAt(slope, 161, 60)[0]).toBeCloseTo(48);
        const ledge = step(4);
        expect(ledge.triangles).toHaveLength(4);
        expect(new Set(ledge.triangles.flat().map(v => v[1]))).toEqual(new Set([0, 64]));
        /* one floor beside another, whatever their heights: the ground ends only round both */
        expect(ledge.edges).toHaveLength(24);
        expect(slope.edges).toHaveLength(24);
        /* a ledge inside one tile is as sharp */
        const split = vsGround(section(1, 0, [{ block: level(0).map((_, i) => (i % 4 < 2 ? 0 : 4)) }]), whole);
        expect(new Set(split.triangles.flat().map(v => v[1]))).toEqual(new Set([0, 64]));
    });

    it('a half tile\'s diagonal is an edge beside a whole tile too', () => {
        const g = vsGround(section(2, 0, [{ block: level(0) }, { block: level(0) }]), tx => (tx === 0 ? 1 : 0));
        /* the half's 8 sides and 4 diagonals, and the whole tile's 16: they meet at a corner only */
        expect(g.edges).toHaveLength(28);
    });
});
