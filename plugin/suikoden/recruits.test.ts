import { evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SUIKODEN_JOINED } from './addresses.js';
import { seedSuikodenConsole } from './console.fixtures.js';
import { SUIKODEN_ALL_GROUPS } from './evidence.js';
import { SUIKODEN_ITEMS, SUIKODEN_PEOPLE, SUIKODEN_STARS } from './names.js';
import { SUIKODEN_CALLS_SET } from './places.js';
import { readSuikodenRaw, type SuikodenGame, type SuikodenPerson } from './raw.js';
import { SUIKODEN_CALL, SUIKODEN_RECRUIT_MISSIONS, SUIKODEN_RECRUITS, suikodenCalls, suikodenNamedIn, type SuikodenNeed, type SuikodenRecruit } from './recruits.js';
import { suikodenState } from './source.js';
import { SUIKODEN_MARCH, SUIKODEN_MARKS_FROM, SUIKODEN_VISITED } from './visited.js';

const LIST = SUIKODEN_PEOPLE.length;
const person = (who: number, more: Partial<SuikodenPerson> = {}): SuikodenPerson => ({ who, level: 1, hp: 1, maxHp: 1, magic: [0, 0, 0, 0], weaponLevel: 1, things: [], ...more });

/** A made-up game in which this recruit has all they ask for, and has met whom their words name, and nobody else. */
function gameFor({ visited, needs, names = [] }: SuikodenRecruit): SuikodenGame & { marks: number[]; joined: number[]; party: (SuikodenPerson | null)[]; people: SuikodenPerson[]; bag: number[] } {
    const base = readSuikodenRaw(seedSuikodenConsole().memory);
    if (base === null || base === 'title') throw new Error('the made-up console gives no game');
    const [marks, joined] = [base.marks.map(() => 0), Array.from({ length: LIST }, () => 0)];
    const [party, people, bag]: [(SuikodenPerson | null)[], SuikodenPerson[], number[]] = [[person(8)], [person(8)], []];
    const set = (index: number, bit: number): void => { marks[index] = (marks[index] ?? 0) | (1 << bit); };
    if (visited !== null) {
        const [offset, bit] = SUIKODEN_VISITED[visited];
        set(offset - SUIKODEN_MARKS_FROM, bit);
    }
    for (const who of names) joined[who] = SUIKODEN_JOINED.here;
    let [castle, potch] = [1, 0];
    for (const n of needs) {
        switch (n.kind) {
            case 'castle': castle = n.value; break;
            case 'potch': potch = n.value; break;
            case 'stars': break;
            case 'carried': bag.push(n.value); break;
            case 'worn': party.push(person(2, { things: [{ item: n.value, count: 1, worn: 4 }] })); break;
            case 'with': joined[n.value] = SUIKODEN_JOINED.here; party.push(person(n.value)); break;
            case 'joined': joined[n.value] = SUIKODEN_JOINED.here; break;
            case 'level': people.unshift(person(n.who, { level: n.value })); break;
            case 'mark':
            case 'done': set(n.index, n.bit); break;
            case 'until':
            case 'clear':
        }
    }
    return { ...base, marks, joined, party, people, bag, castle, potch };
}
const STARS = 80;
const callOf = (game: SuikodenGame, { who }: SuikodenRecruit, stars = STARS): number | undefined => suikodenCalls(game, stars)[who];
const find = (who: number): SuikodenRecruit => {
    const recruit = SUIKODEN_RECRUITS.find(r => r.who === who);
    if (!recruit) throw new Error(`nobody numbered ${who}`);
    return recruit;
};

describe('who can join Suikoden’s hero', () => {
    it('SUIKO-12: is ready with all they ask for, and not with any one thing less', () => {
        const wrong: string[] = [];
        for (const recruit of SUIKODEN_RECRUITS) {
            if (callOf(gameFor(recruit), recruit) !== SUIKODEN_CALL.ready) wrong.push(`${recruit.who} isn’t ready`);
            for (const without of recruit.needs.filter(n => n.kind !== 'until' && n.kind !== 'clear')) {
                const less = gameFor({ ...recruit, needs: recruit.needs.filter(n => n !== without) });
                /* 80 people is a count that the caller gives */
                const call = without.kind === 'stars' ? callOf(less, recruit, STARS - 1) : callOf(less, recruit);
                if (call === SUIKODEN_CALL.ready && !(without.kind === 'castle' && without.value === 1)) wrong.push(`${recruit.who} is ready without ${without.kind}`);
            }
        }
        expect(wrong).toEqual([]);
        expect(SUIKODEN_RECRUITS.length).toBeGreaterThan(50);
    });

    it('SUIKO-12: isn’t told of before the place, the headquarters or the turn of the story, nor once they have joined', () => {
        const [rubi, marie] = [find(51), find(46)];
        const empty = (game: SuikodenGame): SuikodenGame => ({ ...game, marks: game.marks.map(() => 0) });
        expect(callOf(empty(gameFor(marie)), marie)).toBe(0);
        expect(callOf({ ...gameFor(marie), castle: 0 }, marie)).toBe(0);
        expect(callOf(gameFor({ ...rubi, needs: rubi.needs.filter(n => n.kind !== 'mark') }), rubi)).toBe(0);
        for (const mark of [SUIKODEN_JOINED.here, SUIKODEN_JOINED.here | SUIKODEN_JOINED.gone]) {
            const game = gameFor(marie);
            game.joined[marie.who] = mark;
            expect(callOf(game, marie)).toBe(0);
        }
    });

    it('SUIKO-12: has no row for anybody once the last march is ordered', () => {
        const open = SUIKODEN_RECRUITS.filter(recruit => {
            const game = gameFor(recruit);
            const [offset, bit] = SUIKODEN_MARCH;
            game.marks[offset - SUIKODEN_MARKS_FROM] = 1 << bit;
            return callOf(game, recruit) !== 0;
        });
        expect(open.map(r => r.who)).toEqual([]);
    });

    it('SUIKO-12: has no row for somebody who won’t ask again, and one that waits where the player can undo it', () => {
        const after = (recruit: SuikodenRecruit, kind: SuikodenNeed['kind']): (number | undefined)[] => recruit.needs.flatMap(n => {
            if (n.kind !== kind || !('bit' in n)) return [];
            const game = gameFor(recruit);
            game.marks[n.index] = (game.marks[n.index] ?? 0) | (1 << n.bit);
            return [callOf(game, recruit)];
        });
        const ended = SUIKODEN_RECRUITS.map(r => ({ who: r.who, calls: after(r, 'until') })).filter(r => r.calls.length > 0);
        expect(ended.map(r => r.who).sort((a, b) => a - b)).toEqual([11, 40, 78, 82, 84, 103]);
        expect(ended.flatMap(r => r.calls)).toEqual(ended.map(() => 0));
        const undone = SUIKODEN_CALL.waits;
        expect(after(find(73), 'clear')).toEqual([undone, undone, undone]);
    });

    it('SUIKO-12: tells of the one at home from their turn of the story on, with the answers that win them', () => {
        const sonya = find(10);
        expect(callOf(gameFor(sonya), sonya)).toBe(SUIKODEN_CALL.ready);
        expect(callOf(gameFor({ ...sonya, needs: [] }), sonya)).toBe(0);
        expect(sonya.how).toMatch(/want them to join you, and then that you don’t mind/);
    });

    it('SUIKO-12: says a thing is held when somebody in the party has it, and worn only when it is on', () => {
        const [esmeralda, mina] = [find(57), find(61)];
        const carrying = (item: number, worn: number): (SuikodenPerson | null)[] => [person(8), null, person(2, { things: [{ item, count: 1, worn }] })];
        expect(callOf({ ...gameFor(esmeralda), bag: [], party: carrying(155, 0) }, esmeralda)).toBe(SUIKODEN_CALL.ready);
        expect(callOf({ ...gameFor(mina), party: carrying(29, 0) }, mina)).toBe(SUIKODEN_CALL.waits);
    });

    it('SUIKO-12: names nobody who hasn’t been met: not in a row, nor in its words before all of them are known', () => {
        const namesIn = (text: string): number[] => SUIKODEN_PEOPLE.flatMap((name, who) => (new RegExp(`\\b${name.split(' ')[0]}\\b`).test(text) ? [who] : []));
        const HERO = 8;
        /* the temple of Qlon and the Window Crystal: a place and a thing */
        const things = new Set([98, 87]);
        for (const recruit of SUIKODEN_RECRUITS) {
            expect(namesIn(recruit.spot).filter(w => !things.has(w)), recruit.spot).toEqual([]);
            const named = namesIn(recruit.how).filter(w => w !== HERO && !things.has(w));
            expect([...suikodenNamedIn(recruit)].sort(), recruit.how).toEqual(expect.arrayContaining(named));
            expect(named, 'never themselves').not.toContain(recruit.who);
        }
        for (const recruit of SUIKODEN_RECRUITS) {
            for (const who of suikodenNamedIn(recruit)) {
                const game = gameFor(recruit);
                game.joined[who] = 0;
                expect(callOf({ ...game, party: game.party.filter(m => m?.who !== who) }, recruit), `${recruit.who} before ${who}`).toBe(0);
            }
        }
    });

    it('SUIKO-12: is one row under one heading, with a place of its own, and none that a set can’t say', () => {
        const titles = SUIKODEN_RECRUITS.map(r => r.spot);
        expect(new Set(titles).size).toBe(titles.length);
        expect(new Set(SUIKODEN_RECRUITS.map(r => r.who)).size).toBe(SUIKODEN_RECRUITS.length);
        expect(SUIKODEN_RECRUITS.filter(r => r.who >= SUIKODEN_STARS)).toEqual([]);
        expect(SUIKODEN_RECRUITS.flatMap(r => r.needs).filter(n => (n.kind === 'carried' || n.kind === 'worn') && !SUIKODEN_ITEMS[n.value])).toEqual([]);
        const psx = seedSuikodenConsole();
        const raw = readSuikodenRaw(psx.memory);
        const state = raw && suikodenState(raw, 1, SUIKODEN_ALL_GROUPS);
        if (!state) throw new Error('the made-up console gives no state');
        const sectionsAt = (call: number): (string | undefined)[] => {
            const at: GameState = { ...state, flagSets: { ...state.flagSets, [SUIKODEN_CALLS_SET]: SUIKODEN_PEOPLE.map((_, who) => (who === 46 ? call : 0)) } };
            return SUIKODEN_RECRUIT_MISSIONS.filter(m => m.when && evaluate(m.when, at) === 'met').map(m => m.section);
        };
        expect([0, SUIKODEN_CALL.ready, SUIKODEN_CALL.waits].map(sectionsAt)).toEqual([[], ['Can join now'], ['Waits for something']]);
    });

    it('SUIKO-12: says nothing while any of what it is made from isn’t proven', () => {
        const raw = readSuikodenRaw(seedSuikodenConsole().memory);
        for (const group of ['items', 'joined', 'party', 'marks', 'potch'] as const) {
            const state = raw && suikodenState(raw, 1, new Set([...SUIKODEN_ALL_GROUPS].filter(g => g !== group)));
            expect(state?.flagSets?.[SUIKODEN_CALLS_SET], group).toBeUndefined();
        }
    });
});
