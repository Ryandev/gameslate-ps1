import { describe, expect, it } from 'vitest';
import { SUIKODEN2_BEEN, SUIKODEN2_MODE, SUIKODEN2_SAVE } from './addresses.js';
import { BEHIND, FIELD, FOUGHT_WITH, HERO, LEFT, MEMBER, seedSuikoden2Console } from './console.fixtures.js';
import { SUIKODEN2_ALL_GROUPS, SUIKODEN2_TRACKED, type Suikoden2EvidenceGroup } from './evidence.js';
import { SUIKODEN2_CALLS_SET, SUIKODEN2_JOINED_SET, SUIKODEN2_MARKS_SET, SUIKODEN2_MENUS_ID, SUIKODEN2_MET_SET, SUIKODEN2_TAKEN_SET, SUIKODEN2_TOWNS_SET } from './places.js';
import { readSuikoden2Raw } from './raw.js';
import { SUIKODEN2_CALL, SUIKODEN2_TOWN } from './recruits.js';
import { suikoden2Source, suikoden2State } from './source.js';

type Console = ReturnType<typeof seedSuikoden2Console>;
const stateOf = (psx: Console, tracked: ReadonlySet<Suikoden2EvidenceGroup> = SUIKODEN2_ALL_GROUPS) => {
    const raw = readSuikoden2Raw(psx.memory);
    const state = raw && suikoden2State(raw, 1, tracked);
    if (!state) throw new Error('the console gave no state');
    return state;
};
const without = (group: Suikoden2EvidenceGroup): Set<Suikoden2EvidenceGroup> => new Set([...SUIKODEN2_ALL_GROUPS].filter(g => g !== group));

describe('SUIKO2-07: nothing is shown live until a run has shown it', () => {
    it('gives what the runs of 2026-12-31 showed, and not what no screen says', () => {
        expect([...SUIKODEN2_ALL_GROUPS].filter(g => !SUIKODEN2_TRACKED.has(g))).toEqual(['asked']);
        const shipped = suikoden2Source.createSession(seedSuikoden2Console().memory)?.poll();
        expect(shipped).toMatchObject({ locationId: 've02', position: { x: 40, y: 0, z: 22, headingDeg: 90, roomId: 1 }, counters: { member1_hp: 301, potch: 123_456, stars: 2 } });
        expect(Object.keys(shipped?.flagSets ?? {}).sort()).toEqual([SUIKODEN2_CALLS_SET, SUIKODEN2_JOINED_SET, SUIKODEN2_MARKS_SET, SUIKODEN2_MET_SET, SUIKODEN2_TAKEN_SET, SUIKODEN2_TOWNS_SET].sort());
    });

    it('leaves each group out by itself', () => {
        const all = stateOf(seedSuikoden2Console());
        expect(all.counters).toMatchObject({ stars: 2, castle: 2, playtimeMs: 7_384_000, member3_level: 32 });
        expect(all.counters).not.toHaveProperty('member2_who');
        const lacks: readonly [Suikoden2EvidenceGroup, string][] = [['potch', 'potch'], ['playtime', 'playtimeMs'], ['party', 'member1_hp'], ['joined', 'stars'], ['castle', 'castle']];
        for (const [group, counter] of lacks) expect(stateOf(seedSuikoden2Console(), without(group)).counters, counter).not.toHaveProperty(counter);
        expect(stateOf(seedSuikoden2Console(), without('position')).position).toBeNull();
        for (const [group, set] of [['marks', SUIKODEN2_MARKS_SET], ['taken', SUIKODEN2_TAKEN_SET], ['towns', SUIKODEN2_TOWNS_SET]] as const) expect(stateOf(seedSuikoden2Console(), without(group)).flagSets, set).not.toHaveProperty(set);
        for (const group of ['marks', 'towns', 'joined', 'castle', 'party'] as const) expect(stateOf(seedSuikoden2Console(), without(group)).flagSets, group).not.toHaveProperty(SUIKODEN2_CALLS_SET);
        const world = seedSuikoden2Console();
        world.writeBytes(FIELD, Uint8Array.from([0, 12, 4, 0]));
        expect(stateOf(world)).toMatchObject({ locationId: 'world-e', position: { x: 40 } });
        expect(stateOf(world, without('worldMap')).position).toBeNull();
    });

    it('SUIKO2-11: has somebody wait, and never says they can join, while what they ask for isn’t given', () => {
        /* Banner’s inn: come to, its turn of the story come, and well liked */
        const psx = seedSuikoden2Console();
        psx.write(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.towns + SUIKODEN2_TOWN.banner, 1, SUIKODEN2_BEEN);
        psx.write(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.marks + 14, 1, 128);
        psx.write(SUIKODEN2_SAVE.from + SUIKODEN2_SAVE.liking + 39, 1, 5);
        const callOf = (tracked: ReadonlySet<Suikoden2EvidenceGroup>): number | undefined => stateOf(psx, tracked).flagSets?.[SUIKODEN2_CALLS_SET]?.[39];
        expect(callOf(SUIKODEN2_ALL_GROUPS)).toBe(SUIKODEN2_CALL.ready);
        expect(callOf(without('asked'))).toBe(SUIKODEN2_CALL.waits);
    });

    it('keeps the place through a fight, with the health of the fight or none', () => {
        const fight = seedSuikoden2Console(SUIKODEN2_MODE.fight);
        expect(stateOf(fight)).toMatchObject({ locationId: 've02', position: { x: 40 }, flags: { inBattle: true }, counters: { member1_hp: FOUGHT_WITH.hero } });
        expect(stateOf(fight, without('fight')).counters).not.toHaveProperty('member1_hp');
        expect(stateOf(seedSuikoden2Console())).toMatchObject({ flags: { inBattle: false } });
    });

    it('is the title there, and nothing in a place that isn’t known', () => {
        expect(stateOf(seedSuikoden2Console(SUIKODEN2_MODE.title))).toMatchObject({ phase: 'title', locationId: SUIKODEN2_MENUS_ID, position: null });
        const psx = seedSuikoden2Console();
        psx.writeBytes(FIELD, Uint8Array.from([0, 9, 90, 0]));
        expect(suikoden2Source.createSession(psx.memory)?.poll()).toBeNull();
    });
});

describe('SUIKO2-10: who has joined, and whom the player has met', () => {
    it('counts who is with us, and knows who was, who walks along, and who has said their name where they can be asked', () => {
        const { flagSets, counters } = stateOf(seedSuikoden2Console());
        expect(counters?.stars).toBe(2);
        expect(flagSets?.[SUIKODEN2_JOINED_SET]).toHaveLength(123);
        /* 12 has a name in the game's own list, and hasn't come: the story brings them */
        expect(flagSets?.[SUIKODEN2_MET_SET]?.flatMap((is, who) => (is === 1 ? [who] : []))).toEqual([HERO, 4, MEMBER, LEFT, BEHIND]);
    });
});
