import { describe, expect, it } from 'vitest';
import { VRAM_W } from '../psx-gpu.js';
import { fakeField, type FakeModel, type FakeThing } from './fake-field.js';
import { readXgMesh, readXgVram } from './mesh.js';
import { readXgThings, thingsToPaint } from './things.js';

const GROUND = 0x8000;
const [END, SHOW_SELF, HIDE_SELF, SHOW, HIDE, TAKE_AWAY] = [0x00, 0x22, 0x23, 0x24, 0x25, 0x29];
/** a test of a story variable: on when it's so, else to `to` */
const unless = (to: number): number[] => [0x02, 0x10, 0x00, 0x01, 0x00, 0x40, to & 255, to >> 8];

/* a page, a colours' table, then a textured quad and a flat triangle that can be seen through */
const TABLE: FakeModel = {
    points: [[0, -10, 0], [100, -10, 0], [0, -10, 50], [100, -10, 50]],
    faces: [
        { corners: [0, 1, 2, 3], drawn: [0x1b, 0x01, 0, 0xc4, 0x45, 0x12, 0, 0xc8, 0, 0, 0, 0x2c, 1, 2, 3, 4, 5, 6, 7, 8] },
        { corners: [0, 1, 2], drawn: [10, 20, 30, 0x22] },
        { corners: [2, 1, 3], drawn: [9, 11, 0, 0x24, 12, 13, 14, 15] },
    ],
};

const openingOf = (things: readonly FakeThing[], scripts: ReadonlyArray<ReadonlyArray<readonly number[]>>) =>
    readXgThings(fakeField(things, [TABLE], scripts)).map(t => t.opening);

describe("a Xenogears field's things", () => {
    it('XG-19: a thing is there as the field opens unless its file or a script says otherwise, and one that depends is neither', () => {
        const three = [{ flags: 0 }, { flags: 0 }, { flags: 0x20 }];
        expect(openingOf(three, [[[END]], [[END]], [[END]]])).toEqual(['there', 'there', 'gone']);
        expect(openingOf(three, [[[HIDE, 1, TAKE_AWAY, 0xfb, END]], [[END]], [[SHOW_SELF, END]]])).toEqual(['gone', 'gone', 'there']);
        /* the script starts at byte 1: its test skips the hide, at 9 */
        expect(openingOf(three, [[[...unless(11), HIDE, 1, END]], [[END]], [[END]]])).toEqual(['there', 'either', 'gone']);
        /* what an actor has another do counts, however deep: actor 0's fourth slot hides, called by the third, called as actor 1 opens */
        const none: number[] = [];
        expect(openingOf(three, [[[END], none, none, [0x09, 0, 4, 0x0d], [HIDE, 0, 0x0d]], [[0x09, 0, 3, END]], [[END]]])).toEqual(['either', 'there', 'gone']);
        /* what runs over and over can come at any time, and what someone's talk does isn't the opening's */
        expect(openingOf(three, [[[END], [HIDE_SELF, END]], [[END], [END], [HIDE_SELF, END]], [[END], [SHOW, 2, END]]])).toEqual(['either', 'there', 'either']);
    });

    it('XG-19: what may come or go and what gives something is left out, and a field whose ground may has no picture', () => {
        const paintedOf = (things: readonly FakeThing[], scripts: ReadonlyArray<ReadonlyArray<readonly number[]>>) =>
            thingsToPaint(readXgThings(fakeField(things, [TABLE], scripts)))?.map(t => t.index);
        const story = [...unless(11), HIDE, 1, END];
        expect(paintedOf([{ flags: GROUND }, { flags: 0 }, { flags: 0 }], [[story], [[END]], [[END]]])).toEqual([0, 2]);
        expect(paintedOf([{ flags: GROUND }, { flags: GROUND }], [[story], [[END]]])).toBeUndefined();
        expect(paintedOf([{ flags: GROUND }, { flags: GROUND }], [[[HIDE, 1, END]], [[END]]])).toEqual([0]);
        /* a script that runs into bytes that are no op could do anything */
        expect(paintedOf([{ flags: GROUND }], [[[0xfe, 0xff]]])).toBeUndefined();
        /* a chest: talked to, it gives */
        expect(paintedOf([{ flags: GROUND }, { flags: 0 }], [[[END]], [[END], [END], [0x8c, 1, 0x80, END]]])).toEqual([0]);
        /* a person, a sprite and a card that turns to the camera are no models */
        expect(paintedOf([{ flags: 0x40 }, { flags: 1 }, { flags: 0 }], [[[END]], [[END]], [[END]]])).toEqual([2]);
    });
});

describe("a Xenogears field's models", () => {
    it('XG-18: every face has its corners where the thing stands, and its texture or colour', () => {
        const field = fakeField([{ flags: 0, place: [1000, -20, 300] }], [TABLE], [[[END]]]);
        const [quad, flat, last, ...more] = readXgMesh(field, readXgThings(field));
        expect(more).toEqual([]);
        expect(quad).toEqual({
            corners: [
                { at: [1000, 30, 300], u: 1, v: 2 },
                { at: [1100, 30, 300], u: 3, v: 4 },
                { at: [1000, 30, 350], u: 5, v: 6 },
                { at: [1100, 30, 350], u: 7, v: 8 },
            ],
            page: 0x11b, clut: 0x1245, colour: null, seeThrough: false,
        });
        expect(flat).toMatchObject({ colour: [10, 20, 30], seeThrough: true });
        expect(flat?.corners).toHaveLength(3);
        /* the page and the table hold from there on; a triangle's third corner is the entry's first bytes */
        expect(last).toMatchObject({ page: 0x11b, clut: 0x1245, colour: null });
        expect(last?.corners.map(c => [c.u, c.v])).toEqual([[12, 13], [14, 15], [9, 11]]);
    });

    it('XG-18: a thing turned a quarter about the upright lies across', () => {
        const field = fakeField([{ flags: 0, turn: [0, 1024, 0] }], [TABLE], [[[END]]]);
        const [quad] = readXgMesh(field, readXgThings(field));
        expect(quad?.corners.map(c => c.at.map(n => Math.round(n) + 0))).toEqual([[0, 10, 0], [0, 10, -100], [50, 10, 0], [50, 10, -100]]);
    });

    it("XG-18: a field's pictures go where they say in video memory, one part under the other", () => {
        const [wide, first, second] = [3, 2, 1];
        const file = new Uint8Array(3 * 2048);
        const view = new DataView(file.buffer);
        [0, 0, 640, 256, 1, 2, wide, 0, 0, 2, 0, 0, 0, 0, first, second].forEach((n, i) => view.setUint16(i * 2, n, true));
        for (let i = 0; i < wide * first; i++) view.setUint16(2048 + i * 2, 100 + i, true);
        for (let i = 0; i < wide * second; i++) view.setUint16(4096 + i * 2, 200 + i, true);
        const vram = readXgVram(file);
        const at = (x: number, y: number): number => vram[y * VRAM_W + x] ?? -1;
        expect([at(641, 258), at(643, 258), at(641, 259), at(643, 259), at(641, 260), at(643, 260)]).toEqual([100, 102, 103, 105, 200, 202]);
        expect(vram.reduce((n, w) => n + Number(w !== 0), 0)).toBe(9);
    });
});
