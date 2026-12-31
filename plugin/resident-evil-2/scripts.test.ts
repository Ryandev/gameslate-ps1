import { Bytes } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { re2MayBe } from './branches.js';
import { re2FoundIn, re2ScriptParts, type Re2Found } from './scripts.js';

/* made-up scripts, in the game's own steps: no room of the game's is here */
const word = (n: number): number[] => [n & 0xff, (n >> 8) & 0xff];
const thing = (item: number, count: number, mark: number, [x, z, w, h] = [100, 200, 40, 60]): number[] => [
    0x4e, 1, 2, 0x31, 3, 0, ...[x, z, w, h].flatMap(n => word(n ?? 0)), ...word(item), ...word(count), ...word(mark), 0, 0,
];
const thingCornered = (item: number, mark: number, corners: readonly number[]): number[] => [
    0x69, 1, 2, 0x31, 0, 0, ...corners.flatMap(word), ...word(item), ...word(1), ...word(mark), 0, 0,
];
const door = (stage: number, room: number, lock: number, key: number): number[] => [
    0x3b, 1, 1, 0x31, 0, 0, ...[10, 20, 30, 40].flatMap(word), ...Array.from({ length: 8 }, () => 0), stage, room, 0, 0, 0, 0, 0, lock, key, 0,
];
const test = (bank: number, mark: number, value: number): number[] => [0x21, bank, mark, value];
const END_IF = [0x08, 0];
const when = (tests: readonly number[], steps: readonly number[]): number[] => [0x06, 0, ...word(tests.length + steps.length + 2), ...tests, ...steps, ...END_IF];
const whenElse = (tests: readonly number[], steps: readonly number[], others: readonly number[]): number[] => [
    0x06, 0, ...word(tests.length + steps.length + 4), ...tests, ...steps, 0x07, 0, ...word(4 + others.length + 2), ...others, ...END_IF,
];
const END = [0x01];
function part(...scripts: readonly (readonly number[])[]): Bytes {
    let at = 2 * scripts.length;
    const starts = scripts.flatMap(s => word((at += s.length) - s.length));
    return new Bytes(Uint8Array.from([...starts, ...scripts.flat()]));
}
const named = (found: readonly Re2Found[]): number[] => found.flatMap(f => (f.kind === 'thing' ? f.mark : f.kind === 'door' ? -f.lock : []));
const known = (values: Readonly<Record<string, number>>) => (bank: number, mark: number) => values[`${bank}.${mark}`];

describe("Resident Evil 2: a room's scripts", () => {
    it('RE2-16: gives a thing with its number, its count, its mark and the middle of its area', () => {
        expect(re2FoundIn([part([...thing(20, 15, 92), ...END])])).toEqual([{ kind: 'thing', x: 120, z: 230, reach: 40, level: 3, when: [], item: 20, count: 15, mark: 92 }]);
        const [cornered] = re2FoundIn([part([...thingCornered(38, 7, [0, 0, 80, 0, 80, 40, 0, 40]), ...END])]);
        expect(cornered).toMatchObject({ x: 40, z: 20, reach: 40, item: 38, mark: 7 });
    });

    it('RE2-17, RE2-47: gives every door as an exit with where it leads, and one with a lock as a door too, with its key', () => {
        const found = re2FoundIn([part([...door(1, 9, 0x88, 90), ...door(1, 5, 0, 0), ...END])]);
        expect(found).toMatchObject([{ kind: 'exit', to: { stage: 1, room: 9 } }, { kind: 'door', to: { stage: 1, room: 9 }, lock: 8, key: 90 }, { kind: 'exit', to: { stage: 1, room: 5 } }]);
    });

    it('RE2-16: knows which story each side of a test is for', () => {
        const found = re2FoundIn([part([...whenElse(test(1, 1, 0), thing(20, 1, 5), thing(21, 1, 6)), ...thing(38, 1, 7), ...END])]);
        const inStory = (b: number): number[] => named(found.filter(f => re2MayBe(f.when, known({ '1.1': b }))));
        expect(inStory(0)).toEqual([5, 7]);
        expect(inStory(1)).toEqual([6, 7]);
        /* a test of something not known rules out neither side */
        expect(named(found.filter(f => re2MayBe(f.when, known({}))))).toEqual([5, 6, 7]);
    });

    it('RE2-16: reads on past an end that is only inside a branch, and stops at the script’s own', () => {
        const early = [...when(test(1, 6, 1), END), ...thing(20, 1, 5), ...END, 0xff, 0xff];
        expect(named(re2FoundIn([part(early)]))).toEqual([5]);
    });

    it('RE2-16: leaves out what is in a script that nothing starts', () => {
        const run = (script: number): number[] => [0x18, script];
        const main = part([...run(3), ...END], END, [...thing(1, 1, 8), ...END], [...thing(20, 1, 9), ...END]);
        expect(named(re2FoundIn([part(END), main]))).toEqual([9]);
    });

    it('RE2-16: stops on a step that isn’t one', () => {
        expect(() => re2FoundIn([part([0xf0, 0, 0])])).toThrow('a script goes wrong at 2: step 240');
    });

    it('finds the two parts of a room’s file by its header, each up to the next part or the end', () => {
        const header = new Uint8Array(8 + 4 * 23);
        const view = new DataView(header.buffer);
        [[3, 900], [16, 200], [17, 500]].forEach(([i, at]) => view.setUint32(8 + 4 * (i ?? 0), at ?? 0, true));
        expect(re2ScriptParts(new Bytes(header), 1000)).toEqual([{ from: 200, to: 500 }, { from: 500, to: 900 }]);
    });
});
