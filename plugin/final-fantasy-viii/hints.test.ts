import { evaluate } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF8_HINTS } from './hints.js';
import { FF8_HINT_WORDS } from './hint-words.js';
import { FF8_STEPS, FF8_STORY_END } from './steps.js';
import { stateWith } from './pack.fixtures.js';

const holding = (story?: number) => {
    const state = story === undefined ? { ...stateWith(0), counters: {} } : stateWith(story);
    return FF8_HINTS.filter(h => evaluate(h.requires.when, state) === 'met').map(h => h.id);
};

describe('FF8-34: a written hint for every step', () => {
    it('is one at a time over the whole story, and it is the step that is next', () => {
        for (let story = 0; story < FF8_STORY_END; story++) {
            const next = FF8_STEPS.find(s => story < s.until);
            expect(holding(story), `at ${story}`).toEqual([`hint_${next?.id}`]);
        }
    });
    it('is none once the story is over, or while its count isn’t read', () => {
        expect(holding(FF8_STORY_END)).toEqual([]);
        expect(holding()).toEqual([]);
    });
    it('tells more with each answer, and leaves the fight to the last', () => {
        expect(Object.keys(FF8_HINT_WORDS)).toEqual(FF8_STEPS.map(s => s.id));
        for (const [i, { tiers }] of FF8_HINTS.entries()) {
            const step = FF8_STEPS[i];
            expect(tiers[3]).toContain(step?.text);
            expect(new Set([tiers[1], tiers[2], tiers[3], step?.title]).size, step?.id).toBe(4);
            for (const name of step?.fight?.name.split(/, then | and |, /) ?? []) expect(`${tiers[1]} ${tiers[2]}`, step?.id).not.toContain(name);
        }
    });
});
