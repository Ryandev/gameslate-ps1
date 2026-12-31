import { Bytes } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { re2IsSure, re2MayBe } from '../resident-evil-2/branches.js';
import { RE1_SPOT, re1ScriptsIn } from './scripts.js';
import { RE1_STEP_BYTES } from './steps-read.js';

/* made-up scripts, in the game's own steps: no room of the game's is here */
const u16 = (n: number): number[] => [n & 0xff, n >> 8];
/** A step of its own length: what isn't given is 0. */
const step = (kind: number, ...given: readonly number[]): number[] => {
    const bytes = RE1_STEP_BYTES[kind] ?? 0;
    expect(given.length).toBeLessThan(bytes);
    return [kind, ...given, ...Array<number>(bytes - 1 - given.length).fill(0)];
};
const bytesOf = (all: readonly number[]): Bytes => new Bytes(Uint8Array.from(all));
/** A block says how long it is, itself with it, and one of nought ends them. */
const block = (...steps: readonly (readonly number[])[]): number[] => [...u16(2 + steps.flat().length), ...steps.flat()];
const script = (...blocks: readonly (readonly number[])[]): Bytes => bytesOf([...blocks.flat(), 0, 0]);
const NONE = script();
const events = (...all: readonly (readonly number[])[]): Bytes => {
    let at = 4 * (all.length + 1);
    return bytesOf([...all.flatMap(e => [...u16((at += e.length) - e.length), 0, 0]), 0, 0, 0, 0, ...all.flat()]);
};

const PLACE = [1, ...[1000, 2000, 400, 800].flatMap(u16)];
const door = (lock = 0, key = 0): number[] => step(0x0c, ...PLACE, 0, 0, 0, 0, lock, (3 << 5) | 0x12, ...[50, 65_500, 70, 1024].flatMap(u16), key);
const thing = (item: number, mark: number): number[] => step(0x18, ...PLACE, item, 7, 0, 0, ...u16(300), 0, 0, ...u16(500), 0, 0, mark);
const test = (bank: number, mark: number, isNot: number): number[] => step(0x04, bank, mark, isNot);
const read = (onEntry: Bytes, meanwhile = NONE, event = events()) => re1ScriptsIn(onEntry, meanwhile, event);

describe('Resident Evil: a room’s scripts', () => {
    it('RE1-03: a door has its spot, where it leads and where it lets the player in', () => {
        expect(read(script(block(door()))).doors).toEqual([
            { slot: 1, x: 1200, z: 2400, width: 400, depth: 800, to: { stage: 3, room: 0x12 }, arrives: { x: 50, y: -36, z: 70, facing: 1024 }, lock: null, when: [] },
        ]);
    });

    it('RE1-07: a door with a lock has its mark, without the bit that says so, and its key', () => {
        expect(read(script(block(door(0x86, 53)))).doors).toMatchObject([{ lock: { mark: 6, key: 53 } }]);
        expect(read(script(block(door(0x06, 53)))).doors).toMatchObject([{ lock: null }]);
    });

    it('RE1-06: a thing has its number, its mark, the spot it is taken from and the one it lies on', () => {
        expect(read(script(block(thing(11, 88)))).things).toEqual([{ slot: 1, x: 1200, z: 2400, width: 400, depth: 800, item: 11, count: 7, lies: { x: 300, z: 500 }, mark: 88, when: [] }]);
    });

    it('RE1-06: a step has the tests of the branch it is in, a mark asked to be clear by a last byte that isn’t nought', () => {
        const [first, second] = [[...test(0, 5, 0), ...test(7, 9, 1), ...thing(6, 1)], thing(12, 2)];
        const { things } = read(script(block(step(0x01, first.length + 2), first, step(0x02, 2 + second.length), second, thing(13, 3))));
        const tests = [{ bank: 0, mark: 5, value: 1 }, { bank: 7, mark: 9, value: 0 }];
        expect(things.map(({ item, when }) => ({ item, when }))).toEqual([{ item: 6, when: [{ isOther: false, tests }] }, { item: 12, when: [{ isOther: true, tests }] }, { item: 13, when: [] }]);
        const none = (): undefined => undefined;
        expect(things.map(t => [re2MayBe(t.when, none), re2IsSure(t.when, none)])).toEqual([[true, false], [true, false], [true, true]]);
    });

    it('RE1-08: a spot has what it is for', () => {
        const spot = step(0x0d, ...PLACE, RE1_SPOT.typewriter, 0, ...[5, 6, 7].flatMap(u16));
        expect(read(NONE, script(block(spot))).spots).toEqual([{ slot: 1, x: 1200, z: 2400, width: 400, depth: 800, kind: 16, data: [5, 6, 7], when: [] }]);
    });

    it('RE1-06: a thing an event brings is found among what else the event does', () => {
        /* somebody walks, with more bytes to it; then a row of blocks; then one step that says less than it has */
        const walk = [0x01, 0x81, 0x03, ...Array<number>(8).fill(0), 0x80];
        const inside = [...block(thing(47, 4)), 0, 0];
        const event = [...walk, 0x06, inside.length + 1, ...inside, 0x07, 10, ...thing(65, 5), 0xff];
        expect(read(NONE, NONE, events(event)).things.map(t => [t.item, t.mark])).toEqual([[47, 4], [65, 5]]);
    });

    it('RE1-01: a step the game hasn’t is refused', () => {
        expect(() => read(script(block([0xf0, 0])))).toThrow('no step 240');
    });
});
