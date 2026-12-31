import { createEvaluationContext, findNextStep, type GameState, type Walkthrough } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { PACKS_AS_READ } from './packs-as-read.fixtures.js';

/*
 * The games whose steps wait for a number the story raises, with the last value it takes. The others with
 * such steps go by more than one thing at once, and have a sweep of their own: named here, so a new game
 * has to be in one list or the other.
 */
const STORY_COUNT: Readonly<Record<string, { counter: string; last: number }>> = {
    'final-fantasy-tactics': { counter: 'storyProgress', last: 99 },
    xenogears: { counter: 'storyProgress', last: 353 },
    'final-fantasy-viii': { counter: 'story', last: 5000 },
    'final-fantasy-ix': { counter: 'storyProgress', last: 12_000 },
};
const OWN_SWEEP: Readonly<Record<string, string>> = {
    'castlevania-sotn': 'relics and bosses tick its steps; the only count is of rooms, which opens the first',
    'chrono-cross': 'chrono-cross/walkthrough.test.ts, CC-25',
    'chrono-trigger': 'chrono-trigger/source.test.ts, CT-31',
    'final-fantasy-vii': 'final-fantasy-vii/guide.test.ts, FF7-09',
    'metal-gear-solid': 'metal-gear-solid/guide.test.ts, MGS-21 and MGS-23',
    'spyro-2': 'spyro-2/guide.test.ts, SPYRO2-26',
    'spyro-the-dragon': 'spyro-the-dragon/guide.test.ts, SPYRO1-21',
    'vagrant-story': 'vagrant-story/walkthrough.test.ts, VS-24 and VS-26',
};

const at = (counter: string, value: number): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'nowhere',
    position: null,
    inventory: [],
    objectives: {},
    flags: {},
    counters: { [counter]: value },
});

describe('HONEST-03: as the story goes on Next never goes back, and passes no step over', () => {
    it('has every game whose steps wait for a count', () => {
        const counted = PACKS_AS_READ.filter(p => JSON.stringify(p.catalogue.walkthrough ?? '').includes('"gte"'));
        const swept = [...Object.keys(STORY_COUNT), ...Object.keys(OWN_SWEEP)];
        expect(counted.map(p => p.id).sort()).toEqual(swept.sort());
    });

    it.each(Object.entries(STORY_COUNT))('%s', (id, { counter, last }) => {
        const catalogue = PACKS_AS_READ.find(p => p.id === id)?.catalogue;
        const walkthrough: Walkthrough = catalogue?.walkthrough ?? { chapters: [] };
        const order = walkthrough.chapters.flatMap(c => c.steps).map(s => s.id);
        const seen: number[] = [];
        for (let value = 0; value <= last; value++) {
            const state = at(counter, value);
            const next = catalogue && findNextStep(walkthrough, state, createEvaluationContext(catalogue, state))?.step.id;
            /* a story that is over may have nothing left */
            if (next === undefined) expect(value).toBe(last);
            else seen.push(order.indexOf(next));
        }
        expect(seen.length).toBeGreaterThan(last - 1);
        expect(seen).toEqual([...seen].sort((a, b) => a - b));
        /* one that ticks too late takes the next one's turn, and that one never shows */
        expect(order.filter((_, i) => !seen.includes(i))).toEqual([]);
    });
});
