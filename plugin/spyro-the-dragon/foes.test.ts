import { ActorNotesFileSchema, actorLabelToSlug, evaluate, STATE_LIMITS } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { caveatAbout, caveatsIn, readReadme } from '../readme-sections.js';
import { SPYRO1_DOING, SPYRO1_RAM, SPYRO1_THING_RECORD } from './addresses.js';
import { LIVE, seedSpyro1Console, seedSpyro1Things } from './console.fixtures.js';
import { spyro1FoeCards, spyro1FoeFacts, SPYRO1_FOES_FILE } from './foe-notes.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { spyro1Pack } from './pack.js';
import { SPYRO1_BOSS_KINDS, spyro1Place } from './places.js';
import { readSpyro1Raw } from './raw.js';
import { spyro1State } from './source.js';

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
            expect(stateOf(psx)?.enemies).toMatchObject([{ label: level?.name, boss: true }]);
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
        const [card] = spyro1FoeCards();
        if (card?.kind !== 'notes') throw new Error('no notes');
        const { actors } = ActorNotesFileSchema.parse(JSON.parse(card.json));
        expect(spyro1Pack.catalogue.actorNotes?.file).toBe(SPYRO1_FOES_FILE);
        for (const { name, tip } of SPYRO1_FOES.values()) expect(actors[actorLabelToSlug(name)]).toMatchObject({ name, tip });
        /* kinds of one name are one creature, with one card */
        const tips = new Map([...SPYRO1_FOES.values()].map(({ name, tip }) => [name, tip]));
        expect([...SPYRO1_FOES.values()].filter(({ name, tip }) => tips.get(name) !== tip)).toEqual([]);
    });

    it('SPYRO1-29: every boss’s card says how to beat him, and he is named once his level has been entered', () => {
        const facts = spyro1FoeFacts();
        const state = stateOf(seedSpyro1Console());
        if (!state) throw new Error('no state');
        for (const id of SPYRO1_BOSS_KINDS.keys()) {
            const card = facts[actorLabelToSlug(spyro1Place(id)?.name ?? '')];
            expect(card?.tip?.length).toBeGreaterThan(60);
            expect(card?.seenWhen && evaluate(card.seenWhen, state)).toBe('unmet');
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
