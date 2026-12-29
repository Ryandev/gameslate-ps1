import { describe, expect, it } from 'vitest';
import type { GroundTriangle } from '../height-shading.js';
import { VRAM_H, VRAM_W } from '../psx-gpu.js';
import type { Vec3 } from '../topdown.js';
import { xgPxAt, xgRoomGround } from './map.js';
import type { XgFace } from './mesh.js';
import { paintXgField, XG_HEAD_ROOM, XG_REACH, type XgPainted } from './painted.js';
import type { XgFieldWalkmesh } from './walkmesh.js';

type Square = readonly [x0: number, z0: number, x1: number, z1: number];

/** A field whose ground is level squares, each at a height; `floor` is where the camera and the frame are. */
function fieldOf(...squares: ReadonlyArray<readonly [Square, number]>): XgFieldWalkmesh {
    return {
        fieldId: 14,
        vertices: squares.flatMap(([[x0, z0, x1, z1], y]): Vec3[] => [[x0, 0 - y, z0], [x1, 0 - y, z0], [x0, 0 - y, z1], [x1, 0 - y, z1]]),
        triangles: squares.flatMap((_, i) => [[0, 1, 2], [1, 3, 2]].map(([a = 0, b = 0, c = 0]) => ({ v0: i * 4 + a, v1: i * 4 + b, v2: i * 4 + c, walkable: true, jumpLedge: false }))),
        boundaryEdges: [], groundEdges: [], doorways: [], chests: [], savePoints: [], sells: null,
    };
}

/* one texel of each colour, down a texture's first column; 4, 8 and 15 bits a texel in pages of their own */
const COLOURS = [0x001f, 0x03e0, 0x7c00, 0x7fff, 0x801f, 0x4210, 0x0842];
const [RED, GREEN, BLUE, WHITE, GLASS, GREY, DARK, CLEAR] = [0, 1, 2, 3, 4, 5, 6, 7];
const vram = new Uint16Array(VRAM_W * VRAM_H);
COLOURS.forEach((colour, i) => {
    vram[300 * VRAM_W + i] = colour;
    vram[i * VRAM_W + 512] = i;
    vram[i * VRAM_W + 576] = i;
    vram[i * VRAM_W + 640] = colour;
});
vram[CLEAR * VRAM_W + 512] = CLEAR;
const PAGE = { 4: 8, 8: 9 | (1 << 7), 15: 10 | (2 << 7) } as const;

interface Look { readonly back?: boolean; readonly seeThrough?: boolean; readonly page?: number; readonly flat?: Vec3 }
/** A level square of one colour, its front up unless `back`. */
function square([x0, z0, x1, z1]: Square, y: number, colour: number, { back = false, seeThrough = false, page = PAGE[4], flat }: Look = {}): XgFace {
    const corner = (x: number, z: number) => ({ at: [x, y, z] as Vec3, u: 0, v: colour });
    const corners = [corner(x0, z1), corner(x1, z1), corner(x0, z0), corner(x1, z0)];
    return { corners: back ? [1, 0, 3, 2].flatMap(i => corners[i] ?? []) : corners, page, clut: 300 << 6, colour: flat ?? null, seeThrough };
}

const paint = (room: XgFieldWalkmesh, faces: readonly XgFace[]): XgPainted => {
    const { fit, ground } = xgRoomGround(room);
    const painted = paintXgField(fit, faces, vram, ground);
    if (!painted) throw new Error('no picture');
    return painted;
};
/** The colour at a place in the room, through the transform the Map puts every pin and the player through. */
function at(room: XgFieldWalkmesh, { width, pixels }: XgPainted, x: number, z: number): number[] {
    const [u, v] = xgPxAt(xgRoomGround(room).fit, [x, 0, z]);
    const e = (Math.floor((v * width) / 1000) * width + Math.floor((u * width) / 1000)) * 4;
    return [...pixels.subarray(e, e + 4)];
}
const named = ([r = 0, g = 0, b = 0, a = 0]: readonly number[]): string =>
    a === 0 ? 'nothing' : r > g * 1.5 && r > b * 1.5 ? 'red' : g > r * 1.5 && g > b * 1.5 ? 'green' : b > r * 1.5 && b > g * 1.5 ? 'blue' : 'grey';

const ALL: Square = [0, 0, 1000, 1000];
const HALL = fieldOf([ALL, 0]);

describe("Xenogears' rooms painted", () => {
    it('XG-18: a painted room lies exactly where its outline and its pins do, to the pixel', () => {
        const chest: Square = [300, 600, 340, 640];
        const picture = paint(HALL, [square(ALL, 0, BLUE), square(chest, 1, RED)]);
        const pixel = 1.1 / (xgRoomGround(HALL).fit.scale * (picture.width / 1000));
        const [west, south, east, north] = chest;
        const inside = [[west + pixel, 620], [east - pixel, 620], [320, south + pixel], [320, north - pixel]];
        const outside = [[west - pixel, 620], [east + pixel, 620], [320, south - pixel], [320, north + pixel]];
        expect(inside.map(([x = 0, z = 0]) => named(at(HALL, picture, x, z)))).toEqual(['red', 'red', 'red', 'red']);
        expect(outside.map(([x = 0, z = 0]) => named(at(HALL, picture, x, z)))).toEqual(['blue', 'blue', 'blue', 'blue']);
    });

    it('XG-18: neither a ceiling, a roof nor what stands high over the ground hides it', () => {
        const over = (y: number, back = false): string => named(at(HALL, paint(HALL, [square(ALL, 0, BLUE), square(ALL, y, RED, { back })]), 500, 500));
        expect(over(50, true)).toBe('blue');
        expect(over(XG_HEAD_ROOM + 1)).toBe('blue');
        expect(over(XG_HEAD_ROOM - 1)).toBe('red');
        /* measured from the ground under it, not from the highest in the room */
        const steps = fieldOf([[0, 0, 500, 1000], 0], [[500, 0, 1000, 1000], 600]);
        const picture = paint(steps, [square([0, 0, 500, 1000], 0, BLUE), square([500, 0, 1000, 1000], 600, GREEN), square([0, 0, 500, 1000], 300, RED)]);
        expect([250, 750].map(x => named(at(steps, picture, x, 500)))).toEqual(['blue', 'green']);
    });

    it('XG-18: where floors lie one over the other the highest is drawn, and ground with nothing at its own height shows the lowest thing over it', () => {
        const stacked = fieldOf([ALL, 0], [[0, 0, 500, 1000], 400]);
        const picture = paint(stacked, [square(ALL, 0, BLUE), square([0, 0, 500, 1000], 400, GREEN)]);
        expect([250, 750].map(x => named(at(stacked, picture, x, 500)))).toEqual(['green', 'blue']);
        const platform = paint(HALL, [square([0, 0, 500, 1000], 0, BLUE), square(ALL, 700, RED), square(ALL, 300, GREEN)]);
        expect([250, 750].map(x => named(at(HALL, platform, x, 500)))).toEqual(['blue', 'green']);
    });

    it('XG-19: nothing is painted further past the ground than its reach, and the little that is, is dark and fades', () => {
        const room = fieldOf([[0, 0, 500, 1000], 0]);
        const picture = paint(room, [square([-1000, -1000, 2000, 2000], 0, GREY)]);
        const [on, near, far, past] = [250, 510, 500 + XG_REACH * 0.8, 500 + XG_REACH * 1.2].map(x => at(room, picture, x, 500));
        expect(on?.[3]).toBe(255);
        const brightest = (pixel: number[] | undefined): number => (pixel ?? []).slice(0, 3).reduce((p, q) => Math.max(p, q), 0);
        expect(brightest(near)).toBeLessThan(brightest(on) * 0.5);
        expect(far?.[3]).toBeGreaterThan(0);
        expect(far?.[3]).toBeLessThan((near?.[3] ?? 0) / 2);
        expect(past?.[3]).toBe(0);
    });

    it('XG-19: in a field as wide as a desert too, nothing is painted past the reach', () => {
        const desert = fieldOf([[0, 0, 12_000, 25_000], 0]);
        const { fit } = xgRoomGround(desert);
        const { width, pixels } = paint(desert, [square([-5000, -5000, 30_000, 30_000], 0, GREEN)]);
        const row = (width >> 1) * width;
        const painted = Array.from({ length: width }, (_, x) => x).filter(x => (pixels[(row + x) * 4 + 3] ?? 0) > 0);
        const worldOf = (x: number): number => ((x * 1000) / width - fit.dx) / fit.scale;
        expect(worldOf(painted[0] ?? -1)).toBeGreaterThanOrEqual(0 - XG_REACH);
        expect(worldOf((painted.at(-1) ?? width) + 1)).toBeLessThanOrEqual(12_000 + XG_REACH);
    });

    it('XG-20: a room with less than half of its ground drawn has no picture, and one with more leaves the rest empty', () => {
        const { fit, ground } = xgRoomGround(HALL);
        const upTo = (x: number): XgPainted | null => paintXgField(fit, [square([0, 0, x, 1000], 0, GREEN)], vram, ground);
        expect(upTo(480)).toBeNull();
        const picture = upTo(520);
        expect(picture && [250, 750].map(x => named(at(HALL, picture, x, 500)))).toEqual(['green', 'nothing']);
    });

    it('XG-18: no line is painted: where the ground drops, each side has its own colour up to the edge', () => {
        const steps = fieldOf([[0, 0, 500, 1000], 90], [[500, 0, 1000, 1000], 0]);
        const picture = paint(steps, [square([0, 0, 500, 1000], 90, GREEN), square([500, 0, 1000, 1000], 0, BLUE)]);
        expect(at(steps, picture, 497, 500)).toEqual(at(steps, picture, 200, 500));
        expect(at(steps, picture, 503, 500)).toEqual(at(steps, picture, 800, 500));
    });

    it('XG-18: textures of every depth, plain colours and holes are drawn as the console draws them', () => {
        const seen = (...faces: XgFace[]): string => named(at(HALL, paint(HALL, [square(ALL, 0, BLUE), ...faces]), 500, 500));
        expect(seen(square(ALL, 1, GREEN, { page: PAGE[8] }))).toBe('green');
        expect(seen(square(ALL, 1, GREEN, { page: PAGE[15] }))).toBe('green');
        expect(seen(square(ALL, 1, 0, { flat: [200, 0, 0] }))).toBe('red');
        expect(seen(square(ALL, 1, CLEAR))).toBe('blue');
        /* flat black covers and shows nothing */
        expect(() => paint(HALL, [square(ALL, 0, BLUE), square(ALL, 1, 0, { flat: [0, 0, 0] })])).toThrow('no picture');
    });

    it('XG-18: what can be seen through is mixed with what is under it, in each of the four ways', () => {
        /* the console's 15 bits, before a picture is raised: white stays as it is, so the picture has it for its middle */
        const mixed = (way: number, over: number, under: number): number[] => {
            const patch: Square = [0, 0, 100, 100];
            const picture = paint(HALL, [square(ALL, 0, WHITE), square(patch, 1, under), square(patch, 2, over, { seeThrough: true, page: PAGE[4] | (way << 5) })]);
            return at(HALL, picture, 50, 50).slice(0, 3).map(n => Math.round(n / (255 / 31)));
        };
        expect([0, 1, 2, 3].map(way => mixed(way, GLASS, GREY))).toEqual([[23, 8, 8], [31, 16, 16], [0, 16, 16], [23, 16, 16]]);
        /* a texel without the mark covers, see-through face or not */
        expect(mixed(0, RED, BLUE)).toEqual([31, 0, 0]);
    });

    it('XG-18: a dark room is raised so it can be read, a bright one is left as it is, and white is never pushed over', () => {
        const floor = (colour: number): number => at(HALL, paint(HALL, [square(ALL, 0, colour)]), 500, 500)[0] ?? 0;
        expect(floor(DARK)).toBeGreaterThan(35);
        expect(floor(DARK)).toBeLessThan(60);
        expect(Math.abs(floor(GREY) - (16 * 255) / 31)).toBeLessThan(2);
        expect(floor(WHITE)).toBe(255);
    });

    it('XG-18: a slanting edge of the ground cuts the picture to the pixel', () => {
        const half: GroundTriangle = [[0, 0, 0], [1000, 0, 0], [0, 0, 1000]];
        const { fit } = xgRoomGround(HALL);
        const picture = paintXgField(fit, [square(ALL, 0, GREEN)], vram, [half]);
        if (!picture) throw new Error('no picture');
        const [inside = 0, outside = 0] = [495, 505].map(x => at(HALL, picture, x, 500)[1] ?? 0);
        expect(outside).toBeLessThan(inside * 0.5);
    });
});
