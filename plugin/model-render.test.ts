import { describe, expect, it } from 'vitest';
import { HOME, multiplyTurns, placeIn, placePoint, renderFaces, turnXyz, type ModelFace, type Vec3 } from './model-render.js';

const RED = 0xff0000ff;
const BLUE = 0xffff0000;
const face = (points: readonly [Vec3, Vec3, Vec3], colour: number): ModelFace => ({
    corners: [{ point: points[0], u: 0, v: 0 }, { point: points[1], u: 0, v: 0 }, { point: points[2], u: 0, v: 0 }],
    texel: () => colour,
});
/* a square seen from the front, corner by corner clockwise, at a depth */
const square = (z: number, colour: number, size = 10): ModelFace[] => [
    face([[0, 0, z], [size, 0, z], [0, size, z]], colour),
    face([[size, 0, z], [size, size, z], [0, size, z]], colour),
];
const pixel = (px: Uint8Array, width: number, x: number, y: number): number[] => [...px.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];
const near = (got: Vec3, want: Vec3): void => got.forEach((n, i) => expect(n).toBeCloseTo(want[i] ?? NaN, 6));

describe('CC-12: the model renderer', () => {
    it('CC-12: turns about X, then Y, then Z, each a 4096th', () => {
        const turned = (angles: Vec3, p: Vec3): Vec3 => placePoint({ turn: turnXyz(angles), at: [0, 0, 0] }, p);
        near(turned([1024, 0, 0], [0, 1, 0]), [0, 0, 1]);
        near(turned([0, 1024, 0], [0, 0, 1]), [1, 0, 0]);
        near(turned([0, 0, 1024], [1, 0, 0]), [0, 1, 0]);
        near(turned([1024, 0, 1024], [0, 1, 0]), [0, 0, 1]);
        expect(multiplyTurns(HOME.turn, turnXyz([5, 6, 7]))).toEqual(turnXyz([5, 6, 7]));
    });

    it('CC-12: a bone’s place is in its parent’s', () => {
        const parent = { turn: turnXyz([0, 0, 1024]), at: [100, 0, 0] } as const;
        near(placePoint(placeIn(parent, { turn: HOME.turn, at: [10, 0, 0] }), [1, 0, 0]), [100, 11, 0]);
    });

    it('CC-12: the nearer face covers the farther, in whichever order they come', () => {
        const box = { width: 16, height: 16, margin: 0 };
        for (const faces of [[...square(5, RED), ...square(9, BLUE)], [...square(9, BLUE), ...square(5, RED)]]) {
            expect(pixel(renderFaces(faces, box), 16, 8, 8)).toEqual([255, 0, 0, 255]);
        }
    });

    it('VS-11: of two faces lying on each other the first drawn stays, whole', () => {
        /* the same slanted square, cut along its other diagonal, so rounding differs from sample to sample */
        const [a, b, c, d] = [[0, 0, 0.1], [10, 0, 3.3], [10, 10, 7.7], [0, 10, 4.5]] as const;
        const first = [face([a, b, d], RED), face([b, c, d], RED)];
        const second = [face([a, b, c], BLUE), face([a, c, d], BLUE)];
        const px = renderFaces([...first, ...second], { width: 32, height: 32, margin: 0 });
        expect(px.filter((v, i) => i % 4 === 2 && v > 0)).toHaveLength(0);
        expect(pixel(px, 32, 16, 16)).toEqual([255, 0, 0, 255]);
    });

    it('SPYRO-15: a model’s own light darkens or brightens its colours, from corner to corner, no further than white', () => {
        const lit = (light: Vec3, other = light): number[] => {
            const [first, second] = square(5, 0xff406080);
            const under = (f: ModelFace | undefined): ModelFace[] => (f ? [{ ...f, corners: [{ ...f.corners[0], light }, { ...f.corners[1], light: other }, { ...f.corners[2], light }] }] : []);
            return pixel(renderFaces([...under(first), ...under(second)], { width: 16, height: 16, margin: 0 }), 16, 7, 2);
        };
        expect(lit([128, 128, 128])).toEqual([0x80, 0x60, 0x40, 255]);
        expect(lit([64, 255, 0])).toEqual([0x40, 191, 0, 255]);
        expect(lit([255, 255, 255])[0]).toBe(255);
        const [dark = 0, between = 0] = [lit([0, 0, 0])[0], lit([0, 0, 0], [128, 128, 128])[0]];
        expect([dark, between > 30 && between < 0x80]).toEqual([0, true]);
    });

    it('CC-12: a face seen from behind isn’t drawn, nor a clear texel', () => {
        const [a, b, c] = [[0, 0, 1], [10, 0, 1], [0, 10, 1]] as const;
        const box = { width: 16, height: 16, margin: 0 };
        const behind = renderFaces([...square(5, RED), face([b, a, c], BLUE)], box);
        expect(pixel(behind, 16, 3, 3)).toEqual([255, 0, 0, 255]);
        expect(pixel(renderFaces([...square(5, RED), face([a, b, c], 0)], box), 16, 3, 3)).toEqual([255, 0, 0, 255]);
        expect(pixel(renderFaces([...square(5, RED), face([a, b, c], BLUE)], box), 16, 3, 3)).toEqual([0, 0, 255, 255]);
    });

    it('CC-12: fills the picture but for its margin, centred, and refuses nothing at all', () => {
        const px = renderFaces(square(0, RED), { width: 20, height: 10, margin: 1 });
        const drawn = Array.from({ length: 200 }, (_, i) => i).filter(i => px[i * 4 + 3] === 255);
        expect([Math.min(...drawn.map(i => i % 20)), Math.max(...drawn.map(i => i % 20))]).toEqual([6, 13]);
        expect([Math.floor((drawn[0] ?? 0) / 20), Math.floor((drawn.at(-1) ?? 0) / 20)]).toEqual([1, 8]);
        expect(() => renderFaces([], { width: 4, height: 4, margin: 0 })).toThrow('nothing to draw');
    });

    it('VS-11: shows only the top of a figure, framed by that part and running off the foot', () => {
        /* a head 10 wide and high over feet 40 wide */
        const at = (faces: ModelFace[], dx: number, dy: number): ModelFace[] =>
            faces.map(f => ({ ...f, corners: [f.corners[0], f.corners[1], f.corners[2]].map(c => ({ ...c, point: [c.point[0] + dx, c.point[1] + dy, 0] as const })) as unknown as ModelFace['corners'] }));
        const figure = [...at(square(0, RED), 15, 0), ...at(square(0, BLUE, 40), 0, 10.5)];
        const px = renderFaces(figure, { width: 20, height: 20, margin: 0, shown: 0.2 });
        expect(pixel(px, 20, 10, 1)).toEqual([255, 0, 0, 255]);
        expect(pixel(px, 20, 2, 10)).toEqual([255, 0, 0, 255]);
        expect(pixel(renderFaces(figure, { width: 20, height: 20, margin: 0 }), 20, 2, 10)).toEqual([0, 0, 255, 255]);
    });
});
