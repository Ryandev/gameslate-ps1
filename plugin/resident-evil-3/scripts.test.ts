import { Bytes } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { re2MayBe } from '../resident-evil-2/branches.js';
import { re3ScriptsIn, RE3_STEP_BYTES } from './scripts.js';

/* made-up scripts, in the game's own steps: no room of the game's is here */
const s16 = (n: number): number[] => [n & 0xff, (n >> 8) & 0xff];
/** A step of its own length: what isn't given is 0. */
const step = (kind: number, ...given: readonly number[]): number[] => {
    const bytes = RE3_STEP_BYTES[kind] ?? 0;
    expect(given.length).toBeLessThan(bytes);
    return [kind, ...given, ...Array<number>(bytes - 1 - given.length).fill(0)];
};
function script(...scripts: readonly (readonly (readonly number[])[])[]): Bytes {
    const flat = scripts.map(s => s.flat());
    let at = 2 * flat.length;
    const starts = flat.flatMap(s => s16((at += s.length) - s.length));
    return new Bytes(Uint8Array.from([...starts, ...flat.flat()]));
}
const END = step(0x01);
const door = ({ lock = 0, key = 0 } = {}): number[] => step(0x61, 1, 0, 0, 2, 0, ...[1000, 2000, 400, 800, 50, -1800, 70, 0].flatMap(s16), 1, 5, 0, 0, 0, 0, 0, lock, key);
const thing = (item: number, mark: number): number[] => step(0x67, 1, 2, 0x31, 3, 0, ...[100, 200, 300, 500, item, 7, mark].flatMap(s16));
const test = (bank: number, mark: number, value: number): number[] => step(0x4c, bank, mark, value);
const END_IF = step(0x08);
const when = (tests: readonly (readonly number[])[], steps: readonly (readonly number[])[]): number[] => {
    const inside = [...tests.flat(), ...steps.flat(), ...END_IF];
    return [...step(0x06, 0, ...s16(inside.length)), ...inside];
};
const whenElse = (tests: readonly (readonly number[])[], steps: readonly (readonly number[])[], others: readonly (readonly number[])[]): number[] => {
    const [first, second] = [[...tests.flat(), ...steps.flat()], [...others.flat(), ...END_IF]];
    return [...step(0x06, 0, ...s16(first.length + 4)), ...first, ...step(0x07, 0, ...s16(4 + second.length)), ...second];
};

describe("Resident Evil 3: a room's scripts", () => {
    it('RE3-04: a door has its spot, its reach and where it leads', () => {
        expect(re3ScriptsIn(script([door(), END])).doors).toEqual([
            { x: 1200, z: 2400, reach: 400, level: 2, to: { stage: 1, room: 5 }, arrives: { x: 50, y: -1800, z: 70 }, lock: null, when: [], isRun: true },
        ]);
    });

    it('RE3-17: a door with a lock has its mark, without the bit that says so, and its key', () => {
        expect(re3ScriptsIn(script([door({ lock: 0x86, key: 115 }), END])).doors).toMatchObject([{ lock: { mark: 6, key: 115 } }]);
    });

    it.each([['a thing', 0x67], ['what can be looked at', 0x63]] as const)('RE3-03: %s has the spot it is used from', (_, kind) => {
        expect(re3ScriptsIn(script([step(kind, 0, 0, 0, 1, 0, ...[100, 200, 300, 500].flatMap(s16)), END])).uses).toEqual([{ x: 250, z: 450, reach: 300, level: 1 }]);
    });

    it('RE3-04, RE3-16: a door and a thing given by their four corners have the middle of them', () => {
        const corners = [0, 0, 1000, 0, 1000, 600, 0, 600];
        const { doors, things } = re3ScriptsIn(script([step(0x62, 1, 0, 0, 0, 0, ...[...corners, 50, 0, 70, 0].flatMap(s16), 1, 5), step(0x68, 1, 2, 0, 0, 0, ...[...corners, 33, 1, 21].flatMap(s16)), END]));
        expect(doors).toMatchObject([{ x: 500, z: 300, reach: 600, to: { stage: 1, room: 5 }, arrives: { x: 50, y: 0, z: 70 } }]);
        expect(things).toEqual([{ x: 500, z: 300, reach: 600, level: 0, item: 33, mark: 21, when: [] }]);
    });

    it('RE3-16: a thing has its number, its mark and the tests around it, in both branches', () => {
        const { things } = re3ScriptsIn(script([thing(5, 7), whenElse([test(48, 62, 1), test(3, 9, 0)], [thing(6, 8)], [thing(12, 9)]), END]));
        const tests = [{ bank: 48, mark: 62, value: 1 }, { bank: 3, mark: 9, value: 0 }];
        expect(things.map(({ item, mark, when }) => ({ item, mark, when }))).toEqual([
            { item: 5, mark: 7, when: [] }, { item: 6, mark: 8, when: [{ isOther: false, tests }] }, { item: 12, mark: 9, when: [{ isOther: true, tests }] },
        ]);
    });

    it.each([['asks whether one of two is so', step(0x1d)], ['asks for a number', step(0x4e)], ['asks for a thing held', step(0x6b, 33)]])('RE3-16: a branch that %s has an answer nobody knows', (_, asked) => {
        const [found] = re3ScriptsIn(script([when([asked, test(3, 9, 0)], [thing(5, 7)]), END])).things;
        expect(found?.when[0]?.tests[0]).toBeNull();
        expect(re2MayBe(found?.when ?? [], () => undefined)).toBe(true);
    });

    it('RE3-16: what one of two marks lets be is not ruled out by the first of them', () => {
        const [found] = re3ScriptsIn(script([when([step(0x1d), test(3, 9, 0), test(3, 8, 0)], [thing(5, 7)]), END])).things;
        expect(re2MayBe(found?.when ?? [], (_, mark) => Number(mark === 9))).toBe(true);
    });

    it('RE3-16: only the scripts that are ever run put anything in the room', () => {
        const [first, all, never, called, later] = [step(0x19, 3), step(0x01), thing(1, 1), step(0x04, 0, 0x19, 4), thing(2, 2)];
        const { things, doors } = re3ScriptsIn(script([first, END], [all], [never, door(), END], [called, END], [later, door(), END]));
        expect(things.map(t => t.mark)).toEqual([2]);
        expect(doors.map(d => d.isRun)).toEqual([false, true]);
    });

    it('RE3-39: gives what a scene hands over and takes away, with the mark of a spot made into a thing', () => {
        const remade = (kind: number, item: number, mark: number): number[] => step(0x65, 3, kind, 0x31, ...[item, 1, mark].flatMap(s16));
        const { gives, takesAway, things } = re3ScriptsIn(script([step(0x36, 27, 6), remade(2, 71, 35), remade(5, 255, 9), step(0x3e, 71), END], [END], [remade(2, 72, 36), step(0x3e, 72), END]));
        expect(gives).toEqual([{ item: 27, mark: null, when: [] }, { item: 71, mark: 35, when: [] }]);
        expect(takesAway).toEqual([71]);
        expect(things).toEqual([]);
    });

    it('RE3-16: gives the marks a room sets, and what they wait for', () => {
        const { sets } = re3ScriptsIn(script([when([test(3, 1, 1)], [step(0x4d, 9, 29, 1)]), END]));
        expect(sets).toEqual([{ bank: 9, mark: 29, value: 1, when: [{ isOther: false, tests: [{ bank: 3, mark: 1, value: 1 }] }] }]);
    });
});
