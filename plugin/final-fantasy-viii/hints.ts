import { guardNotNull, type Condition } from '@mabelguide/sdk';
import { FF8_HINT_WORDS } from './hint-words.js';
import { FF8_STEPS } from './steps.js';

/** A hint as the registry's `hints.json` is to hold it, once the sdk takes a condition: with one, no place listed means anywhere. */
export interface Ff8Hint {
    readonly id: string;
    readonly locationIds: readonly string[];
    readonly requires: { readonly when: Condition };
    readonly excludes: Record<string, never>;
    readonly reveals: readonly string[];
    readonly isPlotSpoiler: boolean;
    readonly tiers: { readonly '1': string; readonly '2': string; readonly '3': string };
}

const past = (gte: number): Condition => ({ counter: 'story', gte });

/** One for each step, only while that step is next: the app joins all that hold. */
export const FF8_HINTS: readonly Ff8Hint[] = FF8_STEPS.map(({ id, text, fight, until }, i) => {
    const [nudge, where] = FF8_HINT_WORDS[id] ?? [];
    guardNotNull(nudge, `no hint for ${id}`);
    guardNotNull(where, `no place in the hint for ${id}`);
    return {
        id: `hint_${id}`, locationIds: [], requires: { when: { all: [past(FF8_STEPS[i - 1]?.until ?? 0), { not: past(until) }] } },
        excludes: {}, reveals: [], isPlotSpoiler: false,
        tiers: { '1': nudge, '2': where, '3': fight === undefined ? text : `${text} The fight: ${fight.tip}` },
    };
});
