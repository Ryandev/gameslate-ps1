import { describe, expect, it } from 'vitest';
import { ff8FrameOf, ff8Laid, ff8OpeningShades, ff8OpeningStates, ff8Slides, ff8TilesShown, paintFf8Field, readFf8Pixels, readFf8Tiles } from './background.js';
import { END, pixelBytes, push, scriptBytes, SQUARE, tileBytes, type Line, type MadeUpThing, type MadeUpTile } from './files.fixtures.js';
import { OP, readFf8Script } from './script.js';

const [RED, BLUE, GREEN, BLACK] = [[255, 0, 0], [0, 0, 255], [0, 255, 0], [0, 0, 0]];
const [red, blue, mixing] = [0, 1, 2];
const REACH = { left: -16, top: -16, right: 16, bottom: 16 };
const switched = (...opening: Line[]): MadeUpThing => ({ kind: 'background', scripts: [[...opening, END]] });

/** The colour at the top left of the made-up picture. */
function painted(tiles: readonly MadeUpTile[], made: readonly MadeUpThing[] = []): number[] {
    const [listed, things] = [readFf8Tiles(tileBytes(tiles)), readFf8Script(scriptBytes(made))];
    const { tiles: shown, spare } = ff8TilesShown(listed, ff8OpeningStates(things), ff8OpeningShades(things));
    const frame = { left: -16, top: -16, width: 32, height: 32 };
    return [...paintFf8Field({ tiles: ff8Laid(shown, REACH, ff8Slides(things)), spare }, frame, readFf8Pixels(pixelBytes())).subarray(0, 3)];
}
const here = (more: Partial<MadeUpTile>): MadeUpTile => ({ x: -16, y: -16, ...more });

describe('FF8-04: the picture is laid as the console lays it', () => {
    it('has the nearer over the further, and of two as far the one listed first', () => {
        expect(painted([here({ square: red, depth: 10 }), here({ square: blue, depth: 20 })])).toEqual(RED);
        expect(painted([here({ square: blue, depth: 20 }), here({ square: red, depth: 10 })])).toEqual(RED);
        expect(painted([here({ square: red }), here({ square: blue })])).toEqual(RED);
        expect(painted([here({ square: blue }), here({ square: red })])).toEqual(BLUE);
    });

    it('mixes what is marked to mix, and only that', () => {
        const [half, sum, difference] = [0, 1, 2];
        const over = (blend: number, square: number): number[] => painted([here({ square, blend, depth: 10 }), here({ square: red, depth: 20 })]);
        expect(over(sum, mixing)).toEqual([255, 255, 0]);
        expect(over(difference, mixing)).toEqual(RED);
        expect(over(half, mixing).map(c => c > 100 && c < 150)).toEqual([true, true, false]);
        expect(over(sum, blue)).toEqual(BLUE);
    });

    it('is black where nothing ever is', () => {
        expect(painted([{ x: 0, y: 0 }])).toEqual(BLACK);
    });
});

describe('FF8-06: the picture is the field as it opens', () => {
    const door = [here({ square: blue, part: 0, state: 0, depth: 10 }), here({ square: mixing, part: 0, state: 1, depth: 10 }), here({ square: red, depth: 20 })];

    it('shows a switched part only in the state its script starts it in', () => {
        expect(painted(door, [switched([OP.backgroundOff])])).toEqual(RED);
        expect(painted(door, [switched(...push(0), [OP.backgroundDraw])])).toEqual(BLUE);
        expect(painted(door, [switched(...push(1), [OP.backgroundDraw])])).toEqual(GREEN);
        expect(painted(door, [switched(...push(0), [OP.backgroundDraw], [OP.backgroundOff])])).toEqual(RED);
        /* a part no script speaks of isn't drawn */
        expect(painted(door)).toEqual(RED);
    });

    it('lets a part that isn’t drawn stand in where the picture would have a hole', () => {
        expect(painted(door.slice(0, 2), [switched([OP.backgroundOff])])).toEqual(BLUE);
    });

    it('of two whole pictures that open with neither, shows the first and nothing of the other', () => {
        const view = (state: number, square: number): MadeUpTile[] => SQUARE.map(at => ({ ...at, square, part: 0, state, depth: 20 }));
        /* the other picture's door, nearer than either */
        const otherDoor = here({ square: mixing, part: 1, state: 0, depth: 10 });
        const off = [switched([OP.backgroundOff]), switched([OP.backgroundOff])];
        expect(painted([otherDoor, ...view(1, red), ...view(0, blue)], off)).toEqual(BLUE);
        /* one picture in pieces has them all */
        expect(painted([otherDoor, ...view(0, blue)], off)).toEqual(GREEN);
        /* and one that opens is left as it opens */
        expect(painted([otherDoor, ...view(1, red), ...view(0, blue)], [switched(...push(1), [OP.backgroundDraw]), switched([OP.backgroundOff])])).toEqual(RED);
    });

    it('has a part as bright as its script has it', () => {
        const lamp = [here({ square: red, part: 0 }), here({ square: blue, depth: 200 })];
        const bright = (r: number): number[] => painted(lamp, [switched(...push(0), [OP.backgroundDraw], ...push(r, 128, 128), [OP.shade])]);
        expect([bright(128), bright(0)]).toEqual([RED, BLACK]);
        expect(bright(64)[0]).toBeGreaterThan(100);
        expect(bright(64)[0]).toBeLessThan(140);
    });
});

describe('FF8-06: a layer that slides lies as with the screen at the middle', () => {
    it('is moved by what its script says, and a sky goes on to the picture’s ends', () => {
        const things = readFf8Script(scriptBytes([switched(...push(1, 8, 4, 256, 256), [OP.scrollMode])]));
        expect([...ff8Slides(things)]).toEqual([[1, { offset: [8, 4], along: [256, 256] }]]);
        const [cloud, sky, ground] = readFf8Tiles(tileBytes([here({ layer: 1, depth: 10 }), here({ layer: 1, depth: 500 }), here({ depth: 20 })]));
        const laid = (tile: typeof cloud, slide: number) => tile && ff8Laid(sky && tile !== sky ? [sky, tile] : [tile], { left: -320, right: 320, top: -112, bottom: 112 }, new Map([[1, { offset: [8, 4], along: [slide, 256] }]])).filter(t => t.depth === tile.depth).map(t => [t.x, t.y]);
        expect(laid(cloud, 0)).toEqual([[-8, -12]]);
        expect(laid(ground, 0)).toEqual([[-16, -16]]);
        /* the sky stays with the screen: once for each place the screen can be, a screen apart */
        expect(laid(sky, 0)).toEqual([[-168, -12], [152, -12], [-8, -12]]);
        expect(new Set(laid(sky, 256)?.map(String))).toEqual(new Set(['-8,-12']));
    });

    it('frames the picture by what the screen can come to show', () => {
        const tiles = readFf8Tiles(tileBytes([...SQUARE, { x: 500, y: 0 }]));
        expect(ff8FrameOf(tiles, REACH)).toEqual({ left: -16, top: -16, width: 32, height: 32 });
        expect(ff8FrameOf(tiles, { ...REACH, left: -200, right: 40 })).toEqual({ left: -16, top: -16, width: 56, height: 32 });
        expect(() => ff8FrameOf([], REACH)).toThrow(/no picture/);
    });
});

describe('FF8-06: a file that isn’t laid out as documented says so', () => {
    it('for tiles without an end and pixels cut short', () => {
        expect(() => readFf8Tiles(tileBytes(SQUARE).subarray(0, 64))).toThrow(/no end/);
        expect(() => readFf8Tiles(tileBytes(SQUARE).subarray(0, 56))).toThrow(/inside a tile/);
        expect(() => readFf8Pixels(pixelBytes().subarray(1))).toThrow(/pixels take/);
    });
});
