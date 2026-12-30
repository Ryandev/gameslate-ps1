import { describe, expect, it } from 'vitest';
import { ctAffineOf, ctFieldTileToWorld, ctFrameOf, buildCtFieldLocationMap } from './map.js';
import { ctRoomRules, drawCtRoom, drawCtWorld } from './render.js';
import { roomPackage } from './room.fixture.js';
import { openCtRoomPackage, parseCtRoomLayout } from './room-tiles.js';
import { parseCtFieldRoomGrid } from './terrain.js';

const RED = 0x001f;
const GREEN = 0x03e0;

const SIDE = 16;
const layer = (at: (x: number, y: number) => number): number[] =>
    Array.from({ length: SIDE * SIDE }, (_, i) => at(i % SIDE, i >>> 4));
/** 256 places of the same fact: a run of 0 counts as 256. */
const run = (fact: number): number[] => [fact | 0x80, 0, 0, 0];

/** Blocks 0 to 511, all clear but these: a block of one solid tile in the colours of a row. */
function blocks(solid: Readonly<Record<number, number>>): number[] {
    const out = new Array<number>(4096).fill(0);
    for (const [block, row] of Object.entries(solid))
        for (let q = 0; q < 4; q++) {
            const entry = 0x101 | (row << 10);
            out[Number(block) * 8 + q * 2] = entry & 0xff;
            out[Number(block) * 8 + q * 2 + 1] = entry >>> 8;
        }
    return out;
}
/* tile 0x100 is clear, and 0x101 all colour 1 */
const tilePart = [...new Array<number>(32).fill(0), ...[1, 1, 1, 1, 1, 1, 1, 1].flatMap(() => [0xff, 0]), ...new Array<number>(16).fill(0)];

const MAP_ID = 0x070;
const mapHeaders = new Uint8Array(496 * 14);
mapHeaders[MAP_ID * 14 + 3] = 1; // the second set of colours
mapHeaders.set([2, 3, 9, 5], MAP_ID * 14 + 10); // the part of the room that's used
const colours = new Uint8Array(420);
new DataView(colours.buffer).setUint16(210, RED, true); // row 1, colour 1
new DataView(colours.buffer).setUint16(210 + 30, GREEN, true); // row 2, colour 1
const meta = {
    itemNames: [], techNames: [], chapterLabels: {}, mapHeaders, roomColours: colours,
    chestsByMap: new Map(), exitsByMap: new Map(), overworldEntrances: new Map(),
    readScript: () => new Uint8Array(0),
};

describe('CT-14: a room drawn from its package', () => {
    it("draws each block where its floorplan has it, from the half of the list the place's fact names", () => {
        /* one block of layer 1 at (5, 4), from the second half of the list */
        const layout = [0, 0, 0, 0, 0x03, 0, ...layer((x, y) => (x === 5 && y === 4 ? 7 : 0)), ...layer(() => 0), ...run(0x01)];
        const pkg = openCtRoomPackage(roomPackage({ 0: tilePart, 9: layout, 10: blocks({ [256 + 7]: 2, 7: 1 }) }));
        const grid = parseCtFieldRoomGrid(pkg, MAP_ID, meta);
        const drawn = drawCtRoom(grid, pkg, { mapHeaders, colours });
        if (drawn.kind !== 'drawn') throw new Error(drawn.why);
        const { width, pixels } = drawn.picture;

        const map = buildCtFieldLocationMap({ id: 'a', name: 'A' }, [grid]).location.map;
        const [a, , dx, , d, dy] = map?.layers[0]?.affine ?? [];
        if (a === undefined || dx === undefined || d === undefined || dy === undefined) throw new Error('no transform');
        const colourAt = (tileX: number, tileY: number): number[] => {
            const [x, , z] = ctFieldTileToWorld(tileX, tileY);
            const [px, py] = [Math.floor(((a * x + dx) * width) / 1000), Math.floor(((d * z + dy) * width) / 1000)];
            return [...pixels.subarray((py * width + px) * 4, (py * width + px) * 4 + 4)];
        };
        expect(colourAt(5, 4)).toEqual([0, 255, 0, 255]);
        for (const [x, y] of [[4, 4], [6, 4], [5, 3], [5, 5]] as const) expect(colourAt(x, y)).toEqual([0, 0, 0, 255]);
        /* past the used part of the room: clear */
        expect(colourAt(1, 4)).toEqual([0, 0, 0, 0]);
        expect(colourAt(5, 6)).toEqual([0, 0, 0, 0]);
    });

    it('CT-15: keeps the outline of a room with no pictures, and of the Blackbird\'s wings', () => {
        const layout = [0, 0, 0, 0, 0x03, 0, ...layer(() => 0), ...layer(() => 0), ...run(0)];
        const bare = openCtRoomPackage(roomPackage({ 9: layout }));
        const grid = parseCtFieldRoomGrid(bare, MAP_ID, meta);
        expect(drawCtRoom(grid, bare, { mapHeaders, colours })).toEqual({ kind: 'not_drawn', why: 'the disc holds no pictures for it' });
        const whole = openCtRoomPackage(roomPackage({ 0: tilePart, 9: layout, 10: blocks({}) }));
        expect(drawCtRoom({ ...grid, mapId: 0x16b }, whole, { mapHeaders, colours }).kind).toBe('not_drawn');
        expect(drawCtRoom(grid, whole, { mapHeaders, colours }).kind).toBe('drawn');
    });

    it.each([
        ['a plain room is left alone', { main: 7, sub: 0, math: 0 }, { main: 7, sub: 0, math: 0 }],
        ['mist laid half over the room goes', { main: 5, sub: 2, math: 0x44 }, { main: 3, sub: 0, math: 0 }],
        ['light added whole stays', { main: 5, sub: 2, math: 0x04 }, { main: 5, sub: 2, math: 0x04 }],
        ['cloud in front of the ground goes', { main: 6, sub: 1, math: 0x02 }, { main: 1, sub: 0, math: 0 }],
    ] as const)('CT-14: %s', (_, rules, want) => {
        expect(ctRoomRules(MAP_ID, rules)).toEqual(want);
    });

    it("CT-14: leaves out a layer that hides the ground, by room", () => {
        expect(ctRoomRules(0x01c, { main: 7, sub: 0, math: 0 })).toEqual({ main: 1, sub: 0, math: 0 });
        expect(ctRoomRules(0x01b, { main: 7, sub: 0, math: 0 })).toEqual({ main: 3, sub: 0, math: 0 });
    });
});

describe('CT-34: where the outline has a wall', () => {
    const blank = [0, 0, 0, 0, 0x03, 0, ...layer(() => 0), ...layer(() => 0)];
    /* a room's facts, place by place: its shape, then the levels someone can stand at */
    const roomOf = (at: (x: number, y: number) => readonly [shape: number, levels: number]) => {
        const facts = Array.from({ length: SIDE * SIDE }, (_, i) => at(i % SIDE, i >>> 4)).flatMap(([shape, levels]) => [shape, 0, levels]);
        const { tiles, minX, minY, maxX } = parseCtFieldRoomGrid(openCtRoomPackage(roomPackage({ 9: [...blank, ...facts] })), MAP_ID, meta);
        return (x: number, y: number) => tiles[(y - minY) * (maxX - minX + 1) + x - minX];
    };

    it('is where nobody can stand, though its shape is a floor\'s', () => {
        const kind = roomOf((x, y) => (x === 4 && y === 4 ? [0x01, 0x80] : x === 5 && y === 4 ? [0x00, 0x88] : [0x01, 0x81]));
        expect([kind(4, 4), kind(5, 4), kind(6, 4), kind(4, 5)]).toEqual(['blocked', 'blocked', 'floor', 'floor']);
    });

    it('leaves a ledge or a step as it was, and a wall whose shape says so', () => {
        const kind = roomOf((x, y) => (y !== 4 ? [0, 1] : x === 4 ? [0x64, 0x80] : x === 5 ? [0x5c, 0x80] : [0x04, 1]));
        expect([kind(4, 4), kind(5, 4), kind(6, 4)]).toEqual(['floor', 'stairs', 'blocked']);
    });

    it('says nothing of a room no one can stand in anywhere', () => {
        const kind = roomOf(() => [0x01, 0x80]);
        expect(kind(5, 4)).toBe('floor');
    });
});

describe("a room's layout", () => {
    it('reads three layers of their own sizes, then the facts, single and in runs, and stops where they do', () => {
        const [one, two, three] = [new Array<number>(16 * 32).fill(1), new Array<number>(32 * 16).fill(2), new Array<number>(48 * 16).fill(3)];
        /* one: 1 x 2 sixteens; two: 2 x 1; three: 3 x 1 */
        const raw = Uint8Array.from([0x14, 0x82, 0, 0, 0x25, 0x44, ...one, ...two, ...three, 0x05, 9, 1, 0x80 | 0x06, 9, 2, 3, 0x07, 9, 0]);
        const layout = parseCtRoomLayout(raw);
        expect(layout.layers.map(l => l && [l.width, l.height, l.blocks.length, new Set(l.blocks)])).toEqual([
            [16, 32, 512, new Set([1])],
            [32, 16, 512, new Set([2])],
            [48, 16, 768, new Set([3])],
        ]);
        expect([...layout.facts]).toEqual([5, 6, 6, 6, 7]);
        expect([...layout.standing]).toEqual([1, 2, 2, 2, 0]);
        expect(layout.rules).toEqual({ main: 5, sub: 2, math: 0x44 });
    });
});

describe('CT-14, CT-16: the square a drawing and its floorplan share', () => {
    it('is a whole number of game pixels, with the room in its middle', () => {
        for (const [w, h] of [[256, 224], [1024, 1024], [16, 16], [1536, 1024]] as const) {
            const { sizePx, leftPx, topPx } = ctFrameOf(w, h);
            for (const n of [sizePx, leftPx, topPx]) expect(Number.isInteger(n)).toBe(true);
            expect(leftPx * 2 + w).toBe(sizePx);
            expect(topPx * 2 + h).toBe(sizePx);
            /* the plan keeps its margin */
            expect((Math.min(leftPx, topPx) * 1000) / sizePx).toBeGreaterThanOrEqual(23.9);
        }
        expect(ctAffineOf({ scale: 2, dx: 3, dz: 4 })).toEqual([2, 0, 3, 0, -2, 4]);
    });

    it('CT-16: draws towns over the land, each from its own half of the blocks', () => {
        const tiles = new Uint8Array(0x8000);
        tiles.set(tilePart, 0);
        const at = (block: number, row: number): [number, number] => [block, row];
        const list = new Uint8Array(4096);
        for (const [block, row] of [at(1, 1), at(256 + 1, 2)])
            for (let q = 0; q < 4; q++) list.set([1, row << 2], block * 8 + q * 2);
        const worldColours = new Uint16Array(128);
        worldColours[17] = RED;
        worldColours[33] = GREEN;
        const over = new Uint8Array(96 * 64);
        const land = new Uint8Array(96 * 64).fill(1);
        over[96 + 2] = 1;
        const picture = drawCtWorld({ set: { blocks: list, tiles, planes: 4, colours: worldColours }, land, over });
        const { leftPx, topPx, sizePx } = ctFrameOf(1536, 1024);
        expect(picture.width).toBe(sizePx);
        const colourAt = (x: number, y: number) => {
            const p = ((topPx + y * 16 + 8) * sizePx + leftPx + x * 16 + 8) * 4;
            return [...picture.pixels.subarray(p, p + 4)];
        };
        expect(colourAt(2, 1)).toEqual([255, 0, 0, 255]);
        expect(colourAt(1, 1)).toEqual([0, 255, 0, 255]);
        expect(colourAt(2, 2)).toEqual([0, 255, 0, 255]);
    });
});
