import { createEvaluationContext, evaluate, type Condition } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF7_BOSS_FIGHTS, FF7_FIGHTS_WITHOUT_A_PIN, FF7_UNNAMED } from './boss-fights.js';
import { ff7BossPins, ff7BossTold, ff7MarshPins } from './bosses.js';
import { FF7_BOSSES } from './enemy-names.js';
import { stateAt, withMarks } from './guide.fixtures.js';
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

    it('FF7-44: the one that keeps to its marsh has a pin in the middle of it, with no tick, for it comes back', () => {
        expect(ff7MarshPins(null)).toEqual([]);
        const [pin] = ff7MarshPins({ x: 10.4, z: 20.6 });
        expect(pin).toMatchObject({ id: 'boss_midgar_zolom', label: 'Midgar Zolom', world: [10, 0, -21], category: 'bosses' });
        expect(pin).not.toHaveProperty('collectedBy');
        expect([384, 385].map(story => met(pin?.revealWhen, story))).toEqual(['unmet', 'met']);
    });

    const TURKS = { index: 385, bit: 3 };
    const WRECK = { index: 391, bit: 4 };
    const RAID_OVER = { index: 1152, bit: 2 };
    const SCHIZO = { index: 134, bit: 2 };
    it.each([
        ['turks_gongaga', 598, [], 'open'], ['turks_gongaga', 598, [TURKS], 'beaten'], ['turks_gongaga', 599, [], 'gone'], ['turks_gongaga', 1600, [TURKS], 'beaten'],
        ['turks_wreck', 1300, [], 'open'], ['turks_wreck', 1300, [WRECK], 'beaten'], ['turks_wreck', 1700, [RAID_OVER], 'gone'], ['turks_wreck', 1700, [RAID_OVER, WRECK], 'beaten'],
        ['schizo', 700, [], 'open'], ['schizo', 700, [SCHIZO], 'beaten'],
    ] as const)('FF7-38: %s at %i with %o is %s, wherever the player stands', (id, story, marks, expected) => {
        const fight = FF7_BOSS_FIGHTS.find(f => f.id === id);
        if (!fight) throw new Error(id);
        const [pin] = ff7BossPins(fight.field, peopleBytes(Array.from({ length: fight.person + 1 }, () => [placed(1, 2, 3)])), asPlace);
        for (const field of [0, 517, 545, 700, fight.field]) {
            const state = withMarks(stateAt(story, `field-${field}`), ...marks);
            const isMet = (condition: Condition | undefined): boolean => condition !== undefined && evaluate(condition, state, createEvaluationContext(ff7Pack.catalogue, state)) === 'met';
            expect(isMet(pin?.collectedBy) ? 'beaten' : isMet(pin?.hiddenWhen) ? 'gone' : 'open', `in ${field}`).toBe(expected);
        }
    });

    /* two fights of one step each end by themselves; every other fight is over with its own step */
    it('FF7-38: no two fights share what shows them beaten', () => {
        const ends = FF7_BOSS_FIGHTS.map(f => [f.id, JSON.stringify(ff7BossTold(f).over)] as const);
        expect(ends.filter(([, over], i) => over !== undefined && ends.findIndex(([, other]) => other === over) !== i).map(([id]) => id)).toEqual([]);
        const steps = FF7_BOSS_FIGHTS.flatMap(f => f.step ?? []);
        expect(steps.filter((step, i) => steps.indexOf(step) !== i)).toEqual(['step_top_floor_fights']);
    });

    it('FF7-38: the fights without a pin are few, and each has its reason', () => {
        expect(Object.keys(FF7_FIGHTS_WITHOUT_A_PIN).filter(name => !FF7_BOSSES.has(name))).toEqual([]);
        expect(FF7_BOSS_FIGHTS.length / (FF7_BOSS_FIGHTS.length + Object.keys(FF7_FIGHTS_WITHOUT_A_PIN).length)).toBeGreaterThan(0.8);
    });
});
