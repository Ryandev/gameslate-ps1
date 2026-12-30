import { describe, expect, it } from 'vitest';
import { u16, u32 } from '../final-fantasy-vii/field.fixtures.js';
import { FF9_FOLDER, FF9_PART, firstOf, openFf9Archive, readFf9Box, readFf9Place } from './archive.js';
import { BLUE, boxOf, discOf, FOUR_TILES, give, goToField, goToWorld, groundBytes, lies, mark, pictureBytes, place, placeBytes, RED, region, sceneBytes, scriptBytes, SQUARE, turnSheet } from './files.fixtures.js';
import { ff9Exits, ff9Finds, ff9SheetsAtStart, onGround } from './finds.js';
import { readFf9Ground } from './ground.js';
import { ff9FrameOf, ff9TilesOf, ff9Video, paintFf9Tiles, readFf9Scene } from './scene.js';
import { FF9_ORDER, readFf9Script } from './script.js';
import { readFf9Name } from './text.js';

const CORNERS = [[-20, 90], [20, 90], [20, 110], [-20, 110]] as const;
const finds = (...orders: readonly Uint8Array[]) => ff9Finds(readFf9Script(scriptBytes('A', [{ kind: 2, parts: orders.map((o, i) => [i, o] as const) }])));

describe('the disc’s one big file', () => {
    it('gives each folder’s files by their numbers, and what is in them', () => {
        const archive = openFf9Archive(discOf({ [FF9_FOLDER.fields]: [[100, Uint8Array.of(1, 2)], [303, new Uint8Array(3000).fill(7)]] }));
        const files = archive.filesIn(FF9_FOLDER.fields);
        expect(files.map(f => [f.id, f.sectors])).toEqual([[100, 1], [303, 2]]);
        expect(files.map(f => archive.read(f)[1])).toEqual([2, 7]);
    });

    it('opens boxes in boxes, and tells an odd number of things from an even one', () => {
        const box = boxOf([[5, [[9, Uint8Array.of(1, 2, 3, 4)]]], [6, [[1, u32(5)], [2, u32(6)]]]]);
        expect(readFf9Box(box).map(p => [p.kind, p.things.map(t => [t.id, t.bytes[0]])])).toEqual([[5, [[9, 1]]], [6, [[1, 5], [2, 6]]]]);
        expect(readFf9Place(placeBytes({ name: 'A' })).map(p => p.kind)).toEqual([FF9_PART.pictures, FF9_PART.script, FF9_PART.scene, FF9_PART.ground]);
    });

    it('FF9-06: stops with the reason at a file that isn’t laid out so', () => {
        expect(() => openFf9Archive({ findFile: () => null, readRange: () => new Uint8Array() })).toThrow('no FF9.IMG');
        expect(() => readFf9Box(Uint8Array.of(1, 0, 0, 0))).toThrow('a box begins with 1');
        const cut = boxOf([[5, [[9, new Uint8Array(40)]]]]).subarray(0, 30);
        expect(() => readFf9Box(cut)).toThrow('lies at');
        expect(() => firstOf([], 5)).toThrow('no part of kind 5');
    });
});

describe('the game’s letters', () => {
    it('reads a name up to its end, and none with a sign nobody has named', () => {
        expect(readFf9Name(Uint8Array.of(0x10, 0x31, 0x0f, 0x01, 0xff, 0x11))).toBe('Ab 1');
        for (const bytes of [[0xff], [0x10], [0x10, 0xf0, 0xff], [0x0f, 0xff]]) expect(readFf9Name(Uint8Array.from(bytes))).toBeNull();
    });
});

describe('a field’s script', () => {
    it('reads the field’s name and each thing’s orders', () => {
        const script = readFf9Script(scriptBytes('Dali/Inn', [null, { kind: 2, parts: [[0, place(-5, 7)], [3, give(236)]] }]));
        expect(script).toEqual({ name: 'Dali/Inn', things: [{ entry: 1, kind: 2, parts: [{ tag: 0, orders: [{ at: 0, order: FF9_ORDER.place, given: [-5, 7] }] }, { tag: 3, orders: [{ at: 0, order: FF9_ORDER.giveItem, given: [236, 1] }] }] }] });
    });

    it('gives no name where the makers left a note of their own', () => {
        expect(['last/cw 1', 'Opening FMV', 'Dali/Inn'].map(name => readFf9Script(scriptBytes(name, [])).name)).toEqual([null, null, 'Dali/Inn']);
    });

    it('passes over a sum without telling a number for it', () => {
        /* give what is worked out by 5 + 1, one of it */
        const sum = Uint8Array.of(FF9_ORDER.giveItem, 1, 0x7d, 5, 0, 0x7d, 1, 0, 0x15, 0x7f, 1);
        const [thing] = readFf9Script(scriptBytes('A', [{ kind: 0, parts: [[0, sum]] }])).things;
        expect(thing?.parts[0]?.orders).toEqual([{ at: 0, order: FF9_ORDER.giveItem, given: [null, 1] }]);
    });

    it('FF9-06: stops at an order cut short, or one the game hasn’t', () => {
        const read = (...code: readonly number[]) => () => readFf9Script(scriptBytes('A', [{ kind: 0, parts: [[0, Uint8Array.from(code)]] }]));
        expect(read(FF9_ORDER.goToField, 0, 1)).toThrow('runs past its part');
        expect(read(0xff, 0xff)).toThrow('isn’t one of the game’s');
        expect(() => readFf9Script(new Uint8Array(200))).toThrow('doesn’t begin as one');
    });
});

describe('FF9-07: the ways out and the things to pick up are what the scripts say', () => {
    it('tells a way out from the stretch of ground it lies on, the same one once', () => {
        const way = (to: Uint8Array) => ({ kind: 1, parts: [[0, region(CORNERS)], [2, to]] as const });
        const nowhere = { kind: 1, parts: [[0, region(CORNERS)]] as const };
        expect(ff9Exits(readFf9Script(scriptBytes('A', [way(goToField(101)), way(goToField(101)), nowhere, way(goToWorld(9000))])))).toEqual([
            { entry: 0, stretch: CORNERS, toField: 101 },
            { entry: 3, stretch: CORNERS, toField: null },
        ]);
    });

    it.each([[236, 'item', 236], [256 + 5, 'key', 5], [512 + 3, 'card', 3], [1000 + 970, 'gil', 970]])('tells what number %i gives', (number, kind, amount) => {
        expect(finds(place(10, 20), give(number), mark(7300))).toEqual([{ entry: 0, spot: { x: 10, z: 20, height: null }, gift: { kind, amount }, mark: 7300 }]);
    });

    it('leaves out what isn’t one thing, in one spot, with one mark of its own', () => {
        expect(finds(place(1, 1), give(1), give(2), mark(7300))).toEqual([]);
        expect(finds(place(1, 1), give(1), mark(7300), mark(7301))).toEqual([]);
        expect(finds(place(1, 1), give(1), mark(100))).toEqual([]);
        expect(finds(place(1, 1), give(1))).toEqual([]);
        expect(finds(give(1), mark(7300))).toEqual([]);
    });

    it('tells a thing with no body by what it hands to the part that gives it, and none the save doesn’t mark', () => {
        expect(finds(lies(-640, 510, 290, 7600))).toEqual([{ entry: 0, spot: { x: -640, z: 510, height: null }, gift: { kind: 'key', amount: 34 }, mark: 7600 }]);
        expect(finds(lies(1, 1, 5, 100))).toEqual([]);
        expect(finds(lies(1, 1, 5, 7600).subarray(0, 24))).toEqual([]);
    });

    it('puts a spot on the highest ground there, or the nearest', () => {
        const [low, high] = [SQUARE, SQUARE.map(t => t.map(([x, , z]) => [x, 50, z] as const))].map(ts => ts.map(([a, b, c]) => [[...(a ?? [0, 0, 0])], [...(b ?? [0, 0, 0])], [...(c ?? [0, 0, 0])]] as [[number, number, number], [number, number, number], [number, number, number]]));
        const both = [...(high ?? []), ...(low ?? [])];
        expect(onGround(both, { x: 10, z: 20 })).toEqual([10, 50, 20]);
        expect(onGround(low ?? [], { x: 900, z: 890 })?.[1]).toBe(0);
        expect(onGround([], { x: 0, z: 0 })).toBeNull();
    });
});

describe('where one can walk', () => {
    it('puts each floor at its own spot, with up up', () => {
        const [first, second] = readFf9Ground(groundBytes(SQUARE, [1000, 5, 0], [0, -45, 7])).triangles;
        expect(first).toEqual({ corners: [[900, 40, -93], [1100, 40, -93], [1100, 40, 107]], floor: 0, isOpen: true });
        expect(second?.isOpen).toBe(false);
    });

    it('FF9-06: stops at bytes that aren’t ground', () => {
        expect(() => readFf9Ground(new Uint8Array(100))).toThrow('doesn’t begin as one');
    });
});

describe('a field’s painted picture', () => {
    const video = ff9Video([{ kind: FF9_PART.pictures, things: [{ id: 0, bytes: pictureBytes() }] }]);
    const tilesOf = (bytes: Uint8Array, turned?: ReadonlyMap<number, boolean>) => ff9TilesOf(readFf9Scene(bytes), 0, turned);
    const colourAt = (bytes: Uint8Array): number[] => {
        const tiles = tilesOf(bytes);
        return [...paintFf9Tiles(tiles, ff9FrameOf(tiles), video).subarray(0, 4)];
    };
    const [NEAR, FAR] = [{ depth: 1, tiles: [{ x: 0, y: 0 }] }, { depth: 50, tiles: [{ x: 0, y: 0, u: 16 }] }];

    it('lays the nearest sheet on top, whichever comes first', () => {
        expect(video[250 * 1024 + 1]).toBe(RED);
        expect(video[250 * 1024 + 2]).toBe(BLUE);
        for (const sheets of [[NEAR, FAR], [FAR, NEAR]]) expect(colourAt(sceneBytes(sheets))).toEqual([255, 0, 0, 255]);
    });

    it('lets what is under a see-through colour show', () => {
        const glass = { depth: 1, tiles: [{ x: 0, y: 0, u: 16, mix: 0 }] };
        const [red = 0, , blue = 0] = colourAt(sceneBytes([glass, { ...NEAR, depth: 9 }]));
        expect(red).toBeGreaterThan(110);
        expect(red).toBeLessThan(140);
        expect(blue).toBeGreaterThan(110);
        expect(blue).toBeLessThan(140);
    });

    it('draws only this camera’s sheets, and the first of those that take turns', () => {
        const at = (x: number, more: object = {}) => ({ tiles: [{ x, y: 0 }], ...more });
        const scene = sceneBytes([at(0), at(16), at(32), at(48, { camera: 1 }), at(64, { isShown: false })], { films: [[0, 1, 0, 2]] });
        expect(tilesOf(scene).map(t => t.x)).toEqual([0]);
    });

    it('FF9-05: opens as the field’s script leaves it: what is put away as it opens isn’t there', () => {
        const script = readFf9Script(scriptBytes('A', [{ kind: 0, parts: [[0, turnSheet(2, 1)]] }, { kind: 0, parts: [[0, turnSheet(1, 0)], [1, turnSheet(0, 0)]] }]));
        const scene = sceneBytes([{ tiles: [{ x: 0, y: 0 }] }, { tiles: [{ x: 16, y: 0 }] }, { isShown: false, tiles: [{ x: 32, y: 0 }] }]);
        expect(tilesOf(scene).map(t => t.x)).toEqual([0, 16]);
        expect(tilesOf(scene, ff9SheetsAtStart(script)).map(t => t.x)).toEqual([0, 32]);
    });

    it('FF9-06: stops at a scene cut short', () => {
        expect(() => readFf9Scene(sceneBytes([FOUR_TILES]).subarray(0, 0x50))).toThrow('runs past');
        expect(u16(1)).toHaveLength(2);
    });
});
