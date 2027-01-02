import { actorFilterEntryProblems, actorNamed, ActorNotesFileSchema, actorLabelToSlug, choicePlaces, evaluate, findPinPicture, STATE_LIMITS } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { caveatAbout, caveatsIn, readReadme } from '../readme-sections.js';
import { SPYRO1_DOING, SPYRO1_RAM, SPYRO1_THING_RECORD } from './addresses.js';
import { LIVE, seedSpyro1Console, seedSpyro1Things } from './console.fixtures.js';
import { spyro1FoeCards, spyro1FoeFacts, SPYRO1_FOES_FILE } from './foe-notes.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { spyro1Pack } from './pack.js';
import { heldIn, MADE_HELD } from './foes.fixtures.js';
import { SPYRO1_BOSS_KINDS, SPYRO1_PLACES, spyro1BossKey, spyro1Place } from './places.js';
import { readSpyro1Raw } from './raw.js';
import { spyro1State } from './source.js';
import { SPYRO1_DRAWN } from './figures.js';

const stateOf = (psx: ReturnType<typeof seedSpyro1Console>) => {
    const raw = readSpyro1Raw(psx.memory);
    return raw && spyro1State(raw, 1);
};

describe('Spyro the Dragon: the enemies', () => {
    it('SPYRO1-31: are on the Map where they are now, with the way they face, and one that is gone isn’t', () => {
        const state = stateOf(seedSpyro1Console());
        /* metres, as his own place is told; 64 of 256 is a quarter turn from the east, so north */
        expect(state?.enemies?.map(({ id, label, headingDeg }) => [id, label, headingDeg])).toEqual([['thing_0', 'Ram', 0], ['thing_3', 'Shepherd', 270]]);
        const [ram] = state?.enemies ?? [];
        const { x = NaN, y = NaN, z = NaN } = state?.position ?? {};
        expect([(ram?.x ?? NaN) - x, (ram?.y ?? NaN) - y, (ram?.z ?? NaN) - z].map(n => Math.round(n * 1000))).toEqual([1000, 100, -1000]);
    });

    it('SPYRO1-31: a boss is told as one in his own level alone', () => {
        for (const [id, type] of SPYRO1_BOSS_KINDS) {
            const level = spyro1Place(id);
            const psx = seedSpyro1Console();
            seedSpyro1Things(psx, [{ ...LIVE[0], type }]);
            expect(stateOf(psx)?.enemies).toEqual([]);
            psx.write(SPYRO1_RAM.level, 4, level?.number ?? 0);
            expect(stateOf(psx)?.enemies).toMatchObject([{ label: level?.name, boss: true, notes: `boss_${id}` }]);
        }
    });

    it('SPYRO1-31: the boss of two is one on the Map, from the first hit to the last, and none once he is beaten', () => {
        const toasty = spyro1Place('toasty');
        const [first, second] = [11, 51];
        /** The two of them among what else is there, by what each does and whether he is drawn. */
        const bossesOf = (one: { does: number }, two: { does: number; drawnFrom: number }) => {
            const psx = seedSpyro1Console();
            seedSpyro1Things(psx, Array.from({ length: 52 }, (_, i) => (i === first ? { ...LIVE[0], type: 314, ...one } : i === second ? { ...LIVE[0], type: 314, ...two } : { ...LIVE[1], does: 0x80 })));
            psx.write(SPYRO1_RAM.level, 4, toasty?.number ?? 0);
            return stateOf(psx)?.enemies?.map(({ id, label, boss }) => [id, label, boss]);
        };
        const [unseen, seen] = [0, 0x28];
        expect(bossesOf({ does: 0 }, { does: 0, drawnFrom: unseen })).toEqual([['thing_11', 'Toasty', true]]);
        /* the second hit: the first plays out his part while the second is up already */
        expect(bossesOf({ does: 11 }, { does: 11, drawnFrom: seen })).toEqual([['thing_51', 'Toasty', true]]);
        expect(bossesOf({ does: 98 }, { does: 20, drawnFrom: seen })).toEqual([['thing_51', 'Toasty', true]]);
        expect(bossesOf({ does: 98 }, { does: 0x80, drawnFrom: seen })).toEqual([]);
    });

    it('SPYRO1-31: one the game doesn’t draw yet isn’t on the Map', () => {
        const psx = seedSpyro1Console();
        seedSpyro1Things(psx, [{ ...LIVE[0], drawnFrom: 0 }, LIVE[3]]);
        expect(stateOf(psx)?.enemies?.map(({ id }) => id)).toEqual(['thing_1']);
    });

    it('SPYRO1-31: none are told while a level is loaded, when the list is no list', () => {
        const psx = seedSpyro1Console(SPYRO1_DOING.load);
        psx.writeU32(SPYRO1_RAM.things, 0);
        expect(stateOf(psx)).toMatchObject({ phase: 'loading', enemies: [] });
    });

    it.each([
        ['ends before it begins', -1, 0],
        ['is no whole number of things', 1, 1],
        ['is longer than any level’s', SPYRO1_THING_RECORD.most + 1, 0],
        ['is empty', 0, 0],
    ])('SPYRO1-31: gives no state of a list that %s', (_, count, more) => {
        const psx = seedSpyro1Console();
        expect(stateOf(psx)).not.toBeNull();
        psx.writeU32(SPYRO1_RAM.thingsEnd, 0x80100000 + SPYRO1_THING_RECORD.bytes * count + more);
        expect(stateOf(psx)).toBeNull();
    });

    it('SPYRO1-31: a level full of them fits a state', () => {
        expect(SPYRO1_THING_RECORD.most).toBeLessThanOrEqual(STATE_LIMITS.listEntries);
    });

    it('SPYRO1-30: every named kind’s card says how to beat it, under the name on its pin', () => {
        const [card] = spyro1FoeCards(MADE_HELD);
        if (card?.kind !== 'notes') throw new Error('no notes');
        const { actors } = ActorNotesFileSchema.parse(JSON.parse(card.json));
        expect(spyro1Pack.catalogue.actorNotes?.file).toBe(SPYRO1_FOES_FILE);
        for (const { name, tip } of SPYRO1_FOES.values()) expect(actors[actorLabelToSlug(name)]).toMatchObject({ name, tip });
        /* kinds of one name are one creature, with one card */
        const tips = new Map([...SPYRO1_FOES.values()].map(({ name, tip }) => [name, tip]));
        expect([...SPYRO1_FOES.values()].filter(({ name, tip }) => tips.get(name) !== tip)).toEqual([]);
    });

    it('SPYRO1-29: every boss’s card says how to beat him, and he is named once his level has been entered', () => {
        const facts = spyro1FoeFacts(MADE_HELD);
        const state = stateOf(seedSpyro1Console());
        if (!state) throw new Error('no state');
        for (const id of SPYRO1_BOSS_KINDS.keys()) {
            const card = facts[`boss_${id}`];
            if (!card) throw new Error(id);
            expect([card.name, (card.tip?.length ?? 0) > 60]).toEqual([spyro1Place(id)?.name, true]);
            expect([state, { ...state, flags: { ...state.flags, [`visited_${id}`]: true } }].map(at => actorNamed(card, at))).toEqual(['unmet', 'met']);
        }
    });

    it('SPYRO1-36: one is named, with its picture, once he has been in a level it is in, and nobody is before a game is going', () => {
        /* the shepherd is two kinds of thing by one name, the small hound is only ever where the big one is */
        const facts = spyro1FoeFacts(heldIn([['stone_hill', [113]], ['toasty', [349]], ['dark_passage', [50]], ['tree_tops', [121]]]));
        const state = stateOf(seedSpyro1Console());
        const title = stateOf(seedSpyro1Console(SPYRO1_DOING.title));
        if (!state || !title) throw new Error('no state');
        const at = (flags: Record<string, boolean>) => ['shepherd', 'small_dark_hound', 'ram'].map(key => actorNamed(facts[key] ?? {}, { ...state, flags }));
        const nowhere = Object.fromEntries(SPYRO1_PLACES.map(({ id }) => [`visited_${id}`, false]));
        expect([undefined, 'stone_hill', 'toasty', 'dark_passage'].map(been => at({ ...nowhere, ...(been ? { [`visited_${been}`]: true } : {}) }))).toEqual([
            ['unmet', 'unmet', 'unmet'], ['met', 'unmet', 'unmet'], ['met', 'unmet', 'unmet'], ['unmet', 'met', 'unmet'],
        ]);
        expect(Object.values(facts).filter(card => actorNamed(card, title) === 'met')).toEqual([]);
        /* nothing in the game tells who was met, so nobody is ticked */
        expect(Object.values(facts).filter(card => card.seenWhen !== undefined)).toEqual([]);
    });

    it('SPYRO1-36: the list has every one of them, and the bosses can be picked', () => {
        const facts = spyro1FoeFacts(MADE_HELD);
        expect(actorFilterEntryProblems(spyro1Pack.catalogue.actorNotes?.reference?.filters, { actors: facts })).toEqual([]);
        expect(Object.keys(facts)).toHaveLength(new Set([...SPYRO1_FOES.values()].map(({ name }) => name)).size + SPYRO1_BOSS_KINDS.size);
        expect(Object.entries(facts).filter(([, { filters }]) => filters?.kind?.includes('boss')).map(([key]) => key)).toEqual([...SPYRO1_BOSS_KINDS.keys()].map(id => `boss_${id}`));
    });

    it('SPYRO1-28: they can be picked by world and by who is a boss, and the list opens on his own world', () => {
        const filters = spyro1Pack.catalogue.actorNotes?.reference?.filters ?? [];
        const state = stateOf(seedSpyro1Console());
        if (!state) throw new Error('no state');
        const offeredAt = (locationId: string, flag: (id: string) => boolean) => {
            const at = { ...state, locationId, flags: Object.fromEntries(SPYRO1_PLACES.map(({ id }) => [`visited_${id}`, flag(id)])) };
            const offered = filters.map(({ choices }) => choices.filter(({ revealWhen }) => revealWhen === undefined || evaluate(revealWhen, at) === 'met'));
            const opensOn = filters.flatMap(({ startsOnHere }, i) => (startsOnHere ? (offered[i] ?? []).filter(choice => choicePlaces(choice).includes(locationId)) : []))[0];
            return { labels: offered.flat().map(({ label }) => label), opensOn: opensOn?.label };
        };
        const worlds = ['Artisans', 'Peace Keepers', 'Magic Crafters', 'Beast Makers', 'Dream Weavers', 'Gnorc Gnexus'];
        for (const { id, world } of SPYRO1_PLACES) expect(offeredAt(id, () => true), id).toEqual({ labels: [...worlds, 'Bosses'], opensOn: world });
        /* at the Everything level the app offers them all, whatever their condition */
        expect(filters.flatMap(({ choices }) => choices.map(({ label }) => label))).toEqual([...worlds, 'Bosses']);
        /* a world he hasn't been to isn't offered by name */
        expect(offeredAt('stone_hill', id => ['artisans', 'stone_hill'].includes(id)).labels).toEqual(['Artisans', 'Bosses']);
    });

    it('SPYRO1-28: one is in the world of its levels', () => {
        const facts = spyro1FoeFacts(heldIn([['artisans', [113]], ['stone_hill', [113]], ['toasty', [349, 314]], ['tree_tops', [101]]]));
        expect(['shepherd', 'boss_toasty', 'big_gnorc_on_his_hands'].map(key => facts[key]?.filters)).toEqual([
            { world: ['artisans'] }, { world: ['artisans'], kind: ['boss'] }, { world: ['beast_makers'] },
        ]);
    });

    it('SPYRO1-36: a card says where one is, and of several levels names only those he must have been to', () => {
        const whereIn = (levels: readonly string[]) => spyro1FoeFacts(heldIn(levels.map(level => [level, [113]] as const))).shepherd?.where;
        expect([['stone_hill'], ['artisans', 'stone_hill'], ['stone_hill', 'dark_hollow'], []].map(whereIn)).toEqual([['Stone Hill'], ['Artisans, and more of its levels'], ['More than one level of Artisans'], undefined]);
        expect(() => whereIn(['stone_hill', 'tree_tops'])).toThrow('two worlds');
        expect(spyro1FoeFacts(MADE_HELD).boss_toasty?.where).toEqual(['Toasty']);
    });

    it('SPYRO1-37: the mark of an enemy on the Map is its own picture, and a portal never shows who waits behind it', () => {
        const built = { actorNotes: spyro1FoeFacts(MADE_HELD), actors: new Set(Object.values(spyro1FoeFacts(MADE_HELD)).flatMap(({ picture }) => picture ?? [])) };
        const pictureOf = (pin: { label: string; kind: 'enemy' | 'exit'; notes?: string }) => findPinPicture({ id: 'a', ...pin }, built, { pinRules: [], locationId: 'artisans' })?.id;
        const live = (stateOf(seedSpyro1Console())?.enemies ?? []).map(({ label }) => pictureOf({ label, kind: 'enemy' }));
        expect(live).toEqual(['ram', 'shepherd']);
        expect(SPYRO1_DRAWN).toHaveLength(built.actors.size);
        for (const id of SPYRO1_BOSS_KINDS.keys()) {
            const level = spyro1Place(id);
            if (!level) throw new Error(id);
            expect([pictureOf({ label: level.name, kind: 'enemy', notes: spyro1BossKey(level) }), pictureOf({ label: level.name, kind: 'exit' })]).toEqual([`boss_${id}`, undefined]);
        }
    });
});

describe('Spyro the Dragon’s README', () => {
    it('SPYRO1-33: says under Caveats what no screen has shown yet', () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        const unseen = ['Enemies on the Map', 'How to beat an enemy', 'The story'];
        for (const topic of unseen) expect(caveatAbout(readme, topic), topic).toContain('(untested)');
        expect(caveatsIn(readme)).toHaveLength(unseen.length);
    });
});
