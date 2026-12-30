import { evaluate, findPinIcon, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { isTakenPin } from '../treasure-pins.js';
import { FF7_ALL_BANKS, FF7_BANK_BYTES, FF7_RAM } from './addresses.js';
import { paintFf7Field } from './background.js';
import { FF7_TRACKED } from './evidence.js';
import { datBytes, mimBytes, peopleBytes, u16 } from './field.fixtures.js';
import { readFf7Field } from './field-file.js';
import { readFf7FieldFinds, type Ff7Find } from './field-finds.js';
import { ff7FindPins } from './find-pins.js';
import { ff7Floor } from './map.js';
import { ff7Pack } from './pack.js';
import { readFf7Raw } from './raw.js';
import { ff7State } from './source.js';
import { seedFf7Console } from './console.fixtures.js';

/* the orders of a made-up field's scripts; a bank's number is in the upper half of its byte */
const placed = (x: number, y: number, z: number): number[] => [0xa5, 0, 0, ...u16(x, y, z, 0)];
const line = (...ends: readonly number[]): number[] => [0xd0, ...u16(...ends)];
const giveItem = (id: number, count = 1): number[] => [0x58, 0, ...u16(id), count];
const giveMateria = (id: number): number[] => [0x5b, 0, 0, id, 0, 0, 0];
const setBit = (bank: number, byte: number, bit: number): number[] => [0x82, bank << 4, byte, bit];
const orMask = (bank: number, byte: number, mask: number): number[] => [0x91, bank << 4, byte, mask];
const ifBit = (bank: number, byte: number, bit: number, how = 9): number[] => [0x14, bank << 4, byte, bit, how, 1];
const openShop = (number: number): number[] => [0x49, 0, 8, number];

const findsOf = (...people: readonly (readonly number[][])[]): readonly Ff7Find[] => readFf7FieldFinds(peopleBytes(people)).finds;
const chest = (give: number[], mark: number[] = setBit(1, 48, 7), test: number[] = ifBit(1, 48, 7)): number[][] => [[...placed(10, 20, 5), ...test], [...give, ...mark]];

describe('Final Fantasy VII: what there is to find in a field', () => {
    it.each([
        ['an item', giveItem(3), { kind: 'items', thing: { id: 3, count: 1 } }],
        ['several of one item', giveItem(300, 2), { kind: 'items', thing: { id: 300, count: 2 } }],
        ['materia', giveMateria(49), { kind: 'materia', thing: { id: 49, count: 1 } }],
        ['a key item, which is a bit itself', setBit(1, 0x44, 6), { kind: 'key_items', thing: { id: 38, count: 1 } }],
    ])('FF7-17: reads %s, where it lies and the bit that marks it', (_, give, found) => {
        expect(findsOf(chest(give))).toMatchObject([{ ...found, person: 0, mark: { index: 48, bit: 7 }, spot: [10, 20, 5] }]);
    });

    it.each([
        ['a bank’s second number', setBit(4, 9, 1), ifBit(3, 9, 1), { index: 0x109, bit: 1 }],
        ['the third bank', setBit(11, 9, 1), ifBit(11, 9, 1, 10), { index: 0x209, bit: 1 }],
        ['the fourth', setBit(13, 9, 1), ifBit(13, 9, 1), { index: 0x309, bit: 1 }],
        ['the fifth', setBit(15, 9, 1), ifBit(7, 9, 1), { index: 0x409, bit: 1 }],
        ['masks', orMask(1, 9, 0x20), ifBit(1, 9, 0x20, 6), { index: 9, bit: 5 }],
        ['a mask read back as a bit', orMask(1, 9, 0x20), ifBit(1, 9, 5), { index: 9, bit: 5 }],
    ])('FF7-17: knows a mark by %s', (_, set, test, mark) => {
        expect(findsOf(chest(giveItem(3), set, test))).toMatchObject([{ mark }]);
    });

    it.each([
        ['one nobody looks at again', chest(giveItem(3), setBit(1, 48, 7), [])],
        ['one that only another person looks at', chest(giveItem(3), setBit(1, 48, 7), ifBit(1, 48, 6))],
        ['two that could each be it', chest(giveItem(3), [...setBit(1, 48, 7), ...setBit(1, 48, 6)], [...ifBit(1, 48, 7), ...ifBit(1, 48, 6)])],
        ['one that isn’t saved', chest(giveItem(3), setBit(5, 48, 7), [...ifBit(5, 48, 7), ...placed(1, 1, 1)])],
        ['one whose bit a variable names', chest(giveItem(3), [0x82, 0x11, 48, 7], [0x14, 0x11, 48, 7, 9, 1, ...placed(1, 1, 1)])],
        ['a thing with no place', [[...ifBit(1, 48, 7)], [...giveItem(3), ...setBit(1, 48, 7)]]],
        ['a thing whose number is a variable', chest([0x58, 0x50, ...u16(3), 1])],
    ])('FF7-17: guesses no mark and no place: %s', (_, person) => {
        expect(findsOf(person)).toEqual([]);
    });

    it('FF7-17: leaves out the bit the things of one town share', () => {
        const [set, test] = [[...setBit(3, 25, 0), ...setBit(3, 25, 2)], [...ifBit(3, 25, 0), ...ifBit(3, 25, 2)]];
        expect(findsOf(chest(giveItem(3), set, test))).toMatchObject([{ mark: { index: 0x119, bit: 2 } }]);
    });

    it.each([
        ['Kalm', 3, 25, 1],
        ['the last cave', 1, 49, 6],
        ['the last cave and the cannon', 15, 0x92, 4],
    ])('FF7-17: doesn’t say which of two things one bit is for was taken: %s', (_, bank, byte, bit) => {
        expect(findsOf(chest(giveItem(3), setBit(bank, byte, bit), ifBit(bank, byte, bit)))).toMatchObject([{ mark: { bit }, thing: null }]);
    });

    it.each([
        ['a coupon handed in', 1, 160, 6],
        ['an errand', 1, 162, 3],
        ['a chest filled again', 3, 177, 1],
        ['the one beside it', 3, 177, 2],
    ])('FF7-17: shows nothing whose bit another script takes back: %s', (_, bank, byte, bit) => {
        expect(findsOf(chest(giveItem(3), setBit(bank, byte, bit), ifBit(bank, byte, bit)))).toEqual([]);
    });

    it('FF7-17: takes the lines round one thing for one, in the middle', () => {
        const side = (y: number): number[][] => [[...line(0, y, 0, 100, y, 10), ...ifBit(1, 48, 7)], [...giveMateria(1), ...setBit(1, 48, 7)]];
        expect(findsOf(side(0), side(200))).toMatchObject([{ person: 0, spot: [50, 100, 5] }]);
    });

    it('FF7-17: gives a thing that leaves no mark none, and says no more than it knows of a choice', () => {
        expect(findsOf([placed(1, 2, 3), giveItem(3)])).toMatchObject([{ mark: null, thing: { id: 3 } }]);
        expect(findsOf([placed(1, 2, 3), [], [], giveItem(3)])).toEqual([]);
        expect(findsOf(chest([...giveItem(3), ...giveItem(4)]))).toMatchObject([{ thing: null, mark: { index: 48 } }]);
    });

    it('FF7-19: finds who opens a shop, once for the lines round one counter', () => {
        const counter = (x: number): number[][] => [line(x, 0, 0, x, 0, 0), openShop(46)];
        const { shops } = readFf7FieldFinds(peopleBytes([[placed(1, 2, 3), openShop(4)], counter(0), counter(10), [placed(9, 9, 9), [0x49, 0, 9, 0]]]));
        expect(shops).toEqual([{ person: 0, spot: [1, 2, 3] }, { person: 1, spot: [5, 0, 0] }]);
    });
});

describe('Final Fantasy VII: a field’s things on the Map', () => {
    const pins = () => {
        const script = peopleBytes([chest(giveItem(3, 2)), chest(giveMateria(49), setBit(15, 9, 1), ifBit(15, 9, 1)), [placed(1, 2, 3), giveItem(7)], [placed(4, 5, 6), openShop(1)]]);
        const field = readFf7Field(datBytes({ script }));
        return ff7Floor(123, field, paintFf7Field(field.tiles, mimBytes())).layer.landmarks.filter(p => p.category);
    };
    const stateWith = (index: number, byte: number): GameState => {
        const psx = seedFf7Console();
        psx.write(FF7_RAM.save + FF7_ALL_BANKS.from + index, 1, byte);
        const raw = readFf7Raw(psx.memory);
        const state = raw && ff7State(raw, 0, FF7_TRACKED);
        if (!state) throw new Error('no state');
        return state;
    };

    it('FF7-17: ticks each by its own bit of the save', () => {
        const [item, materia] = [pins().find(p => p.id === 'find_f123_48_7'), pins().find(p => p.id === 'find_f123_1033_1')];
        if (!item?.hiddenWhen || !materia?.hiddenWhen) throw new Error('a pin has nothing to tick it');
        const taken = (index: number, byte: number) => [item, materia].map(p => p.hiddenWhen && evaluate(p.hiddenWhen, stateWith(index, byte)));
        expect(taken(48, 0x80)).toEqual(['met', 'unmet']);
        expect(taken(4 * FF7_BANK_BYTES + 9, 0b10)).toEqual(['unmet', 'met']);
        expect(taken(48, 0x7f)).toEqual(['unmet', 'unmet']);
    });

    it('FF7-18: names what a thing is only once it is taken', () => {
        const all = pins();
        const untaken = all.filter(p => !isTakenPin(p));
        expect(untaken.map(p => p.label)).toEqual(['Item', 'Materia', 'Item', 'Shop']);
        expect(untaken.map(p => p.context)).toEqual(['Holds Ether × 2.', expect.stringMatching(/^Holds /), expect.stringContaining('doesn’t say'), undefined]);
        for (const pin of untaken.slice(0, 2)) expect(pin.contextRevealWhen).toEqual(all.find(p => p.id === `${pin.id}_taken`)?.revealWhen);
        expect(all.filter(isTakenPin).map(p => p.label)[0]).toBe('Item: Ether × 2');
    });

    it('FF7-23: tells an item, materia, a key item and a shop apart, by what the Map draws', () => {
        const script = peopleBytes([chest(giveItem(3)), chest(giveMateria(49), setBit(1, 48, 6), ifBit(1, 48, 6)), chest(setBit(1, 0x44, 6), setBit(1, 48, 5), ifBit(1, 48, 5)), [placed(4, 5, 6), openShop(1)]]);
        const field = readFf7Field(datBytes({ script }));
        const drawn = ff7FindPins(123, readFf7FieldFinds(field.script), spot => [...spot]);
        const { pinRules, pinCategories = [] } = ff7Pack.catalogue;
        const state = stateWith(48, 0);
        const looks = (isTaken: boolean) =>
            drawn.filter(p => isTakenPin(p) === isTaken).map(p => findPinIcon(p, pinRules, state));
        expect(looks(false)).toEqual(['chest', 'ball', 'key', 'stall']);
        expect(looks(true)).toEqual(['chest', 'ball', 'key']);
        /* until the pictures are built */
        expect(drawn.filter(p => !isTakenPin(p)).map(p => `${pinCategories.find(c => c.id === p.category)?.icon} ${p.tint}`)).toEqual(['item yellow', 'powerup green', 'key orange', 'npc undefined']);
        /* a door to a place with such a word in its name keeps its door */
        for (const label of ['To Materia Store', 'To Item Store']) expect(findPinIcon({ id: 'exit', label, kind: 'exit' }, pinRules, state)).toBeUndefined();
    });

    it('FF7-17: gives every kind of pin its own row in the Map’s list', () => {
        const declared = new Set((ff7Pack.catalogue.pinCategories ?? []).map(c => c.id));
        expect(pins().filter(p => !declared.has(p.category ?? ''))).toEqual([]);
    });
});
