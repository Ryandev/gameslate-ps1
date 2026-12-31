import { evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { MGS_FLAG_SETS, MGS_MARK_BYTES, mgsFlagSets, mgsStoryIn } from '../marks.js';
import type { MgsValue } from './script.js';
import { mgsAll, mgsAny, mgsIsMark, mgsMark, mgsSetBy, mgsThere } from './there.js';

/* Made-up tests, in the way the game's scripts put them: last sign first. */
const kept = (code: number): MgsValue => ({ kind: 'kept', code });
const number = (value: number): MgsValue => ({ kind: 'number', value });
type Part = Extract<MgsValue, { kind: 'sum' }>['parts'][number];
const sign = (one: number): Part => ({ kind: 'sign', sign: one });
const sum = (...parts: Part[]): MgsValue => ({ kind: 'sum', parts });
const [NOT, EQUAL, UNLIKE, UNDER, UP_TO, AT_LEAST, OR, AND, SET] = [2, 9, 10, 11, 12, 14, 18, 19, 20];
const [STORY, PISTOL, RATION, CARD, LEVEL, BACK, LEFT] = [0x1100000a, 0x11800022, 0x11800064, 0x1180006c, 0x11800002, 0x14040001, 0x12000000];
const BIT = 0x14030020;
const asked = (code: number, one: number, value: number): MgsValue => sum(kept(code), number(value), sign(one));

interface Set { story?: number; marks?: Readonly<Record<number, number>>; bag?: string[]; card?: number; difficulty?: number }
function state({ story = 0, marks = {}, bag = [], card = 0, difficulty = 1 }: Set = {}): GameState {
    const list = Array.from({ length: MGS_MARK_BYTES }, (_, i) => marks[i] ?? 0);
    return { phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'heliport', position: null, objectives: {}, flags: {}, inventory: bag, difficulty: ['easy', 'normal', 'hard', 'extreme'][difficulty] ?? '', counters: { story, card }, flagSets: mgsFlagSets(list, difficulty) };
}
const isThere = (test: MgsValue, set: Set, is = true): boolean => {
    const when = mgsThere([{ test, is }]);
    return typeof when === 'boolean' ? when : evaluate(when, state(set)) === 'met';
};

describe('Metal Gear Solid: when a script puts a thing there', () => {
    it.each<[string, MgsValue, Set, Set]>([
        ['a mark set', kept(BIT), { marks: { 0x20: 8 } }, { marks: { 0x20: 4 } }],
        ['a mark that is 1', asked(BIT, EQUAL, 1), { marks: { 0x20: 8 } }, {}],
        ['a mark that isn’t 1', asked(BIT, UNLIKE, 1), {}, { marks: { 0x20: 8 } }],
        ['a mark not set', sum(number(0), kept(BIT), sign(NOT)), {}, { marks: { 0x20: 8 } }],
        ['the story before a point', asked(STORY, UNDER, 51), { story: 50 }, { story: 51 }],
        ['the story from a point, the other way round', sum(number(51), kept(STORY), sign(UP_TO)), { story: 51 }, { story: 50 }],
        ['a stretch of the story', sum(asked(STORY, AT_LEAST, 19), asked(STORY, UNDER, 22), sign(AND)), { story: 21 }, { story: 22 }],
        ['either of two points', sum(asked(STORY, EQUAL, 3), asked(STORY, EQUAL, 9), sign(OR)), { story: 9 }, { story: 5 }],
        ['a weapon not found yet', asked(PISTOL, UNDER, 0), {}, { bag: ['socom'] }],
        ['the same, as the scripts also have it', sum(kept(PISTOL), number(0), number(1), sign(1), sign(EQUAL)), {}, { bag: ['socom'] }],
        ['a weapon found', asked(PISTOL, AT_LEAST, 0), { bag: ['socom'] }, {}],
        ['a card of a level', asked(CARD, AT_LEAST, 4), { card: 4 }, { card: 3 }],
        ['a difficulty', asked(LEVEL, EQUAL, 0), { difficulty: 0 }, { difficulty: 1 }],
        ['a byte of the list', asked(0x12000065, EQUAL, 2), { marks: { 0x65: 2 } }, { marks: { 0x65: 3 } }],
        ['a count of two bytes', asked(0x11000044, AT_LEAST, 3), { marks: { 0x44: 3 } }, { marks: { 0x44: 2 } }],
        ['a count of two bytes, over 255', asked(0x11000044, UNDER, 3), { marks: { 0x44: 1 } }, { marks: { 0x44: 1, 0x45: 1 } }],
    ])('MGS-16: knows %s', (_, test, yes, no) => {
        expect([isThere(test, yes), isThere(test, no)]).toEqual([true, false]);
        expect([isThere(test, yes, false), isThere(test, no, false)]).toEqual([false, true]);
    });

    it('MGS-16: leaves out nothing for a test it can’t tell, whichever way it is asked', () => {
        for (const test of [asked(0x1180000a, EQUAL, 0), asked(RATION, UP_TO, 0), asked(0x16000008, EQUAL, 5), number(1)]) expect([mgsThere([{ test, is: true }]), mgsThere([{ test, is: false }])]).toEqual([true, true]);
        const either = sum(asked(STORY, EQUAL, 3), asked(0x1180000a, EQUAL, 0), sign(OR));
        expect(mgsThere([{ test: either, is: true }])).toBe(true);
        expect(isThere(sum(asked(STORY, EQUAL, 3), asked(0x1180000a, EQUAL, 0), sign(AND)), { story: 4 })).toBe(false);
    });

    it('MGS-16: asks of one stretch of the story only what differs in it', () => {
        expect(mgsThere([{ test: asked(STORY, UNDER, 5), is: true }, { test: asked(STORY, UNDER, 3), is: false }])).toEqual({ counter: 'story', gte: 3, lte: 4 });
        expect([mgsAll([]), mgsAny([]), mgsAll([true, false]), mgsAny([true, false])]).toEqual([true, false, false, true]);
    });
});

describe('Metal Gear Solid: what was taken', () => {
    const AT = 0x79;
    const mark = mgsMark(0x12000079, false);
    const isGone = (count: number, taken: number, difficulty: number): boolean => evaluate(mark, state({ marks: { 0: count, [AT]: taken }, difficulty })) === 'met';

    it('MGS-17: is back after so many comings and goings, by the difficulty', () => {
        expect([0, 1, 2].map(difficulty => Array.from({ length: 12 }, (_, i) => isGone(140 + i, 140, difficulty)).filter(gone => gone).length)).toEqual([3, 5, 7]);
        expect(Array.from({ length: 127 }, (_, i) => isGone(128 + i, 128, 3)).every(gone => gone)).toBe(true);
    });

    it('MGS-17: was never taken with no count beside it, and is still told as the count starts again', () => {
        expect([isGone(140, 0, 1), isGone(0, 0, 1), isGone(129, 255, 1), isGone(133, 255, 1)]).toEqual([false, false, true, false]);
    });

    it('MGS-17: is marked by its own step, a bit for good or the count for a while', () => {
        const put = [sum(kept(BIT), number(1), sign(SET)), sum(kept(BIT), number(0), sign(SET)), sum(kept(0x12000079), kept(LEFT), sign(SET)), asked(BIT, EQUAL, 1)].map(mgsSetBy);
        expect(put.map(one => one !== undefined && mgsIsMark(one))).toEqual([true, false, true, false]);
        expect(mgsMark(BIT, false)).toEqual({ bit: { set: MGS_FLAG_SETS.marks, index: 0x20, mask: 8 } });
        expect(mgsMark(0x12000079, true)).toEqual({ bit: { set: MGS_FLAG_SETS.goneThree, index: 15, mask: 2 } });
        const there = mgsThere([{ test: kept(BACK), is: true }], mark);
        expect(there).toEqual({ not: mark });
        /* with no mark of its own there is no telling */
        expect(mgsThere([{ test: kept(BACK), is: true }])).toBe(true);
    });

    it('MGS-16: the story is the two bytes the scripts count it in', () => {
        const list = new Array<number>(20).fill(0);
        [list[10], list[11]] = [21, 1];
        expect(mgsStoryIn(list)).toBe(277);
    });
});
