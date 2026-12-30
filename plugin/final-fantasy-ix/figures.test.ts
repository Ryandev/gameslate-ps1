import { describe, expect, it } from 'vitest';
import { join, u16, u32 } from '../final-fantasy-vii/field.fixtures.js';
import { FF9_FOLDER, FF9_PART, openFf9Archive } from './archive.js';
import { Ff9Discs } from './assets.js';
import { ff9Figure, ff9LooksOf } from './figures.js';
import { boxOf, discOf, pictureBytes } from './files.fixtures.js';

const [MODEL, WAITS] = [40, 77];
const QUARTER_TURN = 1024 >> 4;
const [BODY, SPARE] = [0b01, 0b10];
/* one bone and two groups of one three-cornered face, the second twice as big */
const [BONES_AT, GROUPS_AT] = [0x14, 0x18];
const SHARED_AT = GROUPS_AT + 2 * 0x28;
const bigger = (size: number): Uint8Array => u16(0, 0, 0, 0, size, 0, 0, 0, 0, size, 0, 0);
const [FACES_AT, UVS_AT, POINTS_AT] = [SHARED_AT + 4, SHARED_AT + 4 + 0x14, SHARED_AT + 4 + 0x14 + 4];
const group = (points: number, kind = 1): Uint8Array =>
    join(u16(0, ...Array.from({ length: 8 }, (_, i) => (i === kind ? 1 : 0)), 0), u32(SHARED_AT, points, FACES_AT, UVS_AT), u32(0));
const header = (kind = 1): Uint8Array => join(
    [0, 0, 1, 2], new Uint8Array(8), u32(BONES_AT, GROUPS_AT), u16(0), [0, 0], group(POINTS_AT, kind), group(POINTS_AT + 24, kind),
    u16(3, 0), join(u16(0, 1, 2), [0, 0], new Uint8Array(4), u16(0, 0, 0), u16(0)), [0, 0, 0, 0], bigger(10), bigger(20));
/* stands at 5, 6, 7, a quarter turned about Z */
const motion = join(new Uint8Array(4), u16(5, 6, 7), u16(7), u32(0x14, 0), u16(0, 0, QUARTER_TURN, 7));
const modelFile = (kind = 1): Uint8Array => boxOf([[FF9_PART.boxes, [[0, boxOf([[FF9_PART.model, [[0, header(kind)]]], [FF9_PART.motion, [[WAITS, motion]]], [FF9_PART.pictures, [[0, pictureBytes()]]]])]]]]);
/* its picture goes to 640, 256, its colours to line 300, and it is read 16 pixels to the right */
const battleFile = (model = MODEL, moved = 16): Uint8Array => boxOf([[FF9_PART.skins, [[0, join([0xdc, 1, 0, 0], u16(model, 0), u32((1 << 24) | 12, 0), u16(10 | 16 | 128, 300 << 6), u16(moved, 0), u16(640, 256, 16, 16))]]]]);
const figure = (hidden: number, battle = battleFile(), model = modelFile()) => ff9Figure(battle, { model: MODEL, motion: WAITS, hidden }, model);
const points = (hidden: number) => figure(hidden).map(f => f.corners.map(c => c.point.map(Math.round)));

describe('FF9-21: an enemy as it stands in its fight', () => {
    it('is placed by the first frame of the way it waits', () => {
        expect(points(SPARE)).toEqual([[[5, 6, 7], [5, 16, 7], [-5, 6, 7]]]);
    });

    it('leaves out what its battle hides, and shows all of one that begins unseen', () => {
        expect(points(BODY)).toEqual([[[5, 6, 7], [5, 26, 7], [-15, 6, 7]]]);
        expect(points(BODY | SPARE)).toHaveLength(2);
    });

    it('has its picture where its battle puts it', () => {
        const [RED, BLUE] = [0xff0000ff, 0xffff0000];
        expect(figure(SPARE)[0]?.texel(0, 0)).toBe(BLUE);
        expect(figure(SPARE, battleFile(MODEL, 0))[0]?.texel(0, 0)).toBe(RED);
    });

    it('fails with a reason where the battle has no such model, or a face is of another kind', () => {
        expect(() => figure(0, battleFile(MODEL + 1))).toThrow(/where the pictures of model 40 go/);
        expect(() => figure(0, battleFile(), modelFile(3))).toThrow(/a kind no enemy has/);
    });

    it('is told by the enemy’s own row, and by a disc that has its model', () => {
        const row = new Uint8Array(116);
        for (const [at, value] of [[0x1e, 40], [0x20, 77], [0x2c, 2]] as const) row[at] = value;
        expect(ff9LooksOf(row)).toEqual({ model: 40, motion: 77, hidden: 2 });
        const discs = new Ff9Discs([openFf9Archive(discOf({ [FF9_FOLDER.battles]: [], [FF9_FOLDER.models]: [] }))]);
        expect(discs.foePictures(0)).toEqual([]);
    });
});
