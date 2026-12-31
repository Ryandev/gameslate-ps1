import { checkCatalogue, createEvaluationContext, evaluate, getReferenceEntryStatus, namesMatcher, referenceNow, type GameState, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { RE3_FLAG_SETS, re3TakenSet } from './flag-sets.js';
import { RE3_ITEMS } from './items.js';
import { RE3_CREATURES } from './notes/manual-creatures.js';
import { RE3_HOW_TO } from './notes/manual-how-to.js';
import { RE3_PAPER_NOTES } from './notes/manual-papers.js';
import { RE3_FIGHTS, RE3_PUZZLES } from './notes/manual-puzzles.js';
import { RE3_KEY_NOTES, RE3_SUPPLY_NOTES, RE3_WEAPON_NOTES } from './notes/manual-things.js';
import { been, held, took, undone, type Re3Sign } from './notes/shape.js';
import { re3Pack } from './pack.js';
import { re3StageOf } from './rooms-named.js';
import { andThen, leaves, MAIN, START, stateAfter, STEPS, type Played } from './steps.fixtures.js';

/* The Manual as the app draws it, over the made-up console. */

const { catalogue } = re3Pack;
const reference = catalogue.reference ?? [];
const NOTES = [...RE3_WEAPON_NOTES, ...RE3_SUPPLY_NOTES, ...RE3_KEY_NOTES];
const having = (...signs: readonly Re3Sign[]): Played => ({ who: 'first', signs: signs.map(sign => ({ sign, who: 'first' })) });
const isMet = (condition: ReferenceEntry['revealWhen'], state: GameState): boolean => condition === undefined || evaluate(condition, state, createEvaluationContext(catalogue, state)) === 'met';
const drawnAt = (state: GameState): ReferenceEntry[] => referenceNow(reference, state, createEvaluationContext(catalogue, state)).flatMap(s => s.entries);
/** What a player can open. */
const toldAt = (played: Played): string[] => {
    const state = stateAfter(played);
    return drawnAt(state).filter(e => isMet(e.revealWhen, state)).map(e => e.id);
};
const wordsOf = ({ title, summary, notes, rows }: ReferenceEntry): string => [title, summary, ...(notes ?? []), ...(rows ?? []).flatMap(r => [r.label, r.detail])].join(' ');
/** The story up to and with a step. */
const upToWith = (id: string): Played => {
    const at = MAIN.findIndex(s => s.id === id);
    if (at < 0) throw new Error(`no ${id}`);
    return MAIN.slice(0, at).reduce((played, step) => andThen(played, leaves(step, played.who)), START);
};

/* who is met and what becomes of them: nowhere, not even in an entry that waits */
const NOBODY = /\b(Jill|Carlos|Nikolai|Nicholai|Mikhail|Brad|Dario|Tyrell|Murphy|Marvin|Nemesis|betray\w*|missile|nuclear|helicopter)\b/i;
/** What is told before anything has been met. */
const TWISTS = /\b(cable car|train|tower|hospital|factory|vaccine|worm|Hunters?|spider|swallow|cannon|dies)\b/i;

describe('Resident Evil 3: the Manual', () => {
    it('RE3-31: is one the app takes, with How to Play first, on the PlayStation’s pad', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(reference.map(s => s.title)).toEqual(['How to Play', 'Weapons', 'Supplies', 'Keys and other things', 'Creatures', 'Fights', 'Puzzles', 'Papers']);
        expect(reference[0]?.pad).toBe('ps');
        expect(RE3_HOW_TO[0]?.rows?.every(r => (r.buttons ?? []).length > 0)).toBe(true);
    });

    it('RE3-31: has every thing there is to carry in one entry, with a picture', () => {
        const covered = NOTES.flatMap(n => [n.item, ...(n.also ?? [])]);
        expect(covered.filter((id, i) => covered.indexOf(id) !== i)).toEqual([]);
        expect([...new Set(RE3_ITEMS.values())].filter(id => !covered.includes(id))).toEqual([]);
        const things = reference.flatMap(s => s.entries).filter(e => e.id.startsWith('thing_'));
        expect(things.length).toBe(NOTES.length);
        const ids = new Set(RE3_ITEMS.values());
        expect(things.filter(e => !ids.has(e.item ?? e.icon ?? '')).map(e => e.id)).toEqual([]);
        expect(catalogue.items.filter(i => i.icon !== i.id)).toEqual([]);
    });

    it('RE3-32: on the title screen tells How to Play, the first weapons, supplies and the first creature, and nobody’s name in any entry', () => {
        const title = stateAfter({ ...START, isTitle: true });
        const told = drawnAt(title).filter(e => isMet(e.revealWhen, title));
        expect(told.filter(e => !/^(how|thing)_/.test(e.id)).map(e => e.id)).toEqual(['creature_zombies']);
        expect(told.filter(e => RE3_WEAPON_NOTES.some(n => e.id === `thing_${n.item}`)).map(e => e.id)).toEqual(['thing_knife', 'thing_handgun']);
        expect(told.map(wordsOf).filter(w => TWISTS.test(w))).toEqual([]);
        expect(reference.flatMap(s => [s.title, s.intro ?? '', ...s.entries.map(wordsOf)]).filter(w => NOBODY.test(w))).toEqual([]);
    });

    it('RE3-32: tells of a weapon or a key once the player has had it, or what goes with it, and by either of its names', () => {
        const waiting = NOTES.filter(n => reference.flatMap(s => s.entries).find(e => e.id === `thing_${n.item}`)?.revealWhen !== undefined);
        expect(waiting.length).toBeGreaterThan(50);
        const atFirst = toldAt(START);
        /* the first step names its key */
        expect(waiting.filter(n => atFirst.includes(`thing_${n.item}`)).map(n => n.item)).toEqual(['warehouse-key']);
        for (const { item, also = [] } of waiting) for (const id of [item, ...also]) expect(toldAt(having(held(id))), id).toContain(`thing_${item}`);
        expect(toldAt(having(held('grenade-rounds')))).toContain('thing_grenade-launcher');
    });

    it('RE3-32: ticks a thing by either of its names, in the bag or the box, and nothing that only starts in the bag or is used up', () => {
        /* the made-up save has it in the box */
        const isTicked = (id: string, item: string): boolean => {
            const state = stateAfter(having({ kind: 'held', items: [item] }));
            expect(state.inventory).not.toContain(item);
            const entry = drawnAt(state).find(e => e.id === id);
            return entry !== undefined && getReferenceEntryStatus(entry, state, createEvaluationContext(catalogue, state)) === 'done';
        };
        for (const id of ['emblem-key', 'stars-key']) expect(isTicked('thing_emblem-key', id), id).toBe(true);
        expect(isTicked('thing_emblem-key', 'lockpick')).toBe(false);
        expect(isTicked('thing_shotgun', 'shotgun')).toBe(true);
        expect(isTicked('thing_ink-ribbon', 'ink-ribbon')).toBe(false);
        expect(isTicked('thing_knife', 'knife')).toBe(false);
        expect(isTicked('thing_shotgun', 'lockpick')).toBe(false);
    });

    it('RE3-32: a key that was used up stays ticked, by what came of it, and one of two is ticked only by its own mark', () => {
        const isTicked = (id: string, ...signs: readonly Re3Sign[]): boolean => {
            const state = stateAfter(having(...signs));
            const entry = drawnAt(state).find(e => e.id === `thing_${id}`);
            return entry !== undefined && getReferenceEntryStatus(entry, state, createEvaluationContext(catalogue, state)) === 'done';
        };
        const isLock = (mark: number): Re3Sign => ({ kind: 'doors', mark });
        expect([isTicked('fuse'), isTicked('fuse', took(36))]).toEqual([false, true]);
        expect([isTicked('blue-gem'), isTicked('blue-gem', took(72))]).toEqual([false, true]);
        expect([isTicked('clock-tower-key-bezel', isLock(24)), isTicked('clock-tower-key-bezel', isLock(26))]).toEqual([false, true]);
        expect([isTicked('stars-card', took(69)), isTicked('card-case', took(69)), isTicked('stars-card', took(20)), isTicked('card-case', took(20))]).toEqual([false, true, true, false]);
    });

    it('RE3-39: what is joined from others, or handed over by a scene, stays ticked once it is used up', () => {
        const isTicked = (id: string, ...signs: readonly Re3Sign[]): boolean => {
            const state = stateAfter(having(...signs));
            const entry = drawnAt(state).find(e => e.id === `thing_${id}`);
            return entry !== undefined && getReferenceEntryStatus(entry, state, createEvaluationContext(catalogue, state)) === 'done';
        };
        const cameOfIt: Readonly<Record<string, readonly Re3Sign[]>> = {
            lighter: [undone(3)], 'mixed-oil': [been('300'), been('303'), been('304'), been('305')], 'boutique-key': [undone(36)], 'chronos-key': [undone(24)], 'chronos-gear': [been('400')],
            'amber-ball': [held('gold-gear'), held('chronos-gear'), been('400')], 'facility-key': [held('coded-facility-key'), undone(34)], 'coded-facility-key': [undone(34)],
        };
        for (const [id, signs] of Object.entries(cameOfIt)) {
            expect(isTicked(id, took(1), undone(6)), id).toBe(false);
            for (const sign of signs) expect(isTicked(id, sign), `${id} ${JSON.stringify(sign)}`).toBe(true);
        }
        /* that weapon can be bought, and be carried from the first street on */
        expect(['facility-key', 'coded-facility-key'].filter(id => isTicked(id, held('rocket-launcher')))).toEqual([]);
    });

    it('RE3-32: tells of a creature and a paper once their room has been in', () => {
        const atFirst = toldAt(START);
        for (const { id, metIn } of RE3_CREATURES.filter(c => c.metIn.length > 0)) {
            expect(atFirst, id).not.toContain(`creature_${id}`);
            for (const room of metIn) expect(toldAt(having(been(room))), `${id} ${room}`).toContain(`creature_${id}`);
        }
        for (const { number, room, taken } of RE3_PAPER_NOTES) {
            expect(atFirst, String(number)).not.toContain(`paper_${number}`);
            for (const sign of [been(room), ...(re3TakenSet(re3StageOf(room)) === RE3_FLAG_SETS.pickups ? [took(taken)] : [])]) expect(toldAt(having(sign)), String(number)).toContain(`paper_${number}`);
        }
    });

    it('RE3-33: tells of a puzzle with its step, and of a fight only where it is, and not before it can be', () => {
        for (const { id, from } of RE3_PUZZLES) {
            const at = MAIN.findIndex(s => s.id === from);
            expect(toldAt(upToWith(from)), id).toContain(`puzzle_${id}`);
            const earlier = MAIN[at - 1]?.id;
            expect(earlier && toldAt(upToWith(earlier)), id).not.toContain(`puzzle_${id}`);
        }
        for (const { id, room, from } of RE3_FIGHTS) {
            const before = from === undefined ? START : upToWith(from);
            expect(toldAt(START), id).not.toContain(`fight_${id}`);
            expect(toldAt(andThen(before, having(been(room)))), id).toContain(`fight_${id}`);
            /* a step that names what waits in a room it hasn't sent the player to yet would warn of it */
            if (from !== undefined) expect(toldAt(having(been(room))), id).not.toContain(`fight_${id}`);
        }
    });

    it('RE3-32: folds away what is only for whoever opens it, under a line of its own', () => {
        const folded = reference.filter(s => ['Creatures', 'Fights', 'Puzzles', 'Papers'].includes(s.title)).flatMap(s => s.entries);
        expect(folded.length).toBeGreaterThan(50);
        /* the app draws an entry's notes open when it has no summary */
        expect(folded.filter(e => !e.summary || !e.notes?.length).map(e => e.id)).toEqual([]);
        const lines = folded.filter(e => /^(puzzle|creature)_/.test(e.id)).map(e => e.summary);
        expect(lines.filter((l, i) => lines.indexOf(l) !== i)).toEqual([]);
    });

    it('RE3-32: a paper is ticked by its own mark and no other, and from the Clock Tower on by the later row', () => {
        const entryOf = (number: number) => reference.flatMap(s => s.entries).find(e => e.id === `paper_${number}`);
        const doneAfter = (...signs: readonly Re3Sign[]) => {
            const [state, done] = [stateAfter(having(...signs)), entryOf(137)?.done];
            return done && evaluate(done, state, createEvaluationContext(catalogue, state));
        };
        expect(doneAfter(been('112'))).toBe('unmet');
        expect(doneAfter(took(3))).toBe('met');
        const [late, mark] = [entryOf(159)?.done, RE3_PAPER_NOTES.find(p => p.number === 159)?.taken ?? NaN];
        const state = stateAfter(START);
        const row = Array.from({ length: 32 }, (_, i) => (i === mark >> 3 ? 1 << (mark & 7) : 0));
        const withMark = (set: string): string | undefined => late && evaluate(late, { ...state, flagSets: { ...state.flagSets, [set]: row } }, createEvaluationContext(catalogue, state));
        expect([withMark(RE3_FLAG_SETS.pickups), withMark(RE3_FLAG_SETS.latePickups)]).toEqual(['unmet', 'met']);
    });

    it('RE3-33: a fight’s title and line say no more than where it is', () => {
        const enemies = namesMatcher(RE3_CREATURES.map(c => c.title));
        expect(RE3_FIGHTS.filter(f => enemies(`${f.title} ${f.summary}`) || !f.title.startsWith('Fight: '))).toEqual([]);
        expect(STEPS.some(s => s.id === RE3_FIGHTS.find(f => f.id === 'tower_yard')?.from)).toBe(true);
    });
});
