import { checkCatalogue, createEvaluationContext, evaluate, findNextStep, knownGoalPins, namesMatcher, unseenNames, walkthroughNow, type Condition, type GameState } from '@mabelguide/sdk';
import { playAsNext } from '@mabelguide/sdk/testing';
import { describe, expect, it } from 'vitest';
import { re2PinPlace } from '../resident-evil-2/goals.js';
import { tookLate } from './notes/shape.js';
import { RE3_CHAPTERS } from './notes/walkthrough.js';
import { re3Pack } from './pack.js';
import { DETOURS, isFirstsWeapon, isSecondsWeapon, leaves, MAIN, START, stateAfter, STEPS, andThen, walk, waysOf, type Played } from './steps.fixtures.js';
import { re3StepPin } from './steps.js';

/* The walkthrough as the app reads it, over the made-up console. */

const { catalogue } = re3Pack;
const walkthrough = catalogue.walkthrough ?? { chapters: [] };
const ctxOf = (state: GameState) => createEvaluationContext(catalogue, state);
const nextIn = (state: GameState): string | undefined => findNextStep(walkthrough, state, ctxOf(state))?.step.id;
const nextAfter = (played: Played): string | undefined => nextIn(stateAfter(played));
const compiled = (id: string) => {
    const step = walkthrough.chapters.flatMap(c => c.steps).find(s => s.id === id);
    if (!step?.revealWhen) throw new Error(`${id} has no conditions`);
    return { ...step, revealWhen: step.revealWhen };
};
const isMet = (condition: Condition | undefined, state: GameState): boolean => condition !== undefined && evaluate(condition, state, ctxOf(state)) === 'met';
const doneIds = (state: GameState): string[] => STEPS.filter(s => isMet(compiled(s.id).done, state)).map(s => s.id);
const isOpen = (id: string, state: GameState): boolean => isMet(compiled(id).revealWhen, state);
const at = (id: string): number => MAIN.findIndex(s => s.id === id);
const stepOf = (id: string) => {
    const step = STEPS.find(s => s.id === id);
    if (!step) throw new Error(`no ${id}`);
    return step;
};
/** The story up to a step, some of what came before it left out. */
const upTo = (id: string, ...without: readonly string[]): Played => MAIN.slice(0, at(id)).filter(s => !without.includes(s.id)).reduce((played, step) => andThen(played, leaves(step, played.who)), START);

/** What a step has the player take, and the step that can't be done without it: as far as that one it may be left behind. */
const ASKED_FOR_BY: Readonly<Record<string, string>> = {
    step_warehouse_key: 'step_back_door',
    step_lighter_oil: 'step_rope',
    step_lighter: 'step_rope',
    step_stars_card: 'step_locker',
    step_locker: 'step_stars_office',
    step_lockpick: 'step_blue_gem',
    step_blue_gem: 'step_city_gate',
    step_power_cable: 'step_leave_town',
    step_rusted_crank: 'step_filling_station',
    step_green_gem: 'step_city_gate',
    step_cable_car: 'step_filling_station',
    step_machine_oil: 'step_leave_town',
    step_bronze_book: 'step_bronze_compass',
    step_bronze_compass: 'step_battery',
    step_battery: 'step_substation',
    step_fuse: 'step_leave_town',
    step_fire_hose: 'step_put_out_fire',
    step_oil_additive: 'step_leave_town',
    step_tower_keys: 'step_clock_door',
    step_music_box: 'step_clock_door',
    step_silver_gear: 'step_bell',
    step_gold_gear: 'step_bell',
    step_tape: 'step_sickroom_key',
    step_sickroom_key: 'step_vaccine_base',
    step_vaccine_base: 'step_vaccine',
    step_vaccine: 'step_cure',
    step_park_office: 'step_main_gate',
    step_graveyard_key: 'step_cabin',
    step_rear_key: 'step_rear_gate',
    step_system_disk: 'step_treatment',
    step_card_key: 'step_radio_tower',
};
/** The hook opens one of the two places the second gem may be in. */
const NOT_ALWAYS_NEEDED = ['step_fire_hook'];

/* who is met, what becomes of them, what the fights are with, and that the player chooses or is somebody else for a while */
const NEVER = /\b(Jill|Carlos|Nikolai|Nicholai|Mikhail|Brad|Dario|Tyrell|Murphy|Marvin|Nemesis|Umbrella|U\.B\.C\.S\.|S\.T\.A\.R\.S\. member|Grave Digger|worm|boss|monster|mutat\w+|betray\w*|dies|killed|infected|missile|nuclear|explo\w+|choose|choice\w*|decide\w*)\b/i;
/* said of a thing the game deals out, and not of the player */
const OF_A_THING = /Which one is the game’s choice\./;

describe('Resident Evil 3: what to do next', () => {
    it('RE3-23: Next is each step in turn', () => {
        const steps = walk();
        expect(steps.length).toBeGreaterThan(45);
        expect(steps.map(({ played }) => nextAfter(played))).toEqual(steps.map(({ step }) => step.id));
    });

    it('RE3-24: each way a step ends ticks it, and Next is the one after', () => {
        const steps = walk();
        const wrong: string[] = [];
        let ways = 0;
        steps.slice(0, -1).forEach(({ step, played }, i) => {
            /* the other one's weapon says the bell has been rung: before it, that can't be so */
            for (const way of waysOf(step).filter(w => !w.some(isSecondsWeapon) || step.id === 'step_bell')) {
                ways++;
                const state = stateAfter(andThen(played, leaves(step, played.who, way)));
                /* being back is told by the first one's own weapon, so what waits for that isn't over before */
                const isLater = way.some(isFirstsWeapon);
                const [isOver, next] = [doneIds(state).includes(step.id), nextIn(state)];
                const following = steps.slice(i + 1).map(s => s.step.id).filter(id => !doneIds(state).includes(id))[0];
                if (!isLater && (!isOver || next !== following)) wrong.push(`${step.id} by ${JSON.stringify(way)}: ${next ?? 'none'}`);
            }
        });
        expect(wrong).toEqual([]);
        expect(ways).toBeGreaterThan(steps.length + 20);
    });

    it('RE3-24: a thing used up in the room it is used in ends its step still, before any other room is entered', () => {
        /* the mark of its being taken is all that is left of it */
        const after = (id: string, ...marks: readonly number[]) => nextAfter(andThen(upTo(id), { who: 'first', signs: marks.map(mark => ({ sign: tookLate(mark, 'any'), who: 'first' })) }));
        expect(after('step_system_disk')).toBe('step_system_disk');
        const other = upTo('step_treatment', 'step_system_disk');
        const used = andThen(other, { who: 'first', signs: [{ sign: tookLate(110, 'any'), who: 'first' }] });
        expect([nextAfter(other), nextAfter(used)]).toEqual(['step_system_disk', 'step_treatment']);
        expect(after('step_card_key', 42)).toBe('step_radio_tower');
        expect(after('step_tape', 21)).toBe('step_sickroom_key');
        expect(after('step_silver_gear', 14)).toBe('step_clock_door');
        expect(after('step_gold_gear', 37)).toBe('step_bell');
    });

    it('RE3-24: a step that wants several things isn’t over with one of them missing', () => {
        const several = MAIN.filter(s => s.done.length > 1 && !s.done.flat().some(isFirstsWeapon));
        expect(several.map(s => s.id)).toContain('step_tower_keys');
        for (const step of several) for (const [i] of step.done.entries()) {
            const way = step.done.flatMap((signs, j) => (i === j ? [] : (signs[0] ?? [])));
            expect(doneIds(stateAfter(leaves(step, 'first', way))), step.id).not.toContain(step.id);
        }
    });

    it('RE3-24: a new game has nothing ticked, and only the last step has nothing that ends it', () => {
        expect(doneIds(stateAfter(START))).toEqual([]);
        expect(STEPS.filter(s => s.untracked !== undefined || s.done.length === 0).map(s => s.id)).toEqual([MAIN.at(-1)?.id]);
        const atTheEnd = upTo('step_landing');
        const everything = DETOURS.reduce((played, step) => andThen(played, leaves(step, 'first')), atTheEnd);
        for (const played of [atTheEnd, everything]) expect(nextAfter(played)).toBe('step_landing');
    });

    it('RE3-24: what is used up, or was the other one’s, doesn’t bring its step back', () => {
        for (const { step, played } of walk()) {
            const before = MAIN.slice(0, at(step.id)).map(s => s.id);
            expect(before.filter(id => !doneIds(stateAfter(played)).includes(id)), step.id).toEqual([]);
        }
    });

    it('RE3-25: Downtown in another order still ends each step, and Next is the first that is left', () => {
        for (const left of ['step_power_cable', 'step_rusted_crank', 'step_fire_hook', 'step_press_office', 'step_green_gem']) expect(nextAfter(upTo('step_city_gate', left)), left).toBe(left);
        for (const left of ['step_machine_oil', 'step_battery', 'step_fuse', 'step_fire_hose', 'step_oil_additive']) expect(nextAfter(upTo('step_leave_town', left)), left).toBe(left);
        /* the second of the two places the gem may be in */
        const cellar = andThen(upTo('step_green_gem'), leaves(stepOf('step_green_gem'), 'first', [{ kind: 'pickups', mark: 64 }]));
        expect(nextAfter(cellar)).toBe('step_city_gate');
    });

    it('RE3-25: what a later step asks for, left behind, is Next at every step until that one, with where it is', () => {
        /* every step that has the player take something is in one of the two lists, so a new one has to be put there */
        const takes = MAIN.filter(s => s.done.flat().some(sign => sign.kind === 'pickups' || sign.kind === 'latePickups' || (sign.kind === 'held' && !isFirstsWeapon(sign) && !isSecondsWeapon(sign)))).map(s => s.id);
        expect([...Object.keys(ASKED_FOR_BY), ...NOT_ALWAYS_NEEDED].sort()).toEqual([...takes].sort());
        let left = 0;
        for (const [id, by] of Object.entries(ASKED_FOR_BY)) for (const later of MAIN.slice(at(id) + 1, at(by) + 1)) {
            const state = stateAfter(upTo(later.id, id));
            expect(nextIn(state), `${id} left, come to ${later.id}`).toBe(id);
            expect(isOpen(id, state), id).toBe(true);
            left++;
        }
        expect(left).toBeGreaterThan(50);
    });

    it('RE3-25: a step that waits for another shows the ones after it all the same', () => {
        const without = stateAfter(upTo('step_filling_station', 'step_rusted_crank'));
        expect(isOpen('step_filling_station', without)).toBe(true);
        expect(doneIds(without)).not.toContain('step_cable_car');
        expect(doneIds(stateAfter(andThen(upTo('step_filling_station', 'step_rusted_crank'), leaves(stepOf('step_rusted_crank'), 'first'))))).toContain('step_cable_car');
    });

    it('RE3-25: a step done out of turn is told, though the one before it is left', () => {
        const early = andThen(START, leaves(stepOf('step_rope'), 'first'));
        expect(isOpen('step_rope', stateAfter(START))).toBe(false);
        expect(isOpen('step_rope', stateAfter(early))).toBe(true);
        expect(isOpen('step_lighter', stateAfter(early))).toBe(false);
    });

    it('RE3-25: whichever way the car stops and whichever way leads into the factory, Next goes on from there', () => {
        const car = upTo('step_leave_town');
        for (const room of ['300', '303']) expect(nextAfter(andThen(car, { who: 'first', signs: [{ sign: { kind: 'been', room }, who: 'first' }] })), room).toBe('step_tower_keys');
        const bridge = upTo('step_bridge');
        for (const room of ['500', '504']) expect(nextAfter(andThen(bridge, { who: 'first', signs: [{ sign: { kind: 'been', room }, who: 'first' }] })), room).toBe('step_facility_key');
        /* whoever came in by the drains never opens the front rooms */
        const below = (id: string): Played => ({ who: 'first', signs: upTo(id).signs.map(s => (s.sign.kind === 'been' && s.sign.room === '500' ? { ...s, sign: { kind: 'been', room: '504' } } : s)) });
        for (const step of MAIN.slice(at('step_facility_key'))) expect(nextAfter(below(step.id)), step.id).toBe(step.id);
    });

    it('RE3-25: a story step comes before any detour, and a detour is told only after what it waits for', () => {
        for (const step of STEPS.filter(s => s.after !== undefined)) {
            expect(isOpen(step.id, stateAfter(upTo('step_back_door'))), step.id).toBe(false);
        }
        expect(isOpen('step_shed_weapon', stateAfter(upTo('step_lighter_oil')))).toBe(true);
        expect(isOpen('step_shutter', stateAfter(andThen(upTo('step_leave_town'), leaves(stepOf('step_crank'), 'first'))))).toBe(true);
    });

    it('RE3-26: a title waits until its step is come to', () => {
        const steps = walk();
        steps.forEach(({ step, played }, i) => {
            const state = stateAfter(played);
            expect(isOpen(step.id, state), step.id).toBe(true);
            const later = steps.slice(i + 1).filter(s => isOpen(s.step.id, state) && !doneIds(state).includes(s.step.id)).map(s => s.step.id);
            /* a step whose sign the one before has left already has the next one open too */
            expect(later.filter(id => !doneIds(state).includes(MAIN[at(id) - 1]?.id ?? '')), step.id).toEqual([]);
        });
    });

    it('RE3-26: nothing the next step says is held back, and its things are named by it', () => {
        const detours = DETOURS.map(step => ({ step, played: DETOURS.filter(d => d.id === step.after).reduce((played, d) => andThen(played, leaves(d, 'first')), upTo(MAIN[at(step.after ?? '') + 1]?.id ?? 'step_landing')) }));
        for (const { step, played } of [...walk(), ...detours]) {
            const state = stateAfter(played);
            expect(isOpen(step.id, state), step.id).toBe(true);
            const hidden = unseenNames({ catalogue, state, ctx: ctxOf(state), level: 'left', isRevealed: () => false, unvisitedAreas: [] });
            expect(hidden.length).toBeGreaterThan(0);
            expect(hidden.filter(name => namesMatcher([name])(`${step.title} ${compiled(step.id).text}`)), step.id).toEqual([]);
        }
    });

    it('RE3-26: tells nothing on the title screen', () => {
        const state = stateAfter({ ...upTo('step_landing'), isTitle: true });
        expect(nextIn(state)).toBeUndefined();
        expect(walkthroughNow(walkthrough, state, ctxOf(state)).chapters).toEqual([]);
    });

    it('RE3-26: says nobody’s name, no fight’s, and nothing of what the player is asked to choose', () => {
        const words = [...RE3_CHAPTERS.map(c => c.title), ...STEPS.flatMap(s => [s.title, s.place, s.text])];
        expect(words.filter(w => NEVER.test(w.replace(OF_A_THING, '')))).toEqual([]);
    });

    it('RE3-26: names nothing in a title that is still held back as it comes up', () => {
        const { seen, told } = playAsNext(catalogue);
        expect(told).toEqual([]);
        /* it stops at the last step: the detours' titles are in the test before */
        expect(seen).toEqual(MAIN.map(s => s.id));
    });
});

describe('Resident Evil 3: the walkthrough', () => {
    it('RE3-23: is one the app takes, each step once, with a place and a pin of its own', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        const ids = STEPS.map(s => s.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(knownGoalPins(walkthrough).flatMap(p => p.pinIds).sort()).toEqual(STEPS.map(re3StepPin).sort());
        expect(STEPS.map(s => re2PinPlace(s.place)).filter(p => /^B?\d+F?,|^[a-z]/.test(p) || p === '')).toEqual([]);
    });
});
