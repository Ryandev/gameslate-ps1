import { describe, expect, it } from 'vitest';
import { SPYRO_FIRST, SPYRO_SECOND } from './formats.js';
import { madeFile, madeLevel, madePictures, madeThings, madeWorld, MADE_LEVEL, type MadeFace } from './level.fixtures.js';
import { openSpyroSlot, spyroListed, spyroSections } from './level-file.js';
import { spyroPictures } from './pictures.js';
import { spyroThings } from './things.js';
import { spyroFaces, spyroGround, spyroPortals } from './world.js';

const readerOf = (file: Uint8Array) => (offset: number, length: number): Uint8Array => file.slice(offset, offset + length);
const one = (face: MadeFace) => spyroFaces(madeWorld({ faces: [face], ground: [] }), SPYRO_FIRST);
const LEVEL = madeLevel();

describe('a level’s file', () => {
    it('SPYRO-01: opens a level’s slot and gives its three parts', () => {
        const [world, things] = [madeWorld(LEVEL), madeThings([1, 2, 3], [])];
        const level = openSpyroSlot(readerOf(madeFile(12, world, things)), 12);
        expect(level.world()).toEqual(world);
        expect(level.things()).toEqual(things);
        expect(level.pictures()).toEqual(madePictures());
    });

    it('SPYRO-01: refuses an empty slot, a section that runs past the file and a list that runs past its section', () => {
        expect(() => openSpyroSlot(readerOf(madeFile(12, madeWorld(LEVEL), madeThings([0, 0, 0], []))), 13)).toThrow('empty');
        const cut = madeWorld(LEVEL);
        expect(() => spyroSections(cut.subarray(0, 64), 0, 2)).toThrow('long');
        expect(() => spyroListed(Uint8Array.of(8, 0, 0, 0, 9, 0, 0, 0), 0)).toThrow('runs past');
        const bad = madeWorld(LEVEL);
        new DataView(bad.buffer).setUint32(0, 6, true);
        expect(() => spyroFaces(bad, SPYRO_FIRST)).toThrow('6 bytes long');
    });

    it('SPYRO-02: reads faces with their corners, near colours, pictures and turns', () => {
        const faces = one({ corners: [[16, 32, 48], [16, 64, 48], [80, 64, 48], [80, 32, 48]], colour: 0x102030, picture: 5, isSeeThrough: true });
        expect(Array.from(faces.at)).toEqual([16, 32, 48, 16, 64, 48, 80, 64, 48, 80, 32, 48]);
        expect([faces.count, faces.colour[0], faces.picture[0], faces.isSeeThrough[0], faces.isTriangle[0]]).toEqual([1, 0x102030, 5, 1, 0]);
        const triangle = one({ corners: [[0, 0, 0], [0, 32, 0], [32, 32, 0]], turn: 3 });
        expect([triangle.isTriangle[0], triangle.turn[0], triangle.picture[0], triangle.isSeeThrough[0]]).toEqual([1, 3, -1, 0]);
        expect(Array.from(triangle.at.subarray(9))).toEqual([32, 32, 0]);
    });

    it('SPYRO-02: knows which side of a face the game draws, as seen from above', () => {
        const corners = [[0, 0, 0], [0, 32, 0], [32, 32, 0], [32, 0, 0]] as const;
        const up = (face: MadeFace): number | undefined => one(face).up[0];
        expect(up({ corners })).toBe(1);
        expect(up({ corners: [...corners].reverse() })).toBe(-1);
        expect(up({ corners, flags: 2 })).toBe(-1);
        expect(up({ corners: [...corners].reverse(), flags: 2 })).toBe(1);
        expect(up({ corners: [...corners].reverse(), flags: 4 })).toBe(1);
        expect(up({ corners: [[0, 0, 0], [0, 0, 32], [32, 0, 32], [32, 0, 0]] })).toBe(0);
    });

    it('SPYRO-03: reads the ground, facing up, with what hurts told apart', () => {
        const ground = spyroGround(madeWorld({ faces: [], ground: [{ corners: [[1600, 1600, 160], [1440, 1760, 320], [1760, 1760, 480]] }, { corners: [[0, 0, 0], [0, 16, 0], [16, 16, 0]], isWater: true }] }), SPYRO_FIRST);
        expect(ground.count).toBe(2);
        expect(Array.from(ground.isHarmful)).toEqual([1, 0]);
        expect(Array.from(ground.at.subarray(9))).toEqual([1600, 1600, 160, 1760, 1760, 480, 1440, 1760, 320]);
    });

    it('SPYRO-04: puts a picture together from its four quarters, turned as each lies', () => {
        const [RED, GREEN, BLUE] = [0xff0000ff, 0xff00ff00, 0xffff0000];
        /* where the three marked dots of a quarter are, for each of the eight ways it can lie */
        const at = (way: number): string[] => {
            const { picture, count } = spyroPictures(madeWorld({ ...LEVEL, laid: [way, 0, 0, 0] }), madePictures(), SPYRO_FIRST);
            expect(count).toBe(1);
            const dots = picture(0, false);
            return [RED, GREEN, BLUE].map(colour => {
                for (let v = 0; v < 32; v++) for (let u = 0; u < 32; u++) if (dots[64 * v + u] === colour) return `${u && 1}${v && 1}`;
                return 'none';
            });
        };
        expect([0, 1, 2, 3, 4, 5, 6, 7].map(at)).toEqual([
            ['00', '10', '01'],
            ['01', '00', '11'],
            ['11', '01', '10'],
            ['10', '11', '00'],
            ['00', '01', '10'],
            ['10', '00', '11'],
            ['11', '10', '01'],
            ['01', '11', '00'],
        ]);
        /* the quarter to the right is not turned with it */
        expect(spyroPictures(madeWorld({ ...LEVEL, laid: [2, 0, 0, 0] }), madePictures(), SPYRO_FIRST).picture(0, false)[32]).toBe(RED);
        expect(() => spyroPictures(madeWorld(LEVEL), madePictures(), SPYRO_FIRST).picture(1, false)).toThrow('no picture 1');
    });

    it('SPYRO-05: reads what stands in it, in the game’s order, and where he starts', () => {
        const { start, things } = spyroThings(madeThings([10, 20, 30], [{ type: 83, at: [100, 200, 300] }, { type: 13, at: [-5, 6, 7], drops: 0x54, by: 0 }, { type: 351, at: [0, 0, 0], drops: 0x53, by: -1 }]), SPYRO_FIRST);
        expect(start).toEqual({ x: 10, y: 20, z: 30 });
        expect(things.map(({ index, type, x, y, z, drops }) => [index, type, x, y, z, drops])).toEqual([[0, 83, 100, 200, 300, 0xff], [1, 13, -5, 6, 7, 0x54], [2, 351, 0, 0, 0, 0x53]]);
        expect(things.map(thing => thing.word(0))).toEqual([0, 0, -1]);
    });

    it('SPYRO-06: reads where each portal is and leads', () => {
        const middle = 80;
        expect(spyroPortals(madeWorld(LEVEL), SPYRO_FIRST)).toEqual([{ level: 12, x: 8192 + middle, y: 8192 + MADE_LEVEL.side + middle, z: MADE_LEVEL.ground }]);
        expect(spyroPortals(madeWorld({ ...LEVEL, portals: [] }), SPYRO_FIRST)).toEqual([]);
    });

    it('SPYRO-11: reads the second game’s level the same, laid out its own way', () => {
        const [first, second] = [madeWorld(LEVEL), madeWorld(LEVEL, 'second')];
        const [faces, same] = [spyroFaces(second, SPYRO_SECOND), spyroFaces(first, SPYRO_FIRST)];
        expect(faces.count).toBe(8);
        expect([faces.at, faces.colour, faces.up, faces.isTriangle]).toEqual([same.at, same.colour, same.up, same.isTriangle]);
        expect(spyroGround(second, SPYRO_SECOND)).toEqual(spyroGround(first, SPYRO_FIRST));
        /* the middle of five corners, the first of them twice here */
        expect(spyroPortals(second, SPYRO_SECOND)).toMatchObject([{ level: 12, z: MADE_LEVEL.ground }]);
        const nowhere = { level: 25, corners: [[0, 0, 0]] } as const;
        expect(spyroPortals(madeWorld({ ...LEVEL, portals: [nowhere] }, 'second'), SPYRO_SECOND)).toEqual([]);
    });

    it('SPYRO-11: a face says of itself how it lies and is seen, and its picture whether it is seen through', () => {
        const corners = [[0, 0, 0], [0, 32, 0], [32, 32, 0], [32, 0, 0]] as const;
        const look = (face: MadeFace, isMixed = false) => {
            const { up, turn, picture, isSeeThrough, colour } = spyroFaces(madeWorld({ faces: [face], ground: [], isMixed }, 'second'), SPYRO_SECOND);
            return { up: up[0], turn: turn[0], picture: picture[0], isSeeThrough: isSeeThrough[0], colours: new Set(colour).size };
        };
        expect(look({ corners, picture: 0 })).toEqual({ up: 1, turn: 0, picture: 0, isSeeThrough: 0, colours: 1 });
        expect(look({ corners, picture: 5, flags: 2 })).toMatchObject({ up: -1, picture: 5 });
        expect(look({ corners: [...corners].reverse(), flags: 4 })).toMatchObject({ up: 1 });
        expect(look({ corners, picture: 0 }, true)).toMatchObject({ isSeeThrough: 1 });
        /* the colour a triangle's fourth corner names is none of the piece's */
        expect(look({ corners: [[0, 0, 0], [0, 32, 0], [32, 32, 0]], turn: 3 })).toMatchObject({ turn: 3, colours: 1 });
    });

    it('SPYRO-12: a piece’s heights count by two steps, or a low one’s by a quarter of one', () => {
        const heights = (z: number, isFine: boolean): number[] => {
            const { at } = spyroFaces(madeWorld({ faces: [{ corners: [[0, 0, z], [0, 32, z], [32, 32, z], [32, 0, z]] }], ground: [], isFine }, 'second'), SPYRO_SECOND);
            return [0, 1, 2, 3].map(corner => at[3 * corner + 2] ?? 0);
        };
        expect([heights(64, false), heights(68, true)]).toEqual([[64, 64, 64, 64], [68, 68, 68, 68]]);
    });

    it('SPYRO-13: a picture that is added hides as little as it is dark, and one half and half hides half', () => {
        const dotOf = (isAdded: boolean, isSeeThrough: boolean): number => spyroPictures(madeWorld({ ...LEVEL, isAdded, isMixed: true }, 'second'), madePictures(true), SPYRO_SECOND).picture(0, isSeeThrough)[5 * 64 + 5] ?? 0;
        /* a grey of 132 */
        expect([dotOf(true, true), dotOf(false, true), dotOf(true, false)].map(dot => dot.toString(16))).toEqual(['84ffffff', '80848484', 'ff848484']);
        /* the first game's stays half and half, whatever its page says */
        const [dot = 0] = [spyroPictures(madeWorld({ ...LEVEL, isAdded: true, isMixed: true }), madePictures(true), SPYRO_FIRST).picture(0, true)[5 * 64 + 5]];
        expect(dot.toString(16)).toBe('80848484');
    });

    it('SPYRO-11: reads the second game’s things, with what the game keeps in mind of each', () => {
        const { start, things } = spyroThings(madeThings([10, 20, 30], [{ type: 1, at: [1, 2, 3], kept: 0x7d, worth: 5, by: [7, 8] }, { type: 128, at: [4, 5, 6] }], 'second'), SPYRO_SECOND);
        expect(start).toEqual({ x: 10, y: 20, z: 30 });
        expect(things.map(({ type, x, kept, worth }) => [type, x, kept, worth])).toEqual([[1, 1, 0x7d, 5], [128, 4, 0, 0]]);
        expect([things[0]?.word(0), things[0]?.word(1)]).toEqual([7, 8]);
    });
});
