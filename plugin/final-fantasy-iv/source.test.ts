import { evaluate, guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import { FFIV_BUILD, FFIV_FIGHT, FFIV_MEMBER, FFIV_RUNNING, FFIV_SAVE } from './addresses.js';
import { LOST, seedFfivConsole } from './console.fixtures.js';
import { FFIV_ALL_GROUPS, FFIV_TRACKED, type FfivEvidenceGroup } from './evidence.js';
import { ffivOwns } from './marks.js';
import { FFIV_CHESTS_SET, FFIV_EVENTS_SET, FFIV_MENUS_ID, FFIV_OWNED_SET } from './places.js';
import { readFfivRaw } from './raw.js';
import { ffivSource, ffivSourceFor, ffivState } from './source.js';
import { FFIV_LEARNERS, FFIV_SPELL_COUNT, FFIV_SPELLS_SET, ffivKnows, ffivSpellMarks } from './spells.js';

type Console = Pick<ReturnType<typeof seedFfivConsole>, 'memory'>;
const stateOf = ({ memory }: Console, tracked: ReadonlySet<FfivEvidenceGroup> = FFIV_ALL_GROUPS) => {
    const raw = readFfivRaw(memory);
    return raw && ffivState(raw, 1, tracked);
};
const known = (psx: Console) => {
    const state = stateOf(psx);
    guardNotNull(state, 'the console read as nothing');
    return state;
};
const without = (group: FfivEvidenceGroup): Set<FfivEvidenceGroup> => new Set([...FFIV_ALL_GROUPS].filter(g => g !== group));

describe('FF4-01: nothing is shown live until a run has shown it', () => {
    it('ships the groups the README names a run for', () => {
        expect([...FFIV_ALL_GROUPS].filter(g => !FFIV_TRACKED.has(g))).toEqual([]);
        const { memory } = seedFfivConsole();
        expect(ffivSourceFor(FFIV_ALL_GROUPS).createSession(memory)?.poll()).toMatchObject({ locationId: 'dwarven-castle' });
        expect([...ffivSource.supportedBuildIds.keys()]).toEqual([FFIV_BUILD]);
    });

    it.each<[FfivEvidenceGroup, string]>([['gil', 'gil'], ['playtime', 'playtimeMs'], ['party', 'member3_hp'], ['items', 'item_206']])('leaves %s out while no run has shown it', (group, counter) => {
        expect(known(seedFfivConsole()).counters?.[counter]).toBeTypeOf('number');
        const state = stateOf(seedFfivConsole(), without(group));
        expect(state).not.toBeNull();
        expect(state?.counters?.[counter]).toBeUndefined();
    });

    it('has no place on a map, no marks and no bag while those aren’t shown', () => {
        expect(stateOf(seedFfivConsole(), without('place'))).toBeNull();
        expect(stateOf(seedFfivConsole(), without('position'))).toMatchObject({ locationId: 'dwarven-castle', position: null });
        expect(stateOf(seedFfivConsole({ world: 0 }), without('worldMap'))).toMatchObject({ locationId: 'overworld', position: null });
        expect(stateOf(seedFfivConsole({ running: FFIV_RUNNING.fight }), without('fight'))?.counters).toMatchObject({ member3_hp: 300 });
        expect(Object.keys(stateOf(seedFfivConsole(), without('events'))?.flagSets ?? {})).toEqual([FFIV_CHESTS_SET, FFIV_OWNED_SET, FFIV_SPELLS_SET]);
        expect(Object.keys(stateOf(seedFfivConsole(), without('chests'))?.flagSets ?? {})).toEqual([FFIV_EVENTS_SET, FFIV_OWNED_SET, FFIV_SPELLS_SET]);
        expect(Object.keys(stateOf(seedFfivConsole(), without('spells'))?.flagSets ?? {})).toEqual([FFIV_EVENTS_SET, FFIV_CHESTS_SET, FFIV_OWNED_SET]);
        const noBag = stateOf(seedFfivConsole(), without('items'));
        expect(noBag).toMatchObject({ flags: { bagRead: false } });
        expect(noBag?.inventory).toBeUndefined();
        expect(noBag?.flagSets).not.toHaveProperty(FFIV_OWNED_SET);
        expect(stateOf(seedFfivConsole(), without('party'))?.flagSets).not.toHaveProperty(FFIV_OWNED_SET);
    });
});

describe('FF4-02: what is read, and from where', () => {
    it('reads the place, the square there and which way the party looks', () => {
        expect(known(seedFfivConsole())).toMatchObject({ phase: 'in_stage', locationId: 'dwarven-castle', position: { x: 12.5, y: 0, z: 34.5, headingDeg: 270, roomId: 0x12a } });
        expect(known(seedFfivConsole({ map: 0x2a }))).toMatchObject({ locationId: 'castle-baron', position: { roomId: 0x2a } });
    });

    it.each([[0, 'overworld'], [1, 'underworld'], [2, 'moon']])('reads world %i as %s, whatever place was left for it', (world, locationId) => {
        expect(known(seedFfivConsole({ world }))).toMatchObject({ phase: 'in_stage', locationId, position: { x: 12.5, z: 34.5, roomId: 0 } });
    });

    it('reads the five in the menu’s order, not the one they are kept in, with an empty place left empty', () => {
        const { counters } = known(seedFfivConsole());
        expect(counters).toMatchObject({
            member3_who: 1, member3_level: 10, member3_hp: 300, member3_maxHp: 400, member3_mp: 50, member3_maxMp: 90, member3_experience: 70_000,
            member3_right: 43, member3_head: 114, member3_body: 142, member3_arms: 171, member5_who: 3, member5_left: 97, member4_who: 11, gil: 123_456, playtimeMs: 0x11234 * 1000,
        });
        for (const absent of ['member3_left', 'member1_who', 'member1_hp', 'member2_who']) expect(counters).not.toHaveProperty(absent);
    });

    it('FF4-05: holds what is in the bag, a thing in two places once, and neither an empty place nor what sorts it', () => {
        const { inventory, counters } = known(seedFfivConsole());
        expect(inventory).toEqual(['item_206', 'item_236']);
        expect(counters).toMatchObject({ item_206: 6, item_236: 1 });
        expect(Object.keys(counters ?? {}).filter(id => id.startsWith('item_'))).toHaveLength(2);
    });

    it('gives the game’s own marks, of what has happened and of chests', () => {
        const { flagSets } = known(seedFfivConsole());
        expect(flagSets?.[FFIV_EVENTS_SET]).toEqual(Array.from({ length: 32 }, (_, i) => (i === 2 ? 0b10000 : 0)));
        expect(flagSets?.[FFIV_CHESTS_SET]).toEqual(Array.from({ length: 64 }, (_, i) => (i === 5 ? 0b100 : 0)));
    });

    it('FF4-15: counts the chests opened, and none for a mark no chest has', () => {
        const psx = seedFfivConsole();
        expect(known(psx).counters).toMatchObject({ chestsOpened: 1 });
        /* 48 is a chest and 49 is none; 425 is the last, and 426 is past it */
        psx.put(FFIV_SAVE.chests + 6, 1, 0b11);
        psx.put(FFIV_SAVE.chests + 53, 1, 0b110);
        expect(known(psx).counters).toMatchObject({ chestsOpened: 3 });
    });

    it('FF4-16: knows whose list a spell is in, wherever in it, and counts those the lists tell of', () => {
        const psx = seedFfivConsole();
        const [CURE1, ODIN, FLAME] = [0x0e, 0x3c, 0x42];
        psx.put(FFIV_SAVE.spells + 23, 1, CURE1);
        psx.put(FFIV_SAVE.spells + 4 * 24 + 2, 1, ODIN);
        /* the first twin's list: nobody the lists tell of */
        psx.put(FFIV_SAVE.spells + 8 * 24, 1, FLAME);
        const state = known(psx);
        const holds = (list: number, spell: number) => evaluate(ffivKnows(list, spell), state);
        expect([holds(0, CURE1), holds(4, ODIN), holds(7, CURE1), holds(12, FLAME), holds(8, FLAME)]).toEqual(['met', 'met', 'unmet', 'unmet', 'met']);
        expect(state.counters).toMatchObject({ spellsKnown: 2 });
        const all = Array.from({ length: 13 }, (_, list) => FFIV_LEARNERS.find(l => l.list === list)?.spells ?? []);
        expect(ffivSpellMarks(all).known).toBe(FFIV_SPELL_COUNT);
    });

    it('FF4-14: has a mark for what is in the bag, and for what somebody wears', () => {
        const state = known(seedFfivConsole());
        /* in the bag; in a hand; a head's; in nobody's hand */
        expect([206, 97, 114, 63].map(item => evaluate(ffivOwns(item), state))).toEqual(['met', 'met', 'met', 'unmet']);
    });
});

describe('FF4-06: a fight is where it began, with the health it has', () => {
    it('has the fight’s own health and magic, and the record’s most', () => {
        const state = known(seedFfivConsole({ running: FFIV_RUNNING.fight }));
        expect(state).toMatchObject({ locationId: 'dwarven-castle', flags: { inBattle: true }, position: { x: 12.5, roomId: 0x12a } });
        expect(state.counters).toMatchObject({ member3_hp: 300 - LOST, member3_mp: 50 - LOST, member3_maxHp: 400, member5_hp: 302 - LOST });
        expect(known(seedFfivConsole()).flags).toEqual({ bagRead: true, inBattle: false });
    });

    it('has the record’s for whoever the fight hasn’t set up yet', () => {
        const psx = seedFfivConsole({ running: FFIV_RUNNING.fight });
        psx.put(FFIV_FIGHT.from + FFIV_MEMBER.maxHp, 2, 0);
        psx.put(FFIV_FIGHT.from + 2 * FFIV_FIGHT.bytes, 1, 0);
        expect(known(psx).counters).toMatchObject({ member3_hp: 300, member5_hp: 302, member4_hp: 304 - LOST });
    });
});

describe('FF4-03: what can’t be read, or isn’t known, is no state', () => {
    it.each([['a place', {}], ['a world', { world: 1 }], ['a fight', { running: FFIV_RUNNING.fight }]])('stops at any read that fails, in %s', (_, where) => {
        const { memory } = seedFfivConsole(where);
        const { reads, survivors } = readsThatDontAbort(memory, m => stateOf({ memory: m }));
        expect(reads.length).toBeGreaterThan(2);
        expect(survivors.map(a => a.toString(16))).toEqual([]);
    });

    it('is nothing where the part that runs, the world or the map isn’t one of the game’s', () => {
        expect(stateOf(seedFfivConsole({ running: 0x44 }))).toBeNull();
        expect(stateOf(seedFfivConsole({ world: 4 }))).toBeNull();
        expect(stateOf(seedFfivConsole({ map: 0x17e }))).toBeNull();
        expect(stateOf(seedFfivConsole({ map: 0x1f0 }))).toBeNull();
    });

    it('is the title, with nothing of a game, while no game is begun', () => {
        const title = { phase: 'title', provenance: { source: 'ram', asOf: 1 }, locationId: FFIV_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} };
        expect(stateOf(consolePsx(FFIV_BUILD))).toEqual(title);
        /* behind the title somebody is in the party already, and only what every game has in its bag is missing */
        const behind = seedFfivConsole();
        behind.put(FFIV_SAVE.bag + 8, 2, 0);
        expect(stateOf(behind)).toEqual(title);
        behind.put(FFIV_SAVE.bag + 8, 1, 255);
        expect(stateOf(behind)?.phase).toBe('in_stage');
    });

    it('is a scene on a map only a scene goes to, and while the game’s own film runs', () => {
        for (const psx of [seedFfivConsole({ map: 0x0c0 }), seedFfivConsole({ running: FFIV_RUNNING.scene })]) expect(known(psx)).toMatchObject({ phase: 'cutscene', locationId: FFIV_MENUS_ID, position: null });
    });
});
