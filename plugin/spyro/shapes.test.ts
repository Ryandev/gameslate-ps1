import { describe, expect, it } from 'vitest';
import { PLAIN } from '../model-render.js';
import { openSpyroSlot } from './level-file.js';
import { madeFile, madeLevel, madePictures, madeShape, madeThings, madeWorld, PICTURE_PAGE, type Corner, type MadeSide } from './level.fixtures.js';
import { spyroShapeFaces, spyroShineOf, type SpyroPose } from './shapes.js';
import { spyroThings } from './things.js';
import { SPYRO_FIRST } from './formats.js';

const CLUT = (256 << 6) | 32;
const FOUR: readonly Corner[] = [[40, 0, 10], [120, 0, 10], [40, 80, 10], [120, 80, 10]];
const shapeOf = (sides: readonly MadeSide[], lights?: readonly number[]): Uint8Array => madeShape({ frames: [{ corners: FOUR }], sides, ...(lights ? { lights } : {}) });
const facesOf = (file: Uint8Array, pose: Partial<SpyroPose> = {}) => spyroShapeFaces(file, madePictures(), { moves: 1, frame: 0, ...pose });
const points = (file: Uint8Array, pose?: Partial<SpyroPose>) => facesOf(file, pose).map(({ corners }) => corners.map(({ point }) => point));

describe('SPYRO-15: the shape of a thing', () => {
    it('SPYRO-15: a level’s file gives each shape by the kind of thing it is of, and not the player’s', () => {
        const [one, two] = [shapeOf([{ corners: [0, 1, 2] }]), shapeOf([{ corners: [1, 2, 3] }])];
        const file = madeFile(12, madeWorld(madeLevel()), madeThings([0, 0, 0], []), new Map([[121, one], [314, two]]));
        const shapes = openSpyroSlot((offset, length) => file.slice(offset, offset + length), 12).shapes();
        expect([...shapes.keys()]).toEqual([121, 314]);
        expect([121, 314].map(kind => points(shapes.get(kind) ?? new Uint8Array()))).toEqual([points(one), points(two)]);
    });

    it('SPYRO-15: three corners are one face, and four are two that are wound the same way', () => {
        const [a, b, c, d] = FOUR;
        expect(points(shapeOf([{ corners: [0, 1, 2] }]))).toEqual([[a, b, c]]);
        expect(points(shapeOf([{ corners: [0, 2, 1, 3] }]))).toEqual([[a, b, c], [c, b, d]]);
    });

    it('SPYRO-15: a face for both sides is there twice, and a hidden one or a flat sign not at all', () => {
        const [a, b, c] = FOUR;
        expect(points(shapeOf([{ corners: [0, 1, 2], flags: 8 }, { corners: [0, 1, 2], flags: 1 }]))).toEqual([[a, b, c], [a, c, b]]);
        /* a sign is five words, whatever is in them */
        const sign: MadeSide = { corners: [0, 1, 2, 3], flags: 4 };
        const file = shapeOf([sign, { corners: [0, 0, 1] }, { corners: [0, 1, 2] }]);
        expect(points(file)).toEqual([[a, b, c]]);
    });

    it('SPYRO-15: a corner can be a step from the one before', () => {
        const file = madeShape({ frames: [{ corners: [[40, 80, 10], [120, 80, 10]], steps: [[-6, 10, 20], [4, -8, -30]] }], sides: [{ corners: [1, 2, 3] }] });
        expect(points(file)).toEqual([[[120, 82, 10], [114, 92, 30], [118, 84, 0]]]);
    });

    it('SPYRO-15: each frame has its own corners, and can have another face in place of one', () => {
        const up = FOUR.map(([x, y, z]): Corner => [x, y + 40, z]);
        /* the first word of the first face, behind the list's own length */
        const file = madeShape({ frames: [{ corners: FOUR }, { corners: up, faceWord: [4, (1 << 22) | (3 << 13) | (2 << 4)] }], sides: [{ corners: [0, 1, 2] }] });
        expect(points(file, { frame: 1 })).toEqual([[up[1], up[3], up[2]]]);
        expect(points(file)).toEqual([[FOUR[0], FOUR[1], FOUR[2]]]);
        expect(() => points(file, { frame: 2 })).toThrow('no frame 2');
        expect(() => points(file, { moves: 2 })).toThrow('no move 2');
        expect(() => points(file, { moves: 0 })).toThrow('no frame');
    });

    it('SPYRO-15: a face has its picture from the level’s own memory, and the light of each corner', () => {
        const at = [[0, 0], [31, 0], [0, 31], [31, 31]] as const;
        const [face, plain] = facesOf(shapeOf([{ corners: [0, 1, 2], lights: [0, 1, 1], picture: { at, clut: CLUT, page: PICTURE_PAGE } }, { corners: [0, 1, 2] }], [0x302010, 0xff8040]));
        expect(face?.corners.map(({ u, v }) => [u, v])).toEqual([[0, 0], [31, 0], [0, 31]]);
        expect(face?.corners.map(({ light }) => light)).toEqual([[0x10, 0x20, 0x30], [0x40, 0x80, 0xff], [0x40, 0x80, 0xff]]);
        expect([[0, 0], [31, 0], [0, 31], [32, 0]].map(([u = 0, v = 0]) => face?.texel(u, v))).toEqual([0xff0000ff, 0xff00ff00, 0xffff0000, 0]);
        /* one with no picture is its light alone */
        expect(plain?.texel(5, 5)).toBe(((255 << 24) | (PLAIN << 16) | (PLAIN << 8) | PLAIN) >>> 0);
    });

    it('SPYRO-15: of a face added to what is behind it only the bright dots are drawn', () => {
        const ADDED = 0x20;
        const dots = (page: number, isMixed: boolean) => {
            const [face] = facesOf(shapeOf([{ corners: [0, 1, 2], picture: { at: [[0, 0], [31, 0], [0, 31]], clut: CLUT, page, isMixed } }]));
            return [face?.texel(0, 0), face?.texel(9, 9)].map(dot => dot !== 0);
        };
        expect([dots(PICTURE_PAGE | ADDED, true), dots(PICTURE_PAGE | ADDED, false), dots(PICTURE_PAGE, true)]).toEqual([[true, false], [true, true], [true, true]]);
    });

    it('SPYRO-15: refuses a picture outside the level’s own half of the memory', () => {
        expect(() => facesOf(shapeOf([{ corners: [0, 1, 2], picture: { at: [], clut: CLUT, page: 3 } }]))).toThrow('lies at 192,0');
    });
});

describe('SPYRO-16: armour', () => {
    const shine = { clut: CLUT, page: PICTURE_PAGE, isDome: false };
    const ARMOUR = 4;
    it('SPYRO-16: a shining face wears the picture of light by which way each corner lies, and only on a thing that shines', () => {
        const file = madeShape({ frames: [{ corners: [[0, 0, 100], [100, 0, 0], [0, -100, 0]] }], sides: [{ corners: [0, 1, 2], flags: ARMOUR }] });
        const laid = (pose: Partial<SpyroPose>) => facesOf(file, pose)[0]?.corners.map(({ u, v }) => [Math.round(u), Math.round(v)]);
        /* in front, a quarter round, and straight up, where the way round is nothing */
        expect(laid({ shine })).toEqual([[0, 64], [32, 64], [expect.any(Number), 0]]);
        expect(laid({ shine: { ...shine, isDome: true } })).toEqual([[127, 64], [64, 127], [64, 64]]);
        expect(laid({})).toEqual([[0, 0], [0, 0], [0, 0]]);
    });

    it('SPYRO-16: a face over the seam of the light goes on past it, and doesn’t run back through all of it', () => {
        const file = madeShape({ frames: [{ corners: [[-20, 0, 100], [20, 0, 100], [20, -20, 100]] }], sides: [{ corners: [0, 1, 2], flags: ARMOUR }] });
        const across = facesOf(file, { shine })[0]?.corners.map(({ u }) => u) ?? [];
        expect(Math.max(...across) - Math.min(...across)).toBeLessThan(10);
        expect(Math.min(...across)).toBeGreaterThan(120);
    });

    it('SPYRO-16: whether a thing shines, and with what, is read from what stands in the level', () => {
        const file = madeThings([0, 0, 0], [{ type: 1, at: [0, 0, 0], pose: [3, 7] }, { type: 1, at: [0, 0, 0], pose: [0, 0, 1] }, { type: 1, at: [0, 0, 0], pose: [0, 0, 2] }]);
        new DataView(file.buffer).setUint32(0x80, CLUT << 16, true);
        new DataView(file.buffer).setUint32(0x84, PICTURE_PAGE << 16, true);
        const { things } = spyroThings(file, SPYRO_FIRST);
        expect(things.map(({ moves, frame }) => [moves, frame])).toEqual([[3, 7], [0, 0], [0, 0]]);
        expect(things.map(thing => spyroShineOf(file, thing))).toEqual([undefined, shine, { ...shine, isDome: true }]);
    });
});
