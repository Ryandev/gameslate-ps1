import type { Catalogue } from '@mabelguide/sdk';
import { SUIKODEN_RECRUIT_MISSIONS } from './recruits.js';

const RECRUITS = new Set(SUIKODEN_RECRUIT_MISSIONS.map(m => m.id));

/**
 * The pages without what the rows of who can join say behind Show how: a thing to bring is named there on purpose, and
 * a person only once they were met, which the decoder sees to and pack.test.ts holds (SUIKO-12).
 */
export const withoutSuikodenAsked = (catalogue: Catalogue): Catalogue => ({
    ...catalogue,
    missions: catalogue.missions.map(mission => {
        if (!RECRUITS.has(mission.id)) return mission;
        const { detail: _behindShowHow, ...row } = mission;
        return row;
    }),
});
