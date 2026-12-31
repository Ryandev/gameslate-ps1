import { createEvaluationContext, evaluate, type Condition } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF7_BOSS_FIGHTS, FF7_FIGHTS_WITHOUT_A_PIN, FF7_UNNAMED } from './boss-fights.js';
import { ff7BossPins, ff7BossTold } from './bosses.js';
import { FF7_BOSSES } from './enemy-names.js';
import { stateAt } from './guide.fixtures.js';
import { peopleBytes, u16 } from './field.fixtures.js';
import { ff7Pack } from './pack.js';
import { FF7_STEP_SHOWN } from './steps.js';

const placed = (x: number, y: number, z: number): number[] => [0xa5, 0, 0, ...u16(x, y, z, 0)];
const asPlace = ([x, y, z]: readonly [number, number, number]): [number, number, number] => [x, z, y];
const met = (condition: Condition | undefined, story: number): string => {
    const state = stateAt(story);
    return condition === undefined ? 'none' : evaluate(condition, state, createEvaluationContext(ff7Pack.catalogue, state));
};

describe('Final Fantasy VII: the great fights on the Map', () => {
    it.each(FF7_BOSS_FIGHTS.map(f => [f.id, f] as const))('FF7-38: %s says how to win, once the player has come to it, and is not over by then', (_, fight) => {
        const { tip, from, over } = ff7BossTold(fight);
        expect(tip.length).toBeGreaterThan(30);
        const story = fight.over ?? (fight.step === undefined ? undefined : FF7_STEP_SHOWN[fight.step]?.story);
        if (fight.id !== 'guard_scorpion') expect(met(from, 1), 'at the start').toBe('unmet');
        if (story !== undefined) {
            expect(met(from, story)).toBe('met');
            expect(met(over, story)).toBe('met');
            expect(met(over, 1)).toBe('unmet');
        }
    });

    it('FF7-38: one whose name tells the story says only that it is a boss, and its tip names nobody', () => {
        const unnamed = FF7_BOSS_FIGHTS.filter(f => f.label === FF7_UNNAMED);
        expect(unnamed.length).toBeGreaterThan(5);
        const words = [...FF7_BOSSES].flatMap(name => name.split(/[^\p{L}]+/u)).filter(word => word.length > 3);
        for (const fight of unnamed) expect(words.filter(word => new RegExp(`\\b${word}\\b`, 'i').test(ff7BossTold(fight).tip)), fight.id).toEqual([]);
        for (const { id } of unnamed) expect(id).not.toMatch(/jenova|sephiroth|hojo|dyne/);
    });

    it('FF7-38: a pin has the fight’s name, its card the tip, and both wait for the same point of the story', () => {
        const people = [...Array.from({ length: 7 }, () => [[]]), [placed(1, 1, 1), placed(7, 8, 9)]];
        const [pin, more] = ff7BossPins(127, peopleBytes(people), asPlace);
        expect(more).toBeUndefined();
        expect(pin).toMatchObject({ id: 'boss_air_buster', label: 'Air Buster', world: [7, 9, 8], category: 'bosses', context: expect.stringMatching(/lightning/) });
        expect(pin?.revealWhen).toBeDefined();
        expect(pin?.contextRevealWhen).toEqual(pin?.revealWhen);
        expect(ff7BossPins(126, peopleBytes(people), asPlace)).toEqual([]);
        expect(() => ff7BossPins(125, peopleBytes([[[]]]), asPlace)).toThrow(/field 125 has nobody where the fight guard_scorpion is/);
        expect(ff7Pack.catalogue.pinCategories?.find(c => c.id === 'bosses')).toMatchObject({ doneWord: 'Beaten' });
    });

    it('FF7-38: the fights without a pin are few, and each has its reason', () => {
        expect(Object.keys(FF7_FIGHTS_WITHOUT_A_PIN).filter(name => !FF7_BOSSES.has(name))).toEqual([]);
        expect(FF7_BOSS_FIGHTS.length / (FF7_BOSS_FIGHTS.length + Object.keys(FF7_FIGHTS_WITHOUT_A_PIN).length)).toBeGreaterThan(0.8);
    });
});
