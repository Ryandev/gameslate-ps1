import { evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SUIKODEN2_BEEN, SUIKODEN2_JOINED } from './addresses.js';
import { seedSuikoden2Console } from './console.fixtures.js';
import { SUIKODEN2_ALL_GROUPS } from './evidence.js';
import { SUIKODEN2_HUNT, SUIKODEN2_MISSABLE } from './missable.js';
import { SUIKODEN2_HERO, SUIKODEN2_PEOPLE } from './people.js';
import { SUIKODEN2_CALLS_SET, SUIKODEN2_JOINED_SET, SUIKODEN2_MARKS_SET, SUIKODEN2_TAKEN_SET, SUIKODEN2_TOWNS_SET } from './places.js';
import { readSuikoden2Raw, type Suikoden2Game, type Suikoden2Person } from './raw.js';
import { SUIKODEN2_CALL, SUIKODEN2_RECRUIT_MISSIONS, SUIKODEN2_RECRUITS, SUIKODEN2_TOWN, suikoden2Calls, suikoden2NamedIn, type Suikoden2Recruit } from './recruits.js';
import { suikoden2State } from './source.js';
import { SUIKODEN2_STAR_PEOPLE } from './stars.js';

const person = (who: number, more: Partial<Suikoden2Person> = {}): Suikoden2Person => ({ who, level: 1, hp: 1, maxHp: 1, weapon: 1, ...more });
type Made = { -readonly [K in keyof Suikoden2Game]: Suikoden2Game[K] extends readonly (infer T)[] ? T[] : Suikoden2Game[K] };
const WOMAN = 1;

/** A made-up game in which this recruit has all they ask for, and has met whom their words name, and nobody else. */
function gameFor({ town, needs, names = [] }: Suikoden2Recruit): Made {
    const base = readSuikoden2Raw(seedSuikoden2Console().memory);
    if (base === null || base === 'title') throw new Error('the made-up console gives no game');
    const none = (list: readonly number[]): number[] => list.map(() => 0);
    const game: Made = {
        ...base, joined: none(base.joined), kinds: none(base.kinds), towns: none(base.towns), marks: none(base.marks), taken: none(base.taken), liking: none(base.liking), bag: [], behind: [], castle: 0, escapes: 0,
        party: [person(SUIKODEN2_HERO)],
    };
    if (town !== null) game.towns[town] = SUIKODEN2_BEEN;
    for (const who of names) game.joined[who] = SUIKODEN2_JOINED.here;
    const joins = (who: number): void => { game.joined[who] = SUIKODEN2_JOINED.here; };
    for (const n of needs) {
        switch (n.kind) {
            case 'castle': game.castle = n.value; break;
            case 'stars': break;
            case 'ran': game.escapes = n.value; break;
            case 'armed': game.party.push(person(2, { weapon: n.value })); break;
            case 'level': game.party[0] = person(n.who, { level: n.value }); break;
            case 'likes': game.liking[n.who] = n.value; break;
            case 'carried': game.bag.push({ kind: n.table, item: n.item, count: 1 }); break;
            case 'with': joins(n.value); game.party.push(person(n.value)); break;
            case 'withAny': game.party.push(person(n.people[0] ?? 0)); break;
            case 'onlyWomen': game.kinds[2] = WOMAN; game.party.push(person(2)); break;
            case 'joined': joins(n.value); break;
            case 'mark': case 'done': game.marks[n.index] = (game.marks[n.index] ?? 0) | n.mask; break;
            case 'until':
        }
    }
    return game;
}
const STARS = 80;
const callOf = (game: Suikoden2Game, { who }: Suikoden2Recruit, stars = STARS): number | undefined => suikoden2Calls(game, stars)[who];
const find = (who: number): Suikoden2Recruit => {
    const recruit = SUIKODEN2_RECRUITS.find(r => r.who === who);
    if (!recruit) throw new Error(`nobody numbered ${who}`);
    return recruit;
};

describe('SUIKO2-11: who can join Suikoden II’s hero', () => {
    it('is ready with all they ask for, and not with any one thing less', () => {
        const wrong: string[] = [];
        for (const recruit of SUIKODEN2_RECRUITS) {
            if (callOf(gameFor(recruit), recruit) !== SUIKODEN2_CALL.ready) wrong.push(`${recruit.who} isn’t ready`);
            for (const without of recruit.needs.filter(n => n.kind !== 'until')) {
                const less = gameFor({ ...recruit, needs: recruit.needs.filter(n => n !== without) });
                const call = without.kind === 'stars' ? callOf(less, recruit, STARS - 1) : callOf(less, recruit);
                if (call === SUIKODEN2_CALL.ready) wrong.push(`${recruit.who} is ready without ${without.kind}`);
            }
        }
        expect(wrong).toEqual([]);
        expect(SUIKODEN2_RECRUITS).toHaveLength(64);
    });

    it('isn’t told of before the town, the turn of the story or whom the words name, nor once they have joined', () => {
        for (const recruit of SUIKODEN2_RECRUITS) {
            const { who, town, needs } = recruit;
            if (town !== null) expect(callOf({ ...gameFor(recruit), towns: [] }, recruit), `${who} before their town`).toBe(0);
            for (const turn of needs.filter(n => n.kind === 'mark')) expect(callOf(gameFor({ ...recruit, needs: needs.filter(n => n !== turn) }), recruit), `${who} too early`).toBe(0);
            for (const named of suikoden2NamedIn(recruit)) {
                const game = gameFor(recruit);
                game.joined[named] = 0;
                expect(callOf({ ...game, party: game.party.filter(m => m?.who !== named) }, recruit), `${who} before ${named}`).toBe(0);
            }
            for (const mark of [SUIKODEN2_JOINED.here, SUIKODEN2_JOINED.left, SUIKODEN2_JOINED.dead]) {
                const game = gameFor(recruit);
                game.joined[who] = mark;
                expect(callOf(game, recruit)).toBe(0);
            }
        }
    });

    it('says it as a pause while the story keeps somebody from it, whatever else they wait for, and has no row for one who won’t ask again', () => {
        const after = (recruit: Suikoden2Recruit, bit: { index: number; mask: number }, castle?: number): number | undefined => {
            const game = gameFor(recruit);
            game.marks[bit.index] = (game.marks[bit.index] ?? 0) | bit.mask;
            return callOf(castle === undefined ? game : { ...game, castle }, recruit);
        };
        const paused = SUIKODEN2_RECRUITS.filter(r => r.pause !== undefined);
        expect(paused.length).toBeGreaterThan(40);
        for (const recruit of paused) if (recruit.pause) expect([after(recruit, recruit.pause), after(recruit, recruit.pause, 0)], `${recruit.who}`).toEqual([SUIKODEN2_CALL.paused, SUIKODEN2_CALL.paused]);
        const over = SUIKODEN2_RECRUITS.flatMap(r => r.needs.flatMap(n => (n.kind === 'until' ? [{ who: r.who, call: after(r, n) }] : [])));
        expect(over).toEqual([6, 46, 65, 90, 102, 119].map(who => ({ who, call: 0 })));
    });

    it('lets somebody in the party do in place of what is waited for, and asks for women only beside the hero', () => {
        const [head, bargirl, woman] = [find(62), find(39), find(46)];
        expect(callOf({ ...gameFor(head), castle: 1, party: [person(SUIKODEN2_HERO), person(73)] }, head)).toBe(SUIKODEN2_CALL.ready);
        expect(callOf({ ...gameFor(bargirl), liking: [], party: [person(SUIKODEN2_HERO), person(12)] }, bargirl)).toBe(SUIKODEN2_CALL.ready);
        expect(callOf({ ...gameFor(bargirl), liking: [] }, bargirl)).toBe(SUIKODEN2_CALL.waits);
        expect(callOf({ ...gameFor(woman), party: [person(SUIKODEN2_HERO)] }, woman)).toBe(SUIKODEN2_CALL.waits);
        const game = gameFor(woman);
        expect(callOf({ ...game, party: [...game.party, person(3)] }, woman)).toBe(SUIKODEN2_CALL.waits);
    });

    it('warns of each answer that loses somebody, where they are', () => {
        for (const who of [46, 65, 90, 102, 119]) expect(find(who).how, `${who}`).toMatch(/for good|never come back/);
        const warned = SUIKODEN2_RECRUITS.filter(r => /for good|never come back/.test(r.how)).map(r => r.who);
        expect(warned.sort((a, b) => a - b)).toEqual([46, 65, 90, 102, 119]);
    });

    it('names nobody who hasn’t been met: not in a row, nor in its words before all of them are known', () => {
        /* two words that are somebody’s name here */
        const words = new Set(['Hero', 'Max']);
        const namesIn = (text: string): number[] => SUIKODEN2_PEOPLE.flatMap((name, who) => (name !== '' && !words.has(name) && new RegExp(`\\b${name.split(' ')[0]}\\b`).test(text) ? [who] : []));
        for (const recruit of SUIKODEN2_RECRUITS) {
            expect(namesIn(recruit.spot), recruit.spot).toEqual([]);
            const named = namesIn(recruit.how);
            expect(suikoden2NamedIn(recruit), recruit.how).toEqual(expect.arrayContaining(named));
            expect(named, 'never themselves').not.toContain(recruit.who);
        }
        for (const { title, detail = '', steps = [] } of SUIKODEN2_MISSABLE) expect(namesIn([title, detail, ...steps.map(s => s.label)].join(' ')), title).toEqual([]);
    });

    it('is one row under one heading, with a place of its own, for somebody of the 108', () => {
        const spots = SUIKODEN2_RECRUITS.map(r => r.spot);
        expect(new Set(spots).size).toBe(spots.length);
        expect(SUIKODEN2_RECRUITS.filter(r => !SUIKODEN2_STAR_PEOPLE.includes(r.who))).toEqual([]);
        const state = stateWith({ [SUIKODEN2_CALLS_SET]: [] });
        const sectionsAt = (call: number): (string | undefined)[] => {
            const at: GameState = { ...state, flagSets: { ...state.flagSets, [SUIKODEN2_CALLS_SET]: SUIKODEN2_PEOPLE.map((_, who) => (who === 61 ? call : 0)) } };
            return SUIKODEN2_RECRUIT_MISSIONS.filter(m => m.when && evaluate(m.when, at) === 'met').map(m => m.section);
        };
        expect([0, ...Object.values(SUIKODEN2_CALL)].map(sectionsAt)).toEqual([[], ['Can join now'], ['Waits for something'], ['Can’t be asked just now']]);
    });
});

function stateWith(sets: Readonly<Record<string, number[]>>, counters: Record<string, number> = {}): GameState {
    const raw = readSuikoden2Raw(seedSuikoden2Console().memory);
    const state = raw && suikoden2State(raw, 1, SUIKODEN2_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    const blank = Object.fromEntries(Object.entries(state.flagSets ?? {}).map(([id, bytes]) => [id, bytes.map(() => 0)]));
    return { ...state, flagSets: { ...blank, ...sets }, counters: { ...state.counters, stars: 0, castle: 0, ...counters } };
}
const bytes = (count: number, bits: readonly (readonly [number, number])[]): number[] => {
    const all = Array.from({ length: count }, () => 0);
    for (const [index, mask] of bits) all[index] = (all[index] ?? 0) | mask;
    return all;
};

describe('SUIKO2-12: what the story takes away for good', () => {
    const [marks, taken, towns, joined] = [SUIKODEN2_MARKS_SET, SUIKODEN2_TAKEN_SET, SUIKODEN2_TOWNS_SET, SUIKODEN2_JOINED_SET];
    const rowsAt = (state: GameState): string[] => SUIKODEN2_MISSABLE.filter(m => m.when && evaluate(m.when, state) === 'met').map(m => m.id);
    const been = (town: number): number[] => bytes(48, [[town, SUIKODEN2_BEEN]]);
    const here = SUIKODEN2_JOINED.here;

    it.each<[string, GameState, GameState]>([
        ['miss_favour', stateWith({ [towns]: been(SUIKODEN2_TOWN.muse), [marks]: bytes(256, [[9, 2]]) }), stateWith({ [towns]: been(SUIKODEN2_TOWN.muse), [marks]: bytes(256, [[9, 2], [10, 64]]) })],
        ['miss_chests', stateWith({ [towns]: been(SUIKODEN2_TOWN.northWindow) }), stateWith({ [towns]: been(SUIKODEN2_TOWN.northWindow), [marks]: bytes(256, [[134, 1]]) }, { castle: 1 })],
        ['miss_hunt_1', stateWith({ [joined]: bytes(123, [[6, here]]) }), stateWith({})],
        ['miss_war', stateWith({}, { castle: 1 }), stateWith({ [marks]: bytes(256, [[134, 1]]) }, { castle: 1 })],
        ['miss_lamb', stateWith({ [joined]: bytes(123, [[102, here]]) }), stateWith({ [joined]: bytes(123, [[102, here]]), [taken]: bytes(31, [[6, 8]]) })],
        ['miss_night', stateWith({ [towns]: been(SUIKODEN2_TOWN.tinto), [marks]: bytes(256, [[191, 1]]) }), stateWith({ [towns]: been(SUIKODEN2_TOWN.tinto), [marks]: bytes(256, [[191, 1 | 32], [193, 4 | 16]]) })],
        ['miss_crystal', stateWith({ [towns]: been(SUIKODEN2_TOWN.tinto), [marks]: bytes(256, [[202, 4]]) }), stateWith({ [towns]: been(SUIKODEN2_TOWN.tinto), [marks]: bytes(256, [[202, 4], [134, 1]]) })],
        ['miss_council', stateWith({ [marks]: bytes(256, [[134, 1]]) }, { castle: 3 }), stateWith({ [marks]: bytes(256, [[129, 8], [20, 2], [134, 1]]) }, { castle: 3 })],
        ['miss_choice', stateWith({ [marks]: bytes(256, [[129, 8]]) }), stateWith({ [marks]: bytes(256, [[129, 8], [20, 2]]) })],
    ])('has %s while it can be had, and not after', (id, open, closed) => {
        expect(rowsAt(open)).toEqual([id]);
        expect(rowsAt(closed)).toEqual([]);
    });

    it('tells of the hunt a place at a time, and says it is missed once that place’s hour has passed', () => {
        const HOUR = 3_600_000;
        const hunt = SUIKODEN2_MISSABLE.filter(m => m.id.startsWith('miss_hunt_'));
        const at = (hours: number, ...bits: [number, number][]): GameState => stateWith({ [joined]: bytes(123, [[6, here]]), [marks]: bytes(256, bits) }, { playtimeMs: hours * HOUR });
        SUIKODEN2_HUNT.forEach(({ hours }, i) => {
            const past = SUIKODEN2_HUNT.slice(0, i).map(({ mask }): [number, number] => [94, mask]);
            const now = at((hours ?? 21) - 0.01, ...past);
            const [stage, ...others] = hunt.filter(m => m.when && evaluate(m.when, now) === 'met');
            expect(others).toEqual([]);
            expect(stage?.id).toBe(`miss_hunt_${i + 1}`);
            const isMissed = (state: GameState): unknown => stage?.failed && evaluate(stage.failed, state);
            expect([isMissed(now), hours === null ? 'met' : isMissed(at(hours, ...past)), isMissed(at(0, ...past, [89, 128]))]).toEqual(['unmet', 'met', 'met']);
            for (const other of SUIKODEN2_HUNT.filter((_, j) => j !== i)) expect(`${stage?.title} ${stage?.where} ${stage?.detail}`).not.toContain(other.where);
        });
        expect(hunt.map(m => m.detail?.match(/before (\d+) hours/)?.[1])).toEqual(['11', '13', '14', '15', undefined, '20']);
    });

    it('SUIKO2-07: says that Mabel can’t see what no run has proved, in the rows of those who wait for it, and in no other', () => {
        const says = SUIKODEN2_RECRUIT_MISSIONS.filter(m => /Mabel can’t see/.test(m.detail ?? '')).map(m => m.id).sort();
        expect(says).toEqual([39, 46, 67].flatMap(who => [`join_${who}`, `wait_${who}`]).sort());
    });
});
