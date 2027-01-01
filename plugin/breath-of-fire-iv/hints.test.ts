import { filterHintGraph, HintGraphSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import hintsFile from '../registry/games/breath-of-fire-iv/hints.json';
import { bof4HintFile, bof4HintGraph } from './hint-graph.js';
import { BOF4_HINT_WORDS } from './hint-words.js';
import { bof4NextFlag, withBof4Next } from './next-flag.js';
import { BOF4_STEPS } from './story.js';
import { storyStates } from './thing-list.js';

const answers = (state: GameState, tier: 1 | 2 | 3): string[] =>
    filterHintGraph(HintGraphSchema.parse(hintsFile), state, tier, { shuffled: false, objectives: new Map() }).map(h => h.availableTiers[tier] ?? '');

describe('BOF4-32: hints without an AI', () => {
    it('has them for every step, and the file is what they make', async () => {
        expect(Object.keys(BOF4_HINT_WORDS).map(id => `step_${id}`)).toEqual(BOF4_STEPS.map(s => s.id));
        await expect(bof4HintFile(bof4HintGraph())).toMatchFileSnapshot('../registry/games/breath-of-fire-iv/hints.json');
    });
    it('answers at each step with that step’s own, and with nothing once the story is over', () => {
        const states = storyStates();
        for (const [turn, { id, at, text }] of BOF4_STEPS.entries()) {
            const bare = states[turn];
            if (!bare) throw new Error(`no state for ${id}`);
            const state = withBof4Next({ ...bare, locationId: at });
            expect(Object.keys(state.flags).filter(flag => flag.startsWith('next_'))).toEqual([bof4NextFlag(id)]);
            expect(([1, 2, 3] as const).map(tier => answers(state, tier))).toEqual([...(BOF4_HINT_WORDS[id.slice(5)] ?? []), text].map(words => [words]));
        }
        const last = states.at(-1);
        expect(last && Object.keys(withBof4Next(last).flags)).toEqual(Object.keys(last?.flags ?? {}));
    });
});
