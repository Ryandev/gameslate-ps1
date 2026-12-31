import type { Condition } from '@mabelguide/sdk';
import { bof4MarkSet } from './marks.ts';
import { BOF4_ELSEWHERE_ID, BOF4_PLACES, BOF4_WORLD } from './places.ts';
import { BOF4_STEPS } from './story.ts';

/* Which places a save has come to, by the story: the first step that is done there says so, for the game keeps no mark for a place. */
const reachedWhen = new Map<string, Condition>();
for (const { at, mark } of BOF4_STEPS) if (!reachedWhen.has(at)) reachedWhen.set(at, bof4MarkSet(mark));

export const BOF4_REGISTRY_LOCATIONS: Record<string, { name: string; reachedWhen?: Condition }> = {
    ...Object.fromEntries(BOF4_PLACES.map(({ id, name }) => {
        const reached = reachedWhen.get(id);
        return [id, reached ? { name, reachedWhen: reached } : { name }];
    })),
    [BOF4_WORLD.id]: { name: BOF4_WORLD.name },
    [BOF4_ELSEWHERE_ID]: { name: 'Elsewhere' },
};
