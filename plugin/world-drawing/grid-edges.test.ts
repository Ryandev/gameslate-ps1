import { describe, expect, it } from 'vitest';
import { gridRings, straightened } from './grid-edges.js';

const SIDE = 8;
const NEAR = 0.9;
const grid = (is: (x: number, z: number) => boolean) => ({ side: SIDE, kinds: [Uint8Array.from({ length: SIDE * SIDE }, (_, i) => (is(i % SIDE, Math.floor(i / SIDE)) ? 1 : 0))], past: () => 5 });
const isOne = (kind: number): boolean => kind === 1;

describe('the edges of a grid', () => {
    it('SH1-31: keeps the four corners of a square thing, wherever its line began', () => {
        const [ring, ...more] = gridRings(grid((x, z) => x >= 2 && x < 5 && z >= 3 && z < 6), 0, isOne, NEAR);
        expect(more).toEqual([]);
        expect(ring).toHaveLength(1);
        const dots = ring?.[0]?.dots ?? [];
        expect(dots).toHaveLength(5);
        expect(new Set(dots.map(dot => dot.join()))).toEqual(new Set(['2,3', '5,3', '5,6', '2,6']));
    });

    it('SH1-31: gives a hole a ring of its own, and tells what is behind each length', () => {
        const rings = gridRings(grid((x, z) => x < 6 && !(x === 3 && z === 3)), 0, isOne, NEAR);
        /* three sides on the square's edge, one inside it, and the hole */
        expect(rings.map(ring => ring.map(run => run.behind).sort()).sort()).toEqual([[0], [0, 5]]);
    });

    it('SH1-31: makes a stair of spots one slanting line, and leaves a corner that is one', () => {
        expect(straightened([[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3]], NEAR)).toEqual([[0, 0], [3, 3]]);
        expect(straightened([[0, 0], [4, 0], [4, 4]], NEAR)).toEqual([[0, 0], [4, 0], [4, 4]]);
    });
});
