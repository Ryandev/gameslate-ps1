import { createEvaluationContext, evaluate, findNextStep, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { withNamedConditions } from '../named-conditions.js';
import { asRead } from '../packs-as-read.fixtures.js';
import { SPYRO2_RAM } from './addresses.js';
import { seedSpyro2Console } from './console.fixtures.js';
import { SPYRO2_FIGHTS } from './notes/fights.js';
import { SPYRO2_LEVEL_NOTES } from './notes/levels.js';
import { spyro2Pack } from './pack.js';
import { SPYRO2_PLACES, SPYRO2_TOLL_LIST } from './places.js';
import { readSpyro2Raw } from './raw.js';
import { spyro2State } from './source.js';

const { catalogue, ui } = asRead(withNamedConditions(spyro2Pack));
const chapters = catalogue.walkthrough?.chapters ?? [];
const steps = chapters.flatMap(c => c.steps);
const NONE = {} as Parameters<NonNullable<NonNullable<typeof ui>['timelines']>>[1];
const [GLIMMER, FOREST, AUTUMN, WINTER] = [1, 0, 9, 21];

type Write = ReturnType<typeof seedSpyro2Console>['write'];
/** A game that has been to these places of the game's lists, in the first of them, with nothing found or paid unless it is written. */
function gameAt(places: readonly number[], change: (write: Write) => void = () => undefined): GameState {
    const psx = seedSpyro2Console();
    for (const { at } of SPYRO2_PLACES) {
        psx.write(SPYRO2_RAM.visited + at, 1, places.includes(at) ? 1 : 0);
        psx.write(SPYRO2_RAM.gemsIn + 4 * at, 4, 0);
        psx.write(SPYRO2_RAM.orbsIn + at, 1, 0);
        psx.write(SPYRO2_RAM.talismansIn + at, 1, 0);
    }
    for (let toll = 0; toll < 19; toll++) psx.write(SPYRO2_RAM.tolls + 4 * toll + 2, 2, 0);
    for (const ram of [SPYRO2_RAM.orbs, SPYRO2_RAM.talismans, SPYRO2_RAM.gemsHeld]) psx.write(ram, 4, 0);
    psx.write(SPYRO2_RAM.level, 4, SPYRO2_PLACES[places[0] ?? 0]?.number ?? 0);
    change(psx.write);
    const raw = readSpyro2Raw(psx.memory);
    const state = raw && spyro2State(raw, 1);
    if (!state) throw new Error('no state');
    return state;
}
const isTold = (state: GameState, revealWhen: Condition | undefined): boolean => revealWhen === undefined || evaluate(revealWhen, state) === 'met';
const nextIn = (state: GameState): string | undefined => findNextStep({ chapters }, state, createEvaluationContext(catalogue, state))?.step.id;
const textOf = (id: string): string => steps.find(s => s.id === id)?.text ?? '';

/** Every word a player at the strictest level is shown. */
function shown(state: GameState): string {
    const open = chapters.filter(c => isTold(state, c.revealWhen)).flatMap(c => [c.title, ...c.steps.filter(s => isTold(state, s.revealWhen)).flatMap(s => [s.title, s.text])]);
    const refs = catalogue.reference.flatMap(({ title, intro = '', entries }) => [title, intro, ...entries.filter(e => isTold(state, e.revealWhen)).map(e => JSON.stringify(e))]);
    return JSON.stringify([open, refs, ui?.timelines?.(state, NONE) ?? []]);
}

describe('Spyro 2’s guide', () => {
    it('SPYRO2-26: goes through every level and boss once, world by world, each step in its own home', () => {
        expect(steps.map(s => s.id).filter(id => id.startsWith('through_')).sort()).toEqual(SPYRO2_PLACES.filter(p => p.kind !== 'home' && p.kind !== 'park').map(p => `through_${p.id}`).sort());
        const homes = ['summer_forest', 'autumn_plains', 'winter_tundra', 'winter_tundra'];
        for (const [i, { steps: of }] of chapters.entries()) {
            const home = SPYRO2_PLACES.find(p => p.id === homes[i]);
            for (const step of of.filter(s => s.id !== 'through_glimmer')) expect([step.id, step.locationId, step.text.startsWith(`${home?.name}. `)]).toEqual([step.id, home?.id, true]);
        }
        expect(Object.keys(SPYRO2_LEVEL_NOTES).sort()).toEqual(SPYRO2_PLACES.map(p => p.id).sort());
        expect(textOf('to_dragon_shores')).toContain('once the last boss is beaten');
    });

    /* What each gate asks, as its home's own code compares it, and each price, as the game's list has it. */
    it('SPYRO2-26: a step says what shuts the way to it', () => {
        const said = [
            ['learn_move_swim', '500 gems'], ['through_hurricos', 'Swim under water first'], ['through_aquaria_towers', '400 gems', '100 gems'], ['through_ocean_speedway', '3 orbs'], ['through_crushs_dungeon', 'six talismans'],
            ['through_crystal_glacier', '200 gems'], ['through_zephyr', '400 gems'], ['through_metro_speedway', '6 orbs'], ['learn_move_climb', '500 gems'], ['through_scorch', 'Learn to climb first'], ['find_8_orbs', '8 orbs'],
            ['through_magma_cone', '8 orbs', '200 gems'], ['through_shady_oasis', '8 orbs', '400 gems'], ['through_icy_speedway', '8 orbs', '100 gems'], ['through_gulps_overlook', '8 orbs', 'fourteen talismans'],
            ['through_cloud_temples', '15 orbs'], ['through_canyon_speedway', '200 gems'], ['learn_move_headbash', '1,000 gems'], ['through_robotica_farms', 'headbash first'], ['through_metropolis', '25 orbs'], ['through_riptos_arena', '40 orbs'],
        ] as const;
        for (const [id, ...words] of said) expect([id, words.filter(w => !textOf(id).includes(w))]).toEqual([id, []]);
    });

    it('SPYRO2-26: Next goes through all of it in order', () => {
        const begun = gameAt([GLIMMER, FOREST, AUTUMN, WINTER]);
        const flags = { ...begun.flags };
        const counters: Record<string, number> = { ...begun.counters, orbs: 0, talismans: 14 };
        const start = { ...begun, flags, counters };
        const order: string[] = [];
        for (let next = nextIn(start); next !== undefined && order.length < 60; next = nextIn(start)) {
            order.push(next);
            const done = steps.find(s => s.id === next)?.done;
            if (done && 'flag' in done) flags[done.flag] = true;
            if (done && 'counter' in done && 'gte' in done) counters[done.counter] = done.gte ?? 0;
        }
        expect(order).toEqual(steps.map(s => s.id));
    });

    /* What a way asks for that he gets nowhere before (S2AP's Logic.py, `can_enter_…`), and the talismans of the levels before a boss. */
    it('SPYRO2-26: no step comes before the move, the door or the talismans its way asks for', () => {
        const order = steps.map(s => s.id);
        const levelsOf = (...homes: string[]) => SPYRO2_PLACES.filter(p => p.hasTalisman && homes.includes(p.home)).map(p => `through_${p.id}`);
        const asks: Readonly<Record<string, readonly string[]>> = {
            learn_move_swim: ['hurricos', 'aquaria_towers', 'sunny_beach', 'ocean_speedway', 'crushs_dungeon'].map(id => `through_${id}`),
            learn_move_climb: ['find_8_orbs', ...['scorch', 'fracture_hills', 'magma_cone', 'shady_oasis', 'icy_speedway', 'gulps_overlook'].map(id => `through_${id}`)],
            find_8_orbs: ['magma_cone', 'shady_oasis', 'icy_speedway', 'gulps_overlook'].map(id => `through_${id}`),
            learn_move_headbash: ['find_40_orbs', ...['robotica_farms', 'metropolis', 'riptos_arena'].map(id => `through_${id}`)],
            find_40_orbs: ['through_riptos_arena'],
            ...Object.fromEntries(levelsOf('Summer Forest').map(id => [`${id} `, ['through_crushs_dungeon']])),
            ...Object.fromEntries(levelsOf('Autumn Plains').map(id => [`${id} `, ['through_gulps_overlook']])),
        };
        const early = Object.entries(asks).flatMap(([first, later]) => later.filter(id => !order.includes(id) || !order.includes(first.trim()) || order.indexOf(id) < order.indexOf(first.trim())).map(id => `${id} before ${first.trim()}`));
        expect(early).toEqual([]);
        for (const orbs of [8, 40]) expect(steps.find(s => s.id === `find_${orbs}_orbs`)).toMatchObject({ title: `Have ${orbs} orbs`, text: expect.stringContaining(`${orbs} orbs`), done: { counter: 'orbs', gte: orbs } });
    });

    it('SPYRO2-26: a portal that waits for orbs says where to look for more, and a boss is named once his gate is open', () => {
        expect(steps.filter(s => s.text.includes('Short of orbs?')).map(s => s.id)).toEqual(['through_ocean_speedway', 'through_metro_speedway', 'through_cloud_temples', 'through_metropolis']);
        for (const [id, all] of [['crushs_dungeon', 6], ['gulps_overlook', 14]] as const) {
            const gate = steps.find(s => s.id === `through_${id}`)?.revealWhen;
            const told = (talismans: number, ...been: number[]) => isTold(gameAt([FOREST, ...been], write => write(SPYRO2_RAM.talismans, 4, talismans)), gate);
            expect([id, told(all - 1), told(all), told(0, SPYRO2_PLACES.findIndex(p => p.id === id))]).toEqual([id, false, true, true]);
        }
    });

    it('SPYRO2-27: a new game is told no name of a world it hasn’t been to, nor a move of one', () => {
        const [first, second] = [shown(gameAt([GLIMMER, FOREST])), shown(gameAt([AUTUMN, GLIMMER, FOREST]))];
        const names = (home: string) => SPYRO2_PLACES.filter(p => p.home === home).map(p => p.name);
        expect(first).toContain('Idol Springs');
        expect([...names('Autumn Plains'), ...names('Winter Tundra'), 'Crush', 'limb', 'eadbash'].filter(name => first.includes(name))).toEqual([]);
        expect(second).toContain('Skelos Badlands');
        expect([...names('Winter Tundra'), 'Gulp', 'eadbash'].filter(name => second.includes(name))).toEqual([]);
    });

    it('SPYRO2-28: Side Quests says what is left where he has been, what waits for a move, and sends him to its portal', () => {
        const state = gameAt([FOREST, GLIMMER, 3], write => {
            write(SPYRO2_RAM.gemsIn + 4 * GLIMMER, 4, 399);
            write(SPYRO2_RAM.talismansIn + GLIMMER, 1, 1);
            write(SPYRO2_RAM.gemsIn + 4 * 3, 4, 400);
            write(SPYRO2_RAM.orbsIn + 3, 1, 0b111);
            write(SPYRO2_RAM.talismansIn + 3, 1, 1);
            for (const toll of [3, 4]) write(SPYRO2_RAM.tolls + 4 * toll + 2, 2, 1);
            write(SPYRO2_RAM.gemsHeld, 4, 399);
        });
        const [world, ...rest] = ui?.timelines?.(state, NONE) ?? [];
        expect([world?.title, rest]).toEqual(['Left in Summer Forest', []]);
        const orbs = (i: number): string => { const n = SPYRO2_PLACES[i]?.orbs ?? 0; return `${n} orb${n === 1 ? '' : 's'}`; };
        const later = 'A move you learn later, for some of it';
        const swimToo = 'Swim under water and a move you learn later, for some of it';
        expect(ui?.timelines?.(gameAt([FOREST]), NONE)[0]?.entries.find(e => e.id === 'left_summer_forest')?.needsText).toBe(swimToo);
        expect(world?.entries).toEqual([
            { id: 'toll_7', title: 'Moneybags in Summer Forest', when: 'Wants 400 gems for opening the wall: you have 399', status: 'partial', pins: [{ pinId: 'thing_163', locationId: 'summer_forest' }] },
            { id: 'left_summer_forest', title: 'Finish Summer Forest', when: `${orbs(FOREST)} and 400 gems left`, status: 'partial', needsText: later },
            { id: 'left_glimmer', title: 'Go back to Glimmer', when: `${orbs(GLIMMER)} and 1 gem left`, status: 'partial', needsText: later, pins: [{ pinId: 'portal_glimmer', locationId: 'summer_forest' }] },
            { id: 'left_colossus', title: 'Colossus', when: 'Everything found', status: 'done' },
        ]);
    });

    it('SPYRO2-28: names the move once its home is seen and drops it once it is learned; a price he can pay is ready, a paid one gone', () => {
        const entries = (change: (write: Write) => void) => ui?.timelines?.(gameAt([AUTUMN, FOREST, GLIMMER], change), NONE).flatMap(t => t.entries) ?? [];
        const seen = entries(write => write(SPYRO2_RAM.gemsHeld, 4, 500));
        expect(seen.find(e => e.id === 'left_glimmer')?.needsText).toBe('Climb, for some of it');
        expect(seen.find(e => e.id === 'toll_5')).toMatchObject({ when: 'Wants 500 gems for a lesson in climbing', status: 'now' });
        const learned = entries(write => write(SPYRO2_RAM.tolls + 4 * 5 + 2, 2, 1));
        expect(learned.find(e => e.id === 'left_glimmer')).not.toHaveProperty('needsText');
        expect(learned.map(e => e.id)).not.toContain('toll_5');
        /* each price is asked where he has been, and nowhere else */
        const everywhere = ui?.timelines?.(gameAt(SPYRO2_PLACES.map(p => p.at)), NONE).flatMap(t => t.entries.map(e => e.id)).filter(id => id.startsWith('toll_')) ?? [];
        expect(everywhere.sort()).toEqual([...SPYRO2_TOLL_LIST.keys()].map(toll => `toll_${toll}`).sort());
    });

    /* What lies behind each move or door, level by level, in S2AP's Rules.py (its gem and orb rules). What he can't be in the level without isn't there. */
    it('SPYRO2-28: every level says what some of it waits for, and no other says so', () => {
        const waits: Readonly<Record<string, string>> = {
            summer_forest: 'Swim under water and Climb', glimmer: 'Climb', idol_springs: 'Swim under water', sunny_beach: 'Climb', autumn_plains: 'Climb and 8 orbs', zephyr: 'Climb',
            fracture_hills: 'Headbash', shady_oasis: 'Headbash', winter_tundra: 'Headbash and 40 orbs', cloud_temples: 'Headbash',
        };
        const all = SPYRO2_PLACES.map(p => p.at);
        const told = (change?: (write: Write) => void) => Object.fromEntries((ui?.timelines?.(gameAt(all, change), NONE) ?? []).flatMap(t => t.entries).flatMap(e => (e.needsText ? [[e.id.replace('left_', ''), e.needsText.replace(', for some of it', '')]] : [])));
        expect(told()).toEqual(waits);
        const learn = (write: Write) => [4, 5, 6].forEach(toll => write(SPYRO2_RAM.tolls + 4 * toll + 2, 2, 1));
        const withOrbs = (orbs: number) => told(write => (learn(write), write(SPYRO2_RAM.orbs, 4, orbs)));
        expect([withOrbs(7), withOrbs(8), withOrbs(39), withOrbs(40)]).toEqual([{ autumn_plains: '8 orbs', winter_tundra: '40 orbs' }, { winter_tundra: '40 orbs' }, { winter_tundra: '40 orbs' }, {}]);
    });

    it('SPYRO2-28: puts the world he is in first, and says nothing where nothing is read', () => {
        const titles = (here: number) => ui?.timelines?.(gameAt([here, FOREST, AUTUMN]), NONE).map(t => t.title);
        expect([titles(FOREST)?.[0], titles(AUTUMN)?.[0]]).toEqual(['Left in Summer Forest', 'Left in Autumn Plains']);
        expect(ui?.timelines?.({ ...gameAt([FOREST]), flags: {}, counters: {} }, NONE)).toEqual([]);
    });

    it('SPYRO2-25: a skill point is told once he has been in its level, and done by its own mark', () => {
        const entries = catalogue.reference.find(s => s.id === 'skill_points')?.entries ?? [];
        const told = (state: GameState) => entries.filter(e => isTold(state, e.revealWhen)).map(e => e.title);
        expect(told(gameAt([FOREST, GLIMMER, 3]))).toEqual(['Perfect in Hockey (Colossus)']);
        const state = gameAt([10], write => write(SPYRO2_RAM.skills + 16, 1, 1));
        expect(told(state)).toEqual(['All Cacti (Skelos Badlands)', 'Catbat Quartet (Skelos Badlands)']);
        expect(entries.filter(e => e.done && evaluate(e.done, state) === 'met').map(e => e.id)).toEqual(['skill_16']);
    });

    it('SPYRO2-29: a learned move’s buttons are told once it is learned, and a boss once he is met, behind a nudge', () => {
        const [howTo, , bosses] = catalogue.reference;
        const told = (state: GameState) => howTo?.entries.filter(e => e.revealWhen && isTold(state, e.revealWhen)).map(e => e.id);
        expect([told(gameAt([AUTUMN])), told(gameAt([AUTUMN], write => write(SPYRO2_RAM.tolls + 4 * 5 + 2, 2, 1)))]).toEqual([[], ['how_climb']]);
        expect(Object.keys(SPYRO2_FIGHTS)).toEqual(SPYRO2_PLACES.filter(p => p.kind === 'boss').map(p => p.id));
        for (const boss of bosses?.entries ?? []) expect([boss.id, boss.summary !== undefined, (boss.notes ?? []).length > 1, isTold(gameAt([FOREST]), boss.revealWhen)]).toEqual([boss.id, true, true, false]);
    });
});
