import {
    createEvaluationContext,
    evaluate,
    findNextStep,
    namesMatcher,
    reachedAreas,
    unseenNames,
    type Condition,
    type GameState,
} from '@mabelguide/sdk';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CC_CHESTS_SET, CC_CHEST_FLAGS, scriptBitSet } from './addresses.js';
import { scriptBit } from '../gift-flag.js';
import { wayInPinId } from '../ways-in.js';
import { ccExtractor } from './assets.js';
import { withDisc } from './disc.fixtures.js';
import { CC_ALL_GROUPS } from './evidence.js';
import { ccScriptReader } from './field-script.js';
import { seedActiveFieldConsole } from './field.fixtures.js';
import { activeMissionForScenario, CC_MISSIONS, placeReachedWhen } from './missions.js';
import { ccPack } from './pack.js';
import { CC_REGISTRY_LOCATIONS, CC_WAYS_IN, locationIdForRoom } from './places.js';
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

type Bit = ReturnType<typeof scriptBitSet>;

/* a save as the live pack reads it, with the story at `scenario` */
function saveAt(scenario: number, more: { held?: readonly string[]; at?: string; newGamePlus?: boolean; bits?: readonly Bit[] } = {}): GameState {
    const chests = new Array<number>(CC_CHEST_FLAGS.end - CC_CHEST_FLAGS.start).fill(0);
    for (const { bit } of more.bits ?? []) chests[bit.index]! |= bit.mask;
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
/* the kinds a condition is made of, one entry for each part of an `all` or `any` */
function partsOf(c: Condition): Condition[] {
    if ('all' in c) return c.all.flatMap(partsOf);
    if ('any' in c) return c.any.flatMap(partsOf);
    return [c];
}
const bitsIn = (c: Condition): Bit[] => partsOf(c).flatMap(p => ('bit' in p ? [{ bit: { ...p.bit } }] : []));
/* every script bit a step waits on */
const STEP_BITS = steps.flatMap(s => (s.done ? bitsIn(s.done) : []));
/* a state in which every early way out of `ids` has been taken, the first where there are two */
function withFine(scenario: number, ids: readonly string[]): GameState {
    const held: string[] = [];
    const bits: Bit[] = [];
    const more: { at?: string } = {};
    const take = (c: Condition) => {
        if ('has' in c) held.push(c.has);
        else if ('at' in c) more.at = c.at;
        else if ('bit' in c) bits.push(...bitsIn(c));
        else if ('all' in c) c.all.forEach(take);
        else if ('any' in c && c.any[0]) take(c.any[0]);
        else throw new Error(`unknown way out ${JSON.stringify(c)}`);
    };
    for (const id of ids) {
        const fine = fineOf(stepOf(id).done);
        if (fine) take(fine);
    }
    return saveAt(scenario, { held, bits, ...more });
}

describe('CC-24: every chapter has its steps', () => {
    it('CC-24: the 27 chapters, in order and by the title Missions gives them', () => {
        expect(chapters.map(c => c.title)).toEqual(CC_MISSIONS.map(m => m.title));
        const counts = chapters.map(c => c.steps.length);
        /* the relics' chapter has one for each of its ten jobs, no two in one place at once (CC-35) */
        expect(counts.flatMap((n, i) => (n > 5 ? [[i + 1, n]] : []))).toEqual([[24, 10]]);
        expect(counts.flatMap((n, i) => (n < 2 ? [i + 1] : []))).toEqual([]);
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
            const first = fine && 'any' in fine ? fine.any[0] : fine;
            return first && 'has' in first ? [`${s.chapter} ${first.has}`] : [];
        });
        expect(early).toEqual([
            '8 key_manor_key', '12 key_ice_breath', '17 key_smith_spirit', '18 key_handle', '20 key_station_pass', '22 key_prison_key',
            '24 key_dragon_emblem', '24 key_blue_relic', '24 key_yellow_relic', '24 key_green_relic', '24 key_red_relic', '24 key_black_relic',
            '24 key_white_relic', '24 key_dragon_tear', '24 key_tear_of_love', '25 key_card_key', '26 key_star_fragment', '26 char_starky',
        ]);
    });
});

function evaluateDone(done: Condition, state: GameState): boolean {
    return evaluate(done, state, createEvaluationContext(cat, state)) === 'met';
}

describe('CC-25: whichever way a choice went, Next goes on', () => {
    /* who joined and which way was taken is in no condition, so one walk stands for every way */
    it('CC-25: Next only ever moves on, with nothing held and nobody met', () => {
        const order = steps.map(s => s.id);
        let before = -1;
        for (const s of EVERY_COUNT) {
            const now = order.indexOf(nextId(saveAt(s)) ?? '');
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
        expect(nextId(saveAt(195))).toBe('step_star_fragment');
        expect(nextId(saveAt(195, { held: ['key_star_fragment'] }))).toBe('step_starky');
        expect(nextId(saveAt(195, { held: ['char_starky'] }))).toBe('step_triangle_dive');
    });

    it('CC-25: a step the count is silent about ends as its thing is done, not on being near', () => {
        const [pups, hermit, dive] = [scriptBitSet(448, 4), scriptBitSet(210, 16), scriptBitSet(276, 4)];
        /* on the beach without the scales, Next still asks for them */
        expect(nextId(saveAt(16, { at: 'opassa-beach-home' }))).toBe('step_komodo_scales');
        expect(nextId(saveAt(16, { bits: [pups] }))).toBe('step_opassa_leena');
        expect(nextId(saveAt(56))).toBe('step_guldove_boat');
        expect(nextId(saveAt(56, { bits: [scriptBitSet(393, 8)] }))).toBe('step_cure_or_termina');
        /* the hermit coming out of his house is not his talk */
        expect(nextId(saveAt(64, { bits: [scriptBitSet(210, 1)] }))).toBe('step_hermit_talk');
        expect(nextId(saveAt(64, { bits: [hermit] }))).toBe('step_hermit_ship');
        expect(nextId(saveAt(116))).toBe('step_home_smithy');
        expect(nextId(saveAt(116, { held: ['key_smith_spirit'] }))).toBe('step_home_soldiers');
        /* the soldiers can be asked first: the count is past the smith then, and stays there */
        expect(nextId(saveAt(120))).toBe('step_home_commander');
        expect(nextId(saveAt(195, { held: ['char_starky'], bits: [dive] }))).toBe('step_chronopolis_boat');
    });

    it('CC-25: the Ice Breath can be left out by going on to Mount Pyre', () => {
        expect(nextId(saveAt(80))).toBe('step_ice_breath');
        expect(nextId(saveAt(80, { at: 'mount-pyre' }))).toBe('step_mount_pyre');
        expect(nextId(saveAt(80, { held: ['key_ice_breath'] }))).toBe('step_mount_pyre');
    });

    it('CC-25: the walk home to Arni stays done once its scene there has played', () => {
        expect(nextId(saveAt(112, { at: 'arni-village' }))).toBe('step_home_mother');
        expect(nextId(saveAt(112, { bits: [scriptBitSet(133, 64)] }))).toBe('step_home_mother');
    });

    it('CC-25: the relics can be won in either order', () => {
        const home = ['key_blue_relic', 'key_yellow_relic', 'key_green_relic'];
        const another = ['key_red_relic', 'key_black_relic', 'key_white_relic'];
        const next = (...more: string[]) => nextId(saveAt(176, { held: ['key_dragon_emblem', ...more] }));
        expect(next()).toBe('step_relic_blue');
        expect(next(...another)).toBe('step_relic_blue');
        expect(next(...home)).toBe('step_relic_red');
        expect(next(...home, ...another)).toBe('step_dragon_tear');
        /* the fort takes the Dragon Tear and gives another */
        expect(next(...home, ...another, 'key_dragon_tear')).toBe('step_tear_to_fort');
        expect(next(...home, ...another, 'key_tear_of_love')).toBe('step_enter_eden');
    });

    it('CC-35: with one relic won, Next names the place of one that isn’t', () => {
        const placeWith = (...held: string[]) => nextAt(saveAt(176, { held: ['key_dragon_emblem', ...held] }))?.step.locationId;
        expect(placeWith()).toBe('water-dragon-isle');
        expect(placeWith('key_blue_relic')).toBe('earth-dragon-isle');
        expect(placeWith('key_blue_relic', 'key_yellow_relic')).toBe('hydra-marshes');
        const home = ['key_blue_relic', 'key_yellow_relic', 'key_green_relic'];
        expect(placeWith(...home, 'key_red_relic')).toBe('marbule');
        /* its script asks for the five others */
        expect(placeWith(...home, 'key_red_relic', 'key_black_relic')).toBe('sky-dragon-isle');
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
                const state = saveAt(s, { held, bits: STEP_BITS, ...(at ? { at } : {}) });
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

/*
 * Where a script moves the count on in another place than the step's, by the count it sets.
 * Each is a scene that carries the player there from the step's own place.
 */
const CARRIED: Readonly<Record<number, string>> = {
    8: 'the dream ends at home, in bed',
    24: 'the talk on the beach ends in the other world',
    58: 'the boat to Termina, taken once the cure is found or given up',
    72: 'the fog takes the party aboard',
    100: 'the fight at the top ends elsewhere',
    108: 'the pit comes out in the marshes',
    156: 'a memory seen from the room in the bar',
    168: 'the pirates carry the party off from the hideaway',
    176: 'the talk on the ship, with no walking about, before the sea opens',
};

describe('CC-27: the place Next names is where the disc has the player', () => {
    it.skipIf(!haveDiscs)('CC-27: at every value of the count, but for the scenes listed', () => {
        const setIn = new Map<number, Set<string>>();
        for (const [number, file] of discs) {
            withDisc(file, disc => {
                for (let room = 22; room < 540; room += 1) {
                    for (const op of disc.opsRun(room)) {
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
        expect(values).toHaveLength(50);
        /* the smithy's rooms hold a script for this one, which nothing starts */
        expect(values).not.toContain(118);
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

describe('NEXT-01: the world whose map marks a step is the one the disc has it in', () => {
    const marked = steps.flatMap(s => {
        const world = (['home', 'another'] as const).find(w => s.locationId !== undefined && s.pinId === wayInPinId(s.locationId, w));
        return world ? [{ ...s, world, at: s.locationId ?? '' }] : [];
    });
    const HOME_MAPS = [250, 252, 254, 258];
    /* its door in the other world is one the script picks, among the sea's: the pier people sail from */
    const GULDOVE_PIER = 204;
    /* ended by the thing a room there gives (CC-35) */
    const GIVEN = ['step_relic_blue', 'step_relic_yellow', 'step_relic_black', 'step_relic_white', 'step_dragon_tear', 'step_tear_to_fort', 'step_star_fragment', 'step_starky'];
    /* ended by a thing in hand, a scene's own bit or the last fight; the tower's last room, where the count ends, opens on
       the other world's sea, but no plain door leads up to it */
    const NO_COUNT: readonly string[] = ['step_ice_breath', 'step_dragon_emblem', ...GIVEN, 'step_triangle_dive', 'step_terra_boat', 'step_terra_climb', 'step_last_gate'];

    it('NEXT-01: a step has the way in of one world, and one that could be either has none', () => {
        expect(marked.length).toBeGreaterThan(40);
        expect(steps.filter(s => s.pinId !== undefined)).toHaveLength(marked.length);
    });

    it.skipIf(!haveDiscs)('NEXT-01: through the way in marked is a room whose script moves the story on', () => {
        const found = new Set<string>();
        const word = (op: Uint8Array) => (op[1] ?? 0) | ((op[2] ?? 0) << 8);
        const countOf = (s: (typeof marked)[number]) => Math.max(...[...JSON.stringify(s.done ?? {}).matchAll(/"gte":(\d+)/g)].map(m => Number(m[1])));
        const named = new Set<string>();
        for (const [number, file] of discs) {
            withDisc(file, disc => {
                /* the cells under the manor are in its sewers */
                const isPart = (r: number, at: string) => [at, `${at}-sewers`].includes(locationIdForRoom(r, number) ?? '');
                const waysIn = ({ world, at }: (typeof marked)[number]): number[] =>
                    HOME_MAPS.flatMap(r => disc.room(world === 'home' ? r : r + 1)?.worldNodes ?? []).flatMap(n => {
                        if (n.label === CC_WAYS_IN[world][at]) named.add(`${world} ${at}`);
                        return n.destRoom ?? (n.label === 'Guldove' ? GULDOVE_PIER : []);
                    });
                const behind = (from: readonly number[], at: string): Set<number> => {
                    const seen = new Set<number>();
                    const todo = [...from];
                    for (let r = todo.pop(); r !== undefined; r = todo.pop()) {
                        if (seen.has(r) || !isPart(r, at)) continue;
                        seen.add(r);
                        todo.push(...disc.opsRun(r).filter(op => (op[0] === 0x5a || op[0] === 0xdc) && word(op) & 0x8000).map(op => word(op) & 0x7fff));
                    }
                    return seen;
                };
                for (const step of marked) {
                    const sets = (r: number) => disc.opsRun(r).some(op => op[0] === 0x6c && word(op) === (0x8000 | countOf(step)));
                    if ([...behind(waysIn(step), step.at)].some(sets)) found.add(step.id);
                }
            });
        }
        const missing = marked.filter(s => !found.has(s.id) && !(countOf(s) in CARRIED)).map(s => s.id);
        expect(missing).toEqual(NO_COUNT);
        /* and each way in has the disc's own name, but for the fog, which is a door and no named spot */
        const listed = (['home', 'another'] as const).flatMap(w => Object.keys(CC_WAYS_IN[w]).map(at => `${w} ${at}`));
        expect(listed.filter(l => !named.has(l))).toEqual(['another world-map-another']);
    }, 120_000);
});

describe('CC-25, CC-27: what a step waits on is what the disc does', () => {
    const word = (op: Uint8Array, at: number) => (op[at] ?? 0) | ((op[at + 1] ?? 0) << 8);
    const setsCount = (ops: readonly Uint8Array[], count: number) => ops.filter(op => op[0] === 0x6c && word(op, 1) === (0x8000 | count)).length;
    const goesTo = (ops: readonly Uint8Array[], room: number) => ops.some(op => op[0] === 0x5a && word(op, 1) === (0x8000 | room));

    it.skipIf(!haveDiscs)('CC-25: each way a choice can go has a room of its own that moves the count on', () => {
        const ways: ReadonlyArray<readonly [string, count: number, room: number, times: number]> = [
            ['Guile as the guide', 36, 86, 1],
            ['Nikki as the guide', 36, 117, 2],
            ['Pierre as the guide', 36, 96, 1],
            ['into the grounds by the bluffs', 44, 148, 1],
            ['by the forest and the well', 44, 138, 1],
            ['by the front gate', 44, 194, 1],
            ['out of Guldove with the boatman, or with his mother', 58, 204, 2],
        ];
        withDisc(discs[0][1], disc => {
            for (const [way, count, room, times] of ways) expect(setsCount(disc.opsRun(room), count), way).toBe(times);
            /* Kid along or turned down: both ways end in the room that ends the night */
            expect([62, 65].map(room => goesTo(disc.opsRun(room), 32))).toEqual([true, true]);
            expect(setsCount(disc.opsRun(32), 30)).toBe(1);
        });
    });

    it.skipIf(!haveDiscs)('CC-27: every script bit a step waits on is set in the rooms named beside it', () => {
        const SET_IN: ReadonlyArray<readonly [Bit, disc: 0 | 1, rooms: readonly number[]]> = [
            [scriptBitSet(129, 128), 0, [41]],
            [scriptBitSet(448, 4), 0, [50, 52, 54]],
            [scriptBitSet(393, 8), 0, [204]],
            [scriptBitSet(210, 16), 0, [283]],
            [scriptBitSet(133, 64), 0, [27]],
            [scriptBitSet(276, 4), 1, [449]],
        ];
        const byIndex = (bits: readonly Bit[]) => bits.map(b => `${b.bit.index}/${b.bit.mask}`).sort();
        expect(byIndex(SET_IN.map(([bit]) => bit))).toEqual(byIndex(STEP_BITS));
        for (const [n, [, file]] of discs.entries()) {
            withDisc(file, disc => {
                const wanted = SET_IN.filter(([, on]) => on === n);
                const found = wanted.map((): number[] => []);
                for (let room = 22; room < 540; room += 1) {
                    const set = disc.opsRun(room).flatMap(op => {
                        const o = ccScriptReader.readOp(op, 0, op);
                        return o.kind === 'set' ? [scriptBit(o)] : [];
                    });
                    wanted.forEach(([{ bit }], i) => {
                        if (set.some(b => b.byteIndex - CC_CHEST_FLAGS.start === bit.index && b.mask === bit.mask)) found[i]?.push(room);
                    });
                }
                expect(found).toEqual(wanted.map(([, , rooms]) => rooms));
            });
        }
        /* the dive's scene is the one that carries the party to the harbour */
        withDisc(discs[1][1], disc => expect(goesTo(disc.opsRun(449), 489)).toBe(true));
    }, 120_000);
});

describe('CC-35: a step that ends on a thing is where the disc gives that thing', () => {
    it.skipIf(!haveDiscs)('CC-35: the relics, the tears and the fragment, each from the room of its step', () => {
        /* a word with the top bit is the item itself, one without it a variable */
        const [KEY_ITEM, BEEBA_FLUTE, ANCIENT_FRUIT] = [0x8400, 5, 39];
        /* the flight to Gaea's Navel is asked for in the marshes, and no spot on the World Map leads in */
        const STARTS_ELSEWHERE: Readonly<Record<string, string>> = { step_relic_green: 'gaeas-navel' };
        const word = (op: Uint8Array, at: number) => (op[at] ?? 0) | ((op[at + 1] ?? 0) << 8);
        const things = [
            ['step_relic_blue', 28], ['step_relic_yellow', 29], ['step_relic_green', 30], ['step_relic_red', 27], ['step_relic_black', 26],
            ['step_relic_white', 25], ['step_dragon_tear', 24], ['step_tear_to_fort', 37], ['step_star_fragment', 33],
        ] as const;
        withDisc(discs[0][1], disc => {
            const rooms = Array.from({ length: 518 }, (_, i) => ({ place: locationIdForRoom(22 + i, 1), ops: disc.opsRun(22 + i) }));
            const givenIn = (code: number) => [...new Set(rooms.filter(r => r.ops.some(op => op[0] === 0xbb && op[1] === 0 && word(op, 2) === KEY_ITEM + code)).map(r => r.place))];
            for (const [id, code] of things) expect(givenIn(code), id).toEqual([STARTS_ELSEWHERE[id] ?? stepOf(id).locationId]);
            /* one room of the marshes asks for both the flute and the fruit */
            const asksFor = (code: number) => rooms.filter(r => r.ops.some(op => op[0] === 0xb4 && word(op, 1) === KEY_ITEM + code)).map(r => r.place);
            expect(stepOf('step_relic_green').locationId).toBe('hydra-marshes');
            for (const code of [BEEBA_FLUTE, ANCIENT_FRUIT]) expect(new Set(asksFor(code)), `${code}`).toEqual(new Set(['hydra-marshes']));
        });
    }, 120_000);
});

describe('CC-35: the Dragon Emblem is shown where the Dragon Tear is given', () => {
    const EMBLEM = 'Dragon Emblem';

    it('CC-35: no step before that one sends the player to another place with it', () => {
        const telling = steps.filter(s => s.text.includes(EMBLEM) && s.id !== 'step_dragon_emblem').map(s => s.id);
        expect(telling).toEqual(['step_dragon_tear']);
    });

    it.skipIf(!haveDiscs)('CC-35: nothing outside Guldove asks for it, or for the bit showing it sets', () => {
        const SHOWN = { byteIndex: 394, mask: 128 };
        const EMBLEM_ITEM = 0x8400 + 49;
        withDisc(discs[0][1], disc => {
            const uses = Array.from({ length: 518 }, (_, i) => 22 + i).flatMap(room =>
                disc.opsRun(room).flatMap(op => {
                    const o = ccScriptReader.readOp(op, 0, op);
                    const bits = o.kind === 'set' ? o.bits : o.kind === 'test' && o.compare === 'anyBit' ? o.value : 0;
                    const bit = bits !== 0 && 'word' in o ? scriptBit({ word: o.word, bits }) : undefined;
                    const isShown = bit?.byteIndex === SHOWN.byteIndex && bit.mask === SHOWN.mask;
                    const asks = op[0] === 0xb4 && ((op[1] ?? 0) | ((op[2] ?? 0) << 8)) === EMBLEM_ITEM;
                    return isShown || asks ? [{ place: locationIdForRoom(room, 1), kind: asks ? 'asks' : o.kind }] : [];
                }),
            );
            expect(new Set(uses.map(u => u.kind))).toEqual(new Set(['asks', 'set', 'test']));
            expect(new Set(uses.map(u => u.place))).toEqual(new Set(['guldove']));
        });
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

    function discTitles(): string[] {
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
            return out.flatMap(o => (o.kind === 'labels' ? Object.values(o.missions ?? {}) : []));
        } finally {
            fs.closeSync(fd);
        }
    }

    it.skipIf(!haveDiscs)('CC-28: in the titles read from the player’s disc too', () => {
        const titles = discTitles();
        expect(titles).toHaveLength(27);
        checkTitles(titles);
    });

    const NAME_PARTS = / & | \(/;
    /* the first of `titles` (from 1) that names each place, in full or by its first part where the
       pack's own name joins two; a beach with a side of its own to tell is only named in full */
    function firstNamed(titles: readonly string[]): Record<string, number> {
        const plain = titles.map(t => t.replaceAll('’', "'").toLowerCase());
        return Object.fromEntries(Object.entries(registry.locations).flatMap(([id, l]) => {
            const names = [l.name, ...(l.name.includes(' & ') ? l.name.split(NAME_PARTS).slice(0, 1) : [])];
            const at = plain.findIndex(t => names.some(n => t.includes(n.toLowerCase())));
            return at < 0 ? [] : [[id, at + 1]];
        }));
    }
    /* the chapter from which the registry has each place reached */
    const reachedFrom = Object.fromEntries(Object.entries(locations).flatMap(([id, l]) => {
        const from = EVERY_COUNT.find(s => reachedAreas({ [id]: l }, saveAt(s), {}).length > 0);
        return from === undefined ? [] : [[id, CC_MISSIONS.filter(m => m.startScenario <= from).length]];
    }));
    /* named by a title on the disc before the pack's own titles name it */
    const DISC_SOONER = { 'sea-of-eden': 24 };

    it('CC-28: each place is reached from the first chapter titled by it, and no other place is', () => {
        const named = firstNamed(CC_MISSIONS.map(m => m.title));
        expect(Object.keys(named).length).toBeGreaterThan(20);
        expect(reachedFrom).toEqual({ ...named, ...DISC_SOONER });
    });

    it.skipIf(!haveDiscs)('CC-28: with the disc’s own titles, the sooner of the two', () => {
        const [pack, disc] = [firstNamed(CC_MISSIONS.map(m => m.title)), firstNamed(discTitles())];
        const sooner = Object.keys({ ...pack, ...disc }).map(id => [id, Math.min(pack[id] ?? Infinity, disc[id] ?? Infinity)]);
        expect(reachedFrom).toEqual(Object.fromEntries(sooner));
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
        /* a Tear on a stand is held no more, whichever went first, and the quest stays */
        for (const mask of [32, 64]) {
            const bits = [scriptBitSet(280, mask)];
            expect([shown(saveAt(195, { bits })), shown(saveAt(194, { bits }))]).toEqual([true, false]);
        }
        /* its title reads while the thing it makes isn't held yet */
        const open = saveAt(195, { held: ['key_tear_of_love', 'key_tear_of_hate'] });
        const names = unseenNames({ catalogue: cat, state: open, ctx: createEvaluationContext(cat, open), level: 'left', isRevealed: () => false, unvisitedAreas: [] });
        expect(namesMatcher(names)(quest.title)).toBe(false);
    });
});
