import { evaluate, guardNotNull, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { join, u16, u32 } from '../final-fantasy-vii/field.fixtures.js';
import { ff9Buried, ff9BuriedPins } from './buried.js';
import { scriptBytes } from './files.fixtures.js';
import { FF9_MARKS_SET, FF9_WORLD_ID } from './places.js';
import { readFf9Script } from './script.js';
import { FF9_CHOCOGRAPHS, FF9_SIDE_MISSIONS } from './side-quests.js';

const [SUM, BY_RANGE, END] = [0x05, 0x0b, 0x7f];
const asks = (what: number): Uint8Array => Uint8Array.of(SUM, 0x7a, what, END);
const putFar = (to: number, n: number): Uint8Array => join([SUM, 0xca, to, 0x7e], u32(n), [0x2c, END]);
const putNear = (to: number, n: number): Uint8Array => join([SUM, 0xca, to, 0x7d], u16(n), [0x2c, END]);
/* ways on by number, from 1; each counted from the byte after the order's own */
function byNumber(...ways: readonly Uint8Array[]): Uint8Array {
    let at = 5 + 2 * ways.length;
    const starts = ways.map(way => { const from = at; at += way.length; return from; });
    return join([BY_RANGE, ways.length], u16(1, at, ...starts), ...ways);
}
const scriptOf = (...orders: readonly Uint8Array[]) => readFf9Script(scriptBytes('World', [{ kind: 0, parts: [[0, asks(3)], [14, join(...orders)]] }]));
const SPOTS = byNumber(join(putFar(10, 200_000), putFar(13, -250_000)), join(putFar(10, 90_000), putNear(13, -31_000)));

describe('FF9-22: where a chocograph’s treasure is buried', () => {
    it('is what the World Map’s scripts say, by the chocograph’s number', () => {
        expect(ff9Buried(scriptOf(asks(198), SPOTS))).toEqual([{ chocograph: 1, x: 200_000, z: -250_000 }, { chocograph: 2, x: 90_000, z: -31_000 }]);
    });

    it('is nothing in a script that asks for something else, and a failure where a spot is no number', () => {
        expect(ff9Buried(scriptOf(asks(192), SPOTS))).toEqual([]);
        expect(() => ff9Buried(scriptOf(asks(198), byNumber(join(putFar(10, 5), asks(1)))))).toThrow(/chocograph 1 has no spot/);
    });

    it('is a pin only once the chocograph is the player’s, ticked once it is dug up, and the one its line in Missions goes to', () => {
        const [first, second] = ff9BuriedPins(ff9Buried(scriptOf(asks(198), SPOTS)));
        guardNotNull(first, 'no first pin');
        guardNotNull(second, 'no second pin');
        expect(second).toMatchObject({ label: `Chocograph 2: ${FF9_CHOCOGRAPHS[1]}`, world: [90_000, 0, -31_000] });
        const state = (marks: Readonly<Record<number, number>>): GameState => ({ phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: FF9_WORLD_ID, position: null, objectives: {}, flags: {}, counters: {}, flagSets: { [FF9_MARKS_SET]: Array.from({ length: 256 }, (_, i) => marks[i] ?? 0) } });
        const [none, found, dug] = [state({}), state({ 187: 0b10 }), state({ 184: 0b10 })];
        expect([none, found, dug].map(s => second.hiddenWhen && evaluate(second.hiddenWhen, s))).toEqual(['met', 'unmet', 'unmet']);
        expect([none, found, dug].map(s => second.collectedBy && evaluate(second.collectedBy, s))).toEqual(['unmet', 'unmet', 'met']);
        expect(first.hiddenWhen && evaluate(first.hiddenWhen, found)).toBe('met');
        expect(FF9_SIDE_MISSIONS.missions?.find(m => m.id === 'chocograph_2')?.pins?.map(p => [p.locationId, p.pinId])).toEqual(['', '-later', '-last'].map(world => [`${FF9_WORLD_ID}${world}`, second.id]));
    });
});
