import { isDeepStrictEqual } from 'node:util';
import type { Catalogue } from '@mabelguide/sdk';

/*
 * For `spoilerProblems`: a step of the second castle waits for its turn (SOTN-03), but what its name
 * gives away is the castle, whose opening every other text of that name waits for. So each such step
 * is checked against its chapter's reveal, as those texts are.
 */
export function withStepsHeldByCastle(catalogue: Catalogue): Catalogue {
    const { walkthrough } = catalogue;
    if (!walkthrough) return catalogue;
    return {
        ...catalogue,
        walkthrough: {
            ...walkthrough,
            chapters: walkthrough.chapters.map(c => ({
                ...c,
                steps: c.steps.map(s =>
                    c.revealWhen && s.revealWhen && isDeepStrictEqual(s.revealWhen, s.done) ? { ...s, revealWhen: c.revealWhen } : s,
                ),
            })),
        },
    };
}
