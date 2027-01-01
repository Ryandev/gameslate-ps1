import { guardNotNull, LocationMetaSchema, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { bof4Assets, bof4Parts, buildBof4Part } from './assets.js';
import { BOF4_CELL, Bof4Block, cornersOfPicture } from './block.js';
import { VRAM_W } from '../psx-gpu.js';
import { Bof4Disc } from './disc.js';
import { readEmi } from './emi.js';
import { blockBytes, discOf, DOWN, emi, EXIT, mapBytes, OPEN, UP, WALL, type MadeUpFloor } from './files.fixtures.js';
import { isBof4StepOpen, readBof4Ground } from './ground.js';
import { bof4Edges, bof4Triangles } from './outline.js';
import { paintBof4Floor } from './paint.js';
import { BOF4_LEFT_OUT, BOF4_PLACES, bof4IdOf, bof4PlaceOf, bof4Room } from './places.js';
import { bof4MapName, bof4MapOf } from './map-number.js';
import { bof4Vram } from './textures.js';

const [o, W, X] = [OPEN, WALL, EXIT];
/** Four tiles by two: a ledge two cells high on the right, a wall down the middle but for its last row. */
const YARD: MadeUpFloor = {
    tiles: [[0, 0, 0, 4], [0, 0, 0, 4]],
    cells: [
        [X, o, o, W, o, o, o, o],
        [X, o, o, W, o, o, o, o],
        [o, o, o, W, o, o, o, o],
        [o, o, o, o, o, o, o, o],
    ],
    roofs: [{ x: 2, z: 1, height: 6 }, { x: 7, z: 1, height: 10 }],
};
const blockOf = (...sections: readonly (readonly MadeUpFloor[])[]): Bof4Block => new Bof4Block('made up', blockBytes(sections));
function levelsOf(block: Bof4Block, starts: readonly { x: number; z: number }[]) {
    const [section] = block.sections();
    guardNotNull(section, 'no section');
    return { section, levels: readBof4Ground(block, section, starts) };
}
const rowsOf = ({ walked, width }: { walked: Uint8Array; width: number }): string[] =>
    Array.from({ length: walked.length / width }, (_, z) => [...walked.subarray(z * width, (z + 1) * width)].join(''));

describe('BOF4-02: where one can walk', () => {
    it('goes round a wall and not up a ledge higher than a step', () => {
        const { levels: [ground] } = levelsOf(blockOf([YARD]), [{ x: 0, z: 0 }]);
        guardNotNull(ground, 'no ground');
        expect(rowsOf(ground)).toEqual(['11101100', '11101100', '11101100', '11111100']);
        expect(ground.slopes[7]).toMatchObject({ height: 2, acrossX: 0, acrossZ: 0 });
    });

    it('comes to every open cell where nothing says how one comes in', () => {
        const { levels: [ground] } = levelsOf(blockOf([YARD]), []);
        guardNotNull(ground, 'no ground');
        expect(rowsOf(ground)).toEqual(['11101111', '11101111', '11101111', '11111111']);
    });

    it('takes a stair to the floor above', () => {
        const flat = [[0, 0], [0, 0]];
        /* up to the right (way 1), and on the floor above a stair down to the left (way 3) */
        const below: MadeUpFloor = { tiles: flat, cells: [[o, UP | 1, UP | 1, W], [W, W, W, W], [W, W, W, W], [W, W, W, W]] };
        const above: MadeUpFloor = { tiles: [[4, 4], [4, 4]], cells: [[W, DOWN | 3, DOWN | 3, o], [W, W, W, o], [W, W, W, W], [W, W, W, W]] };
        const { levels } = levelsOf(blockOf([below, above]), [{ x: 0, z: 0 }]);
        expect(levels.map(rowsOf)).toEqual([['1100', '0000', '0000', '0000'], ['0011', '0001', '0000', '0000']]);
    });

    it('takes no stair to where there is no ground, and starts on a floor of its own where one is named', () => {
        const flat = [[0, 0], [0, 0]];
        const below: MadeUpFloor = { tiles: flat, cells: [[o, UP | 1, UP | 1, W], [W, W, W, W], [W, W, W, W], [W, W, W, o]] };
        const above: MadeUpFloor = { tiles: [[4, NaN], [4, 4]], cells: [[W, W, DOWN | 3, o], [W, W, W, W], [W, W, W, W], [W, W, W, o]] };
        const block = blockOf([below, above]);
        const { section, levels } = levelsOf(block, [{ x: 0, z: 0 }]);
        expect(levels.map(({ walked }) => walked.includes(1))).toEqual([true, false]);
        expect(readBof4Ground(block, section, [{ x: 3, z: 3, floor: 1 }]).map(rowsOf)).toEqual([['0000', '0000', '0000', '0000'], ['0000', '0000', '0000', '0001']]);
    });

    it('stands on a thing that can be stood on, over the ground under it', () => {
        const [cells, tiles] = [[[o, o], [o, o]], [[0]]];
        const heightOn = (isGround: boolean) => levelsOf(blockOf([{ cells, tiles, roofs: [{ x: 0, z: 0, height: 1, isGround }] }]), []).levels[0]?.slopes[0]?.height;
        expect([heightOn(true), heightOn(false)]).toEqual([0.5, 0]);
    });

    it.each([[0, 0, true], [0, 0x10, false], [0, 0x45, false], [0x2f, 0xa1, false], [0xa1, 0x2f, false], [0x2f, 0xb1, true], [0x20, 0x21, false], [0x20, 0x22, true], [0, 0xa3, false]])(
        'from a cell of %i to one of %i: %s', (from, to, isOpen) => expect(isBof4StepOpen(from, to)).toBe(isOpen));
});

describe('BOF4-03: a floor from above', () => {
    const at = ({ width, pixels }: { width: number; pixels: Uint8Array }, x: number, y: number): number[] => [...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];

    it('leaves out what is over a head where one can walk, and nowhere else', () => {
        const map = new Bof4Disc(discOf({ M000: mapBytes([[YARD]], [[]]) })).map('M000');
        const { section, levels: [ground] } = levelsOf(map.block, [{ x: 0, z: 0 }]);
        guardNotNull(ground, 'no ground');
        const ceiling = { width: 8, heights: Float32Array.from(ground.slopes, (s, i) => (ground.walked[i] === 1 && s ? s.height * 128 + 256 : Infinity)) };
        const picture = paintBof4Floor(map.block, map.vram, section, { ceiling, window: { x: 0, z: 0, width: 8, height: 4 }, cellPixels: 4 });
        expect([picture.width, picture.height]).toEqual([32, 16]);
        const [red, roof] = [[248, 0, 0, 255], [120, 120, 0, 255]];
        expect(at(picture, 10, 6)).toEqual(red);
        /* the ledge isn't come to, so its roof is drawn */
        expect(at(picture, 30, 6)).toEqual(roof);
        const part = paintBof4Floor(map.block, map.vram, section, { ceiling, window: { x: 6, z: 0, width: 2, height: 4 }, cellPixels: 4 });
        expect([part.width, at(part, 6, 6)]).toEqual([8, roof]);
    });

    it.each([[0, [184, 60, 0, 255]], [1, [255, 120, 0, 255]], [2, [128, 0, 0, 255]], [3, [255, 30, 0, 255]]])('mixes what is seen through in the console’s way %i', (glass, colour) => {
        const map = new Bof4Disc(discOf({ M000: mapBytes([[{ tiles: [[0]], cells: [[W, W], [W, W]], roofs: [{ x: 1, z: 1, height: 6 }], glass }]], [[]]) })).map('M000');
        const [section] = map.block.sections();
        guardNotNull(section, 'no section');
        const picture = paintBof4Floor(map.block, map.vram, section, { ceiling: { width: 2, heights: new Float32Array(4).fill(Infinity) }, window: { x: 0, z: 0, width: 2, height: 2 }, cellPixels: 4 });
        expect(at(picture, 5, 5)).toEqual(colour);
    });

    it('puts the first step of a picture that moves where the ground takes it from', () => {
        const bytes = blockBytes([[YARD]]);
        const [view, table] = [new DataView(bytes.buffer), 0x140];
        expect(new Bof4Block('made up', bytes).moving()).toEqual([]);
        view.setUint32(0x124, table, true);
        view.setUint32(table, 1, true);
        [[4, 600], [6, 100], [8, 2], [10, 2], [12, 700], [14, 710], [28, 90], [30, 95]].forEach(([at = 0, value = 0]) => view.setUint16(table + 4 + at, value, true));
        const moving = new Bof4Block('made up', bytes).moving();
        expect(moving).toEqual([{ x: 600, y: 100, width: 2, height: 2, fromX: 700, fromY: 90 }]);
        /* a square of pictures at (640, 64), each word its own number */
        const square = new Uint8Array(new Uint16Array(1024).map((_, i) => i + 1).buffer);
        const wordsAt = (steps: typeof moving) => {
            const vram = bof4Vram([{ to: 0x14020100, bytes: square, isPicture: true }], steps);
            return [100, 101, 102].map(y => [...vram.subarray(y * VRAM_W + 600, y * VRAM_W + 603)]);
        };
        expect(wordsAt([])).toEqual([[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
        expect(wordsAt([{ x: 600, y: 100, width: 2, height: 2, fromX: 641, fromY: 66 }])).toEqual([[66, 67, 0], [98, 99, 0], [0, 0, 0]]);
    });

    it('draws a thing that always stands there where the list puts it, and none for a shape the map hasn’t got', () => {
        const map = new Bof4Disc(discOf({ M000: mapBytes([[{ tiles: [[0, 0]], cells: [[o, o, o, o], [o, o, o, o]] }]], [[]]) })).map('M000');
        const [section] = map.block.sections();
        guardNotNull(section, 'no section');
        const seen = (shape: number) => at(paintBof4Floor(map.block, map.vram, section, {
            ceiling: { width: 4, heights: new Float32Array(8).fill(Infinity) }, window: { x: 0, z: 0, width: 4, height: 2 }, cellPixels: 4,
            figures: [{ shape, x: 3 * BOF4_CELL, y: 64, z: BOF4_CELL, lean: 0 }],
        }), 12, 4);
        expect([seen(0), seen(1)]).toEqual([[120, 120, 0, 255], [248, 0, 0, 255]]);
    });

    /* as this release's own routine for a tile has them: turned over, a picture is mirrored across its slant */
    it.each<[number, boolean, string]>([
        [0, false, '0,0 15,0 0,15 15,15'], [1, false, '15,0 0,0 15,15 0,15'], [2, false, '0,15 15,15 0,0 15,0'], [3, false, '15,15 0,15 15,0 0,0'],
        [0, true, '0,0 0,15 15,0 15,15'], [1, true, '0,15 0,0 15,15 15,0'], [2, true, '15,0 15,15 0,0 0,15'], [3, true, '15,15 15,0 0,15 0,0'],
    ])('turns a tile’s picture %i quarters, turned over: %s', (turn, isFlipped, corners) => expect(cornersOfPicture(turn, isFlipped, [0, 0], [15, 15]).join(' ')).toBe(corners));
});

describe('BOF4-04: the Outline', () => {
    it('is the walked ground at its heights, cells of one plane as one, and a line at each wall and ledge', () => {
        const { levels: [ground] } = levelsOf(blockOf([YARD]), []);
        guardNotNull(ground, 'no ground');
        const triangles = bof4Triangles(ground);
        const area = triangles.reduce((sum, [a, b, c]) => sum + Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2, 0);
        expect(area).toBe(29);
        expect(triangles.length).toBeLessThan(20);
        expect(new Set(triangles.flat().map(v => v[1]))).toEqual(new Set([0, 2]));
        const edges = bof4Edges(ground);
        /* the ledge, from top to bottom, and the wall's two sides */
        for (const [x, bottom] of [[6, 4], [3, 3], [4, 3]]) expect(edges.some(([a, b]) => a[0] === x && b[0] === x && a[2] === 0 && b[2] === bottom)).toBe(true);
    });
});

describe('BOF4-05: a place on the Map', () => {
    const room: MadeUpFloor = { tiles: [[0, 0]], cells: [[o, o, X, X], [o, o, o, o]] };
    /* in the second section an innkeeper, whatever has happened */
    const innInTheSecond = [0xf0, 7, 1, 6, ...Array<number>(12).fill(0), 0xfd, 0xff];
    const disc = new Bof4Disc(discOf({
        M000: mapBytes([[YARD]], [[
            { map: 0x805, section: 0, at: [0, 0], count: 2, isDown: true },
            { map: 0x201, section: 0, at: [2, 3], count: 1, arrives: [1, 1] },
        ]]),
        S001: mapBytes([[room], [room]], [[{ map: 0x1000, section: 0, at: [2, 0], count: 2, arrives: [1, 2] }], [{ map: 0x1003, section: 0, at: [2, 0], count: 1 }]], { there: innInTheSecond }),
        S004: mapBytes([[room]], [[{ map: 0, section: 0, at: [3, 0], count: 1 }]]),
    }));
    const locationOf = (outputs: readonly AssetOutput[]) => {
        const found = outputs.find(out => out.kind === 'location');
        guardNotNull(found, 'no location');
        return found;
    };

    it('has a layer for each room, by the number the state gives, and a pin for each way out', () => {
        const outputs = buildBof4Part('sarai', disc);
        const { location } = locationOf(outputs);
        expect(LocationMetaSchema.safeParse(location).success).toBe(true);
        expect(location.map?.layers.map(l => [l.id, l.name, l.rooms])).toEqual([
            ['m000-0-0', 'Sarai', [bof4Room(0x1000, 0)]],
            ['s001-0-0', 'Sarai, room 1', [bof4Room(0x201, 0)]],
            ['s001-1-0', 'Sarai, the inn', [bof4Room(0x201, 1)]],
            ['s004-0-0', 'Sarai, room 2', [bof4Room(0x204, 0)]],
        ]);
        const pins = location.map?.layers.map(l => l.landmarks.filter(p => p.kind === 'exit').map(p => [p.label, p.world]));
        /* the way whose cell isn't marked as one is no pin */
        expect(pins).toEqual([[['To the World Map', [0.5, 0, 1.5]]], [['Outside', [3.5, 0, 0.5]]], [['To Chamba', [2.5, 0, 0.5]]], [['Back the way you came', [3.5, 0, 0.5]]]]);
        expect(outputs.filter(out => out.kind === 'floorplan').map(out => out.id)).toEqual(['m000-0-0', 's001-0-0', 's001-1-0', 's004-0-0']);
    });

    it('puts a spot of the state where the layer has it', () => {
        const [layer] = locationOf(buildBof4Part('sarai', disc)).location.map?.layers ?? [];
        guardNotNull(layer?.affine, 'no layer');
        const [across, , left, , down, top] = layer.affine;
        expect([layer.viewBox?.[0], layer.viewBox?.[1]]).toEqual([8 * across + left, 4 * down + top]);
    });

    it('has the pictures of one map in a part, with the same ids as the outlines', () => {
        const outputs = buildBof4Part('picture-s001', disc);
        expect(outputs.filter(out => out.kind === 'image').map(out => out.id)).toEqual(['s001-0-0', 's001-1-0']);
        expect(locationOf(outputs)).toEqual(locationOf(buildBof4Part('sarai', disc)));
        expect(() => buildBof4Part('picture-x999', disc)).toThrow('unknown Breath of Fire IV part');
    });

    it('lists each place, the enemies, the things and their signs, the skills, the Manual’s picture, the faces and the enemies’ pictures, then each map’s pictures; nothing without the disc', () => {
        const ids = bof4Parts().map(p => p.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.length).toBe(BOF4_PLACES.length + BOF4_PLACES.flatMap(p => p.files).length + 7);
        expect(bof4Assets.listAssets([], 'folder')).toMatchObject({ assets: [], notes: [expect.stringContaining('No Breath of Fire IV disc')] });
    });

    it('has each of the game’s maps in one place only', () => {
        const files = BOF4_PLACES.flatMap(p => p.files);
        expect(new Set(files).size).toBe(files.length);
        for (const file of files) expect(bof4MapName(bof4IdOf(file))).toBe(file);
        for (const left of BOF4_LEFT_OUT) expect(bof4PlaceOf(left.slice(0, 4))).toBeDefined();
        expect([bof4MapOf(0xfffe), bof4MapOf(2), bof4PlaceOf(null)]).toEqual([null, null, undefined]);
    });

    it('makes one of the ways to the World Map along one edge, and not of two rooms’ doors as far apart', () => {
        const wide: MadeUpFloor = { tiles: [Array<number>(10).fill(0)], cells: [Array<number>(20).fill(X), Array<number>(20).fill(o)] };
        const waysTo = (map: number) => {
            const ways = [0, 6, 19].map(x => ({ map, section: 0, at: [x, 0] as const, count: 1 }));
            const place = buildBof4Part('sarai', new Bof4Disc(discOf({ M000: mapBytes([[wide]], [ways]), S001: mapBytes([[room]], [[]]), S004: mapBytes([[room]], [[]]) }))).find(out => out.kind === 'location');
            return place?.location.map?.layers[0]?.landmarks.filter(p => p.kind === 'exit').length;
        };
        expect([waysTo(0x805), waysTo(1), waysTo(0x201)]).toEqual([2, 2, 3]);
    });
});

describe('BOF4-06: the disc’s containers', () => {
    it('are read by their table, and refused when they are something else', () => {
        const parts = readEmi('x', emi([{ to: 1, bytes: new Uint8Array(3000).fill(7) }, { to: 2, bytes: new Uint8Array([9]), isPicture: true }]));
        expect(parts.map(p => [p.to, p.isPicture, p.bytes.length, p.bytes[0]])).toEqual([[1, false, 3000, 7], [2, true, 1, 9]]);
        expect(() => readEmi('x', new Uint8Array(64))).toThrow('isn’t a container'.replace('’', "'"));
        expect(() => readEmi('x', emi([{ to: 1, bytes: new Uint8Array(3000) }]).slice(0, 0x900))).toThrow('ends inside');
    });
});
