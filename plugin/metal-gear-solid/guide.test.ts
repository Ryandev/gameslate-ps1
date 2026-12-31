import { createEvaluationContext, evaluate, findNextStep, namesMatcher, unseenNames, type Condition, type GameState } from '@mabelguide/sdk';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MGS_KEPT, MGS_RAM } from './addresses.js';
import { seedMgsConsole, writeKept } from './console.fixtures.js';
import { mgsItemId } from './items.js';
import { MGS_GEAR_BACK, MGS_KEY, MGS_KEY_COLD, MGS_KEY_HOT, MGS_POWER_OFF, MGS_STORY, MGS_STORY_AT } from './marks.js';
import { MGS_WALKTHROUGH } from './notes/walkthrough.js';
import { mgsPack } from './pack.js';
import { isMgsPlaceId, MGS_PLACES, type MgsPlaceId } from './places.js';
import { readMgsRaw } from './raw.js';
import { mgsState } from './source.js';
import { MGS_STEP_PINS } from './step-spots.js';
import { mgsReachedWhen, MGS_STEP_OVER, MGS_STEPS, type MgsStepId } from './steps.js';

/* The guide as the app reads it, over the made-up console. */
const { catalogue } = mgsPack;
const chapters = catalogue.walkthrough?.chapters ?? [];
const steps = chapters.flatMap(chapter => chapter.steps);
const entries = catalogue.reference.flatMap(section => section.entries);
const names = Object.keys(MGS_STEP_OVER);
const isStep = (id: string): id is MgsStepId => names.includes(id);

/** As he is just after the call at the start: on the dock, with what he brought. */
const NEW_GAME = 6;
interface Now { story?: number; at?: MgsPlaceId; bag?: readonly string[]; marks?: readonly number[]; key?: number }
function stateOf({ story = NEW_GAME, at = 'loading_dock', bag = [], marks = [], key }: Now = {}): GameState {
    const psx = seedMgsConsole();
    psx.write(MGS_RAM.marks + MGS_STORY_AT, 2, story);
    if (key !== undefined) {
        writeKept(psx, MGS_KEPT.items + 16, 1);
        writeKept(psx, MGS_KEPT.palKey, key);
    }
    for (const code of marks) psx.write(MGS_RAM.marks + (code & 0xffff), 1, 1 << ((code >>> 16) & 0xf));
    const raw = readMgsRaw(psx.memory);
    const state = raw && mgsState(raw, 1);
    if (!state) throw new Error('the made-up console gives no state');
    return { ...state, locationId: at, inventory: bag.map(mgsItemId) };
}

const nextIn = (state: GameState): string | undefined => (catalogue.walkthrough ? findNextStep(catalogue.walkthrough, state, createEvaluationContext(catalogue, state))?.step.id : undefined);
const isMet = (condition: Condition | undefined, state: GameState): boolean => condition === undefined || evaluate(condition, state) === 'met';
const statusOf = (id: string, state: GameState): string => {
    const done = steps.find(step => step.id === id)?.done;
    return done ? evaluate(done, state) : 'none';
};

/** What a step leaves behind that the story's number doesn't say: a thing in the bag, a mark, the place he comes to. */
const LEAVES: Readonly<Partial<Record<MgsStepId, { bag?: string; mark?: number; to?: MgsPlaceId; key?: number }>>> = {
    step_socom: { bag: 'SOCOM' }, step_inside: { to: 'tank_hangar' }, step_c4: { bag: 'C4' }, step_fa_mas: { bag: 'FA-MAS' },
    step_nikita: { bag: 'Nikita' }, step_power: { mark: MGS_POWER_OFF }, step_psg1: { bag: 'PSG1' }, step_gear: { bag: 'Time bomb', mark: MGS_GEAR_BACK }, step_bomb: {},
    step_rope: { bag: 'Rope' }, step_stinger: { bag: 'Stinger' }, step_out: { to: 'snowfield' }, step_furnace_door: { to: 'blast_furnace' },
    step_key_chill: { key: MGS_KEY_COLD }, step_key_heat: { key: MGS_KEY_HOT },
};

/** One player's way through, doing each step as the guide has it: the state as each comes up. `left` is what he goes past without. */
function walk(left: readonly string[] = []): { id: string; state: GameState }[] {
    let story = NEW_GAME;
    let bag: string[] = [];
    const marks: number[] = [];
    return MGS_STEPS.flatMap((step, i) => {
        const before = MGS_STEPS[i - 1]?.id;
        const { to, key } = (before && isStep(before) ? LEAVES[before] : undefined) ?? {};
        const at = to ?? step.at ?? 'supply_route';
        const now = { id: step.id, state: stateOf({ story, at, bag, marks, ...(story >= 238 && story < 248 ? { key: key ?? 0 } : {}) }) };
        if (left.includes(step.id) || !isStep(step.id)) return [now];
        const leaves = LEAVES[step.id];
        if (leaves?.bag) bag.push(leaves.bag);
        if (leaves?.mark !== undefined) marks.push(leaves.mark);
        if (step.id === 'step_bomb') bag = bag.filter(name => name !== 'Time bomb');
        if (!leaves) story = Math.max(story, MGS_STEP_OVER[step.id].story);
        return [now];
    });
}
const OPTIONAL = MGS_STEPS.filter(step => step.optional).map(step => step.id);

describe('Metal Gear Solid: Missions', () => {
    it('MGS-21: names each step in turn as the story goes on', () => {
        expect(walk().filter(({ id, state }) => nextIn(state) !== id).map(({ id, state }) => `${id}: ${nextIn(state)}`)).toEqual([]);
        expect(steps.map(step => step.id)).toEqual(names);
        expect(new Set(names).size).toBe(names.length);
    });

    it('MGS-21: goes by the story’s number alone where a sign beside it wasn’t seen', () => {
        const numbers = [...new Set(Object.values(MGS_STEP_OVER).map(over => over.story))];
        const at = (id: string | undefined): number => names.indexOf(id ?? '');
        const next = numbers.sort((a, b) => a - b).map(story => at(nextIn(stateOf({ story, at: 'supply_route' }))));
        /* never back, and always past every step that number ends */
        expect(next.slice(0, -1)).toEqual([...next.slice(0, -1)].sort((a, b) => a - b));
        for (const [i, story] of numbers.slice(0, -1).entries()) {
            const over = Object.values(MGS_STEP_OVER).map((one, n) => (one.story <= story ? n : -1));
            expect(next[i], String(story)).toBeGreaterThan(-1);
            expect(over, String(story)).not.toContain(next[i]);
        }
    });

    it('MGS-21: ends with the last step, whichever way it ends', () => {
        const over = stateOf({ story: 286, at: 'escape_route' });
        expect(nextIn(over)).toBeUndefined();
        expect(names.filter(id => statusOf(id, over) !== 'met')).toEqual([]);
    });

    it('MGS-32: ticks what can be left only for who has it, and keeps the tick while the game has his things', () => {
        const left = (now: Now): string[] => OPTIONAL.filter(id => statusOf(id, stateOf(now)) === 'met');
        expect(left({ story: 58, at: 'armory' })).toEqual([]);
        expect(left({ story: 58, at: 'armory', bag: ['SOCOM', 'FA-MAS'] })).toEqual(OPTIONAL);
        expect(left({ story: 240, at: 'warehouse', bag: ['SOCOM'], marks: [MGS_GEAR_BACK] })).toEqual(['step_socom']);
        /* held in the Medical Room, and at the end, he has nothing */
        expect([left({ story: 153 }), left({ story: 163 }), left({ story: 278 })]).toEqual([OPTIONAL, OPTIONAL, OPTIONAL]);
        expect([left({ story: 152 }), left({ story: 163, marks: [MGS_GEAR_BACK] }), left({ story: 170 }), left({ story: 257 })]).toEqual([[], [], [], []]);
    });

    it('MGS-22: has nothing done at the start, and says nothing of any step on the title', () => {
        expect(names.filter(id => statusOf(id, stateOf()) !== 'unmet')).toEqual([]);
        const psx = seedMgsConsole('title');
        const raw = readMgsRaw(psx.memory);
        const title = raw && mgsState(raw, 1);
        if (!title) throw new Error('the made-up console gives no state');
        expect([...new Set(names.map(id => statusOf(id, title)))]).toEqual(['unknown']);
    });

    it('MGS-22: takes a thing found out of turn as proof of its own step only', () => {
        const early = stateOf({ story: 40, at: 'armory', bag: ['FA-MAS', 'Nikita', 'PSG1'] });
        expect(names.filter(id => MGS_STEP_OVER[isStep(id) ? id : 'step_dock'].story > 40 && statusOf(id, early) === 'met')).toEqual(['step_fa_mas', 'step_nikita', 'step_psg1']);
        expect(nextIn(early)).toBe('step_call');
    });

    it('MGS-22: asks for the key to be cold, then hot, and for the terminal again if it is lost', () => {
        const at = (story: number, key: number): string | undefined => nextIn(stateOf({ story, key, at: 'underground_base' }));
        expect([at(240, 0), at(240, MGS_KEY_COLD), at(240, MGS_KEY_HOT)]).toEqual(['step_key_chill', 'step_key_cold', 'step_key_chill']);
        expect([at(242, 0), at(242, MGS_KEY_HOT), at(242, MGS_KEY_COLD)]).toEqual(['step_key_heat', 'step_key_hot', 'step_key_heat']);
        expect(stateOf({ story: 240, key: MGS_KEY_COLD }).counters?.[MGS_KEY]).toBe(MGS_KEY_COLD);
        expect(stateOf({ story: 100 }).counters).not.toHaveProperty(MGS_KEY);
    });

    it('MGS-23: goes on without what can be left, and never back to it', () => {
        expect(OPTIONAL).toEqual(['step_socom', 'step_fa_mas']);
        const at = (id: string | undefined): number => names.indexOf(id ?? '');
        for (const left of OPTIONAL) {
            const [step] = MGS_STEPS.filter(one => one.id === left);
            const chapter = MGS_WALKTHROUGH.findIndex(one => one.steps.some(({ id }) => id === step?.id));
            const wrong = walk([left]).filter(({ id, state }) => {
                const isLater = MGS_WALKTHROUGH.findIndex(one => one.steps.some(own => own.id === id)) > chapter;
                return nextIn(state) !== id && (isLater || nextIn(state) !== left || at(id) < at(left));
            });
            expect(wrong.map(({ id }) => id), left).toEqual([]);
        }
    });

    it('MGS-24: opens a step, a chapter and a fight only when the player comes to it', () => {
        for (const { id, state } of walk()) {
            const own = names.indexOf(id);
            const must = MGS_STEPS.findIndex((step, i) => i >= own && !step.optional);
            const early = steps.filter((step, i) => i > must && isMet(step.revealWhen, state) && statusOf(step.id, state) !== 'met').map(step => step.id);
            expect(early, id).toEqual([]);
            expect(isMet(steps[own]?.revealWhen, state), id).toBe(true);
            const chapter = MGS_WALKTHROUGH.findIndex(one => one.steps.some(step => step.id === id));
            expect(chapters.filter((one, i) => i > chapter && isMet(one.revealWhen, state)).map(one => one.id), id).toEqual([]);
            const fights = entries.filter(entry => entry.id.startsWith('fight_') && isMet(entry.revealWhen, state)).map(entry => names.indexOf(entry.id.slice('fight_'.length)));
            expect(fights.filter(at => at > must), id).toEqual([]);
            if (MGS_STEPS[own]?.fight) expect(fights, id).toContain(own);
        }
    });

    it('MGS-30: a new device knows the places the story has been through, and none ahead', () => {
        const order = [...new Set(MGS_STEPS.flatMap(({ at }) => at ?? []))];
        for (const { id, state } of walk()) {
            const own = names.indexOf(id);
            const been = order.filter(place => isMet(mgsReachedWhen(place), state));
            /* a step can be over by a thing in the bag or the next place, before the story counts it */
            const counted = (step: string): boolean => isStep(step) && MGS_STEP_OVER[step].story <= (state.counters?.[MGS_STORY] ?? 0);
            const behind = new Set(MGS_STEPS.slice(0, own).flatMap(step => (counted(step.id) ? (step.at ?? []) : [])));
            const from = new Set(MGS_STEPS.slice(0, own + 1).flatMap(({ at }) => at ?? []));
            expect([...behind].filter(place => !been.includes(place)), id).toEqual([]);
            expect(been.filter(place => !from.has(place)), id).toEqual([]);
        }
        expect(mgsReachedWhen('medical_room')).toEqual({ counter: MGS_STORY, gte: MGS_STEP_OVER.step_torture.story });
    });

    it('MGS-30: the Map’s list of places goes by the same rule', () => {
        const registry = z.object({ locations: z.record(z.object({ name: z.string(), reachedWhen: z.unknown() })) }).parse(JSON.parse(fs.readFileSync(new URL('../registry/games/metal-gear-solid/manifest.json', import.meta.url), 'utf8')));
        const { elsewhere, menus, ...places } = registry.locations;
        expect([elsewhere?.name, menus?.name]).toEqual(['Shadow Moses', 'Menus']);
        expect(Object.keys(places)).toEqual(Object.keys(MGS_PLACES));
        for (const [id, { name, reachedWhen }] of Object.entries(places)) expect({ name, reachedWhen }, id).toEqual(isMgsPlaceId(id) ? { name: MGS_PLACES[id].name, reachedWhen: mgsReachedWhen(id) } : undefined);
    });

    it('MGS-33: names nobody he meets and nothing he finds later, whatever is open to read', () => {
        /* each by the first step he can be known in */
        const met: Readonly<Record<string, MgsStepId>> = {
            'DARPA Chief': 'step_chief', 'ArmsTech President': 'step_ocelot', 'Meryl': 'step_call', 'Mei Ling': 'step_inside', 'Otacon': 'step_meryl', 'Nastasha': 'step_canyon', 'Miller': 'step_canyon',
            'Ocelot': 'step_ocelot', 'Ninja': 'step_ninja', 'Mantis': 'step_mantis', 'Wolf': 'step_wolf', 'Raven': 'step_tank', 'Liquid': 'step_hind', 'Fox': 'step_rex', 'Octopus': 'step_chief', 'REX': 'step_rex',
            'Nikita': 'step_nikita', 'Rope': 'step_rope', 'Stinger': 'step_stinger', 'PAL key': 'step_key',
        };
        const words = ({ title, summary = '', notes = [], rows = [] }: (typeof entries)[number]): string => [title, summary, ...notes, ...rows.flatMap(row => [row.label, row.detail])].join(' ');
        const places = Object.values(MGS_PLACES).map(place => place.name).join(' ');
        const early = walk().flatMap(({ id, state }) => {
            const open = [places, ...chapters.filter(one => isMet(one.revealWhen, state)).map(one => one.title), ...steps.filter(one => isMet(one.revealWhen, state)).map(one => `${one.title} ${one.text}`), ...entries.filter(one => isMet(one.revealWhen, state)).map(words)].join(' ');
            /* the first step of all that must be done opens with the ones beside it that can be left */
            const upTo = MGS_STEPS.findIndex((step, i) => i >= names.indexOf(id) && !step.optional);
            return Object.entries(met).filter(([name, from]) => names.indexOf(from) > upTo && namesMatcher([name])(open)).map(([name]) => `${id}: ${name}`);
        });
        expect(early).toEqual([]);
        expect(namesMatcher(['Meryl'])(steps.map(one => one.text).join(' '))).toBe(true);
    });

    it('MGS-24: names who a fight is with only in what the player opens', () => {
        const fights = MGS_STEPS.flatMap(step => (step.fight ? [step.fight.name.split(',')[0] ?? ''] : []));
        const isNamed = namesMatcher([...fights.filter(name => !name.startsWith('The tank') && !name.startsWith('Guards')), 'Otacon’s sister', 'Master', 'Gray Fox', 'Decoy Octopus']);
        const seen = [...steps.flatMap(({ title, text = '' }) => [title, text]), ...chapters.map(one => one.title), ...entries.flatMap(({ title, summary = '' }) => [title, summary])];
        expect(seen.filter(isNamed)).toEqual([]);
        expect(entries.filter(entry => entry.id.startsWith('fight_'))).toHaveLength(fights.length);
    });

    it('MGS-24: hides no part of the step that is next, but a place not yet been to', () => {
        const places = new Set<string>(Object.values(MGS_PLACES).map(place => place.name));
        const held = walk().flatMap(({ id, state }) => {
            const ctx = createEvaluationContext(catalogue, state);
            const unseen = unseenNames({ catalogue, state, ctx, level: 'left', isRevealed: () => false, unvisitedAreas: [] }).filter(name => !places.has(name));
            const step = steps.find(one => one.id === id);
            return unseen.filter(name => namesMatcher([name])(`${step?.title} ${step?.text}`)).map(name => `${id}: ${name}`);
        });
        expect(held).toEqual([]);
    });

    it('MGS-25: gives no frequency, and says where to look for it', () => {
        expect(JSON.stringify(catalogue)).not.toMatch(/\b14\d[.,]\d/);
        expect(steps.find(step => step.id === 'step_call')?.text).toMatch(/back of the case/);
    });

    it('MGS-26: marks a pin of the step’s own place', () => {
        for (const [id, pin] of Object.entries(MGS_STEP_PINS)) {
            const step = steps.find(one => one.id === id);
            expect(step, id).toMatchObject({ pinId: pin });
            expect(pin.startsWith(`${step?.locationId}_`), id).toBe(true);
        }
    });

    it('MGS-27: tells what a thing is for once the story names it, or once it is held', () => {
        const told = (state: GameState): string[] => entries.filter(entry => entry.id.startsWith('thing_') && isMet(entry.revealWhen, state)).map(entry => entry.title);
        expect(told(stateOf())).toEqual([]);
        expect(told(stateOf({ bag: ['Cigarettes', 'Bandana'] }))).toEqual(['Cigarettes', 'Bandana']);
        expect(told(stateOf({ story: 9, at: 'heliport' }))).toEqual(['SOCOM']);
        const last = told(stateOf({ story: 283, at: 'escape_route' }));
        for (const secret of ['Bandana', 'Stealth', 'Handkerchief', 'MO disc']) expect(last).not.toContain(secret);
        expect(last).toContain('PAL key');
    });
});

it('MGS-22: has a number of the story for each step, never under the one before', () => {
    const numbers = MGS_STEPS.map(step => (isStep(step.id) ? MGS_STEP_OVER[step.id].story : -1));
    const isBack = numbers.flatMap((story, i) => (story < Math.max(...numbers.slice(0, i), 0) ? [names[i]] : []));
    /* the pistol and the rope are taken before these, and the number they can't be had after comes later */
    expect(isBack).toEqual(['step_inside', 'step_chief', 'step_stairs', 'step_dish']);
    expect(stateOf({ story: 100 }).counters?.[MGS_STORY]).toBe(100);
});

describe('Metal Gear Solid: the chat’s questions', () => {
    const asked = (state: GameState): string[] => catalogue.chips.filter(({ when }) => when === undefined || evaluate(when, state) === 'met').map(({ id }) => id);
    const sent = (state: GameState): string => mgsPack.describeState?.(state).join('\n') ?? '';
    const alertIs = (state: GameState, alert: number): GameState => ({ ...state, counters: { ...state.counters, alert } });

    it('MGS-37: has one for a fight, only while it is on, and one for when he is seen, each with its answer', () => {
        const fights = MGS_STEPS.flatMap(({ id, at, fight }) => (fight && at !== undefined && isStep(id) ? [{ id, at, fight, over: MGS_STEP_OVER[id].story }] : []));
        expect(fights).toHaveLength(10);
        for (const { at, fight, over } of fights) {
            const state = alertIs(stateOf({ story: over - 1, at, bag: ['PSG1'] }), 0);
            expect([at, asked(state)]).toEqual([at, ['where_next', 'win_fight']]);
            expect(sent(state)).toContain(`how the fight here is won: ${fight.tip}`);
            expect(sent(state)).not.toContain(fight.name);
            /* won, or long before it: neither asked nor told. The way out to the snow ends as he stands in it, so he is never there before its fight */
            for (const other of [stateOf({ story: over, at }), ...(at === 'snowfield' ? [] : [stateOf({ at })])]) {
                expect([at, asked(alertIs(other, 0))]).toEqual([at, ['where_next']]);
                expect(sent(other)).not.toContain('fight here');
            }
        }
        const quiet = stateOf();
        expect([0, 1, 2, 3, 4].map(n => asked(alertIs(quiet, n)).includes('shake_off'))).toEqual([false, false, true, true, false]);
        expect(sent(alertIs(quiet, 3))).toContain('the guards have seen him. More guards come and the radar goes blank. Get out of sight');
        expect(sent(alertIs(quiet, 2))).toContain('the guards search for him.');
        expect(sent(alertIs(quiet, 1))).not.toContain('guards');
        expect(asked({ ...alertIs(quiet, 3), locationId: 'menus' })).toEqual([]);
        expect(catalogue.chips.filter(({ prompt }) => prompt.includes('{location}'))).toEqual([]);
    });
});
