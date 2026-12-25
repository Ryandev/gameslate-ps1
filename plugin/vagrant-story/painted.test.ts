import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { GroundTriangle } from '../height-shading.js';
import { VRAM_H, VRAM_W } from '../psx-gpu.js';
import type { Vec3 } from '../topdown.js';
import { buildVsAreaMap, fitNorthUp } from './map.js';
import type { MeshFace } from './mesh.js';
import type { VsRoomFloorplan } from './mpd.js';
import { paintRoom, VS_HEAD_ROOM, type PaintedRoom } from './painted.js';

/** Flat ground from one corner to the other, y up. */
const flat = (x0: number, z0: number, x1: number, z1: number, y = 0): GroundTriangle[] => [
    [[x0, y, z0], [x1, y, z0], [x0, y, z1]],
    [[x1, y, z0], [x1, y, z1], [x0, y, z1]],
];

/* one texel of each colour, down the texture's first column; the glasses can be seen through */
const [RED, GREEN, BLUE, WHITE, GLASS, HALF, BLACK, GREEN_GLASS] = [0, 1, 2, 3, 4, 5, 6, 7];
const vram = new Uint16Array(VRAM_W * VRAM_H);
[0x001f, 0x03e0, 0x7c00, 0x7fff, 0x801f, 0x4210, 0x8000, 0x83e0].forEach((colour, i) => {
    vram[300 * VRAM_W + i] = colour;
    vram[i * VRAM_W + 512] = i;
});

type Square = readonly [number, number, number, number];
/** A level square of one colour, its front up unless `back`. */
function square([x0, z0, x1, z1]: Square, y: number, colour: number, o: { back?: boolean; shared?: boolean; light?: number; seeThrough?: boolean } = {}): MeshFace {
    const light = o.light ?? 64;
    const corner = (x: number, z: number) => ({ at: [x, y, z] as Vec3, u: 0, v: colour, rgb: [light, light, light] as Vec3 });
    const corners = [corner(x0, z1), corner(x1, z1), corner(x0, z0), corner(x1, z0)];
    return { corners: o.back ? [1, 0, 3, 2].flatMap(i => corners[i] ?? []) : corners, page: 8, clut: 300 << 6, seeThrough: o.seeThrough ?? false, shared: o.shared ?? false };
}

/** A room 8 tiles square whose ground is `ground`. */
const room = (ground: GroundTriangle[], edges: [Vec3, Vec3][] = []): VsRoomFloorplan => ({
    mpdId: 25, sceneId: 1, isWorkshop: false, width: 8, height: 8,
    lowerTiles: Array.from({ length: 64 }, (_, i): [number, number] => [i % 8, i >> 3]), upperTiles: [], wallSegments: [],
    ground: () => ({ triangles: ground, edges }), doors: [],
    chests: [{ chestFlagIndex: 3, position: [208, 0, 720] }], items: [],
});

const paint = (r: VsRoomFloorplan, faces: MeshFace[]): PaintedRoom => paintRoom(fitNorthUp(r), faces, vram, r.ground());

/** The colour at a place in the room, through the transform the Map puts every pin and the player through. */
function at(r: VsRoomFloorplan, { width, pixels }: PaintedRoom, x: number, z: number): number[] {
    const [a, b, dx, c, d, dy] = buildVsAreaMap({ id: 'wine-cellar', name: 'Wine Cellar' }, [r], new Map()).location.map?.layers[0]?.affine ?? [0, 0, 0, 0, 0, 0];
    const k = width / 1000;
    const e = (Math.floor((c * x + d * z + dy) * k) * width + Math.floor((a * x + b * z + dx) * k)) * 4;
    return [...pixels.subarray(e, e + 4)];
}
const named = ([r = 0, g = 0, b = 0, a = 0]: number[]): string =>
    a === 0 ? 'nothing' : r > g * 2 && r > b * 2 ? 'red' : g > r * 2 && g > b * 2 ? 'green' : b > r * 2 && b > g * 2 ? 'blue' : 'grey';

const ALL: Square = [0, 0, 1024, 1024];

describe("Vagrant Story's rooms painted", () => {
    it('VS-14: a painted room lies exactly where its outline and its pins do', () => {
        const r = room(flat(...ALL));
        const [x = 0, , z = 0] = r.chests[0]?.position ?? [];
        const cell: Square = [x - 16, z - 16, x + 16, z + 16];
        const picture = paint(r, [square(ALL, 0, BLUE), square(cell, 1, RED), square([704, 192, 736, 224], 1, GREEN)]);
        expect([named(at(r, picture, x, z)), named(at(r, picture, 720, 208)), named(at(r, picture, 512, 512))]).toEqual(['red', 'green', 'blue']);
        /* to the pixel: the chest's cell starts and ends where the outline has it */
        const pixel = 1.1 / (fitNorthUp(r).scale * (picture.width / 1000));
        const [west, south, east, north] = cell;
        const inside = [at(r, picture, west + pixel, z), at(r, picture, east - pixel, z), at(r, picture, x, south + pixel), at(r, picture, x, north - pixel)];
        const outside = [at(r, picture, west - pixel, z), at(r, picture, east + pixel, z), at(r, picture, x, south - pixel), at(r, picture, x, north + pixel)];
        expect(inside.map(named)).toEqual(['red', 'red', 'red', 'red']);
        expect(outside.map(named)).toEqual(['blue', 'blue', 'blue', 'blue']);
    });

    it('VS-14: neither a ceiling nor what stands high over the ground hides it', () => {
        const r = room(flat(...ALL));
        const over = (y: number, back = false): string => named(at(r, paint(r, [square(ALL, 0, BLUE), square(ALL, y, RED, { back })]), 512, 512));
        expect(over(100, true)).toBe('blue');
        expect(over(VS_HEAD_ROOM + 1)).toBe('blue');
        expect(over(VS_HEAD_ROOM - 1)).toBe('red');
        /* measured from the ground under it, not from the highest in the room */
        const hall = room([...flat(0, 0, 512, 1024), ...flat(512, 0, 1024, 1024, 640)]);
        const picture = paint(hall, [square([0, 0, 512, 1024], 0, BLUE), square([512, 0, 1024, 1024], 640, GREEN), square([0, 0, 512, 1024], 300, RED)]);
        expect(named(at(hall, picture, 256, 512))).toBe('blue');
    });

    it('VS-15: nothing is painted further than two cells past the ground, so a place the outline leaves out stays out', () => {
        const r = room(flat(0, 0, 512, 1024));
        const picture = paint(r, [square(ALL, 0, GREEN)]);
        expect([500, 560, 590, 800].map(x => named(at(r, picture, x, 512)))).toEqual(['green', 'green', 'nothing', 'nothing']);
        /* and the little that is, is dark: the room's edge is plain */
        expect(at(r, picture, 560, 512)[1] ?? 255).toBeLessThan((at(r, picture, 300, 512)[1] ?? 0) * 0.5);
    });

    it('VS-15, VS-16: a slanting wall cuts the ground to the pixel: bright on this side, dark on the other, in a pit too', () => {
        const half: GroundTriangle = [[0, 0, 0], [1024, 0, 0], [0, 0, 1024]];
        const cells = Array.from({ length: 32 }, (_, i): GroundTriangle[] => {
            const [x, z] = [i * 32, (31 - i) * 32];
            const crossed: GroundTriangle = [[x, 0, z], [x + 32, 0, z], [x, 0, z + 32]];
            return z === 0 ? [crossed] : [crossed, ...flat(x, 0, x + 32, z)];
        }).flat();
        for (const ground of [[half], cells]) {
            const r = room(ground);
            const drawn = paint(r, [square(ALL, 0, GREEN)]);
            const [inside = 0, outside = 0] = [500, 524].map(x => at(r, drawn, x, 512)[1] ?? 0);
            expect(inside).toBeGreaterThan(80);
            expect(outside).toBeLessThan(inside * 0.5);
            /* and a pit's tint stops at the wall */
            const pit = paint(r, []);
            expect([500, 524].map(x => at(r, pit, x, 512)[3])).toEqual([255, 0]);
        }
    });

    it("VS-14, VS-15: what every zone shares, the mist, the dark and the doors' arrows, isn't painted", () => {
        const r = room(flat(...ALL));
        expect(named(at(r, paint(r, [square(ALL, 0, BLUE), square(ALL, 40, RED, { shared: true })]), 512, 512))).toBe('blue');
    });

    it('VS-16: ground the game draws only the dark on is a dark tint, neither a hole nor black', () => {
        const r = room([...flat(0, 0, 512, 1024, 640), ...flat(512, 0, 1024, 1024)]);
        const picture = paint(r, [square([0, 0, 512, 1024], 640, WHITE), square([512, 0, 1024, 1024], 0, WHITE, { shared: true })]);
        const pit = at(r, picture, 900, 512);
        expect(pit[3]).toBe(255);
        expect(Math.min(...pit)).toBeGreaterThan(20);
        expect(Math.max(...pit.slice(0, 3))).toBeLessThan(80);
        /* the same where the room paints its own black */
        expect(at(r, paint(r, [square(ALL, 0, BLACK)]), 900, 512)).toEqual(pit);
    });

    it('VS-14: every ledge drops a shadow on its low side, and no line is painted', () => {
        const ground = [...flat(0, 0, 512, 1024, 128), ...flat(512, 0, 1024, 1024)];
        const faces = [square([0, 0, 512, 1024], 128, GREEN), square([512, 0, 1024, 1024], 0, GREEN)];
        const r = room(ground, [[[0, 0, 512], [1024, 0, 512]]]);
        const picture = paint(r, faces);
        const green = (x: number): number => at(r, picture, x, 300)[1] ?? 0;
        expect(green(516)).toBeLessThan(green(800) * 0.6);
        expect(green(510)).toBe(green(200));
        expect(Buffer.compare(picture.pixels, paint(room(ground), faces).pixels)).toBe(0);
    });

    it("VS-14: the game's light is raised where it is dark, and the console's plain light leaves a texture as it is", () => {
        const r = room(flat(...ALL));
        const lit = (light: number): number => at(r, paint(r, [square(ALL, 0, WHITE, { light })]), 512, 512)[0] ?? 0;
        expect(lit(0)).toBeGreaterThan(35);
        expect(lit(64)).toBeGreaterThan(200);
        expect(lit(64)).toBeLessThan(250);
        expect(Math.abs((at(r, paint(r, [square(ALL, 0, HALF, { light: 128 })]), 512, 512)[0] ?? 0) - 131)).toBeLessThan(3);
    });

    it('VS-14: what can be seen through is mixed with what is under it', () => {
        const r = room(flat(...ALL));
        const [red = 0, , blue = 0] = at(r, paint(r, [square(ALL, 20, GLASS, { seeThrough: true }), square(ALL, 0, BLUE)]), 512, 512);
        expect(red).toBeGreaterThan(50);
        expect(Math.abs(red - blue)).toBeLessThan(3);
        /* two panes, whichever comes first: both are seen */
        const panes = [square(ALL, 40, GLASS, { seeThrough: true }), square(ALL, 20, GREEN_GLASS, { seeThrough: true })];
        const through = at(r, paint(r, [square(ALL, 0, BLUE), ...panes]), 512, 512);
        expect(Math.min(...through)).toBeGreaterThan(20);
        /* the page says how it's mixed: here, added */
        const [added = 0, , whole = 0] = at(r, paint(r, [{ ...square(ALL, 20, GLASS, { seeThrough: true }), page: 8 | (1 << 5) }, square(ALL, 0, BLUE)]), 512, 512);
        expect(added).toBeGreaterThan(red * 1.8);
        expect(whole).toBeGreaterThan(blue * 1.8);
    });

    it('VS-14: one made-up room comes out to the byte as it did before the painter was shared with another game', () => {
        const slant = (y: number, seeThrough: boolean): MeshFace => {
            const corner = (x: number, up: number, z: number, u: number, v: number, light: number) => ({ at: [x, up, z] as Vec3, u, v, rgb: [light, 70, 128 - light] as Vec3 });
            return { corners: [corner(90, y, 930, 0, 0, 20), corner(870, y + 90, 1000, 0, 8, 120), corner(40, y, 60, 0, 3, 60), corner(990, y + 30, 130, 0, 6, 90)], page: 8, clut: 300 << 6, seeThrough, shared: false };
        };
        const r = room([...flat(0, 0, 512, 1024, 128), ...flat(512, 0, 1024, 1024)]);
        const triangle = slant(150, false);
        const faces = [slant(20, false), slant(60, true), { ...triangle, corners: triangle.corners.slice(0, 3) }, square([200, 200, 700, 600], 40, WHITE), square(ALL, 100, RED, { back: true })];
        const { pixels } = paint(r, faces);
        expect(new Set(pixels).size).toBeGreaterThan(100);
        /* worked out with the painter of 0.4.48; a change to how the rooms look changes it */
        expect(createHash('sha256').update(pixels).digest('hex')).toBe('0152c9f3e62cd92b3de768d0f4f4880bb0a5f602120c6070fe45a35518f6534b');
    });
});
