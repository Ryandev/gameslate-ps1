import { CollectibleEntrySchema, evaluate, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedBof4Console } from './console.fixtures.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_MARKS_SET, type Bof4Mark } from './marks.js';
import { BOF4_NAMES } from './names.js';
import { BOF4_MENUS_ID } from './places.js';
import { Bof4Program } from './program.js';
import { readBof4Raw } from './raw.js';
import { bof4State } from './source.js';
import { bof4Over, BOF4_STEPS } from './story.js';
import { bof4EverHad, bof4HadCount, BOF4_HAD_SET, bof4ThingList, type Bof4ThingFacts, type Bof4WayTo } from './thing-list.js';
import { bof4PriceOf, bof4SignOf, BOF4_THINGS, bof4WearersOf, Bof4Words } from './thing-rows.js';
import { bof4TurnOf } from './turns.js';
import { Bof4Names } from './treasure.js';
import { namesBytes } from './files.fixtures.js';

const [ITEM, WEAPON, ARMOR, OTHER] = [0, 1, 2, 3];
const PLAIN: Bof4ThingFacts = { words: 'Does a thing.', wearers: [], price: 30 };

/** Made-up tables where the program has its own: nothing of the game's is here. */
function gameOf(rows: readonly (readonly [at: number, ...bytes: number[]])[]): Bof4Program {
    const [base, bytes] = [0x80199000, new Uint8Array(0x3000)];
    for (const [at, ...values] of rows) bytes.set(values, at - base);
    return new Bof4Program('made up', bytes, base);
}
/** Lines by their numbers. */
function linesOf(lines: readonly (readonly (number | string)[])[]): Bof4Program {
    const said = lines.map(line => [...line.flatMap(part => (typeof part === 'string' ? [...new TextEncoder().encode(part)] : [part])), 0]);
    const starts = said.map((_, i) => lines.length * 2 + said.slice(0, i).flat().length);
    return new Bof4Program('lines', Uint8Array.from([...starts.flatMap(at => [at & 0xff, at >> 8]), ...said.flat()]), 0x80017000);
}
/** The second row of each list: 8, 14, 12 and 12 bytes a row. */
const [ITEM_1, WEAPON_1, ARMOR_1, OTHER_1] = [0x80199da4, 0x8019a162, 0x8019a630, 0x8019a978];
const [VALUE, NEW_LINE, PERSON, COLOUR, NAMED, GO_ON] = [7, 1, 4, 5, 9, 0x19];

describe('BOF4-25: what each thing does, in the game’s own words', () => {
    const wordsOf = (lines: Parameters<typeof linesOf>[0], rows: Parameters<typeof gameOf>[0], list: number) => new Bof4Words(linesOf(lines), gameOf(rows), new Bof4Names(namesBytes())).of({ list, item: 1 });
    const EACH = [['none'], ['one'], ['all']];

    it('has a thing’s own numbers in its line, and what the line names', () => {
        const line = ['Gives', NEW_LINE, VALUE, 3, ' HP and ', VALUE, 7, ' AP to ', VALUE, 0, ' target(s). ', COLOUR, 2, PERSON, 1, ' likes ', NAMED, 1, 0, '.'];
        expect(wordsOf([...EACH, line], [[ITEM_1, 0, 0, 0, 20, 3, 0]], ITEM)).toBe('Gives 200 HP and 100 AP to one target. Nina likes thing 1.');
        expect(wordsOf([...EACH, line], [[ITEM_1, 1, 0, 0, 2, 3, 0]], ITEM)).toContain('20 HP and 10 AP to all targets.');
    });
    it('has the power, the weight, the hits and the harm of what is worn', () => {
        const line = ['Pwr', VALUE, 1, ' Wgt', VALUE, 2, ' +', VALUE, 5, ' Hits ', VALUE, 6, ' on ', VALUE, 4];
        expect(wordsOf([...EACH, line, ['Fire']], [[WEAPON_1, 1, 0, 0, 0, 0, 3, 7, 0x20, 0x2c, 1, 3, 0], [0x8019bb80, 0, 0, 0, 4]], WEAPON)).toBe('Pwr 300, Wgt 7. +2 Hits Fire on all');
        const worn = ['Def', VALUE, 1, ' Wgt', VALUE, 2];
        expect(wordsOf([...EACH, worn], [[ARMOR_1, 0, 0, 0, 0, 0, 6, 82, 0, 3, 0]], ARMOR)).toBe('Def 82, Wgt 6.');
        expect(wordsOf([...EACH, worn], [[OTHER_1, 0, 0, 0, 0, 0, 2, 5, 0, 3, 0]], OTHER)).toBe('Def 5, Wgt 2.');
    });
    it('goes on in another line where it says so, and is refused where that has no end', () => {
        expect(wordsOf([...EACH, ['A herb. ', GO_ON, 4, 0], ['Heals.']], [[ITEM_1, 0, 0, 0, 0, 3, 0]], ITEM)).toBe('A herb. Heals.');
        expect(() => wordsOf([...EACH, ['Round ', GO_ON, 3, 0]], [[ITEM_1, 0, 0, 0, 0, 3, 0]], ITEM)).toThrow('without end');
    });
    it('has its price, who can wear it, and its sign, by the program’s tables', () => {
        const game = gameOf([[ITEM_1, 0, 0, 0x10, 0x7f, 0, 0, 0x2c, 1], [WEAPON_1, 0, 0, 0x20, 0, 0x49, 0, 0, 0, 0, 0, 0, 0, 9, 0], [ARMOR_1, 0, 0, 0x20, 0, 0x7f, 0, 0, 0, 0, 0, 8, 0], [OTHER_1, 0, 0, 0x30, 0, 0x02, 0, 0, 0, 0, 0, 7, 0], [0x8019bba8, 1, 1, 5]]);
        const of = (list: number) => ({ list, item: 1 });
        expect([ITEM, WEAPON, ARMOR, OTHER].map(list => bof4PriceOf(game, of(list)))).toEqual([300, 9, 8, 7]);
        expect([ITEM, WEAPON, ARMOR, OTHER].map(list => bof4WearersOf(game, of(list)))).toEqual([[], ['Ryu', 'Scias', 'Fou-Lu'], ['Ryu', 'Nina', 'Cray', 'Scias', 'Ursula', 'Ershin', 'Fou-Lu'], ['Nina']]);
        expect([ITEM, WEAPON, ARMOR, OTHER].map(list => bof4SignOf(game, of(list)))).toEqual([{ sign: 1, isWorn: false }, { sign: 5, isWorn: true }, { sign: 8, isWorn: true }, { sign: 12, isWorn: true }]);
    });
});

const TITLE = { locationId: BOF4_MENUS_ID, inventory: [], objectives: {}, flags: {}, provenance: { source: 'ram', asOf: 1 }, phase: 'menu' } as unknown as GameState;
/** The story with this many of its steps over. */
const states = new Map<number, GameState>();
function after(steps: number): GameState {
    const known = states.get(steps) ?? stateAfter(steps);
    states.set(steps, known);
    return known;
}
function stateAfter(steps: number): GameState {
    const raw = readBof4Raw(seedBof4Console().memory);
    const state = raw && bof4State(raw, 1, BOF4_ALL_GROUPS);
    if (!state) throw new Error('no state');
    const marks = (state.flagSets?.[BOF4_MARKS_SET] ?? []).map(() => 0);
    for (const { mark: [part, bit] } of BOF4_STEPS.slice(0, steps) as { mark: Bof4Mark }[]) marks[part * 4 + (bit >> 3)] = (marks[part * 4 + (bit >> 3)] ?? 0) | (1 << (bit & 7));
    return { ...state, flagSets: { ...state.flagSets, [BOF4_MARKS_SET]: marks } };
}
const EVERY_TIME = Array.from({ length: BOF4_STEPS.length + 1 }, (_, steps) => steps);
const herb = { list: ITEM, item: 1 };
function rowsOf(facts: Bof4ThingFacts, ways: readonly Bof4WayTo[]) {
    const [built] = bof4ThingList(() => facts, ways);
    const { things } = JSON.parse(built?.kind === 'notes' ? built.json : '{}') as { things: unknown[] };
    const rows = things.map(row => CollectibleEntrySchema.parse(row)).filter(row => row.name === 'Healing Herb');
    /* as the app has it: a row whose time isn't known is there too, not tracked */
    const isThere = (when: Condition | undefined, state: GameState) => when === undefined || evaluate(when, state) !== 'unmet';
    return (state: GameState) => rows.filter(row => isThere(row.when, state));
}
/** How many steps are over once this one is. */
const turnAfter = (id: string): number => BOF4_STEPS.findIndex(step => step.id === `step_${id}`) + 1;
const [SARAI, SYNESTA, WORENT, ROAD] = ['S001', 'M002', 'M006', 'E008'];

describe('BOF4-26: where a thing is, once the story has been there', () => {
    it('is one row at every time, and on the title the one that tells least', () => {
        const at = rowsOf({ ...PLAIN, wearers: ['Ryu', 'Ursula'] }, [{ ...herb, how: 'foe', at: SARAI }, { ...herb, how: 'shop', at: WORENT }]);
        expect(EVERY_TIME.map(steps => at(after(steps)).length)).toEqual(EVERY_TIME.map(() => 1));
        expect(at(TITLE)).toMatchObject([{ id: 'item_1', reward: 'Does a thing.' }]);
        expect(at(TITLE)[0]?.where).toBeUndefined();
    });
    it('names the first place the story comes to, whatever comes later, and only then', () => {
        const turn = bof4TurnOf(SARAI) ?? NaN;
        const at = rowsOf(PLAIN, [{ ...herb, how: 'chest', at: WORENT }, { ...herb, how: 'shop', at: SARAI }]);
        const told = EVERY_TIME.map(steps => at(after(steps))[0]?.where);
        expect(new Set(told.slice(0, Math.ceil(turn) + 1))).toEqual(new Set([undefined]));
        expect(new Set(told.slice(Math.ceil(turn) + 1))).toEqual(new Set(['Sarai, for 30 zenny in a shop. Elsewhere too']));
    });
    it('goes from an enemy that may leave one to the first place that is sure to have it', () => {
        const at = rowsOf(PLAIN, [{ ...herb, how: 'foe', at: SARAI }, { ...herb, how: 'foe', at: WORENT }, { ...herb, how: 'hidden', at: WORENT }]);
        const told = [...new Set(EVERY_TIME.map(steps => at(after(steps))[0]?.where))];
        expect(told).toEqual([undefined, 'Sarai, left by an enemy. Elsewhere too', 'Worent, hidden. Elsewhere too']);
    });
    it('names a shop only while it trades there, and another way meanwhile', () => {
        const closed: Condition = { not: bof4Over('repair') };
        const at = rowsOf(PLAIN, [{ ...herb, how: 'fish', at: SARAI, goneWhen: closed }, { ...herb, how: 'bag', at: SYNESTA }]);
        const [visit, opens] = [turnAfter('look_for_parts'), turnAfter('repair')];
        const told = EVERY_TIME.map(steps => at(after(steps))[0]?.where);
        expect(opens).toBeGreaterThan(visit);
        expect(new Set(told.slice(0, opens))).toEqual(new Set([undefined]));
        expect(new Set(told.slice(opens))).toEqual(new Set(['Sarai, for fish, from a trader. Elsewhere too']));
    });
    it('goes on to the next place when a shop shuts for good, says before that it will, and keeps one row at every time', () => {
        const at = rowsOf(PLAIN, [{ ...herb, how: 'shop', at: SARAI, goneWhen: bof4Over('chamba') }, { ...herb, how: 'chest', at: SYNESTA }]);
        const told = EVERY_TIME.map(steps => at(after(steps)).map(row => row.where));
        expect(told.map(rows => rows.length)).toEqual(EVERY_TIME.map(() => 1));
        expect([...new Set(told.flat())]).toEqual([undefined, 'Sarai, for 30 zenny in a shop, until the story goes on. Elsewhere too', 'Synesta, in a chest. Elsewhere too']);
        expect(told[turnAfter('chamba')]).toEqual([undefined]);
    });
    it('is one way where one trades after another in the same shop', () => {
        const then = bof4Over('chamba');
        const at = rowsOf(PLAIN, [{ ...herb, how: 'shop', at: SARAI, goneWhen: then }, { ...herb, how: 'shop', at: SARAI, goneWhen: { not: then } }]);
        expect([...new Set(EVERY_TIME.map(steps => at(after(steps))[0]?.where))]).toEqual([undefined, 'Sarai, for 30 zenny in a shop']);
    });
    it('holds back words that name whom the player meets later in the story', () => {
        const at = rowsOf({ ...PLAIN, words: 'Made by Mami.' }, []);
        const met = turnAfter('nursed');
        expect([at(after(met - 1))[0]?.reward, at(after(met))[0]?.reward]).toEqual([undefined, 'Made by Mami.']);
    });
    it('says nothing of a place whose time isn’t known', () => {
        expect(bof4TurnOf(ROAD)).toBeUndefined();
        const at = rowsOf(PLAIN, [{ ...herb, how: 'chest', at: ROAD }]);
        expect(EVERY_TIME.flatMap(steps => at(after(steps))).filter(row => row.where !== undefined)).toEqual([]);
    });
    it('says who can wear it once everybody has come along, never the other traveller, and nothing where all can', () => {
        const wearers = (names: readonly string[]) => {
            const at = rowsOf({ ...PLAIN, wearers: names }, []);
            return [...new Set(EVERY_TIME.map(steps => at(after(steps))[0]?.needs?.flat().join()))];
        };
        expect(wearers(['Ryu', 'Scias', 'Fou-Lu'])).toEqual([undefined, 'Ryu,Scias']);
        expect(wearers(['Fou-Lu'])).toEqual([undefined]);
        expect(wearers(['Ryu', 'Nina', 'Cray', 'Scias', 'Ursula', 'Ershin', 'Fou-Lu'])).toEqual([undefined]);
        const met = BOF4_STEPS.findIndex(step => step.id === 'step_chek_again') + 1;
        const at = rowsOf({ ...PLAIN, wearers: ['Ursula'] }, []);
        expect([at(after(met - 1))[0]?.needs, at(after(met))[0]?.needs]).toEqual([undefined, [['Ursula']]]);
    });
    it('holds back words that name somebody till everybody has come along, but for the one the game begins with, and tells none that name the other traveller', () => {
        const said = (words: string) => {
            const at = rowsOf({ ...PLAIN, words }, []);
            return [...new Set(EVERY_TIME.map(steps => at(after(steps))[0]?.reward))];
        };
        expect(said('Ursula’s own.')).toEqual([undefined, 'Ursula’s own.']);
        expect(said('Nina’s own.')).toEqual(['Nina’s own.']);
        expect(said('Was Fou-lu’s.')).toEqual([undefined]);
        expect(said('Crayfish.')).toEqual(['Crayfish.']);
    });
    it('keeps who can wear it as another place is told', () => {
        const at = rowsOf({ ...PLAIN, wearers: ['Nina'] }, [{ ...herb, how: 'shop', at: SYNESTA }]);
        expect(at(after(BOF4_STEPS.length))).toMatchObject([{ needs: [['Nina']], where: expect.stringContaining('30 zenny') as string }]);
    });
});

describe('BOF4-25: what was ever held', () => {
    const had = (...marks: readonly (readonly [list: number, item: number])[]): number[] => {
        const bytes = Array<number>(64).fill(0);
        for (const [list, item] of marks) bytes[list * 16 + (item >> 3)] = (bytes[list * 16 + (item >> 3)] ?? 0) | (1 << (item & 7));
        return bytes;
    };
    it('is counted by the rows, not by the empty hand’s mark nor by one that has no name', () => {
        const noName = BOF4_NAMES.weapon.length;
        expect(noName).toBeLessThan(128);
        expect(bof4HadCount(had([ITEM, 0], [ITEM, 1], [WEAPON, 0], [WEAPON, noName], [OTHER, 1]))).toBe(2);
    });
    it('is what is held and worn now too, which the game marks later or never, and not what the story gives', () => {
        const worn = { who: 0, level: 1, experience: 0, hp: 1, maxHp: 1, ap: 1, maxAp: 1, weapon: 3, armor: 0, other: 9, magic: [], toNext: null };
        const all = bof4EverHad({ had: had([ITEM, 5]), held: [{ list: ITEM, item: 2, count: 1 }, { list: 4, item: 3, count: 1 }], laidBy: [], party: [worn], everybody: [], marks: [] });
        expect(all).toEqual(had([ITEM, 5], [ITEM, 2], [WEAPON, 3], [ARMOR, 0], [OTHER, 9]));
    });
    it('is what the others wear and what lies in their bag too, while somebody else is played, but nothing of whom nobody has met', () => {
        const everybody = Array.from({ length: 7 }, (_, who) => ({ who, level: 1, experience: 0, hp: 1, maxHp: 1, ap: 1, maxAp: 1, weapon: 10 + who, armor: 0, other: 0, magic: [], toNext: null }));
        const during = (steps: number) => {
            const marks = after(steps).flagSets?.[BOF4_MARKS_SET];
            const all = bof4EverHad({ had: had(), held: [], laidBy: [{ list: OTHER, item: 80, count: 1 }], party: everybody.slice(6), everybody, marks: Array.isArray(marks) ? marks : [] });
            expect((all[OTHER * 16 + 10] ?? 0) & 1).toBe(1);
            return everybody.filter(({ weapon }) => ((all[WEAPON * 16 + (weapon >> 3)] ?? 0) >> (weapon & 7)) & 1).map(({ who }) => who);
        };
        expect(during(0)).toEqual([1, 6]);
        expect(during(turnAfter('ledge'))).toEqual([0, 1, 6]);
        expect(during(turnAfter('mist') - 1)).toEqual([0, 1, 6]);
        expect(during(turnAfter('mist'))).toEqual([0, 1, 2, 5, 6]);
        expect(during(turnAfter('castle_gate') - 1)).toEqual([0, 1, 2, 5, 6]);
        expect(during(turnAfter('castle_gate'))).toEqual([0, 1, 2, 3, 5, 6]);
        expect(during(turnAfter('chek_again') - 1)).toEqual([0, 1, 2, 3, 5, 6]);
        expect(during(turnAfter('chek_again'))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    });
    it('ticks each row by its own mark, in the order of the lists of what is held', () => {
        const [built] = bof4ThingList(() => PLAIN, []);
        const { things } = JSON.parse(built?.kind === 'notes' ? built.json : '{}') as { things: { id: string; collectedBy: Condition }[] };
        expect(things.map(t => t.id)).toEqual(BOF4_THINGS.map(t => t.id));
        const state = (bytes: number[]): GameState => ({ ...after(0), flagSets: { [BOF4_HAD_SET]: bytes } });
        const ticked = (bytes: number[]) => things.filter(t => evaluate(t.collectedBy, state(bytes)) === 'met').map(t => t.id);
        expect(ticked(had([ITEM, 9], [WEAPON, 3], [ARMOR, 12], [OTHER, 1]))).toEqual(['item_9', 'weapon_3', 'armor_12', 'other_1']);
    });
});
