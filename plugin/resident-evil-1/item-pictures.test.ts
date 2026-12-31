import { describe, expect, it } from 'vitest';
import { re1ItemPictures, re1PictureNumbers, re1ReadPictures } from './item-pictures.js';
import { RE1_ITEMS } from './items.js';
import { RE1_NEVER_IN_A_SQUARE } from './things.js';

const u16 = (n: number): number[] => [n & 0xff, n >> 8];
const u32 = (n: number): number[] => [...u16(n & 0xffff), ...u16(n >>> 16)];
const [WIDTH, HEIGHT, TABLES, COLOURS] = [40, 30, 3, 256];

/* made up: every thing's record names the picture of its own number, and picture n has one dot of colour n on the game's backdrop */
const LAST = Math.max(...RE1_ITEMS.keys());
const records = Uint8Array.from(Array.from({ length: LAST }, (_, i) => [1, i + 1, 128, 128]).flat());
const pictures = Uint8Array.from(Array.from({ length: LAST }, (_, i) => Array.from({ length: WIDTH * HEIGHT }, (_, at) => (at === WIDTH + 1 ? i + 1 : [227, 228, 230][at % 3] ?? 0))).flat());
/* only the last of the three tables has red in it */
const colours = Array.from({ length: TABLES * COLOURS }, (_, i) => u16(i >= 2 * COLOURS ? 31 : 31 << 10)).flat();
const screen = Uint8Array.from([...u32(0x10), ...u32(9), ...u32(12 + colours.length), ...u16(0), ...u16(480), ...u16(COLOURS), ...u16(TABLES), ...colours]);
const made = { records, pictures, screen };

describe('Resident Evil: the pictures of what is carried', () => {
    it('RE1-20: each thing has one, the program’s own for its first number', () => {
        const numbers = re1PictureNumbers(records);
        expect([...numbers.keys()].sort()).toEqual([...new Set(RE1_ITEMS.values())].filter(id => !RE1_NEVER_IN_A_SQUARE.includes(id)).sort());
        expect(['beretta', 'bazooka', 'crest-half'].map(id => numbers.get(id))).toEqual([1, 6, 48]);
    });

    it('RE1-20: is in the colours the bag is drawn with, and clear where the game’s backdrop was', () => {
        const [knife] = re1ItemPictures(made);
        if (knife?.kind !== 'image') throw new Error('no picture');
        expect([knife.id, knife.width, knife.height, knife.purpose]).toEqual(['combat-knife', WIDTH, HEIGHT, 'icon']);
        const { pixels } = knife;
        if (!pixels) throw new Error('no dots');
        const dot = (x: number, y: number): number[] => [...pixels.subarray(4 * (y * WIDTH + x), 4 * (y * WIDTH + x) + 4)];
        expect(dot(1, 1)).toEqual([255, 0, 0, 255]);
        expect([dot(0, 0), dot(1, 0), dot(2, 0)]).toEqual([[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    });

    it('RE1-20: a record with no picture, or one past the file’s end, stops the build', () => {
        expect(() => re1PictureNumbers(records.map((b, i) => (i === 1 ? 0 : b)))).toThrow(/no picture/);
        expect(() => re1ItemPictures({ ...made, pictures: pictures.subarray(0, 1000) })).toThrow(/no picture/);
    });

    it('RE1-20: a disc without the file stops the build', () => {
        expect(() => re1ReadPictures({ findFile: () => null, readRange: () => new Uint8Array(), exe: { bytes: new Uint8Array(0x100000), loadAddress: 0x80010000, textSize: 0x100000 } })).toThrow(/ITEM_ALL/);
    });
});
