import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { join, letters, scriptBytes, u16 } from './field.fixtures.js';
import { readFf7FieldWords } from './field-script.js';
import { kernelBytes, textsBytes } from './kernel.fixtures.js';
import { ff7NameLists, readFf7Kernel, readFf7Texts } from './kernel.js';
import { readFf7Text } from './text.js';

describe('Final Fantasy VII: the game’s letters', () => {
    it.each([
        ['plain ones', letters('Ab 1!'), 'Ab 1!'],
        ['accents and marks', [0x21, 0x6e, 0x07, 0xe2, 0x22, 0xff], 'Aé’, B'],
        ['up to the end mark', [...letters('One'), ...letters('Two')], 'One'],
        ['without a colour', [0xfe, 0xd2, ...letters('Red')], 'Red'],
        ['nothing', [0xff], null],
        ['someone’s own name, which only a save knows', [0x21, 0xea, 0xff], null],
    ])('reads %s', (_, bytes, text) => {
        expect(readFf7Text(bytes)).toBe(text);
    });
});

describe('Final Fantasy VII: names off the disc', () => {
    it('FF7-06: reads a disc’s names by the ids the bag gives', () => {
        const lists = ff7NameLists(readFf7Kernel(kernelBytes()));
        expect(lists.items.map(e => [e.id, e.name])).toEqual([
            ['item_0', 'Made Tonic'], ['item_2', 'Made Tent'], ['item_128', 'Made Sword'], ['item_256', 'Made Band'], ['item_288', 'Made Ring'],
        ]);
        expect(lists.materia.map(e => [e.id, e.name])).toEqual([['materia_0', 'Made Orb'], ['materia_1', 'Made Orb Plus']]);
        expect(lists.key_items.map(e => [e.id, e.name])).toEqual([['key_0', 'Made Key']]);
    });

    it('writes out a text that copies an earlier one', () => {
        /* a copy of 4 of the first text's letters, then one of its own */
        const first = letters('Tonical');
        const copy = (back: number, pairs: number): number[] => [0xf9, (pairs << 6) | (back - 1)];
        const section = join(u16(4, 4 + first.length), first, [0x21], copy(9, 0), letters('c'));
        expect(readFf7Texts(section)).toEqual(['Tonical', 'ATonic']);
        /* a copy that meets an end mark ends there too */
        expect(readFf7Texts(join(u16(4, 4 + 3), letters('Hi'), copy(3, 3)))).toEqual(['Hi', 'Hi']);
    });

    it.each([
        ['a file cut short', () => readFf7Kernel(kernelBytes().subarray(0, 100)), /ends before section|ends early/],
        ['a section of another length', () => readFf7Kernel(join(u16(zlib.gzipSync(new Uint8Array(4)).length, 5, 0), zlib.gzipSync(new Uint8Array(4)))), /unpacks to 4 bytes, not 5/],
        ['texts whose starts make no sense', () => readFf7Texts(u16(7, 7)), /texts start at 7/],
        ['a text with no end', () => readFf7Texts(join(u16(2), [0x21])), /has no end/],
        ['a text from before its section', () => readFf7Texts(join(u16(2), [0xf9, 0x3f, 0xff])), /copies from before/],
        ['something that is no letter', () => readFf7Texts(join(u16(2), [0x21, 0xf7, 0xff])), /no letter/],
    ])('FF7-05: stops at %s', (_, read, why) => {
        expect(read).toThrow(why);
    });

    it('reads the dot in a weapon’s initials', () => {
        expect(readFf7Texts(join(u16(2), [0x21, 0xc1, 0x2d, 0xff]))).toEqual(['A·M']);
    });

    it('leaves out a name that is blank', () => {
        expect(readFf7Texts(textsBytes(['', '  ']))).toEqual([null, null]);
    });
});

describe('Final Fantasy VII: what a field’s scripts say', () => {
    it('FF7-07: reads the name the game’s menu shows there', () => {
        expect(readFf7FieldWords(scriptBytes())).toEqual({ names: ['Made Up Town'], story: [], bits: [] });
    });

    it('goes over every order by its own length, and gives each name and story value once', () => {
        const orders = [
            0x0f, 0xf6, 0x43, 0x43, 0x43, 0x43, /* SPECIAL's own order of 6 */
            0x0f, 0xf9, /* and of 2 */
            0x28, 5, 0x43, 0x43, 0x43, /* a model's order gives its length */
            0x20, ...new Array<number>(10).fill(0x43), /* 11 long */
            0x81, 0x20, 0, 0x2c, 0x01, /* the story word to 300 */
            0x81, 0x20, 2, 0x43, 0x43, /* another word of the bank */
            0x81, 0x22, 0, 0x43, 0x43, /* to what another word holds */
            0x82, 0x10, 232, 5, /* a bit of the save's first bank */
            0x82, 0x30, 232, 6, /* and of another */
            0x43, 0, 0x43, 1, 0x43, 0,
        ];
        expect(readFf7FieldWords(scriptBytes(orders))).toEqual({ names: ['Not this', 'Made Up Town'], story: [300], bits: ['232.5'] });
    });

    it('finds a name among 256 texts, whose count is a byte that says 0', () => {
        const script = scriptBytes([0x43, 200], Array.from({ length: 256 }, (_, i) => letters(i === 200 ? 'Tower' : 'x')));
        const text = new DataView(script.buffer).getUint16(4, true);
        script[text + 1] = 0;
        expect(readFf7FieldWords(script).names).toEqual(['Tower']);
    });

    it('gives no name for one the player’s own names are in, or for none', () => {
        expect(readFf7FieldWords(scriptBytes([0x43, 0], [[0xea, ...letters('’s House')]])).names).toEqual([]);
        expect(readFf7FieldWords(scriptBytes([])).names).toEqual([]);
        /* a leftover field asks for a text it hasn't got, or has no texts at all */
        expect(readFf7FieldWords(scriptBytes([0x43, 9])).names).toEqual([]);
        const none = scriptBytes([0x43, 0], []);
        expect(readFf7FieldWords(none.subarray(0, none.length - 2)).names).toEqual([]);
    });

    it.each([
        ['an order the game doesn’t have', scriptBytes([0x1a]), /has no order 1a/],
        ['a model’s order with no length', scriptBytes([0x28, 0]), /has no order 28/],
        ['an order that runs into the next script', scriptBytes([0x20]), /runs to/],
        ['scripts too short', new Uint8Array(8), /take 8 bytes/],
        ['texts before the scripts', scriptBytes().map((b, i) => (i === 4 ? 0 : b)), /scripts lie from/],
        ['scripts that start elsewhere', scriptBytes().map((b, i) => (i === 44 ? b + 1 : b)), /start at/],
    ])('FF7-05: stops at %s', (_, bytes, why) => {
        expect(() => readFf7FieldWords(bytes)).toThrow(why);
    });
});
