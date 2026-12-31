import { describe, expect, it } from 'vitest';
import { join, peopleBytes, u16 } from './field.fixtures.js';
import { ff7WaysOut, isFf7WayStanding, readFf7Ways } from './field-ways.js';

const line = (x: number): Uint8Array => join([0xd0], u16(x, 0, 0, x, 100, 40));
const goTo = (field: number): Uint8Array => join([0x60], u16(field, 0, 0, 0), [0]);
const ask = (person: number, script: number): number[] => [0x01, person, (3 << 5) | script];
const beyond = (back: readonly number[], names: Readonly<Record<number, string>> = {}) => ({
    leadsTo: (from: number, to: number) => to === 70 && back.includes(from),
    nameOf: (field: number) => names[field] ?? `Field ${field}`,
});

describe('the ways out a field’s scripts make', () => {
    it('FF7-45: reads a line that goes to a field, and one that has somebody else go', () => {
        const ways = readFf7Ways(peopleBytes([[line(10), [], goTo(71)], [line(30), [], ask(2, 3)], [[], [], [], goTo(72)], [[], goTo(73)]]));
        expect(ways.lines).toEqual([
            { person: 0, spot: [10, 50, 20], toFields: [71] },
            { person: 1, spot: [30, 50, 20], toFields: [72] },
        ]);
        expect([...ways.toFields]).toEqual([71, 72, 73]);
    });

    it('FF7-45: is no way out where the game goes there by itself as the player walks in', () => {
        expect(readFf7Ways(peopleBytes([[join(line(10), goTo(71))]])).lines).toEqual([]);
    });

    it('FF7-45: a door to a house the story has taken away can’t be walked, and in the town as it was it can', () => {
        expect([717, 722, 11].map(to => isFf7WayStanding(714, to))).toEqual([false, false, true]);
        expect([717, 722, 11].map(to => isFf7WayStanding(712, to))).toEqual([true, true, true]);
    });

    it('FF7-45: marks a line whose field leads back, once, and no other', () => {
        const to = (...toFields: number[]) => ({ lines: [{ person: 4, spot: [1, 2, 3] as const, toFields }], toFields: new Set(toFields) });
        const [none, door] = [[], [{ person: 4, spot: [1, 2, 3], toField: 71 }]];
        expect(ff7WaysOut(70, to(71), none, beyond([71]))).toEqual(door);
        expect(ff7WaysOut(70, to(71), none, beyond([])), 'a scene').toEqual([]);
        expect(ff7WaysOut(70, to(70), none, beyond([70])), 'to itself').toEqual([]);
        expect(ff7WaysOut(70, to(71), [{ spot: [900, 0, 0], toField: 71 }], beyond([71])), 'in the table').toEqual([]);
        expect(ff7WaysOut(70, to(71), [{ spot: [30, 0, 0], toField: 75 }], beyond([71])), 'where one of the table is').toEqual([]);
        expect(ff7WaysOut(70, to(71), [{ spot: [900, 0, 0], toField: 75 }], beyond([71]))).toEqual(door);
        const twice = to(71).lines.flatMap(way => [way, { ...way, person: 5 }]);
        expect(ff7WaysOut(70, { lines: twice, toFields: new Set([71]) }, none, beyond([71])), 'two lines on one spot').toEqual(door);
        expect(ff7WaysOut(70, to(71, 72), none, beyond([71])), 'a scene and a door').toEqual(door);
        expect(ff7WaysOut(70, to(71, 72), none, beyond([71, 72])), 'a lift').toEqual([]);
        expect(ff7WaysOut(70, to(71, 72), none, beyond([71, 72], { 71: 'Town', 72: 'Town' })), 'one town on two days').toEqual(door);
    });
});
