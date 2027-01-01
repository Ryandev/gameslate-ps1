import { knownGoalPins, LocationMetaSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { BOF4_PARTS } from './addresses.js';
import { buildBof4Part } from './assets.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { bof4GoalsOf } from './goals.js';
import { bof4MarkSet } from './marks.js';
import { BOF4_PLACES } from './places.js';
import { BOF4_LISTS, Bof4Program } from './program.js';
import { BOF4_GOALS, bof4GoalPin, BOF4_STEPS, BOF4_WALKTHROUGH, bof4StepNamed } from './story.js';
import type { Bof4There, Bof4When } from './there.js';

/** Whether something is there while Next is a step: the marks of the steps before it are set and the rest aren't, and null where another mark decides. */
function isThere(when: Bof4When, turn: string): boolean | null {
    if (when === null || typeof when === 'boolean') return when;
    if ('not' in when) {
        const is = isThere(when.not, turn);
        return is === null ? null : !is;
    }
    if ('all' in when) {
        const each = when.all.map(one => isThere(one, turn));
        return each.includes(false) ? false : each.includes(null) ? null : true;
    }
    const mark = BOF4_STEPS.findIndex(s => JSON.stringify(bof4MarkSet(s.mark)) === JSON.stringify(when));
    return mark < 0 ? null : mark < BOF4_STEPS.findIndex(s => s.id === turn);
}

describe('BOF4-30: where Next is, on the Map', () => {
    /* two scripts: the first says something else, the second sets the mark of a step at the smith's */
    const base = BOF4_PARTS.program;
    const step = bof4StepNamed('smith');
    const [FIRST, SECOND, TABLE, THERE] = [0x40, 0x50, 0x60, 0x80];
    const somebody = (kind: number, x: number, z: number, script: number): number[] => [kind, 7, 0, x, z, 0, 0, 0, 0, 0, 0, 0, script];
    const programWith = (records: readonly number[][]): Bof4Program => {
        const bytes = new Uint8Array(0x100);
        const view = new DataView(bytes.buffer);
        view.setUint32(BOF4_LISTS.scripts, base + TABLE, true);
        bytes.set([0x3d, 1, 1], FIRST);
        bytes.set([0x0d, 0x3d, ...step.mark], SECOND);
        view.setUint32(TABLE, base + FIRST, true);
        view.setUint32(TABLE + 4, base + SECOND, true);
        records.forEach((record, i) => bytes.set(record, THERE + i * 13));
        return new Bof4Program('made up', bytes, base);
    };
    const there = (records: readonly number[][]): Bof4There[] => records.map(([kind = 0], i) => ({ kind, at: base + THERE + i * 13, when: true }));
    const goalsOf = (place: string, ...records: number[][]) => bof4GoalsOf(programWith(records), base, there(records), place).map(({ step: { id }, at }) => [id, at.x, at.z]);

    it('is where the one stands whose own script sets the step’s mark', () => {
        expect(goalsOf(step.at, somebody(1, 9, 4, 1), somebody(1, 3, 3, 0), somebody(0, 5, 5, 1))).toEqual([[step.id, 9, 4]]);
        expect(goalsOf('sarai', somebody(1, 9, 4, 1))).toEqual([]);
        expect(goalsOf(step.at, somebody(1, 9, 4, 1), somebody(1, 9, 4, 1))).toHaveLength(1);
    });

    it('has a pin named by each such step and by no other', () => {
        const named = knownGoalPins(BOF4_WALKTHROUGH).flatMap(p => p.pinIds);
        expect([...named].sort()).toEqual([...BOF4_GOALS].map(bof4GoalPin).sort());
        expect([...BOF4_GOALS].filter(id => !BOF4_STEPS.some(s => s.id === id))).toEqual([]);
    });

    it.runIf(ROM)('is on the player’s own disc once for each, on the floor that is drawn, and is there when its turn comes', () => {
        const disc = new Bof4Disc(openRom());
        const found: string[] = [];
        for (const { id, files } of BOF4_PLACES) {
            if (!BOF4_STEPS.some(s => s.at === id && BOF4_GOALS.has(s.id))) continue;
            for (const out of buildBof4Part(id, disc)) {
                if (out.kind !== 'location') continue;
                for (const { affine: [a, , e, , d, f], viewBox, landmarks } of LocationMetaSchema.parse(out.location).map?.layers ?? []) {
                    const [w, h] = viewBox ?? [0, 0];
                    for (const { id: pin, goal, world: [x, , z] } of landmarks) {
                        if (!goal) continue;
                        found.push(pin);
                        expect([goal.locationId, a * x + e > 0 && a * x + e < w && d * z + f > 0 && d * z + f < h], pin).toEqual([id, true]);
                    }
                }
            }
            for (const file of files) for (const [first] of disc.map(file).block.sections()) {
                if (!first) continue;
                const { program } = disc.map(file);
                const all = disc.map(file).there(first.number);
                for (const { step: { id: turn }, at } of disc.map(file).goals(first.number, id)) {
                    const here = all.filter(({ at: from }) => program.u8(from + 3) === at.x && program.u8(from + 4) === at.z);
                    expect(here.some(({ when }) => isThere(when, turn) !== false), turn).toBe(true);
                }
            }
        }
        expect(found.sort()).toEqual([...BOF4_GOALS].map(bof4GoalPin).sort());
    }, wholeGame);
});
