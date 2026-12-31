import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { readsThatDontAbort } from '../fake-psx.js';
import { SUIKODEN_BUILD, SUIKODEN_HERO_AT, SUIKODEN_MODE, SUIKODEN_NOT_PLAYING, SUIKODEN_RAM, SUIKODEN_SAVE } from './addresses.js';
import { FIGHTER_MAX, FIGURE, LOADED, LOST, WORLD_FIGURE, seedSuikodenConsole } from './console.fixtures.js';
import { SUIKODEN_ALL_GROUPS, SUIKODEN_TRACKED, type SuikodenEvidenceGroup } from './evidence.js';
import { SUIKODEN_JOINED_SET, SUIKODEN_MARKS_SET, SUIKODEN_MENUS_ID, SUIKODEN_MET_SET } from './places.js';
import { readSuikodenRaw } from './raw.js';
import { suikodenSource, suikodenSourceFor, suikodenState } from './source.js';

type Console = ReturnType<typeof seedSuikodenConsole>;
const stateOf = ({ memory }: Pick<Console, 'memory'>, tracked: ReadonlySet<SuikodenEvidenceGroup> = SUIKODEN_ALL_GROUPS) => {
    const raw = readSuikodenRaw(memory);
    return raw && suikodenState(raw, 1, tracked);
};
const known = (psx: Console) => {
    const state = stateOf(psx);
    guardNotNull(state, 'the console read as nothing');
    return state;
};
const without = (group: SuikodenEvidenceGroup): Set<SuikodenEvidenceGroup> => new Set([...SUIKODEN_ALL_GROUPS].filter(g => g !== group));

describe('SUIKO-01: nothing is shown live until a run has shown it', () => {
    it('gives what the run of 2026-12-31 showed, and nothing of what is held or who has joined', () => {
        const { memory } = seedSuikodenConsole();
        expect([...SUIKODEN_ALL_GROUPS].filter(g => !SUIKODEN_TRACKED.has(g))).toEqual(['items', 'joined']);
        const shipped = suikodenSource.createSession(memory)?.poll();
        expect(shipped).toMatchObject({ locationId: 'vb4', flags: { bagRead: false }, counters: { member1_hp: 308, potch: 123_456 } });
        expect(shipped).not.toHaveProperty('inventory');
        for (const unseen of ['stars', 'castle', 'item_82']) expect(shipped?.counters).not.toHaveProperty(unseen);
        expect(Object.keys(shipped?.flagSets ?? {})).toEqual([SUIKODEN_MARKS_SET]);
        expect(suikodenSourceFor(SUIKODEN_ALL_GROUPS).createSession(memory)?.poll()).toMatchObject({ locationId: 'vb4' });
        expect([...suikodenSource.supportedBuildIds.keys()]).toEqual([SUIKODEN_BUILD]);
    });

    it.each<[SuikodenEvidenceGroup, string]>([['potch', 'potch'], ['playtime', 'playtimeMs'], ['party', 'member1_hp'], ['items', 'item_82'], ['joined', 'stars']])(
        'leaves %s out while no run has shown it', (group, counter) => {
            expect(known(seedSuikodenConsole()).counters?.[counter]).toBeTypeOf('number');
            const state = stateOf(seedSuikodenConsole(), without(group));
            expect(state).not.toBeNull();
            expect(state?.counters?.[counter]).toBeUndefined();
        });

    it('gives no list of what is held while a part of it isn’t read, and no place on the Map while that isn’t', () => {
        for (const group of ['items', 'party', 'joined'] as const) {
            const state = stateOf(seedSuikodenConsole(), without(group));
            expect(state).toMatchObject({ flags: { bagRead: false } });
            expect(state?.inventory).toBeUndefined();
        }
        expect(stateOf(seedSuikodenConsole(), without('position'))).toMatchObject({ locationId: 'vb4', position: null });
        expect(stateOf(seedSuikodenConsole(SUIKODEN_MODE.world), without('worldMap'))).toMatchObject({ locationId: 'world-b', position: null });
        expect(stateOf(seedSuikodenConsole(SUIKODEN_MODE.fight), without('fight'))?.counters).toMatchObject({ member1_hp: 308 });
        expect(stateOf(seedSuikodenConsole(), without('marks'))?.flagSets).not.toHaveProperty(SUIKODEN_MARKS_SET);
    });
});

describe('SUIKO-02: what is read, and from where', () => {
    it('reads the place, its screen, the hero there and which way he looks', () => {
        expect(known(seedSuikodenConsole())).toMatchObject({ phase: 'in_stage', locationId: 'vb4', position: { x: 41, y: 0, z: 23, headingDeg: 90, roomId: 2 } });
    });

    it('reads the party in the order it stands in, with an empty place left empty', () => {
        const { counters } = known(seedSuikodenConsole());
        expect(counters).toMatchObject({
            member1_who: 8, member1_level: 10, member1_hp: 308, member1_maxHp: 408, member1_magic1: 4, member1_magic4: 1, member1_weapon: 5, member1_head: 1, member1_shield: 67,
            member3_who: 2, member3_head: 3, member4_who: 6, member4_level: 13, potch: 123_456, playtimeMs: 161_000, castle: 2,
        });
        for (const empty of [2, 5, 6]) expect(counters).not.toHaveProperty(`member${empty}_who`);
        expect(counters).not.toHaveProperty('member1_body');
    });

    it('SUIKO-05: holds the bag, the vault and what everyone with us carries or wears, and nothing a slot only remembers', () => {
        const { inventory, counters } = known(seedSuikodenConsole());
        /* the hero, Gremio, Pahn and Gen: a helmet each, a shield each, six Medicines each; not Viktor, who is gone */
        expect(inventory).toEqual(['item_1', 'item_3', 'item_4', 'item_5', 'item_25', 'item_67', 'item_82', 'item_90', 'item_114']);
        expect(counters).toMatchObject({ item_25: 24, item_67: 4, item_82: 1, item_114: 4 });
    });

    it('SUIKO-06: counts who has joined and not gone, and knows who was ever with us', () => {
        const { counters, flagSets } = known(seedSuikodenConsole());
        expect(counters?.stars).toBe(2);
        const met = flagSets?.[SUIKODEN_MET_SET]?.flatMap((is, who) => (is === 1 ? [who] : []));
        expect(met).toEqual([2, 6, 8, 20, 35]);
        expect(flagSets?.[SUIKODEN_JOINED_SET]).toHaveLength(110);
        expect(flagSets?.[SUIKODEN_MARKS_SET]?.[170]).toBe(0b100);
        const psx = seedSuikodenConsole();
        psx.write(SUIKODEN_RAM.save + SUIKODEN_SAVE.behind, 1, 50);
        expect(known(psx).flagSets?.[SUIKODEN_MET_SET]?.[50]).toBe(1);
    });

    it.each([[0, 180], [1, 0], [2, 270], [3, 90]])('looks the way his figure is drawn, in a place and on the World Map: %i', (drawn, headingDeg) => {
        const place = seedSuikodenConsole();
        place.write(FIGURE, 1, drawn);
        expect(known(place).position).toMatchObject({ headingDeg });
        const world = seedSuikodenConsole(SUIKODEN_MODE.world);
        world.write(WORLD_FIGURE, 1, drawn);
        expect(known(world).position).toMatchObject({ headingDeg });
    });

    it('reads the World Map in its own tiles', () => {
        expect(known(seedSuikodenConsole(SUIKODEN_MODE.world))).toMatchObject({ locationId: 'world-b', position: { x: 60.5, z: 68.5, headingDeg: 270, roomId: 0 } });
    });

    it('is where it was as a game is loaded, before anything has run', () => {
        expect(known(seedSuikodenConsole(SUIKODEN_MODE.justBegun))).toMatchObject({ locationId: 'vb4', position: { x: 41 } });
    });
});

describe('SUIKO-07: a fight is where it began, with the health it has', () => {
    it('has each one’s health by the record they were made from', () => {
        const state = known(seedSuikodenConsole(SUIKODEN_MODE.fight));
        expect(state).toMatchObject({ locationId: 'vb4', flags: { inBattle: true }, position: { x: 71, z: 81, roomId: 2 } });
        expect(state.counters).toMatchObject({ member1_hp: 308 - LOST, member3_hp: 302 - LOST, member4_hp: 306 - LOST, member1_maxHp: 408 });
    });

    it('has the record’s while the fight is still being set up', () => {
        const early = seedSuikodenConsole(SUIKODEN_MODE.fight);
        early.write(FIGHTER_MAX, 2, 0);
        expect(known(early).counters).toMatchObject({ member1_hp: 308 - LOST, member3_hp: 302, member4_hp: 306 - LOST });
        const none = seedSuikodenConsole(SUIKODEN_MODE.fight);
        none.writeU32(SUIKODEN_RAM.fight, 0);
        expect(known(none).counters).toMatchObject({ member1_hp: 308 });
    });

    it('begun on the World Map, stays on it', () => {
        const psx = seedSuikodenConsole(SUIKODEN_MODE.fight);
        psx.write(SUIKODEN_RAM.save + SUIKODEN_SAVE.onWorld, 1, 1);
        expect(known(psx)).toMatchObject({ locationId: 'world-b', position: { x: 60.5, z: 68.5, headingDeg: 180, roomId: 0 } });
        expect(stateOf(psx, without('worldMap'))).toMatchObject({ locationId: 'world-b', position: null });
    });
});

describe('SUIKO-03: what can’t be read, or isn’t known, is no state', () => {
    it.each([['a place', SUIKODEN_MODE.area], ['the World Map', SUIKODEN_MODE.world], ['a fight', SUIKODEN_MODE.fight]])('stops at any read that fails, in %s', (_, mode) => {
        const { memory } = seedSuikodenConsole(mode);
        const { reads, survivors } = readsThatDontAbort(memory, m => stateOf({ memory: m }));
        expect(reads.length).toBeGreaterThan(5);
        expect(survivors.map(a => a.toString(16))).toEqual([]);
    });

    it('is nothing where the running program, the mode or the place isn’t one of the game’s', () => {
        const program = seedSuikodenConsole();
        program.writeU32(SUIKODEN_RAM.running, 0x800c0000);
        const mode = seedSuikodenConsole();
        mode.writeU32(SUIKODEN_RAM.save + SUIKODEN_SAVE.mode, 77);
        const place = seedSuikodenConsole();
        place.write(SUIKODEN_RAM.save + SUIKODEN_SAVE.area, 1, 200);
        const person = seedSuikodenConsole();
        person.write(SUIKODEN_RAM.save + SUIKODEN_SAVE.people, 1, 99);
        for (const psx of [program, mode, place, person]) expect(stateOf(psx)).toBeNull();
    });

    it('has the hero nowhere while the screen he is going to isn’t there yet', () => {
        const other = seedSuikodenConsole();
        other.write(SUIKODEN_RAM.save + SUIKODEN_SAVE.screen, 1, 3);
        expect(known(other)).toMatchObject({ locationId: 'vb4', position: null });
        const file = seedSuikodenConsole();
        file.write(LOADED, 2, 102);
        expect(known(file).position).toBeNull();
        /* seen on the PC: for a second after a save is loaded, all of this is nought */
        const early = seedSuikodenConsole();
        early.write(SUIKODEN_RAM.hero, 2, 0);
        expect(known(early)).toMatchObject({ locationId: 'vb4', position: null });
        const undrawn = seedSuikodenConsole();
        undrawn.writeU32(SUIKODEN_RAM.hero + SUIKODEN_HERO_AT.figure, 0);
        expect(known(undrawn)).toMatchObject({ locationId: 'vb4', position: null });
    });

    it('is the title, with nothing of a game, before one is begun', () => {
        for (const routine of SUIKODEN_NOT_PLAYING) {
            const psx = seedSuikodenConsole();
            psx.writeU32(SUIKODEN_RAM.running, routine);
            expect(stateOf(psx)).toEqual({ phase: 'title', provenance: { source: 'ram', asOf: 1 }, locationId: SUIKODEN_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} });
        }
    });

    it('is a scene when the game is over, or its last film runs', () => {
        expect(known(seedSuikodenConsole(SUIKODEN_MODE.over))).toMatchObject({ phase: 'cutscene', position: null });
        const film = seedSuikodenConsole();
        film.write(SUIKODEN_RAM.save + SUIKODEN_SAVE.zone, 1, 11);
        film.write(SUIKODEN_RAM.save + SUIKODEN_SAVE.area, 1, 9);
        expect(known(film)).toMatchObject({ phase: 'cutscene', locationId: SUIKODEN_MENUS_ID });
    });
});
