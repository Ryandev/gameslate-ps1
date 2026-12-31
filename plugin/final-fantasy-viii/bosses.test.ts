import { evaluate, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF8_BOSSES } from './bosses.js';
import { FF8_FOE_TIPS } from './foe-tips.js';
import { FF8_MARKS_SET } from './places.js';
import { FF8_SIDES } from './side-quests.js';
import { FF8_STEPS } from './steps.js';
import { OP } from './script.js';
import { ff8CountsAfter } from './story-walk.fixtures.js';

const LONGEST = 400;
const stateWith = (story: number, marks: Readonly<Record<number, number>> = {}, inventory: string[] = []): GameState => ({
    phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: 'field-1', position: null, objectives: {}, flags: {}, counters: { story }, inventory,
    flagSets: { [FF8_MARKS_SET]: Array.from({ length: 1024 }, (_, i) => marks[i] ?? 0) },
});
const says = (condition: Condition | undefined, state: GameState): string | undefined => condition && evaluate(condition, state);

describe('FF8-24: the bosses’ marks', () => {
    it('are told from the end of a step, or from where a side quest can be done, and beaten only later', () => {
        const from = new Set([...FF8_STEPS.map(s => s.until), ...FF8_SIDES.map(s => s.from)]);
        expect(FF8_BOSSES.filter(b => !from.has(b.since)).map(b => b.id)).toEqual([]);
        expect(FF8_BOSSES.filter(b => says(b.beaten, stateWith(b.since)) === 'met').map(b => b.id)).toEqual([]);
        expect(new Set(FF8_BOSSES.map(b => b.id)).size).toBe(FF8_BOSSES.length);
    });

    it('are fought in the step that tells of them: it is not over before the win, and no other tells of it', () => {
        const wonAt = FF8_BOSSES.flatMap(b => (b.beaten && 'counter' in b.beaten && 'gte' in b.beaten ? [{ since: b.since, at: b.beaten.gte ?? 0 }] : []));
        expect(wonAt.length).toBeGreaterThan(20);
        const steps = FF8_STEPS.map((s, i) => ({ id: s.id, from: FF8_STEPS[i - 1]?.until ?? 0, until: s.until, tells: s.fight !== undefined }));
        const inStep = (s: (typeof steps)[number]): typeof wonAt => wonAt.filter(b => b.at > s.from && b.at <= s.until);
        expect(steps.filter(s => !s.tells && inStep(s).length > 0).map(s => s.id)).toEqual([]);
        expect(steps.filter(s => inStep(s).some(b => b.since !== s.from)).map(s => s.id)).toEqual([]);
        /* these are ticked by a bit, or can be left behind */
        expect(steps.filter(s => s.tells && inStep(s).length === 0).map(s => s.id)).toEqual(['step_dollet_run', 'step_red_ship', 'step_castle_door', 'step_castle_top']);
    });

    it('tick by the win: two of the castle’s guardians have a bit that the win takes away, which is no win before they came out', () => {
        const [trauma, giant] = ['trauma', 'red_giant'].map(id => FF8_BOSSES.find(b => b.id === id)?.beaten);
        expect([stateWith(4100), stateWith(4100, { 375: 8, 372: 0x10 }), stateWith(4100, { 375: 8 })].map(state => says(trauma, state))).toEqual(['unmet', 'unmet', 'met']);
        expect([stateWith(4100), stateWith(4100, { 373: 8, 372: 0x40 }), stateWith(4100, { 373: 8 })].map(state => says(giant, state))).toEqual(['unmet', 'unmet', 'met']);
        expect(says(FF8_BOSSES.find(b => b.id === 'krysta')?.beaten, stateWith(4100, { 372: 2 }))).toBe('met');
    });

    it('name the other of its colour both ways', () => {
        const pairs = FF8_BOSSES.filter(b => b.twin !== undefined);
        expect(pairs).toHaveLength(8);
        expect(pairs.every(b => pairs.find(o => o.field === b.twin)?.twin === b.field && pairs.find(o => o.field === b.twin)?.foes[0] === b.foes[0])).toBe(true);
    });
});

describe('FF8-25: how to beat each enemy', () => {
    it('is one short tip an enemy, and every boss has one', () => {
        expect(new Set(FF8_FOE_TIPS.map(t => t.enemy)).size).toBe(FF8_FOE_TIPS.length);
        expect(FF8_FOE_TIPS.filter(t => t.tip.length > LONGEST).map(t => t.name)).toEqual([]);
        expect(FF8_BOSSES.filter(b => !b.tip && !b.foes.some(f => FF8_FOE_TIPS.some(t => t.enemy === f))).map(b => b.id)).toEqual([]);
        /* one whose name would tell has no card, so what to know is on the mark itself */
        expect(FF8_BOSSES.filter(b => b.foes.length === 0 && !b.tip).map(b => b.id)).toEqual([]);
    });
});

describe('FF8-23: the walk through a script that the discs’ test uses', () => {
    const STORY = 256;
    const put = (value: number) => [{ op: OP.push, value }, { op: OP.popWord, value: STORY }];
    it('sees a count put back, on the branch that does it and only there', () => {
        const unless = [{ op: OP.pushWord, value: STORY }, { op: OP.push, value: 20 }, { op: OP.calculate, value: 6 }, { op: OP.jumpUnless, value: 3 }];
        expect(ff8CountsAfter([...put(30), ...put(20)], STORY, 0)).toEqual([{ from: 30, to: 20 }]);
        expect(ff8CountsAfter([...put(20), ...unless, ...put(10)], STORY, 0)).toEqual([{ from: 20, to: 10 }]);
        expect(ff8CountsAfter([...put(30), ...unless, ...put(10)], STORY, 0)).toEqual([]);
        expect(ff8CountsAfter(put(5), STORY, 30)).toEqual([]);
    });
});
