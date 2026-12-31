import { describe, expect, it } from 'vitest';
import { END, fieldBytes, gives, push, scriptBytes, wordList } from './files.fixtures.js';
import { readFf8Field } from './field-file.js';
import { runFf8Script, scanFf8Script } from './script-run.js';
import { OP, readFf8Script } from './script.js';
import { readFf8Words } from './text.js';

const [ADD, OR] = [0, 13];

describe('FF8-06: a field’s scripts', () => {
    it('are each thing’s own, in the order of their kinds', () => {
        const things = readFf8Script(scriptBytes([
            { kind: 'other', scripts: [[...push(-2), END], [END]] }, { kind: 'line', scripts: [[[OP.addItem], END]] }, { kind: 'other', scripts: [[...push(7), END]] },
        ]));
        expect(things.map(t => [t.kind, t.index, t.scripts.length])).toEqual([['line', 0, 1], ['other', 0, 2], ['other', 1, 1]]);
        expect(things.map(t => t.scripts[0]?.[0])).toEqual([{ op: OP.addItem, value: 0 }, { op: OP.push, value: -2 }, { op: OP.push, value: 7 }]);
    });

    it('refuses a file cut short', () => {
        const file = scriptBytes([{ kind: 'other', scripts: [[END]] }]);
        expect(() => readFf8Script(file.subarray(0, 9))).toThrow(/scripts lie at/);
        expect(readFf8Script(new Uint8Array(0))).toEqual([]);
        expect(() => readFf8Field(fieldBytes({}).subarray(0, 60))).toThrow(/parts lie at/);
    });

    it('run on their own with nothing done yet: what is asked only when something is, isn’t', () => {
        const only = (value: number) => runFf8Script([{ op: OP.pushByte, value: 300 }, { op: OP.jumpUnless, value: 3 }, { op: OP.push, value: 1 }, { op: OP.setPlace, value: 0 }, { op: OP.push, value: 2 }, { op: OP.push, value: 3 }, { op: OP.calculate, value: ADD }, { op: OP.setPlace, value: 0 }], new Map([[300, value]]));
        expect(only(0).map(c => c.stack)).toEqual([[5]]);
        expect(only(1).map(c => c.stack)).toEqual([[1], [5]]);
        /* one that waits for ever is left */
        expect(runFf8Script([{ op: OP.jump, value: 0 }])).toEqual([]);
        expect(() => runFf8Script([{ op: OP.calculate, value: 99 }])).toThrow(/calculation 99/);
    });

    it('read from first to last: a bit it sets is a mark, and any other sum is none', () => {
        const [script] = readFf8Script(scriptBytes([{ kind: 'other', scripts: [gives(5, 450, 2)] }]))[0]?.scripts ?? [];
        const told = scanFf8Script(script ?? []);
        expect(told.map(t => t.marks)).toEqual([8 * 450 + 1, undefined, undefined]);
        expect(told[1]).toMatchObject({ op: OP.addItem, stack: [1, 5] });
        const marks = (from: number, bit: number, sum: number) => scanFf8Script([{ op: OP.pushByte, value: from }, { op: OP.push, value: bit }, { op: OP.calculate, value: sum }, { op: OP.popByte, value: 450 }])[0]?.marks;
        expect([marks(450, 4, OR), marks(451, 4, OR), marks(450, 3, OR), marks(450, 4, ADD)]).toEqual([3602, undefined, undefined, undefined]);
    });
});

describe('FF8-05: the game’s letters', () => {
    it('put in the disc’s own words, and leave a text with what isn’t a letter unread', () => {
        const words = readFf8Words(wordList([['Garden'], ['Town']]), 0);
        expect(readFf8Words(wordList([[1, '- Inn'], [0], ['']]), 0, words)).toEqual(['Town- Inn', 'Garden', null]);
        const odd = wordList([['Inn']]);
        odd[5] = 0x05;
        expect(readFf8Words(odd, 0)).toEqual([null]);
        expect(() => readFf8Words(wordList([['Inn']]).subarray(0, 6), 0)).toThrow(/no end/);
        expect(() => readFf8Words(new Uint8Array(4), 0)).toThrow(/list of 0 words/);
    });
});
