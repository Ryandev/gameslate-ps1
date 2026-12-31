import { createEvaluationContext, evaluate, findNextStep, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { withNamedConditions } from '../named-conditions.js';
import { asRead } from '../packs-as-read.fixtures.js';
import { SPYRO_FIRST } from '../spyro/formats.js';
import { madeThings } from '../spyro/level.fixtures.js';
import { spyroThings } from '../spyro/things.js';
import { SPYRO1_RAM } from './addresses.js';
import { seedSpyro1Console } from './console.fixtures.js';
import { SPYRO1_FIGHTS } from './notes/fights.js';
import { SPYRO1_LEVEL_NOTES } from './notes/levels.js';
import { spyro1Pack } from './pack.js';
import { spyro1Pins } from './pins.js';
import { SPYRO1_PLACES, SPYRO1_WORLDS, spyro1WorldAsks } from './places.js';
import { readSpyro1Raw } from './raw.js';
import { spyro1State } from './source.js';

const { catalogue, ui } = asRead(withNamedConditions(spyro1Pack));
const chapters = catalogue.walkthrough?.chapters ?? [];
const steps = chapters.flatMap(c => c.steps);

type Write = ReturnType<typeof seedSpyro1Console>['write'];
/** A game that has been to the first so many of the game's places, with nothing taken unless it is written. */
function gameAt(places: number, change: (write: Write) => void = () => undefined): GameState {
    const psx = seedSpyro1Console();
    for (const { at } of SPYRO1_PLACES) {
        psx.write(SPYRO1_RAM.visited + at, 1, at < places ? 1 : 0);
        psx.write(SPYRO1_RAM.treasureIn + 4 * at, 4, 0);
        psx.write(SPYRO1_RAM.dragonsIn + 4 * at, 4, 0);
    }
    psx.write(SPYRO1_RAM.level, 4, 10);
    change(psx.write);
    const raw = readSpyro1Raw(psx.memory);
    const state = raw && spyro1State(raw, 1);
    if (!state) throw new Error('no state');
    return state;
}
const isTold = (state: GameState, revealWhen: Condition | undefined): boolean => revealWhen === undefined || evaluate(revealWhen, state) === 'met';

/** Every word a player at the strictest level is shown. */
function shown(state: GameState): string {
    const open = chapters.filter(c => isTold(state, c.revealWhen)).flatMap(c => [c.title, ...c.steps.filter(s => isTold(state, s.revealWhen)).flatMap(s => [s.title, s.text])]);
    const refs = catalogue.reference.flatMap(({ title, intro = '', entries }) => [title, intro, ...entries.filter(e => isTold(state, e.revealWhen)).map(e => JSON.stringify(e))]);
    return JSON.stringify([open, refs, ui?.timelines?.(state, NONE) ?? [], ui?.statusStrip?.(state, NONE) ?? '']);
}
const NONE = {} as Parameters<NonNullable<NonNullable<typeof ui>['timelines']>>[1];

describe('Spyro the Dragon’s guide', () => {
    it('SPYRO1-21: goes through every level of every world once, boss after flight, balloonist last', () => {
        expect(steps.map(s => s.id).filter(id => id.startsWith('through_')).sort()).toEqual(SPYRO1_PLACES.filter(p => p.kind !== 'home').map(p => `through_${p.id}`).sort());
        expect(chapters[0]?.steps.map(s => s.id)).toEqual(['first_dragon', 'through_stone_hill', 'through_dark_hollow', 'through_town_square', 'through_sunny_flight', 'through_toasty', 'leave_artisans']);
        for (const [world, [home]] of SPYRO1_WORLDS.entries()) {
            const last = chapters[world]?.steps.at(-1);
            expect(last?.id).toBe(world === 5 ? 'through_gnasty_gnorc' : `leave_${home?.id}`);
            expect(last?.text).toContain(spyro1WorldAsks(world)?.words ?? 'Gnasty');
            for (const step of chapters[world]?.steps ?? []) expect([step.id, step.locationId, step.text.startsWith(`${home?.name},`)]).toEqual([step.id, home?.id, true]);
        }
        expect(chapters.at(-1)).toMatchObject({ id: 'everything', optional: true });
    });

    /* What the balloonists ask, as each home's own code compares it (open-spyro, `update_actors.c`). */
    it('SPYRO1-21: each balloonist wants what the game’s code asks for, in the step, in Side Quests’ count and on his pin', () => {
        const asked = [['dragons', 10, '10 dragons'], ['treasure', 1200, '1,200 treasure'], ['eggs', 5, '5 eggs'], ['dragons', 50, '50 dragons'], ['treasure', 6000, '6,000 treasure']] as const;
        for (const [world, [counter, gte, words]] of asked.entries()) {
            expect([world, spyro1WorldAsks(world)]).toMatchObject([world, { counter, gte }]);
            expect(chapters[world]?.steps.at(-1)?.text).toContain(`once you have ${words}`);
        }
        expect(spyro1WorldAsks(asked.length)).toBeUndefined();
    });

    it('SPYRO1-21: every step’s pin is one the Map of its home has', () => {
        const pinned = steps.filter(s => s.pinId !== undefined);
        expect(pinned.length).toBeGreaterThan(29);
        for (const levels of SPYRO1_WORLDS) {
            const [home, ...ways] = levels;
            if (!home) throw new Error('no home');
            const { things } = spyroThings(madeThings([0, 0, 0], [{ type: 250, at: [0, 0, 0] }]), SPYRO_FIRST);
            const pins = spyro1Pins(home, things, ways.map(({ number }) => ({ level: number, x: 0, y: 0, z: 0 }))).map(p => p.id);
            expect(pinned.filter(s => s.locationId === home.id && !pins.includes(s.pinId ?? '')).map(s => s.id)).toEqual([]);
        }
    });

    it('SPYRO1-21: a step says what shuts the way to its portal, and every flight how it is reached', () => {
        const text = (id: string): string => steps.find(s => s.id === `through_${id}`)?.text ?? '';
        expect(SPYRO1_PLACES.filter(p => p.kind === 'flight' && !SPYRO1_LEVEL_NOTES[p.id]?.way).map(p => p.id)).toEqual([]);
        for (const [id, ...said] of [['toasty', 'dragon in front', 'whirlwind'], ['sunny_flight', 'five stones'], ['night_flight', 'cannon', 'beat its soldier first', 'rock'], ['icy_flight', 'cannon', 'two fools']] as const) {
            expect([id, said.filter(words => !text(id).includes(words))]).toEqual([id, []]);
        }
    });

    it('SPYRO1-21: Next goes through all of it in order, and a world is behind him once he has flown on, however much he left', () => {
        const nextIn = (state: GameState): string | undefined => findNextStep({ chapters }, state, createEvaluationContext(catalogue, state))?.step.id;
        expect(nextIn(gameAt(1, write => write(SPYRO1_RAM.dragons, 4, 0)))).toBe('first_dragon');
        expect(nextIn(gameAt(1))).toBe('through_stone_hill');
        expect(nextIn(gameAt(2, write => write(SPYRO1_RAM.exited + 1, 1, 1)))).toBe('through_dark_hollow');
        expect(nextIn(gameAt(7))).toBe('through_dry_canyon');
        expect(nextIn(gameAt(31))).toBe('through_gnorc_cove');
        /* one step done after the other, each flight on to the next world in its turn */
        const begun = gameAt(1);
        const flags = { ...begun.flags };
        const counters: Record<string, number> = { ...begun.counters, dragons_gnorc_gnexus: 0 };
        const start = { ...begun, flags, counters };
        const order: string[] = [];
        for (let next = nextIn(start); next !== undefined && order.length < 60; next = nextIn(start)) {
            order.push(next);
            const done = steps.find(s => s.id === next)?.done;
            if (done && 'flag' in done) flags[done.flag] = true;
            if (done && 'counter' in done) counters[done.counter] = 1;
        }
        expect(order).toEqual(steps.map(s => s.id).filter(id => id !== 'first_dragon'));
    });

    it('SPYRO1-21: the first gate of the last world waits for its home’s dragon as well as the whirlwind', () => {
        const gate = steps.find(s => s.id === 'through_twilight_harbor')?.revealWhen;
        const [cove, dragon] = [(write: Write) => write(SPYRO1_RAM.exited + 31, 1, 1), (write: Write) => write(SPYRO1_RAM.dragonsIn + 4 * 30, 4, 1)];
        expect(isTold(gameAt(32, cove), gate)).toBe(false);
        expect(isTold(gameAt(32, dragon), gate)).toBe(false);
        expect(isTold(gameAt(32, write => { cove(write); dragon(write); }), gate)).toBe(true);
    });

    it('SPYRO1-22: a new game is told no name of a world it hasn’t been to, and each world only its own', () => {
        for (const [world, levels] of SPYRO1_WORLDS.entries()) {
            const [home] = levels;
            const text = shown(gameAt((home?.at ?? 0) + 1));
            expect(text).toContain(home?.name);
            const later = SPYRO1_WORLDS.slice(world + 1).flat().map(p => p.name);
            expect([home?.id, later.filter(name => text.includes(name))]).toEqual([home?.id, []]);
        }
        /* the last world's gates are told one by one */
        const last = shown(gameAt(31));
        expect(['Twilight Harbor', 'Gnasty Gnorc', 'Gnasty’s Loot'].filter(name => last.includes(name))).toEqual([]);
    });

    it('SPYRO1-23: says what is left where he has been, and sends him to its portal', () => {
        const state = gameAt(3, write => {
            write(SPYRO1_RAM.treasureIn + 4, 4, 98);
            write(SPYRO1_RAM.dragonsIn + 4, 4, 3);
            for (const [ram, bytes] of [['treasureIn', 120], ['dragonsIn', 3]] as const) write(SPYRO1_RAM[ram] + 8, 4, bytes);
        });
        const [world, ...rest] = ui?.timelines?.(state, NONE) ?? [];
        expect(rest).toEqual([]);
        expect(world?.title).toBe('Left in Artisans');
        expect(world?.entries).toEqual([
            { id: 'balloon_artisans', title: 'The balloonist in Artisans', when: 'Wants 10 dragons freed: you have 7', status: 'partial' },
            { id: 'left_artisans', title: 'Finish Artisans', when: '3 dragons and 100 treasure left', status: 'partial' },
            { id: 'left_stone_hill', title: 'Go back to Stone Hill', when: '1 dragon and 112 treasure left', status: 'partial', pins: [{ pinId: 'portal_stone_hill', locationId: 'artisans' }] },
            { id: 'left_dark_hollow', title: 'Dark Hollow', when: 'Everything found', status: 'done' },
        ]);
    });

    it('SPYRO1-23: counts eggs, three kinds in one line, and the level he is in without a way to it', () => {
        const state = gameAt(2, write => {
            write(SPYRO1_RAM.level, 4, 11);
            write(SPYRO1_RAM.eggsIn + 4, 4, 0);
        });
        expect(ui?.timelines?.(state, NONE)?.[0]?.entries.at(-1)).toEqual({ id: 'left_stone_hill', title: 'Finish Stone Hill', when: '4 dragons, 1 egg and 210 treasure left', status: 'partial' });
    });

    it('SPYRO1-23: puts the world he is in first', () => {
        const inWorld = (number: number) => ui?.timelines?.(gameAt(13, write => write(SPYRO1_RAM.level, 4, number)), NONE).map(t => t.title);
        expect(inWorld(20)).toEqual(['Left in Peace Keepers', 'Left in Artisans', 'Left in Magic Crafters']);
        expect(inWorld(11)).toEqual(['Left in Artisans', 'Left in Peace Keepers', 'Left in Magic Crafters']);
    });

    it('SPYRO1-23: the balloonist is ready at his count, and gone from the list once he has flown', () => {
        const ten = (write: Write): void => write(SPYRO1_RAM.dragons, 4, 10);
        const first = (state: GameState) => ui?.timelines?.(state, NONE)?.[0]?.entries[0];
        expect(first(gameAt(1, ten))).toMatchObject({ id: 'balloon_artisans', when: 'Ready to fly on', status: 'now' });
        expect(first(gameAt(7, ten))?.id).toBe('left_artisans');
        expect(ui?.timelines?.({ ...gameAt(1), flags: {}, counters: {} }, NONE)).toEqual([]);
    });

    it('SPYRO1-24: has the hits that work in a level once he has been in it, and its boss behind a nudge', () => {
        const [howTo, enemies, bosses] = catalogue.reference;
        expect(howTo?.entries.every(e => e.revealWhen === undefined)).toBe(true);
        expect(enemies?.entries).toHaveLength(Object.values(SPYRO1_LEVEL_NOTES).filter(n => n.flame ?? n.charge ?? n.either ?? n.other).length);
        const inHill = enemies?.entries.find(e => e.id === 'enemies_stone_hill');
        expect([isTold(gameAt(1), inHill?.revealWhen), isTold(gameAt(2), inHill?.revealWhen)]).toEqual([false, true]);
        expect(Object.keys(SPYRO1_FIGHTS)).toEqual(SPYRO1_PLACES.filter(p => p.kind === 'boss').map(p => p.id));
        for (const boss of bosses?.entries ?? []) expect([boss.id, boss.summary !== undefined, (boss.notes ?? []).length > 1]).toEqual([boss.id, true, true]);
        expect(Object.keys(SPYRO1_LEVEL_NOTES).filter(id => !SPYRO1_PLACES.some(p => p.id === id))).toEqual([]);
    });
});
