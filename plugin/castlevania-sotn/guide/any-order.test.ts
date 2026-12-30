import { createEvaluationContext, evaluate, findNextStep, guardNotNull, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { sotnPack } from '../pack.js';
import { TA, timeAttack } from './conditions.js';

/*
 * SOTN-162: this castle is taken out of order more than any other, so Next is gone through for a player who did
 * things early or walked past them. What the story can't go on without is written here, each with what the game
 * itself asks for (sotn-decomp, PSX), or else with the way there as the guides have it. Tricks that skip a wall aren't counted.
 */

const { catalogue } = sotnPack;
const guide = catalogue.walkthrough ?? { chapters: [] };
const STORY = guide.chapters.filter(c => !c.optional);
const STEPS = STORY.flatMap(c => c.steps);

/** The steps the story needs, each with those that have to come first. */
const NEEDED: Readonly<Record<string, readonly string[]>> = {
    prologue_dracula: [],
    meet_death: ['prologue_dracula'],
    /* the way from the laboratory to the gallery is through their arena */
    slogra_gaibon: ['meet_death'],
    /* the clock room starts the scene by itself until it has been seen */
    first_maria: ['slogra_gaibon'],
    /* the blue doors */
    buy_jewel_of_open: ['first_maria'],
    get_leap_stone: ['buy_jewel_of_open'],
    /* across a shaft too wide for one jump */
    get_form_of_mist: ['get_leap_stone'],
    /* behind a grate */
    get_soul_of_bat: ['get_form_of_mist'],
    gold_ring: ['buy_jewel_of_open', 'get_soul_of_bat'],
    /* a grate and a blue door; a player with the magic to spare may get past the spikes as Mist, so the Spike Breaker isn't counted on */
    claim_silver_ring: ['buy_jewel_of_open', 'get_form_of_mist'],
    /* both rings worn (`st/no0/clock_room.c`) */
    clock_room_floor: ['gold_ring', 'claim_silver_ring'],
    holy_glasses: ['clock_room_floor'],
    throne_room: ['holy_glasses', 'get_soul_of_bat'],
    ring_of_vlad: ['throne_room'],
    heart_of_vlad: ['throne_room'],
    rib_of_vlad: ['throne_room'],
    tooth_of_vlad: ['throne_room'],
    eye_of_vlad: ['throne_room'],
    /* all five (`st/rno0/e_clock_room.c`) */
    second_clock_room: ['ring_of_vlad', 'heart_of_vlad', 'rib_of_vlad', 'tooth_of_vlad', 'eye_of_vlad'],
    final_battle: ['second_clock_room'],
};
const ALL_NEEDED = Object.keys(NEEDED);
const TALLY = 'all_five_relics';
const PASSED_BY = STEPS.map(s => s.id).filter(id => !(id in NEEDED) && id !== TALLY);

interface Marks {
    readonly flags: Set<string>;
    readonly items: Set<string>;
}
/** Makes the condition hold, by the first of its ways. */
function meet(done: Condition, marks: Marks): void {
    if ('flag' in done) marks.flags.add(done.flag);
    else if ('has' in done) marks.items.add(done.has);
    else if ('all' in done) for (const part of done.all) meet(part, marks);
    else if ('any' in done && done.any[0]) meet(done.any[0], marks);
    else throw new Error(`no way to meet ${JSON.stringify(done)}`);
}
const FLAGS = [...JSON.stringify(guide).matchAll(/"flag":"([^"]+)"/g)].flatMap(([, flag]) => flag ?? []);
function stateAfter(ids: Iterable<string>): GameState {
    const marks: Marks = { flags: new Set(), items: new Set() };
    for (const id of ids) {
        const done = STEPS.find(s => s.id === id)?.done;
        guardNotNull(done, `${id} is no tracked step of the story`);
        meet(done, marks);
    }
    return {
        phase: 'in_stage',
        provenance: { source: 'ram', asOf: 0 },
        locationId: 'marble-gallery',
        position: null,
        inventory: [...marks.items],
        counters: {},
        objectives: {},
        flags: { ...Object.fromEntries(FLAGS.map(f => [f, marks.flags.has(f)])), isRichter: false, richterGame: false },
    };
}
function nextAfter(ids: Iterable<string>) {
    const state = stateAfter(ids);
    return findNextStep(guide, state, createEvaluationContext(catalogue, state));
}
const chapterOf = (id: string): number => STORY.findIndex(c => c.steps.some(s => s.id === id));
const readyAfter = (done: ReadonlySet<string>): string[] => ALL_NEEDED.filter(id => !done.has(id) && (NEEDED[id] ?? []).every(before => done.has(before)));

/** Every set of the needed steps a player can have done, in whatever order the game lets them. */
const WAYS: readonly ReadonlySet<string>[] = (() => {
    const seen = new Map<string, ReadonlySet<string>>([['', new Set()]]);
    /* a Map's loop takes in what's added to it on the way */
    for (const done of seen.values())
        for (const id of readyAfter(done)) {
            const more = new Set([...done, id]);
            seen.set(ALL_NEEDED.filter(n => more.has(n)).join(), more);
        }
    return [...seen.values()];
})();

describe('SOTN-162: Next for a player who goes their own way', () => {
    it('ends each story chapter on a step the story can’t go on without', () => {
        expect(ALL_NEEDED.filter(id => chapterOf(id) < 0)).toEqual([]);
        const last = STORY.map(c => c.steps.filter(s => s.done && s.id !== TALLY).at(-1)?.id ?? c.id);
        expect(last.filter(id => !(id in NEEDED))).toEqual([]);
    });

    it('goes on to what is still needed, whatever was walked past', () => {
        expect(WAYS.length).toBeGreaterThan(40);
        const wrong = WAYS.flatMap(done => {
            const missing = ALL_NEEDED.filter(id => !done.has(id));
            const next = nextAfter(done);
            if (missing.length === 0) return next && !next.chapter.optional ? [`all done, and Next is ${next.step.id}`] : [];
            /* told in the chapter of the first thing missing: it, or something on the way to it */
            return next && chapterOf(next.step.id) === Math.min(...missing.map(chapterOf)) ? [] : [`${missing[0]} missing, and Next is ${next?.step.id}`];
        });
        expect([...new Set(wrong)]).toEqual([]);
    });

    it('never goes back a chapter as something is done, nor names what is done', () => {
        const back = WAYS.flatMap(done =>
            readyAfter(done).flatMap(id => {
                const [before, after] = [nextAfter(done), nextAfter([...done, id])];
                if (!before || !after || after.chapter.optional) return [];
                return chapterOf(after.step.id) < chapterOf(before.step.id) || after.step.id === id ? [`${id} done: ${before.step.id}, then ${after.step.id}`] : [];
            }),
        );
        expect([...new Set(back)]).toEqual([]);
    });

    it.each(PASSED_BY)('%s, done early, isn’t named, and what was Next else still is', id => {
        for (const done of WAYS) {
            const [without, early] = [nextAfter(done), nextAfter([...done, id])];
            expect(early?.step.id).not.toBe(id);
            if (without?.step.id !== id) expect(early?.step.id).toBe(without?.step.id);
        }
    });

    it('goes on to what is still needed with everything else done early', () => {
        const wrong = WAYS.flatMap(done => {
            const next = nextAfter([...done, ...PASSED_BY]);
            const ready = readyAfter(done);
            return ready.length === 0 || ready.includes(next?.step.id ?? '') ? [] : [`${ready.join()} ready, and Next is ${next?.step.id}`];
        });
        expect([...new Set(wrong)]).toEqual([]);
    });

    it.each(['gear_gold_ring', 'gear_silver_ring'])('doesn’t go back for %s once the floor has opened', ring => {
        const upToFloor = ALL_NEEDED.slice(0, ALL_NEEDED.indexOf('clock_room_floor') + 1);
        const { inventory = [], flags, ...rest } = stateAfter(upToFloor);
        expect(inventory).toContain(ring);
        /* the ring's own fight stays on record */
        const fought: Marks = { flags: new Set(), items: new Set() };
        meet(timeAttack(TA.succubus), fought);
        const state = { ...rest, inventory: inventory.filter(i => i !== ring), flags: { ...flags, ...Object.fromEntries([...fought.flags].map(f => [f, true])) } };
        expect(findNextStep(guide, state, createEvaluationContext(catalogue, state))?.step.id).toBe('holy_glasses');
    });

    it('is over with the last fight, and not before', () => {
        expect(nextAfter(ALL_NEEDED.slice(0, -1))?.step.id).toBe('final_battle');
        const [state, last] = [stateAfter(ALL_NEEDED), STEPS.at(-1)];
        expect(last?.done && evaluate(last.done, state, createEvaluationContext(catalogue, state))).toBe('met');
    });
});
