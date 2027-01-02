import { describe, expect, it } from 'vitest';
import { MADE_RED, madeFigure, type MadePart } from './figures.fixtures.js';
import { ff7Figure } from './figures.js';

const QUARTER = 1024;
const SIDE: MadePart = { corners: [[0, 0, 10], [0, 20, 0], [30, 0, 0]], pictured: [0, 1, 2] };
const STILL = [0, 0, 0] as const;
const pointsOf = (file: Uint8Array): number[][][] => ff7Figure(file).map(({ corners }) => corners.map(({ point }) => point.map(n => Math.round(n) + 0)));

describe('Final Fantasy VII: the shapes of its enemies', () => {
    it('FF7-48: a part hangs at the end of its bone’s parent, and turns with it', () => {
        const file = madeFigure([{ parent: 0, length: 100, turn: [0, QUARTER, 0] }, { parent: 0, length: 0, turn: STILL, part: SIDE }]);
        expect(pointsOf(file)).toEqual([[[110, 0, 0], [100, 20, 0], [100, 0, -30]]]);
        /* the same turn, told in fewer bits */
        expect(pointsOf(madeFigure([{ parent: 0, length: 100, turn: [0, QUARTER, 0] }, { parent: 0, length: 0, turn: STILL, part: SIDE }], { key: 4 }))).toEqual(pointsOf(file));
    });

    it('FF7-48: a bone turns about its own Z first, then X, then Y', () => {
        const [face] = pointsOf(madeFigure([{ parent: 0, length: 0, turn: [QUARTER, QUARTER, QUARTER], part: { corners: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], pictured: [0, 1, 2] } }]));
        expect(face).toEqual([[1, 0, 0], [0, 0, 1], [0, -1, 0]]);
        /* a turn the other way is a number below nothing */
        expect(pointsOf(madeFigure([{ parent: 0, length: 0, turn: [0, -QUARTER, 0], part: SIDE }]))[0]?.[0]).toEqual([-10, 0, 0]);
    });

    it('FF7-48: a face has its picture’s colours or one at each corner, and one of four corners is two', () => {
        const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] as const;
        const [first, second, third, fourth] = ff7Figure(madeFigure([{ parent: 0, length: 0, turn: STILL, part: { corners, pictured: [0, 1, 2, 3], coloured: [0, 1, 2, 3] } }]));
        expect([first?.texel(1, 1), first?.texel(0, 1)]).toEqual([MADE_RED, 0]);
        expect([first, second].map(face => face?.corners.map(({ point, light }) => [point[0], point[1], light]))).toEqual([[[0, 0, undefined], [1, 0, undefined], [0, 1, undefined]], [[1, 0, undefined], [1, 1, undefined], [0, 1, undefined]]]);
        expect([third, fourth].map(face => face?.corners.map(({ light }) => light?.[0]))).toEqual([[10, 20, 30], [20, 40, 30]]);
        expect(ff7Figure(madeFigure([{ parent: 0, length: 0, turn: STILL, part: { corners, coloured: [0, 1, 2] } }], { hasPicture: false }))).toHaveLength(1);
    });

    it('FF7-48: refuses a file that isn’t laid out as documented', () => {
        const bone = { parent: 0, length: 0, turn: STILL };
        expect(ff7Figure(madeFigure([bone]))).toEqual([]);
        expect(() => ff7Figure(new Uint8Array(600))).toThrow('no enemy’s shape');
        expect(() => ff7Figure(madeFigure([bone, { ...bone, parent: 2 }, bone]))).toThrow('bone 1 hangs from one that comes after it');
        expect(() => ff7Figure(madeFigure([{ ...bone, part: { corners: [[0, 0, 0]], pictured: [0, 1, 2] } }]))).toThrow('a corner its part hasn’t');
        expect(() => ff7Figure(madeFigure([bone, bone], { cutMotion: 2 }))).toThrow('past the end of its file');
    });
});
