import { guardNotNull, type HintGraph } from '@mabelguide/sdk';
import { BOF4_HINT_WORDS } from './hint-words.js';
import { bof4NextFlag } from './next-flag.js';
import { BOF4_ELSEWHERE_ID, BOF4_GAME_ID, BOF4_WORLD } from './places.js';
import { BOF4_STEPS } from './story.js';
import { BOF4_ON_THE_WAY } from './turns.js';

/* The chat's own hints, as the registry has them: `hints.json` is made from this by its test. A hint answers only while Next is its step, from where the step before ended on. */
const STEPS_BACK = 2;

export function bof4HintGraph(): HintGraph {
    return {
        schemaVersion: 1,
        gameId: BOF4_GAME_ID,
        hints: BOF4_STEPS.map(({ id, at, text }, turn) => {
            const short = id.slice('step_'.length);
            const words = BOF4_HINT_WORDS[short];
            guardNotNull(words, () => `${id} has no hints`);
            const behind = BOF4_STEPS.slice(Math.max(0, turn - STEPS_BACK), turn).map(s => s.at);
            const locationIds = [...new Set([...behind, ...(BOF4_ON_THE_WAY[short] ?? []), at, BOF4_WORLD.id, BOF4_ELSEWHERE_ID])];
            return { id: `hint_${short}`, locationIds, requires: { flags: [bof4NextFlag(id)] }, excludes: {}, reveals: [], isPlotSpoiler: false, tiers: { '1': words[0], '2': words[1], '3': text } };
        }),
    };
}
/** One line for each hint. */
export const bof4HintFile = ({ hints, ...head }: HintGraph): string => `${JSON.stringify(head).slice(0, -1)},"hints":[\n${hints.map(hint => JSON.stringify(hint)).join(',\n')}\n]}\n`;
