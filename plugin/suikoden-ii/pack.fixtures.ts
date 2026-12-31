import type { Catalogue } from '@mabelguide/sdk';
import { SUIKODEN2_MISSABLE } from './missable.js';
import { SUIKODEN2_RECRUIT_MISSIONS } from './recruits.js';

const ASKED = new Set([...SUIKODEN2_RECRUIT_MISSIONS, ...SUIKODEN2_MISSABLE].map(m => m.id));

/**
 * The pages without what these rows say behind Show how: a thing to bring is named there on purpose, and a person only
 * once they were met, which the decoder sees to and recruits.test.ts holds (SUIKO2-11).
 */
export const withoutSuikoden2Asked = (catalogue: Catalogue): Catalogue => ({
    ...catalogue,
    missions: catalogue.missions.map(mission => {
        if (!ASKED.has(mission.id)) return mission;
        const { detail: _behindShowHow, ...row } = mission;
        return row;
    }),
});
