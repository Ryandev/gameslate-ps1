import { CollectibleEntrySchema, evaluate } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildBof4Part } from './assets.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_PEOPLE } from './names.js';
import { savesIn, SAVES } from './saves.fixtures.js';
import { BOF4_SIGNS_ASSET } from './signs.js';
import { bof4State } from './source.js';
import { bof4EverHad, bof4Had, bof4HadCount, BOF4_HAD_SET, BOF4_THINGS_ASSET } from './thing-list.js';
import { BOF4_THINGS } from './thing-rows.js';

/** Two of the saves were made with a cheat: they hold nearly all there is, and the game handed none of it over. */
const CHEATED = 300;
/** Held in one save without a mark: nothing here tells how it came there. */
const NOT_MARKED = ['King Frog'];

let read: ReturnType<typeof readAll> | undefined;
const rows = (): ReturnType<typeof readAll> => (read ??= readAll());
function readAll() {
    const [built] = buildBof4Part(BOF4_THINGS_ASSET, new Bof4Disc(openRom()));
    const { things } = JSON.parse(built?.kind === 'notes' ? built.json : '{}') as { things: unknown[] };
    return things.map(row => CollectibleEntrySchema.parse(row));
}

describe.runIf(ROM)('BOF4-25: the things, on the disc', () => {
    it('each have words that can be read, with every number in its place', () => {
        const said = rows().map(row => [row.name, typeof row.reward === 'string' ? row.reward : ''] as const);
        expect(new Set(said.map(([name]) => name)).size).toBeGreaterThan(300);
        /* one names the other traveller: its words are never told */
        const untold = new Set(['Royal Armor', 'Red Cape']);
        expect(said.filter(([name, words]) => !(untold.has(name) && words === '') && !/^[ -~]{8,}$/.test(words) || /undefined|target\(s\)| {2}|\( |%d/.test(words))).toEqual([]);
        expect(said.filter(([, words]) => /fou-lu/i.test(words))).toEqual([]);
        /* only Nina, whom the game begins with, is named before everybody is met */
        const early = rows().filter(row => row.when !== undefined && row.needs === undefined && BOF4_PEOPLE.some(who => typeof row.reward === 'string' && row.reward.includes(who)));
        expect([...new Set(early.map(row => row.name))]).toEqual(['Baton', 'Hairband']);
    }, wholeGame);
    it('BOF4-26: are sold for a price where a shop has them, and more than half of them have a place', () => {
        const placed = rows().filter(row => row.where !== undefined);
        expect(placed.filter(row => row.where?.includes('for 0 zenny')).map(row => row.name)).toEqual([]);
        expect(new Set(placed.map(row => row.name)).size).toBeGreaterThan(BOF4_THINGS.length / 2);
    }, wholeGame);
    it('each have a sign, and there are not many of them', () => {
        const signs = buildBof4Part(BOF4_SIGNS_ASSET, new Bof4Disc(openRom())).flatMap(out => (out.kind === 'image' ? [out] : []));
        expect(signs.map(sign => sign.id)).toEqual(BOF4_THINGS.map(thing => thing.id));
        expect(new Set(signs.map(sign => Buffer.from(sign.pixels).toString('base64'))).size).toBe(15);
    }, wholeGame);
    it.runIf(SAVES)('BOF4-26: are one row each in every save', () => {
        for (const { name, raw } of savesIn(SAVES)) {
            const state = bof4State(raw, 1, BOF4_ALL_GROUPS);
            const there = rows().filter(row => row.when === undefined || (state && evaluate(row.when, state) === 'met')).map(row => row.icon);
            expect([name, there]).toEqual([name, BOF4_THINGS.map(thing => thing.id)]);
        }
    }, wholeGame);
});

describe.runIf(SAVES)('BOF4-25: what was ever held, in the saves of others', () => {
    it('is marked by the game for all that is held', () => {
        const saves = savesIn(SAVES).map(({ name, raw }) => {
            const state = bof4State(raw, 1, BOF4_ALL_GROUPS);
            const isHere = (id: string) => (state?.counters?.[id] ?? 0) > 0;
            const held = BOF4_THINGS.filter(({ id }) => isHere(id));
            const game = { ...raw, held: [], party: [] };
            const marks = state && { ...state, flagSets: { [BOF4_HAD_SET]: bof4EverHad(game) } };
            return { name, held, marked: bof4HadCount(raw.had), lacks: marks ? held.filter(thing => evaluate(bof4Had(thing), marks) !== 'met').map(thing => thing.name) : [] };
        });
        const played = saves.filter(({ held }) => held.length < CHEATED);
        expect(played.length).toBe(saves.length - 2);
        expect(played.flatMap(({ lacks }) => lacks)).toEqual(NOT_MARKED);
        expect(played.filter(({ held, marked }) => marked < held.length - NOT_MARKED.length)).toEqual([]);
        /* the longest game had more than it still has */
        expect(Math.max(...played.map(({ held, marked }) => marked - held.length))).toBeGreaterThan(50);
    });
});
