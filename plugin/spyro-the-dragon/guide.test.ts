import { createEvaluationContext, evaluate, findNextStep, walkthroughNow, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { withNamedConditions } from '../named-conditions.js';
import { asRead } from '../packs-as-read.fixtures.js';
import { SPYRO_FIRST } from '../spyro/formats.js';
import { madeThings } from '../spyro/level.fixtures.js';
import { spyroThings } from '../spyro/things.js';
import { SPYRO1_DOING, SPYRO1_EGG_LEVELS, SPYRO1_RAM } from './addresses.js';
import { seedSpyro1Console } from './console.fixtures.js';
import { SPYRO1_FIGHTS } from './notes/fights.js';
import { SPYRO1_LEVEL_NOTES } from './notes/levels.js';
import { SPYRO1_SCREEN } from './notes/story.js';
import { spyro1Pack } from './pack.js';
import { spyro1Pins } from './pins.js';
import { SPYRO1_HOLDS, SPYRO1_PLACES, SPYRO1_WORLDS, spyro1WorldAsks } from './places.js';
import { readSpyro1Raw } from './raw.js';
import { spyro1State } from './source.js';

const { catalogue, ui } = asRead(withNamedConditions(spyro1Pack));
const chapters = catalogue.walkthrough?.chapters ?? [];
const steps = chapters.flatMap(c => c.steps);

/** The steps that lead back to what he left. */
const isLeft = (id: string): boolean => id.startsWith('more_');

type Write = ReturnType<typeof seedSpyro1Console>['write'];
/** A game that has been to the first so many of the game's places, with nothing taken unless it is written. */
function gameAt(places: number, change: (write: Write) => void = () => undefined): GameState {
    const psx = seedSpyro1Console();
    for (const { at, id } of SPYRO1_PLACES) {
        if (at < SPYRO1_EGG_LEVELS) psx.write(SPYRO1_RAM.eggsMost + at, 1, SPYRO1_HOLDS[id]?.[2] ?? 0);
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
    const quests = catalogue.missions.filter(m => isTold(state, m.revealWhen)).map(m => [m.title, m.where, m.detail, m.steps]);
    const chips = catalogue.reference.flatMap(r => (r.filters ?? []).flatMap(f => f.choices.filter(c => isTold(state, c.revealWhen)).map(c => c.label)));
    return JSON.stringify([open, refs, quests, chips, ui?.timelines?.(state, NONE) ?? [], ui?.statusStrip?.(state, NONE) ?? '']);
}
const NONE = {} as Parameters<NonNullable<NonNullable<typeof ui>['timelines']>>[1];

describe('Spyro the Dragon’s guide', () => {
    it('SPYRO1-21: goes through every level of every world once, the balloonist last, and a flight before the boss only where it pays what he wants', () => {
        expect(steps.map(s => s.id).filter(id => id.startsWith('through_')).sort()).toEqual(SPYRO1_PLACES.filter(p => p.kind !== 'home').map(p => `through_${p.id}`).sort());
        expect(chapters[0]?.steps.map(s => s.id).filter(id => !isLeft(id))).toEqual(['first_dragon', 'through_stone_hill', 'through_dark_hollow', 'through_town_square', 'through_toasty', 'through_sunny_flight', 'leave_artisans']);
        for (const [world, [home]] of SPYRO1_WORLDS.entries()) {
            const last = chapters[world]?.steps.at(-1);
            expect(last?.id).toBe(world === 5 ? 'through_gnasty_gnorc' : `leave_${home?.id}`);
            expect(last?.text).toContain(spyro1WorldAsks(world)?.words ?? 'Gnasty');
            for (const step of (chapters[world]?.steps ?? []).filter(s => !isLeft(s.id))) expect([step.id, step.locationId, step.text.startsWith(`${home?.name},`)]).toEqual([step.id, home?.id, true]);
        }
        const flightsFirst = SPYRO1_WORLDS.map((levels, world) => {
            const at = (kind: string): number => chapters[world]?.steps.findIndex(s => s.id === `through_${levels.find(l => l.kind === kind)?.id}`) ?? -1;
            return at('flight') >= 0 && at('flight') < at('boss');
        });
        expect(flightsFirst).toEqual(SPYRO1_WORLDS.map((_, world) => spyro1WorldAsks(world)?.counter === 'treasure'));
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
        expect(nextIn(gameAt(1, write => write(SPYRO1_RAM.dragons, 4, 0)))).toBe('first_dragon');
        expect(nextIn(gameAt(1))).toBe('through_stone_hill');
        expect(nextIn(gameAt(2, write => write(SPYRO1_RAM.exited + 1, 1, 1)))).toBe('through_dark_hollow');
        expect(nextIn(gameAt(7))).toBe('through_dry_canyon');
        expect(nextIn(gameAt(31))).toBe('through_gnorc_cove');
    });

    /** The steps Missions lists now. */
    const there = (state: GameState): string[] => walkthroughNow({ chapters }, state, createEvaluationContext(catalogue, state)).chapters.flatMap(c => c.steps.map(s => s.id));
    /** What the game counts, in the order the side quests' numbers have it. */
    const KINDS = ['treasure', 'dragons', 'eggs'] as const;
    interface Way { readonly step: string; readonly counts: Readonly<Record<string, number>> }
    /**
     * A whole game, one step done after the other as Next names them. What a step gives is what its place holds by the side quests' own numbers, all of it or
     * a tenth, and every count carries over: none is written here.
     */
    function walkAll(isAll: boolean): Way[] {
        const begun = gameAt(1);
        const counters: Record<string, number> = { ...begun.counters, treasure: 0, dragons: 0, eggs: 0, dragons_gnorc_gnexus: 0 };
        const flags: Record<string, boolean> = Object.fromEntries(Object.entries(begun.flags).map(([id, isSet]) => [id, isSet && id.startsWith('visited_')]));
        const state = { ...begun, flags, counters };
        const has = new Map<string, number>();
        const take = (id: string, much: number): void => {
            for (const [i, what] of KINDS.entries()) {
                const all = SPYRO1_HOLDS[id]?.[i] ?? 0;
                const [before, now] = [has.get(`${what}_${id}`) ?? 0, Math.ceil(all * much)];
                if (all === 0 || now <= before) continue;
                has.set(`${what}_${id}`, now);
                counters[what] = (counters[what] ?? 0) + now - before;
                counters[`${what}_${id}`] = now;
                flags[`all_${what}_${id}`] = now === all;
            }
        };
        const walked: Way[] = [];
        for (let next = nextIn(state); next !== undefined && walked.length < 200; next = nextIn(state)) {
            if (walked.at(-1)?.step === next) throw new Error(`${next} is done and still Next`);
            walked.push({ step: next, counts: { ...counters } });
            const step = steps.find(s => s.id === next);
            const id = step?.id.replace('through_', '') ?? '';
            if (next.startsWith('through_')) {
                take(id, isAll ? 1 : 0.1);
                flags[`over_${id}`] = true;
                flags[`visited_${id}`] = true;
            } else if (isLeft(next)) take(leftPlace(next)?.id ?? '', 1);
            else if (step?.done && 'flag' in step.done) flags[step.done.flag] = true;
            else {
                /* the one dragon of a home that a step names */
                const home = `dragons_${step?.locationId}`;
                has.set(home, 1);
                counters[home] = 1;
                counters.dragons = (counters.dragons ?? 0) + 1;
            }
        }
        return walked;
    }
    const leftPlace = (step: string) => SPYRO1_PLACES.find(({ id }) => SPYRO1_WORLDS.some(([home]) => step === `more_${home?.id}_${id}`));

    it.each([['all', true], ['a tenth', false]] as const)('SPYRO1-25: a whole game step by step, finding %s of each level: Next never sends him to a balloonist whose price he hasn’t', (_, isAll) => {
        const walked = walkAll(isAll);
        for (const [world, [home]] of SPYRO1_WORLDS.entries()) {
            const [asks, at] = [spyro1WorldAsks(world), walked.findIndex(({ step }) => step === `leave_${home?.id}`)];
            if (!asks) continue;
            expect([home?.id, at >= 0, (walked[at]?.counts[asks.counter] ?? 0) >= asks.gte]).toEqual([home?.id, true, true]);
            /* he is led back only while it isn't met */
            expect(walked.filter(({ step, counts }) => step.startsWith(`more_${home?.id}_`) && (counts[asks.counter] ?? 0) >= asks.gte)).toEqual([]);
        }
        expect(walked.slice(-3).map(({ step }) => step)).toEqual(['through_gnasty_gnorc', 'open_last_gate', 'through_gnastys_loot']);
        expect(walked.some(({ step }) => isLeft(step))).toBe(true);
    });

    it('SPYRO1-25: short of the price with a world’s levels done, Next leads to what holds what is asked, here first and then from the first world on, each with its portal', () => {
        for (const [world, levels] of SPYRO1_WORLDS.entries()) {
            const [asks, [home, ...others]] = [spyro1WorldAsks(world), levels];
            if (!asks || !home) continue;
            const short = inHome(world, asks.gte - 1);
            /* a flight he can't get through holds him up only where it pays what is asked */
            const waited = others.filter(({ kind }) => kind !== 'flight' || asks.counter === 'treasure');
            const through = { ...Object.fromEntries(Object.entries(short.flags).map(([id, isSet]) => [id, isSet && !id.startsWith('all_')])), ...Object.fromEntries(waited.map(({ id }) => [`over_${id}`, true])) };
            const flags: Record<string, boolean> = { ...through };
            const led: string[] = [];
            for (let next = nextIn({ ...short, flags }); next !== undefined && isLeft(next) && led.length < 40; next = nextIn({ ...short, flags })) {
                const [step, place] = [steps.find(s => s.id === next), leftPlace(next)];
                const from = SPYRO1_PLACES.find(p => p.kind === 'home' && p.world === place?.world);
                led.push(place?.id ?? next);
                expect([next, step?.locationId, step?.pinId]).toEqual([next, from?.id, place === from ? undefined : `portal_${place?.id}`]);
                expect(step?.text).toContain(asks.words);
                flags[`all_${asks.counter}_${place?.id}`] = true;
            }
            const which = KINDS.indexOf(asks.counter);
            expect(led).toEqual([levels, ...SPYRO1_WORLDS.slice(0, world)].flat().map(({ id }) => id).filter(id => (SPYRO1_HOLDS[id]?.[which] ?? 0) > 0));
            /* with any one of those still to do, no way back is in the list yet */
            for (const { id } of waited) {
                const early = { ...short, flags: { ...through, [`over_${id}`]: false } };
                expect([id, nextIn(early), there(early).filter(isLeft)]).toEqual([id, `through_${id}`, []]);
            }
            /* one more of it opens the way on, whatever is left */
            expect(nextIn({ ...short, flags: through, counters: { ...short.counters, [asks.counter]: asks.gte } })).toBe(`leave_${home.id}`);
        }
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

    /* a world's balloonist and what makes his price: one short of it, and just enough */
    const PRICES = [['dragons', 10], ['treasure', 1200], ['eggs', 5], ['dragons', 50], ['treasure', 6000]] as const;
    const nextIn = (state: GameState): string | undefined => findNextStep({ chapters }, state, createEvaluationContext(catalogue, state))?.step.id;
    /** In a home, with nothing of its world done, and so much of what its balloonist wants. */
    const inHome = (world: number, has: number, places = 6 * world + 1): GameState =>
        gameAt(places, write => {
            write(SPYRO1_RAM.level, 4, 10 * (world + 1));
            for (const [counter] of PRICES) write(SPYRO1_RAM[counter], 4, 0);
            write(SPYRO1_RAM.dragons, 4, 1);
            const asks = PRICES[world];
            if (asks) write(SPYRO1_RAM[asks[0]], 4, has);
        });

    it.each(PRICES.map(([, price], world) => [world, price] as const))('SPYRO1-25: in world %i Next goes on once the balloonist’s price is met, with no boss, flight or level done', (world, price) => {
        const [first, home] = [SPYRO1_WORLDS[world]?.[1], SPYRO1_WORLDS[world]?.[0]];
        expect(nextIn(inHome(world, price - 1))).toBe(`through_${first?.id}`);
        const paid = inHome(world, price);
        expect(nextIn(paid)).toBe(`leave_${home?.id}`);
        /* and what is left is still told of, by name, with the way there */
        for (const level of SPYRO1_WORLDS[world]?.slice(1) ?? []) {
            const quest = catalogue.missions.find(m => m.id === `all_${level.id}`);
            expect([level.id, isTold(paid, quest?.revealWhen), evaluate(quest?.done ?? { flag: '' }, paid), quest?.pins?.[0]?.pinId]).toEqual([level.id, true, 'unmet', `portal_${level.id}`]);
        }
    });

    it('SPYRO1-25: Next doesn’t jump back when he returns to a world he has flown on from', () => {
        for (const [world] of PRICES.entries()) {
            const [onward, home] = [SPYRO1_WORLDS[world + 1], SPYRO1_WORLDS[world]?.[0]];
            if (!onward?.[0] || !onward[1] || !home) throw new Error('no world');
            for (const at of SPYRO1_WORLDS[world] ?? []) {
                const back = { ...inHome(world, 0, onward[0].at + 1), locationId: at.id };
                expect([at.id, nextIn(back)]).toEqual([at.id, `through_${onward[1].id}`]);
                /* nor when that world's levels are all done and the count is short */
                const through = Object.fromEntries((SPYRO1_WORLDS[world] ?? []).map(({ id }) => [`over_${id}`, true]));
                expect([at.id, nextIn({ ...back, flags: { ...back.flags, ...through } })]).toEqual([at.id, `through_${onward[1].id}`]);
            }
        }
    });

    it('SPYRO1-25: a level left behind stays crossed off once it is done, and on the title the list is whole', () => {
        const paid = gameAt(2, write => { write(SPYRO1_RAM.dragons, 4, 10); write(SPYRO1_RAM.exited + 1, 1, 1); });
        expect(there(paid).slice(0, 3)).toEqual(['first_dragon', 'through_stone_hill', 'leave_artisans']);
        const title = readSpyro1Raw(seedSpyro1Console(SPYRO1_DOING.title).memory);
        const onTitle = title && spyro1State(title, 1);
        if (!onTitle) throw new Error('no title');
        expect(there(onTitle)).toEqual(steps.map(s => s.id).filter(id => !isLeft(id)));
    });

    it('SPYRO1-23: has a side quest for every level, ticked by the game’s own counts and nothing less', () => {
        const quests = catalogue.missions;
        expect(quests.map(m => m.id)).toEqual(SPYRO1_PLACES.map(p => `all_${p.id}`));
        expect(quests.every(m => m.group === 'side')).toBe(true);
        const holds = SPYRO1_PLACES.map(p => SPYRO1_HOLDS[p.id] ?? [0]);
        const sum = (of: number): number => holds.reduce((all, held) => all + (held[of] ?? 0), 0);
        expect([sum(0), sum(1), sum(2)]).toEqual([14_000, 80, 12]);
        /* each part alone leaves it open */
        const hill = quests.find(m => m.id === 'all_stone_hill');
        const full = [[SPYRO1_RAM.treasureIn, 210], [SPYRO1_RAM.dragonsIn, 4], [SPYRO1_RAM.eggsIn, 1]] as const;
        const with_ = (missing: number): GameState => gameAt(2, write => full.forEach(([ram, most], i) => write(ram + 4, 4, i === missing ? most - 1 : most)));
        expect(full.map((_, missing) => evaluate(hill?.done ?? { flag: '' }, with_(missing)))).toEqual(['unmet', 'unmet', 'unmet']);
        expect(evaluate(hill?.done ?? { flag: '' }, with_(-1))).toBe('met');
        expect(hill?.steps?.map(s => s.label)).toEqual(['All 200 treasure', 'All 4 dragons', 'The egg']);
        expect(quests.find(m => m.id === 'all_sunny_flight')).toMatchObject({ title: 'Clear all four kinds in Sunny Flight', done: { flag: 'all_treasure_sunny_flight' } });
    });

    it('SPYRO1-23: says what is left in the level he is in, and only there', () => {
        const at = (number: number, left: (write: Write) => void = () => undefined) => ui?.timelines?.(gameAt(3, write => { write(SPYRO1_RAM.level, 4, number); left(write); }), NONE);
        const hill = at(11, write => { write(SPYRO1_RAM.eggsIn + 4, 4, 0); write(SPYRO1_RAM.treasureIn + 4, 4, 98); write(SPYRO1_RAM.dragonsIn + 4, 4, 3); });
        expect(hill).toEqual([{
            id: 'left_here',
            title: 'Where you are',
            entries: [
                { id: 'balloon_artisans', title: 'The balloonist in Artisans', when: 'Wants 10 dragons freed: you have 7', status: 'partial' },
                { id: 'left_stone_hill', title: 'Finish Stone Hill', when: '1 dragon, 1 egg and 112 treasure left', status: 'partial' },
            ],
        }]);
        const done = at(12, write => { write(SPYRO1_RAM.treasureIn + 8, 4, 120); write(SPYRO1_RAM.dragonsIn + 8, 4, 3); });
        expect(done?.[0]?.entries.at(-1)).toEqual({ id: 'left_dark_hollow', title: 'Dark Hollow', when: 'Everything found', status: 'done' });
        expect(ui?.timelines?.({ ...gameAt(1), locationId: 'menus' }, NONE)).toEqual([]);
    });

    it('SPYRO1-23: the balloonist is ready at his count, and gone from the list once he has flown', () => {
        const ten = (write: Write): void => write(SPYRO1_RAM.dragons, 4, 10);
        const first = (state: GameState) => ui?.timelines?.(state, NONE)?.[0]?.entries[0];
        expect(first(gameAt(1, ten))).toMatchObject({ id: 'balloon_artisans', when: 'Ready to fly on', status: 'now' });
        expect(first(gameAt(7, ten))?.id).toBe('left_artisans');
        expect(ui?.timelines?.({ ...gameAt(1), flags: {}, counters: {} }, NONE)).toEqual([]);
    });

    it('SPYRO1-26: tells the story as far as he has come, and a person once met', () => {
        const section = (id: string) => catalogue.reference.find(r => r.id === id)?.entries ?? [];
        const open = (id: string, state: GameState): string[] => section(id).filter(e => isTold(state, e.revealWhen)).map(e => e.id);
        for (const [world] of SPYRO1_WORLDS.entries()) expect(open('story_so_far', gameAt(6 * world + 1))).toEqual(SPYRO1_WORLDS.slice(0, world + 1).map(([home]) => `story_${home?.id}`));
        /* the end only once it is won, not on the way in */
        expect(open('story_so_far', gameAt(35))).not.toContain('story_after');
        expect(section('story_so_far').every(e => e.revealWhen !== undefined)).toBe(true);
        for (const boss of SPYRO1_PLACES.filter(p => p.kind === 'boss' && p.id !== 'gnasty_gnorc')) {
            expect([boss.id, open('people', gameAt(boss.at)).includes(`who_${boss.id}`), open('people', gameAt(boss.at + 1)).includes(`who_${boss.id}`)]).toEqual([boss.id, false, true]);
        }
        expect(open('people', gameAt(35))).not.toContain('who_toasty_after');
        expect(open('backstory', gameAt(1))).toEqual(['before_spell']);
    });

    it('SPYRO1-27: says what the counts on the game’s screen are, and Sparx’s four colours', () => {
        const [counts, sparx] = catalogue.reference.find(r => r.id === 'on_screen')?.entries ?? [];
        expect(counts?.rows).toHaveLength(6);
        /* each row by the number it tells of: whose it is and how far it counts */
        const said = { treasureIn: ['Treasure', 'this level'], dragons: ['Dragons', 'the whole game'], eggs: ['Eggs', 'the whole game'], lives: ['Lives'], lights: ['20 make a life'], key: ['key', 'this level'] } as const;
        const rows = SPYRO1_SCREEN.find(({ id }) => id === 'counts')?.rows ?? [];
        expect(rows.map(({ of }) => of)).toEqual(Object.keys(said));
        for (const [i, [of, words]] of Object.entries(said).entries()) {
            const detail = counts?.rows?.[i]?.detail ?? '';
            expect([of, words.filter(word => !detail.includes(word))]).toEqual([of, []]);
            expect([of, ['this level', 'this world', 'the whole game'].filter(scope => detail.includes(scope))]).toEqual([of, words.slice(1)]);
        }
        /* and his colours by what is read of him: so many hits more */
        const colours = catalogue.counters.find(({ id }) => id === 'sparx')?.display;
        expect(sparx?.rows?.map(r => r.label)).toEqual([colours?.[3], colours?.[2], colours?.[1], 'Not there']);
        expect(sparx?.rows?.map(r => r.detail.split(' ')[0])).toEqual(['Three', 'Two', 'One', 'The']);
    });

    it('SPYRO1-28: the enemies can be picked by world and by what beats them', () => {
        const enemies = catalogue.reference.find(r => r.id === 'enemies');
        const [world, hit] = enemies?.filters ?? [];
        expect([world?.startsOnHere, world?.choices.map(c => c.id)]).toEqual([true, SPYRO1_WORLDS.map(([home]) => home?.id)]);
        expect(hit?.choices.map(c => c.id)).toEqual(['flame', 'charge', 'either', 'other']);
        for (const entry of enemies?.entries ?? []) {
            const home = SPYRO1_WORLDS.find(levels => levels.some(l => `enemies_${l.id}` === entry.id))?.[0]?.id;
            expect([entry.id, entry.filters?.world, entry.filters?.hit?.length]).toEqual([entry.id, [home], entry.rows?.length]);
        }
        /* a world he hasn't been to isn't offered */
        expect(world?.choices.filter(c => isTold(gameAt(7), c.revealWhen)).map(c => c.id)).toEqual(['artisans', 'peace_keepers']);
    });

    it('SPYRO1-24: has the hits that work in a level once he has been in it, and its boss behind a nudge', () => {
        const [howTo, enemies, bosses] = ['how_to_play', 'enemies', 'bosses'].map(id => catalogue.reference.find(r => r.id === id));
        expect(howTo?.entries.every(e => e.revealWhen === undefined)).toBe(true);
        expect(enemies?.entries).toHaveLength(Object.values(SPYRO1_LEVEL_NOTES).filter(n => n.flame ?? n.charge ?? n.either ?? n.other).length);
        const inHill = enemies?.entries.find(e => e.id === 'enemies_stone_hill');
        expect([isTold(gameAt(1), inHill?.revealWhen), isTold(gameAt(2), inHill?.revealWhen)]).toEqual([false, true]);
        expect(Object.keys(SPYRO1_FIGHTS)).toEqual(SPYRO1_PLACES.filter(p => p.kind === 'boss').map(p => p.id));
        for (const boss of bosses?.entries ?? []) expect([boss.id, boss.summary !== undefined, (boss.notes ?? []).length > 1]).toEqual([boss.id, true, true]);
        expect(Object.keys(SPYRO1_LEVEL_NOTES).filter(id => !SPYRO1_PLACES.some(p => p.id === id))).toEqual([]);
    });
});
