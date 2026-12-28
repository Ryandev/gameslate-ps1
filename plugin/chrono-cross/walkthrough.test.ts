import {
    createEvaluationContext,
    evaluate,
    findNextStep,
    namesMatcher,
    reachedAreas,
    unseenNames,
    type Condition,
    type GameState,
} from '@gameslate/sdk';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CC_CHESTS_SET, CC_CHEST_FLAGS } from './addresses.js';
import { ccExtractor } from './assets.js';
import { withDisc } from './disc.fixtures.js';
import { CC_ALL_GROUPS } from './evidence.js';
import { seedActiveFieldConsole } from './field.fixtures.js';
import { activeMissionForScenario, CC_MISSIONS, placeReachedWhen } from './missions.js';
import { ccPack } from './pack.js';
import { CC_REGISTRY_LOCATIONS, locationIdForRoom } from './places.js';
import { ccSession } from './source.js';
import { TWISTS, UNTOLD } from './turns.fixtures.js';

const cat = ccPack.catalogue;
const guide = cat.walkthrough;
if (!guide) throw new Error('Chrono Cross has no walkthrough');
const chapters = guide.chapters;
const steps = chapters.flatMap((c, i) => c.steps.map(s => ({ ...s, chapter: i + 1 })));
const stepOf = (id: string) => {
    const s = steps.find(x => x.id === id);
    if (!s) throw new Error(`no step ${id}`);
    return s;
};
/* the story's last count, and a little past it */
const LAST = 209;
const EVERY_COUNT = Array.from({ length: LAST + 12 }, (_, s) => s);

const field = ccSession(seedActiveFieldConsole().memory, CC_ALL_GROUPS).poll();
if (!field) throw new Error('expected a state');

/* a save as the live pack reads it, with the story at `scenario` */
function saveAt(scenario: number, more: { held?: readonly string[]; at?: string; newGamePlus?: boolean; bone?: boolean } = {}): GameState {
    const chests = new Array<number>(CC_CHEST_FLAGS.end - CC_CHEST_FLAGS.start).fill(0);
    if (more.bone) chests[129 - CC_CHEST_FLAGS.start] = 128;
    return {
        ...field!,
        locationId: more.at ?? 'world-map-home',
        inventory: [...(more.held ?? [])],
        flags: { ...field!.flags, newGamePlus: more.newGamePlus ?? false },
        flagSets: { ...field!.flagSets, [CC_CHESTS_SET]: chests },
        counters: { ...field!.counters, scenario },
    };
}
const nextAt = (state: GameState) => findNextStep(guide, state, createEvaluationContext(cat, state));
const nextId = (state: GameState) => nextAt(state)?.step.id;

/* what ends a step before the story's count does, `undefined` where only the count does */
function fineOf(done: Condition | undefined): Condition | undefined {
    const early = done && 'any' in done ? done.any[0] : undefined;
    return early && 'all' in early ? early.all[0] : early;
}
/* a state in which every early way out of `ids` has been taken */
function withFine(scenario: number, ids: readonly string[]): GameState {
    const held: string[] = [];
    const more: { at?: string; bone?: boolean } = {};
    const take = (c: Condition) => {
        if ('has' in c) held.push(c.has);
        else if ('at' in c) more.at = c.at;
        else if ('bit' in c) more.bone = true;
        else if ('all' in c) c.all.forEach(take);
        else throw new Error(`unknown way out ${JSON.stringify(c)}`);
    };
    for (const id of ids) {
        const fine = fineOf(stepOf(id).done);
        if (fine) take(fine);
    }
    return saveAt(scenario, { held, ...more });
}

describe('CC-24: every chapter has its steps', () => {
    it('CC-24: the 27 chapters, in order and by the title Missions gives them', () => {
        expect(chapters.map(c => c.title)).toEqual(CC_MISSIONS.map(m => m.title));
        /* the sail to the ship leaves nothing the pack can tell halfway */
        const counts = chapters.map(c => c.steps.length);
        expect(counts.filter(n => n > 5)).toEqual([]);
        expect(counts.flatMap((n, i) => (n < 2 ? [i + 1] : []))).toEqual([10]);
    });

    it('CC-24: each step says a thing to do in a few words, then one to four short sentences', () => {
        const sentences = (t: string) => t.split(/[.!?](?:\s|$)/).filter(x => x.trim() !== '').length;
        for (const s of steps) {
            expect(s.title.length, s.id).toBeLessThanOrEqual(52);
            expect(s.title, s.id).not.toMatch(/\.$/);
            expect(sentences(s.text), s.id).toBeLessThanOrEqual(4);
            expect(s.text.length, s.id).toBeLessThanOrEqual(340);
            expect(s.text, s.id).not.toMatch(/'/);
        }
        expect(sentences('One. Two. Three. Four. Five.')).toBe(5);
    });

    it('CC-24: each step is at a place the pack knows', () =>
        expect(steps.filter(s => !(s.locationId && s.locationId in CC_REGISTRY_LOCATIONS)).map(s => s.id)).toEqual([]));
});

describe('CC-25: Next is right from a new game to the last fight', () => {
    it.each([false, true])('CC-25: at every value of the story’s count, Next is of the chapter in force (New Game+: %s)', newGamePlus => {
        for (const s of EVERY_COUNT) {
            const next = nextAt(saveAt(s, { newGamePlus }));
            expect(next?.chapter.id, `${s}`).toBe(`guide_${activeMissionForScenario(s)?.id}`);
        }
    });

    it('CC-25: with only the count to go by, each step comes up in turn', () => {
        const seen: string[] = [];
        for (const s of EVERY_COUNT) {
            const c = activeMissionForScenario(s);
            const mine = steps.filter(x => `guide_${c?.id}` === chapters[x.chapter - 1]?.id).map(x => x.id);
            for (let n = 0; n <= mine.length; n += 1) {
                const id = nextId(withFine(s, mine.slice(0, n)));
                if (id && !seen.includes(id)) seen.push(id);
            }
        }
        expect(seen).toEqual(steps.map(s => s.id));
    });

    it('CC-25: each step, as the only one left in its chapter, is Next until it is done', () => {
        for (const c of chapters) {
            const mission = CC_MISSIONS[chapters.indexOf(c)]!;
            for (const step of c.steps) {
                if (!step.done) continue;
                const others = c.steps.filter(s => s !== step && fineOf(s.done)).map(s => s.id);
                const past = 'any' in step.done ? step.done.any[1] : step.done;
                if (!past || !('counter' in past) || past.gte === undefined) throw new Error(`${step.id} has no count`);
                /* the last value of the count at which the step isn't behind the player */
                const state = withFine(past.gte - 1, others);
                if (!evaluateDone(step.done, state)) expect(nextId(state), step.id).toBe(step.id);
                /* and past it, Next has moved on, never back */
                const after = nextId(saveAt(past.gte));
                expect(steps.findIndex(s => s.id === after), step.id).toBeGreaterThan(steps.findIndex(s => s.id === step.id));
                expect(past.gte, step.id).toBeLessThanOrEqual(mission.doneScenario);
            }
            const last = c.steps.filter(s => s.done).at(-1)?.done;
            expect(last, c.id).toEqual({ counter: 'scenario', gte: mission.doneScenario });
        }
    });

    it('CC-25: the last fight stays Next once the tower is climbed, a finished save’s items held or not', () => {
        for (const held of [[], ['key_chrono_cross', 'key_time_egg', 'char_starky']])
            expect(nextId(saveAt(LAST, { held }))).toBe('step_last_gate');
    });

    it('CC-25: a New Game+ save, with the two key items it starts on, begins at the first step', () =>
        expect(nextId(saveAt(0, { newGamePlus: true, held: ['key_relief_charm', 'key_time_shifter'] }))).toBe('step_dream_fort'));

    it('CC-25: key items kept from earlier chapters end no later chapter’s step but their own', () => {
        /* what a finished save holds, at the start of every chapter: a step is only ever ended by
           an item the story gives in that same chapter */
        const early = steps.flatMap(s => {
            const fine = fineOf(s.done);
            return fine && 'has' in fine ? [`${s.chapter} ${fine.has}`] : [];
        });
        expect(early).toEqual([
            '8 key_manor_key', '12 key_ice_breath', '18 key_handle', '20 key_station_pass', '22 key_prison_key',
            '24 key_dragon_emblem', '24 key_tear_of_love', '25 key_card_key', '26 char_starky',
        ]);
    });
});

function evaluateDone(done: Condition, state: GameState): boolean {
    return evaluate(done, state, createEvaluationContext(cat, state)) === 'met';
}

describe('CC-25: whichever way a choice went, Next goes on', () => {
    const BRANCHES: ReadonlyArray<readonly [string, readonly string[]]> = [
        ['Guile into the manor', ['char_kid', 'char_guile']],
        ['Nikki into the manor', ['char_kid', 'char_nikki', 'key_aroma_pouch']],
        ['Pierre into the manor', ['char_kid', 'char_pierre', 'key_heros_medal']],
        ['Kid turned down, Leena along', ['char_leena', 'char_poshul']],
        ['the cure fetched', ['char_korcha', 'char_razzly', 'key_hydra_humour']],
        ['the cure left', ['char_macha', 'char_glenn']],
        ['Karsh for the manor', ['char_karsh']],
        ['Zoah for the manor', ['char_zoah']],
        ['Starky already in', ['char_starky', 'key_star_fragment']],
        ['Starky not met', []],
        ['nobody at all', []],
    ];
    it.each(BRANCHES)('CC-25: %s', (_, held) => {
        const order = steps.map(s => s.id);
        let before = -1;
        for (const s of EVERY_COUNT) {
            const now = order.indexOf(nextId(saveAt(s, { held })) ?? '');
            expect(now, `${s}`).toBeGreaterThanOrEqual(before);
            before = now;
        }
        expect(order[before]).toBe('step_last_gate');
    });

    it('CC-25: the way in skips a count for two of the three, and Starky’s step goes once Starky is in', () => {
        /* the bluffs set 40 and then 44, the front gate 44 alone */
        expect(nextId(saveAt(36))).toBe('step_manor_grounds');
        expect(nextId(saveAt(40))).toBe('step_manor_grounds');
        expect(nextId(saveAt(44))).toBe('step_manor_key');
        expect(nextId(saveAt(44, { held: ['key_manor_key'] }))).toBe('step_manor_library');
        expect(nextId(saveAt(195))).toBe('step_starky');
        expect(nextId(saveAt(195, { held: ['char_starky'] }))).toBe('step_triangle_dive');
    });

    it('CC-25: the relics can be won in either order', () => {
        const home = ['key_blue_relic', 'key_yellow_relic', 'key_green_relic'];
        const another = ['key_red_relic', 'key_black_relic', 'key_white_relic'];
        const held = ['key_dragon_emblem'];
        expect(nextId(saveAt(176, { held }))).toBe('step_relics_home');
        expect(nextId(saveAt(176, { held: [...held, ...another] }))).toBe('step_relics_home');
        expect(nextId(saveAt(176, { held: [...held, ...home] }))).toBe('step_relics_another');
        expect(nextId(saveAt(176, { held: [...held, ...home, ...another] }))).toBe('step_dragon_tear');
        expect(nextId(saveAt(176, { held: [...held, ...home, ...another, 'key_tear_of_love'] }))).toBe('step_enter_eden');
    });
});

describe('CC-26: a step tells nothing before the player is there', () => {
    /* the chapter (from 1) from which the words may name each person: those with a Ref entry as
       CC-03 has them, the rest where the story puts them in front of the player */
    const NAMED_FROM: Readonly<Record<string, number>> = {
        Leena: 3, Poshul: 3, Karsh: 6, Kid: 6, Glenn: 8, Guile: 8, Nikki: 8, Pierre: 8, Riddel: 8, Marcy: 9, Harle: 9,
        Korcha: 10, Macha: 10, Fargo: 12, Zoah: 13, Lynx: 13, Sprigg: 14, Radius: 17, Norris: 18, Toma: 18, Garai: 19,
        Grobyc: 22, Orlha: 24, Steena: 24, Starky: 26, Viper: 7,
    };
    const lines = steps.flatMap(s => [s.title, s.text, chapters[s.chapter - 1]?.title ?? ''].map(t => ({ ...s, t })));

    it('CC-26: no step names a person before the story does', () => {
        const early = lines.flatMap(l =>
            Object.entries(NAMED_FROM).flatMap(([name, from]) => (l.chapter < from && new RegExp(`\\b${name}\\b`).test(l.t) ? [`${l.id}: ${name}`] : [])),
        );
        expect(early).toEqual([]);
        /* and the list knows everyone the steps name who can join */
        const known = new Set([...Object.keys(NAMED_FROM), 'Serge']);
        const people = cat.items.filter(i => i.id.startsWith('char_')).map(i => i.label);
        expect(people.filter(p => !known.has(p) && lines.some(l => new RegExp(`\\b${p}\\b`).test(l.t)))).toEqual([]);
    });

    it('CC-26: no step tells a turn of the story before its chapter, the swap above all', () => {
        const early = lines.flatMap(l => TWISTS.flatMap(([from, re]) => (l.chapter < from && re.test(l.t) ? [`${l.id}: ${re.exec(l.t)?.[0]}`] : [])));
        expect(early).toEqual([]);
        expect(lines.filter(l => UNTOLD.test(l.t)).map(l => l.id)).toEqual([]);
    });

    /* the steps that come before the turn say nothing that hints at it, in words the list above
       would take for ordinary ones */
    it('CC-26: until chapter 15 no step names Lynx, a mirror, a stranger or somebody else’s face', () => {
        const before = lines.filter(l => l.chapter < 15);
        expect(before.length).toBeGreaterThan(60);
        expect(before.filter(l => /Lynx|mirror|stranger|\bface\b|disguise|trade places|not yourself|turned into/i.test(l.t)).map(l => l.id)).toEqual([]);
    });

    it('CC-26: no step of a chapter ahead is ticked, wherever the player is and whatever they hold', () => {
        /* Missions draws a chapter ahead, title and all, once one of its steps is done */
        const held = cat.items.map(i => i.id);
        for (const s of EVERY_COUNT) {
            const now = CC_MISSIONS.filter(m => m.startScenario <= s).length;
            for (const at of new Set(steps.map(x => x.locationId))) {
                const state = saveAt(s, { held, bone: true, ...(at ? { at } : {}) });
                expect(steps.filter(x => x.chapter > now && x.done && evaluateDone(x.done, state)).map(x => x.id), `${s} at ${at}`).toEqual([]);
            }
        }
    });

    it('CC-26: a chapter ahead is held back with its steps, and the one in force is not', () => {
        for (const s of EVERY_COUNT) {
            const state = saveAt(s);
            const open = chapters.filter(c => c.revealWhen && evaluateDone(c.revealWhen, state));
            expect(open.at(-1)?.id, `${s}`).toBe(`guide_${activeMissionForScenario(s)?.id}`);
            expect(open).toHaveLength(CC_MISSIONS.filter(m => m.startScenario <= s).length);
        }
    });
});

const discs = [[1, process.env['CC_CD1_ROM'] ?? ''], [2, process.env['CC_CD2_ROM'] ?? '']] as const;
const haveDiscs = discs.every(([, file]) => file !== '');

describe('CC-27: the place Next names is where the disc has the player', () => {
    /*
     * Where a script moves the count on in another place than the step's, by the count it sets.
     * Each is a scene that carries the player there from the step's own place.
     */
    const CARRIED: Readonly<Record<number, string>> = {
        8: 'the dream ends at home, in bed',
        24: 'the talk on the beach ends in the other world',
        72: 'the fog takes the party aboard',
        100: 'the fight at the top ends elsewhere',
        108: 'the pit comes out in the marshes',
        156: 'a memory seen from the room in the bar',
        168: 'the pirates carry the party off from the hideaway',
        176: 'the talk on the ship, with no walking about, before the sea opens',
        202: 'the boat is made ready at the harbour the text names',
    };

    it.skipIf(!haveDiscs)('CC-27: at every value of the count, but for the scenes listed', () => {
        const setIn = new Map<number, Set<string>>();
        for (const [number, file] of discs) {
            withDisc(file, disc => {
                for (let room = 22; room < 540; room += 1) {
                    for (const op of disc.ops(room)) {
                        const word = (op[1] ?? 0) | ((op[2] ?? 0) << 8);
                        const place = locationIdForRoom(room, number);
                        if (op[0] !== 0x6c || (word & 0x8000) === 0 || !place) continue;
                        const value = word & 0x7fff;
                        setIn.set(value, (setIn.get(value) ?? new Set()).add(place));
                    }
                }
            });
        }
        /* a script that sets its count from bytes the reader takes for one is far past the end */
        const values = [...setIn.keys()].filter(v => v <= LAST).sort((a, b) => a - b);
        expect(values.length).toBeGreaterThan(50);
        const carried = new Set<number>();
        const wrong: string[] = [];
        for (let s = 0; s < LAST; s += 1) {
            const to = values.find(v => v > s) ?? LAST;
            const chapter = steps.filter(x => `guide_${activeMissionForScenario(s)?.id}` === chapters[x.chapter - 1]?.id);
            /* everything that can be done before the count moves is done: what's left moves it */
            const early = chapter.filter(x => fineOf(x.done)).map(x => x.id);
            const place = nextAt(withFine(s, early))?.step.locationId ?? 'nowhere';
            if (setIn.get(to)?.has(place)) continue;
            carried.add(to);
            if (!(to in CARRIED)) wrong.push(`${s} to ${to}: Next says ${place}, the disc ${[...(setIn.get(to) ?? [])].join(', ')}`);
        }
        expect(wrong).toEqual([]);
        expect([...carried].sort((a, b) => a - b)).toEqual(Object.keys(CARRIED).map(Number));
        /* and every count a step waits on is one a script sets */
        const waits = steps.flatMap(x => [...JSON.stringify(x.done ?? {}).matchAll(/"gte":(\d+)/g)].map(m => Number(m[1])));
        expect(waits.filter(v => !setIn.has(v))).toEqual([]);
    }, 120_000);
});

describe('CC-28: the chapter under way reads, on a device that never saw its place', () => {
    const Registry = z.object({ locations: z.record(z.object({ name: z.string(), reachedWhen: z.unknown() })) });
    const registry = Registry.parse(JSON.parse(fs.readFileSync(new URL('../registry/games/chrono-cross/manifest.json', import.meta.url), 'utf8')));
    const locations = Object.fromEntries(Object.entries(registry.locations).map(([id, l]) => {
        const reachedWhen = placeReachedWhen(id);
        return [id, reachedWhen ? { name: l.name, reachedWhen } : { name: l.name }];
    }));

    it('CC-28: the registry carries the pack’s own rule for each place', () => {
        for (const [id, l] of Object.entries(registry.locations)) expect(l.reachedWhen, id).toEqual(placeReachedWhen(id));
    });

    /* whether the page keeps back `title`, with only the save to say where the player has been */
    function heldBack(title: string, state: GameState): boolean {
        const ctx = createEvaluationContext(cat, state);
        const reached = new Set(reachedAreas(locations, state, ctx));
        const unvisitedAreas = Object.entries(locations).filter(([id]) => !reached.has(id)).map(([, l]) => l.name);
        return namesMatcher(unseenNames({ catalogue: cat, state, ctx, level: 'left', isRevealed: () => false, unvisitedAreas }))(title);
    }

    function checkTitles(titles: readonly string[]) {
        for (const [i, m] of CC_MISSIONS.entries()) {
            for (const s of [m.startScenario, m.doneScenario - 1]) {
                const state = saveAt(s);
                expect(titles.slice(0, i + 1).filter(t => heldBack(t, state)), `${s}`).toEqual([]);
                const ahead = cat.missions.filter(x => x.group === 'main').slice(i + 1);
                expect(ahead.filter(x => x.revealWhen && evaluateDone(x.revealWhen, state)).map(x => x.id), `${s}`).toEqual([]);
            }
        }
    }
    it('CC-28: in the pack’s own titles, and never a later one', () => checkTitles(CC_MISSIONS.map(m => m.title)));

    it.skipIf(!haveDiscs)('CC-28: in the titles read from the player’s disc too', () => {
        const file = discs[0][1];
        const fd = fs.openSync(file, 'r');
        try {
            const out = ccExtractor().buildAsset('chapters', [{
                name: 'disc',
                size: fs.fstatSync(fd).size,
                read(offset: number, length: number) {
                    const b = new Uint8Array(length);
                    return b.subarray(0, fs.readSync(fd, b, 0, length, offset));
                },
            }]);
            const titles = out.flatMap(o => (o.kind === 'labels' ? Object.values(o.missions ?? {}) : []));
            expect(titles).toHaveLength(27);
            checkTitles(titles);
        } finally {
            fs.closeSync(fd);
        }
    });

    it('CC-28: a place is named no sooner than a chapter’s title names it', () => {
        const early = Object.entries(locations).flatMap(([id, l]) => {
            const from = EVERY_COUNT.find(s => reachedAreas({ [id]: l }, saveAt(s), {}).length > 0);
            if (from === undefined) return [];
            const chapter = CC_MISSIONS.filter(m => m.startScenario <= from);
            return chapter.at(-1)?.startScenario === from ? [] : [id];
        });
        expect(early).toEqual([]);
        for (const id of ['world-map-another', 'forbidden-island', 'bend-of-time', 'gaeas-navel', 'sky-dragon-isle', 'ending'])
            expect(locations[id] && 'reachedWhen' in locations[id], id).toBe(false);
        expect(reachedAreas(locations, saveAt(LAST), {}).length).toBeGreaterThan(20);
    });
});

describe('CC-29: the one side quest the save can tell', () => {
    const quest = cat.missions.find(m => m.id === 'side_chrono_cross');
    if (!quest?.revealWhen) throw new Error('no quest');
    const shown = (s: GameState) => evaluateDone(quest.revealWhen!, s);

    it('CC-29: it opens after Chronopolis with the Tear of Love, and is done with the Chrono Cross', () => {
        expect(shown(saveAt(195, { held: ['key_tear_of_love'] }))).toBe(true);
        expect(shown(saveAt(194, { held: ['key_tear_of_love'] }))).toBe(false);
        expect(shown(saveAt(195))).toBe(false);
        expect(shown(saveAt(0, { newGamePlus: true }))).toBe(false);
        const made = saveAt(202, { held: ['key_chrono_cross'] });
        expect([shown(made), evaluateDone(quest.done, made)]).toEqual([true, true]);
        expect(cat.missions.filter(m => m.group === 'side')).toHaveLength(1);
        /* its title reads while the thing it makes isn't held yet */
        const open = saveAt(195, { held: ['key_tear_of_love', 'key_tear_of_hate'] });
        const names = unseenNames({ catalogue: cat, state: open, ctx: createEvaluationContext(cat, open), level: 'left', isRevealed: () => false, unvisitedAreas: [] });
        expect(namesMatcher(names)(quest.title)).toBe(false);
    });
});
