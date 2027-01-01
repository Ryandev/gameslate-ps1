import { CollectibleEntrySchema, evaluate } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildBof4Part } from './assets.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { BOF4_SAVE } from './addresses.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_FOES_ASSET } from './foe-notes.js';
import { BOF4_PEOPLE } from './names.js';
import { savesIn, SAVES } from './saves.fixtures.js';
import { BOF4_SIGNS_ASSET } from './signs.js';
import { BOF4_SKILLS_ASSET } from './skill-list.js';
import { bof4State } from './source.js';
import { BOF4_PLACES } from './places.js';
import { BOF4_STEPS } from './story.js';
import { bof4EverHad, bof4Had, bof4HadCount, BOF4_HAD_SET, BOF4_THINGS_ASSET, storyStates } from './thing-list.js';
import { BOF4_THINGS } from './thing-rows.js';
import { namedEarly, textsIn } from './told.fixtures.js';

/** Words the game writes with a capital wherever they stand. */
const WRITTEN_LARGE = new Set('Agility Agl Assist Causes Confuses Confusion Dead Def Defense Demons Drain Eruption Extra Fireblast Firewind Focus Frost Goo Has Heal Hits Jolt Might Mind Pillar Points Protect Pwr Scroll Sever Shops Skill Southern Storm Weaken Wgt Wis'.split(' '));
/** Two of the saves were made with a cheat: they hold nearly all there is, and the game handed none of it over. */
const CHEATED = 300;
/** Held in one save without a mark: a shop in the empty village sells it, and what is bought and put on there gets none. */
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
        /* the words of the first name the other traveller and are never told; the others' name one of the party and the woman of the farmhouse, and wait */
        const untold = new Set(['Royal Armor', 'Red Cape', 'Rice Ball']);
        expect(said.filter(([name, words]) => !(untold.has(name) && words === '') && !/^[ -~]{8,}$/.test(words) || /undefined|target\(s\)| {2}|\( |%d/.test(words))).toEqual([]);
        expect(said.filter(([, words]) => /fou-lu/i.test(words))).toEqual([]);
        /* a capital inside a sentence is a name, unless the word stands small somewhere, or in a thing's name, or is one the game writes large */
        const small = new Set([...said.map(([, words]) => words).join(' ').matchAll(/\b[a-z]+/g), ...said.map(([name]) => name.toLowerCase()).join(' ').matchAll(/[a-z]+/g)].map(([word]) => word));
        const large = said.flatMap(([, words]) => [...words.matchAll(/(?<![.!?] |^)\b[A-Z][a-z]+/g)].map(([word]) => word));
        expect([...new Set(large)].filter(word => !WRITTEN_LARGE.has(word) && !small.has(word.toLowerCase())).sort()).toEqual(['Charon', 'Ludian', 'Mami', 'Manillo', 'Nina', 'Wyndian']);
        const early = rows().filter(row => row.id === row.icon && typeof row.reward === 'string' && [...BOF4_PEOPLE, 'Mami'].some(who => typeof row.reward === 'string' && row.reward.includes(who)));
        expect(early.map(row => row.name)).toEqual(['Baton', 'Hairband']);
    }, wholeGame);
    it('BOF4-26: are sold for a price where a shop has them, and more than half of them have a place', () => {
        const placed = rows().filter(row => row.where !== undefined);
        expect(placed.filter(row => row.where?.includes('for 0 zenny')).map(row => row.name)).toEqual([]);
        expect(new Set(placed.map(row => row.name)).size).toBeGreaterThan(BOF4_THINGS.length / 2);
    }, wholeGame);
    it('BOF4-26: name nobody who has gone, nor a chest that isn’t there, at any step of the story or in any save: the rule the Map has', () => {
        const disc = new Bof4Disc(openRom());
        const sources = BOF4_PLACES.flatMap(({ name, files }) => files.flatMap(file => {
            const map = disc.map(file);
            return map.block.sections().flatMap(floors => {
                const number = floors[0]?.number ?? 0;
                const traded = map.keepers(number, disc.stock, disc.names).flatMap(({ trade, gives, goneWhen }) => gives.map(({ list, item }) => ({ key: `${name}, ${trade === 'shop' ? 'for' : 'for fish'} ${list} ${item}`, goneWhen })));
                const lying = map.treasures(number, floors.length).flatMap(({ look, loot, goneWhen }) => ('item' in loot ? [{ key: `${name}, ${look === 'hidden' ? look : `in a ${look}`} ${loot.list} ${loot.item}`, goneWhen }] : []));
                return [...traded, ...lying];
            });
        }));
        const byKey = new Map<string, typeof sources>();
        for (const source of sources) byKey.set(source.key, [...(byKey.get(source.key) ?? []), source]);
        const told = rows().flatMap(row => {
            const [, place, how] = /^(.*?), (for fish|for|in a chest|in a bag|hidden)\b/.exec(row.where ?? '') ?? [];
            const thing = BOF4_THINGS.find(({ id }) => id === row.icon);
            return place && how && thing ? [{ row, from: byKey.get(`${place}, ${how} ${thing.list} ${thing.item}`) ?? [] }] : [];
        });
        expect(told.length).toBeGreaterThan(200);
        expect(told.filter(({ from }) => from.length === 0).map(({ row }) => row.where)).toEqual([]);
        const saves = savesIn(SAVES).flatMap(({ raw }) => bof4State(raw, 1, BOF4_ALL_GROUPS) ?? []);
        const gone = [...storyStates(), ...saves].flatMap(state => told.filter(({ row, from }) => row.when !== undefined && evaluate(row.when, state) === 'met' && from.every(({ goneWhen }) => goneWhen !== undefined && evaluate(goneWhen, state) === 'met')).map(({ row }) => `${row.name}: ${row.where ?? ''}`));
        expect([...new Set(gone)]).toEqual([]);
    }, wholeGame);
    it('BOF4-26: tells of the bag near the Valley, not of the trader who comes to Sarai later, and of the stalls in Kyoin only while they are there', () => {
        const at = (step: string, name: string) => {
            const state = storyStates()[BOF4_STEPS.findIndex(({ id }) => id === `step_${step}`) + 1];
            return rows().filter(row => row.name === name && state && (row.when === undefined || evaluate(row.when, state) === 'met')).map(row => row.where);
        };
        expect([...at('another_road', 'Aurum'), ...at('repair', 'Aurum')]).toEqual([expect.stringMatching(/^Near Valley, in a bag/), expect.stringMatching(/^Near Valley, in a bag/)]);
        expect(at('raft', 'Scramasax')).toEqual([expect.stringMatching(/^Kyoin, for \d+ zenny in a shop, until the story goes on/)]);
        expect(at('sandflier', 'Scramasax')).toEqual([expect.not.stringContaining('Kyoin')]);
    }, wholeGame);
    it('BOF4-26: names nobody of the party, as a wearer or in the game’s words, before they have come along; nor do the skills or the enemies', () => {
        const disc = new Bof4Disc(openRom());
        const texts = [BOF4_THINGS_ASSET, BOF4_SKILLS_ASSET, BOF4_FOES_ASSET].flatMap(part => buildBof4Part(part, disc).flatMap(out => (out.kind === 'notes' ? textsIn(JSON.parse(out.json), part) : [])));
        expect(texts.length).toBeGreaterThan(3000);
        expect(texts.filter(({ text }) => text === 'Ursula').length).toBeGreaterThan(20);
        expect(namedEarly(texts)).toEqual([]);
    }, wholeGame);
    it('BOF4-26: whoever is last to join is put in the party only by scenes after the one in which they say who they are', () => {
        const [LAST, REGISTER, LOOK_BACK] = [BOF4_PEOPLE.indexOf('Ursula'), 0x1f, 12];
        const disc = new Bof4Disc(openRom());
        /* the number is loaded into a register, and the register stored into one of the party's places */
        const joins = BOF4_PLACES.flatMap(({ files }) => files).filter(file => {
            const { program } = disc.map(file);
            for (let at = program.base + LOOK_BACK * 4; program.has(at + 3); at += 4) {
                const [store, place] = [program.u32(at), (program.u32(at) & 0xffff) - BOF4_SAVE.party];
                const loads = 0x24000000 | (((store >>> 16) & REGISTER) << 16) | LAST;
                if (store >>> 26 === 0x28 && place >= 0 && place < BOF4_SAVE.partySlots && Array.from({ length: LOOK_BACK }, (_, i) => program.u32(at - 4 * (i + 1))).includes(loads)) return true;
            }
            return false;
        });
        /* the Plains after the meeting, the empty village, the way over the sea, and what follows it; Astana is the one that lies in ruins */
        expect(joins.sort()).toEqual(['D111', 'D145', 'D146', 'D155', 'E018', 'M013', 'M017', 'M055', 'S030', 'S036', 'S044']);
    }, wholeGame);

    it('BOF4-26: says that a shop has a thing for a time only where nobody sells it there later', () => {
        const shopOf = (place: string, list: number, item: number): string => `${place.replace(/ \(.*\)$/, '')} ${list} ${item}`;
        const timed = new Set(rows().flatMap(row => {
            const [, place] = /^(.*?), for \d+ zenny in a shop, until the story goes on/.exec(row.where ?? '') ?? [];
            const thing = BOF4_THINGS.find(({ id }) => id === row.icon);
            return place && thing ? [shopOf(place, thing.list, thing.item)] : [];
        }));
        expect([...timed].filter(key => key.startsWith('Kyoin')).length).toBeGreaterThan(3);
        const atTheEnd = storyStates().at(-1);
        const disc = new Bof4Disc(openRom());
        const sold = BOF4_PLACES.flatMap(({ name, files }) => files.flatMap(file => {
            const map = disc.map(file);
            return map.block.sections().flatMap(floors => map.keepers(floors[0]?.number ?? 0, disc.stock, disc.names).flatMap(({ trade, gives, goneWhen }) =>
                (trade === 'shop' && !(goneWhen && atTheEnd && evaluate(goneWhen, atTheEnd) === 'met') ? gives.map(({ list, item }) => shopOf(name, list, item)) : [])));
        }));
        expect(sold.length).toBeGreaterThan(50);
        expect(sold.filter(key => timed.has(key))).toEqual([]);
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
            const game = { ...raw, held: [], laidBy: [], party: [], everybody: [] };
            const marks = state && { ...state, flagSets: { [BOF4_HAD_SET]: bof4EverHad(game) } };
            return { name, held, marked: bof4HadCount(raw.had), lacks: marks ? held.filter(thing => evaluate(bof4Had(thing), marks) !== 'met').map(thing => thing.name) : [] };
        });
        const played = saves.filter(({ held }) => held.length < CHEATED);
        expect(played.length).toBe(saves.length - 2);
        expect(played.flatMap(({ lacks }) => lacks)).toEqual(NOT_MARKED);
        expect(played.filter(({ held, marked }) => marked < held.length - NOT_MARKED.length)).toEqual([]);
        /* and nothing worn or held goes back to "not found" while the other traveller is played */
        const [before, alone] = ['674-0-jp.dat', '674-2-jp.dat'].map(name => savesIn(SAVES).find(save => save.name === name)?.raw);
        const [had, still] = [before, alone].map(raw => (raw ? bof4EverHad(raw) : []));
        expect(alone?.party.map(({ who }) => who)).toEqual([6]);
        expect(had?.filter((byte, i) => (byte & ~(still?.[i] ?? 0)) !== 0)).toEqual([]);
        /* the longest game had more than it still has */
        expect(Math.max(...played.map(({ held, marked }) => marked - held.length))).toBeGreaterThan(50);
    });
});
