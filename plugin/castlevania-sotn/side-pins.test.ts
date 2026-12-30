import {
    createEvaluationContext,
    evaluate,
    findRowPin,
    getMissionReach,
    getMissionStatus,
    guardNotNull,
    isMissionAvailable,
    spoilerView,
    type CatalogueMission,
    type GameState,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_RICHTER_ELIMINATED_EVENTS } from './addresses.js';
import { fightNamedWhen, findBossPinId } from './bosses.js';
import { SOTN_MILESTONES, type SotnMilestoneSpec } from './items.js';
import { sotnPack } from './pack.js';
import { SOTN_ZONES } from './places.js';

const cat = sotnPack.catalogue;
const bosses = SOTN_MILESTONES.filter(ms => ms.group === 'side');
const rowOf = (ms: SotnMilestoneSpec): CatalogueMission => {
    const row = cat.missions.find(m => m.id === ms.id);
    guardNotNull(row, `no row for ${ms.id}`);
    return row;
};

const FALSE_FLAGS = Object.fromEntries([
    ...SOTN_MILESTONES.flatMap(ms => [ms.flagId, `${ms.flagId}_met`]),
    ...SOTN_ZONES.map(z => `seen_${z.id}`),
].map(id => [id, false]));
const save = (flags: Record<string, boolean>): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'castle-entrance',
    position: null,
    inventory: [],
    objectives: {},
    flags: { ...FALSE_FLAGS, richterGame: false, invertedCastleUnlocked: false, 'seen_castle-entrance': true, ...flags },
    counters: { level: 1 },
});

/** Where the row's button goes, as the core draws it: `undefined` for none. */
function goesTo(ms: SotnMilestoneSpec, state: GameState): string | undefined {
    const ctx = createEvaluationContext(cat, state);
    const row = rowOf(ms);
    if (!isMissionAvailable(row, state, ctx) || getMissionStatus(row, state, ctx) !== 'active') return undefined;
    const pin = findRowPin(row.pins, state, ctx);
    return pin ? `${pin.locationId}/${pin.pinId}` : undefined;
}

const STATES = bosses.flatMap(ms => [
    ['a new game', ms.id, ms, save({})],
    ['the second castle open', ms.id, ms, save({ invertedCastleUnlocked: true })],
    ['his place reached', ms.id, ms, save({ invertedCastleUnlocked: true, [`seen_${ms.locationId}`]: true })],
    ['the fight begun', ms.id, ms, save({ invertedCastleUnlocked: true, [`seen_${ms.locationId}`]: true, [`${ms.flagId}_met`]: true })],
] as const);

describe('SOTN-149: an optional boss’s row in Side Quests has Show on map', () => {
    it('is every row there is', () => {
        expect(cat.missions.filter(m => m.group === 'side').map(m => m.id)).toEqual(bosses.map(ms => ms.id));
        expect(bosses).toHaveLength(5);
    });

    it.each(STATES)('%s, %s: goes where his step in the walkthrough does', (_when, _id, ms, state) => {
        const chapters = cat.walkthrough?.chapters ?? [];
        const [step, ...more] = chapters.flatMap(c => c.steps.map(s => ({ pinId: s.pinId, at: s.locationId ?? c.locationId })))
            .filter(s => s.pinId === findBossPinId(ms.eventIndex));
        expect(more).toEqual([]);
        guardNotNull(step, `${ms.id} has no step`);
        expect(goesTo(ms, state)).toBe(`${step.at}/${step.pinId}`);
    });

    it.each(bosses)('$id beaten has no button', ms => {
        const beaten = { invertedCastleUnlocked: true, [ms.flagId]: true, [`${ms.flagId}_met`]: true };
        expect(goesTo(ms, save(beaten))).toBeUndefined();
    });

    it('goes to no fight Richter’s game leaves out', () => {
        const his = bosses.filter(ms => goesTo(ms, save({ richterGame: true, invertedCastleUnlocked: true })) !== undefined);
        expect(his).toEqual(bosses.filter(ms => !SOTN_RICHTER_ELIMINATED_EVENTS.includes(ms.eventIndex)));
    });

    /* the button stands on a row drawn by name alone, so a drawn row with an unnamed pin would tell him or lead to a "?" */
    it.each(['left', 'found'] as const)('%s: a row is drawn by name only with its pin named', level => {
        const READS = { reached: 'met', ahead: 'unmet', unknown: 'unknown' } as const;
        const drawn = STATES.filter(([, , ms, state]) => {
            const row = rowOf(ms);
            const ctx = createEvaluationContext(cat, state);
            guardNotNull(row.revealWhen, `${ms.id} is never kept back`);
            const found = READS[getMissionReach(row, state, ctx)];
            return spoilerView(level, { found, safe: evaluate(row.revealWhen, state, ctx), kind: 'title', namesUnseen: false }) === 'shown';
        });
        const named = STATES.filter(([, , ms, state]) => {
            const when = fightNamedWhen(ms.eventIndex);
            guardNotNull(when, `${ms.id}’s pin is always named`);
            return evaluate(when, state, createEvaluationContext(cat, state)) === 'met';
        });
        expect(drawn.map(([when, id]) => `${id}: ${when}`)).toEqual(named.map(([when, id]) => `${id}: ${when}`));
        expect(named.length).toBeGreaterThanOrEqual(bosses.length);
        expect(named.length).toBeLessThan(STATES.length);
    });
});
