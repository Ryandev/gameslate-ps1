import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { readShBlock, readShPieces, shFloorRuns, shHeightOf } from './block.js';
import { madeUpBlock, madeUpPieces, room } from './world.fixtures.js';

const FLAG = { corners: [[0, 0, 0], [256, 0, 0], [0, -512, 0], [256, -512, 128]], faces: [{ corners: [0, 1, 2, 3], uv: [[1, 2], [3, 4], [5, 6], [7, 9]], material: 1, palette: 3, seeThrough: true }, { corners: [3, 2, 1, 0] }] } as const;

describe('a square of Silent Hill’s world', () => {
    it('SH1-27: reads a piece in metres with y up, and what each face wears', () => {
        const { materials, models } = readShPieces(madeUpPieces({ materials: ['ONE', 'EIGHTLET'], models: { FLAG: [FLAG] } }));
        expect(materials).toEqual(['ONE', 'EIGHTLET']);
        const [part] = models.get('FLAG') ?? [];
        guardNotNull(part, 'the piece has a part');
        expect([...part.corners].map(n => n + 0)).toEqual([0, 0, 0, 1, 0, 0, 0, 2, 0, 1, 2, 0.5]);
        expect([...part.at]).toEqual([0, 1, 2, 3, 3, 2, 1, 0]);
        expect([...part.uv.slice(0, 8)]).toEqual([1, 2, 3, 4, 5, 6, 7, 9]);
        expect([...part.paint]).toEqual([1, 3, -1, 0]);
        expect([...part.seeThrough]).toEqual([1, 0]);
    });

    it('SH1-27: reads where each piece is, turned as the game turns it with y up', () => {
        const block = readShBlock(madeUpBlock({ placed: [
            { name: 'FLAG', turn: [0, 4096, 0, -4096, 0, 0, 0, 2048, 4096], move: [512, -256, 1024] },
            { name: 'FLAG', shared: true },
        ], models: { FLAG: [FLAG] } }));
        const [own, shared] = block.placed;
        expect(own).toMatchObject({ name: 'FLAG', isShared: false, turn: [0, -1, 0, 1, 0, 0, 0, -0.5, 1], move: [2, 1, 4] });
        expect(shared).toMatchObject({ name: 'FLAG', isShared: true, move: [0, 0, 0] });
        expect([...block.pieces.models.keys()]).toEqual(['FLAG']);
    });

    it('SH1-27: knows which floor a spot is on, and how high it is there', () => {
        const flat = room(2, 3, 10, 9, -1);
        const block = readShBlock(madeUpBlock({ ...flat, floors: [{ at: [512, -256, 768], slope: [2048, -4096] }] }));
        const runsAt = shFloorRuns(block, 0);
        expect([runsAt(5), runsAt(1), runsAt(9.5)]).toEqual([[[2, 10]], [], []]);
        const [floor] = block.floors;
        guardNotNull(floor, 'it has a floor');
        /* the file's y grows down: a slope of a half along x goes down by one in two metres */
        expect([shHeightOf(floor, 2, 3), shHeightOf(floor, 4, 3), shHeightOf(floor, 2, 5)]).toEqual([1, 0, 3]);
    });

    it('SH1-27: takes a floor to its square’s edge where it runs on into the next one, for there it has no line', () => {
        const line = (from: readonly [number, number], to: readonly [number, number], sides: readonly [number, number]) => ({ from, to, sides });
        /* a corridor from the left that ends at 16, and all that is below it */
        const edges = [line([-0.3, 26], [16, 26], [1, 0]), line([16, 30], [-0.3, 30], [255, 0]), line([16, 26], [16, 30], [255, 0])];
        const [corridor, below] = [shFloorRuns({ edges }, 0), shFloorRuns({ edges }, 1)];
        expect([20, 28, 35].map(corridor)).toEqual([[], [[0, 16]], []]);
        expect([10, 25].map(below)).toEqual([[[0, 40]], [[0, 40]]]);
        /* on the very line between two floors it is on one of them */
        const halves = [line([40.5, 20], [-0.5, 20], [0, 1])];
        expect([0, 1].map(floor => [10, 20, 30].map(z => shFloorRuns({ edges: halves }, floor)(z).length))).toEqual([[0, 1, 1], [1, 0, 0]]);
        /* a wedge upwards from a corner on the very row: it has nothing there, and what is round it all */
        const wedge = [line([10, 25], [12, 20], [2, 3]), line([12, 20], [14, 25], [2, 3])];
        const total = (floor: number): number => shFloorRuns({ edges: wedge }, floor)(20).reduce((sum, [from, to]) => sum + to - from, 0);
        expect([total(3), total(2)].map(Math.round)).toEqual([0, 40]);
        /* nothing in the middle, open to both sides */
        const apart = shFloorRuns({ edges: [line([10, 0], [10, 40], [255, 0]), line([30, 40], [30, 0], [255, 0])] }, 0);
        expect(apart(20)).toEqual([[0, 10], [30, 40]]);
    });

    it('SH1-27: refuses what isn’t a square or a piece, and a number that leads nowhere', () => {
        const square = madeUpBlock(room(0, 0, 4, 4));
        expect(() => readShBlock(square.map((b, i) => (i === 0 ? 0 : b)))).toThrow('squares');
        expect(() => readShPieces(square)).toThrow('pieces');
        expect(() => readShPieces(madeUpPieces({ models: { FLAG: [{ ...FLAG, faces: [{ corners: [0, 1, 2, 4] }] }] } }))).toThrow('corner');
        expect(() => readShBlock(madeUpBlock({ ...room(0, 0, 4, 4), edges: [[0, 1, 1, 255]] }))).toThrow('on a floor');
        expect(() => readShBlock(madeUpBlock({ ...room(0, 0, 4, 4), edges: [[0, 4, 0, 255]] }))).toThrow('a point');
        expect(() => readShBlock(square.subarray(0, square.length - 30))).toThrow();
    });
});
