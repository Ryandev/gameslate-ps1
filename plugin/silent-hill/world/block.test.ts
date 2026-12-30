import { guardNotNull } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { readShBlock, readShPieces, shFloorsAt, shHeightOf } from './block.js';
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
        expect(shFloorsAt(block, 5, 5)).toEqual([0]);
        expect([shFloorsAt(block, 1, 5), shFloorsAt(block, 5, 9.5)]).toEqual([[], []]);
        const [floor] = block.floors;
        guardNotNull(floor, 'it has a floor');
        /* the file's y grows down: a slope of a half along x goes down by one in two metres */
        expect([shHeightOf(floor, 2, 3), shHeightOf(floor, 4, 3), shHeightOf(floor, 2, 5)]).toEqual([1, 0, 3]);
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
