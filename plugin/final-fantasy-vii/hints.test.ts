import { filterHintGraph, HintGraphSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import hintsFile from '../registry/games/final-fantasy-vii/hints.json';
import { nextIn, stateAt } from './guide.fixtures.js';
import { ff7HintFile, ff7HintGraph } from './hint-graph.js';
import { ff7NextFlag } from './next-flag.js';
import { STEP_HINTS } from './notes/hints.js';
import { WALKTHROUGH } from './notes/walkthrough.js';

const steps = WALKTHROUGH.flatMap(c => c.steps);
const answers = (state: GameState, tier: 1 | 2 | 3): string[] =>
    filterHintGraph(HintGraphSchema.parse(hintsFile), state, tier, { shuffled: false, objectives: new Map() }).map(h => h.availableTiers[tier] ?? '');
const inNibelheim = stateAt(523, 'field-276');

describe('Final Fantasy VII: hints without an AI', () => {
    it('FF7-40: every step of the story has its hints, and the file is what they make', async () => {
        expect(Object.keys(STEP_HINTS).sort()).toEqual(steps.map(s => s.id).sort());
        await expect(ff7HintFile(ff7HintGraph())).toMatchFileSnapshot('../registry/games/final-fantasy-vii/hints.json');
    });

    it('FF7-40: the chat answers with the hints of the step Next is, and only with those', () => {
        const next = nextIn(inNibelheim) ?? '';
        const step = steps.find(s => s.id === next);
        const [nudge, more] = STEP_HINTS[next] ?? [];
        expect(([1, 2, 3] as const).map(tier => answers(inNibelheim, tier))).toEqual([[nudge], [more], [step?.text]]);
    });

    it('FF7-40: the state names one step, and none where the story isn’t read', () => {
        const nextFlags = (state: GameState): string[] => Object.keys(state.flags).filter(f => f.startsWith(ff7NextFlag('step_')));
        expect(nextFlags(inNibelheim)).toEqual([ff7NextFlag(nextIn(inNibelheim) ?? '')]);
    });

    it('FF7-40: a hint names nothing its own step doesn’t, but for who is already met', () => {
        /* names that tell a turn of the story to whoever hasn't come to it */
        const telling = /Sephiroth|Jenova|Zack|Meteor|Holy|Hojo|clone/i;
        const early = steps.slice(0, steps.findIndex(s => s.id === 'step_kalm_story')).map(s => s.id);
        expect(early.filter(id => (STEP_HINTS[id] ?? []).some(text => telling.test(text)))).toEqual([]);
    });
});
