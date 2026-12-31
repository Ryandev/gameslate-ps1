import type { GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import { SPYRO1_BUILDS, SPYRO1_DOING, SPYRO1_RAM, SPYRO1_TAKEN_BYTES } from './addresses.js';
import { COUNTS, HILL, seedSpyro1Console, STANDS, TAKEN, type Console } from './console.fixtures.js';
import { SPYRO1_BOSS_THINGS, SPYRO1_PLACES, spyro1Over } from './places.js';
import { readSpyro1Raw } from './raw.js';
import { spyro1Heading, spyro1Source } from './source.js';

const poll = ({ memory }: Pick<Console, 'memory'>): GameState | null => {
    const session = spyro1Source.createSession(memory);
    if (!session) throw new Error('no session');
    return session.poll();
};
function stateOf(psx: Console = seedSpyro1Console()): GameState {
    const state = poll(psx);
    if (!state) throw new Error('no state');
    return state;
}

describe('Spyro the Dragon: what is read', () => {
    it('SPYRO1-01: gives the level, his place and facing, and what is found', () => {
        const { phase, locationId, position, counters, flags } = stateOf();
        expect([phase, locationId]).toEqual(['in_stage', 'stone_hill']);
        /* north is up on the Map, so what is further north has a smaller z */
        expect(position).toEqual({ x: 50, y: 9, z: -30, headingDeg: 0, roomId: HILL.number });
        expect(counters).toMatchObject({ treasure: COUNTS.treasure, dragons: COUNTS.dragons, eggs: COUNTS.eggs, lives: COUNTS.lives, sparx: COUNTS.sparx, key: 1, height: STANDS.z });
        expect(flags).toMatchObject({ keyHeld: true, gameOver: false });
    });

    it.each([[0, 90], [1024, 0], [2048, 270], [3072, 180], [512, 45]])('SPYRO1-01: a facing of %i is %i degrees from north', (facing, heading) => {
        expect(spyro1Heading(facing)).toBe(heading);
    });

    it('SPYRO1-02: counts what is found in each level he has been in, the one he is in included, and names no other', () => {
        const { counters = {}, flags } = stateOf();
        expect(counters).toMatchObject({ treasure_stone_hill: COUNTS.inHill, treasure_stone_hill_most: COUNTS.hillMost, dragons_stone_hill: 3, dragons_stone_hill_most: COUNTS.dragonsMost, eggs_stone_hill: 1, eggs_stone_hill_most: 1, treasure_artisans: 12, treasure_artisans_most: 100 });
        /* a level with none of a kind has no count of it */
        expect(counters).not.toHaveProperty('eggs_artisans');
        expect(counters).not.toHaveProperty('dragons_sunny_flight');
        expect(Object.keys(counters).filter(id => id.includes('dark_hollow'))).toEqual([]);
        expect([flags.visited_artisans, flags.visited_stone_hill, flags.visited_dark_hollow]).toEqual([true, true, false]);
    });

    it('SPYRO1-20: a level is over once he came home from it, or has all of it, a flight once it has paid', () => {
        const over = (psx: Console): string[] => Object.entries(stateOf(psx).flags).flatMap(([flag, on]) => (on && flag.startsWith('over_') ? [flag] : []));
        const psx = seedSpyro1Console();
        expect(over(psx)).toEqual([]);
        psx.write(SPYRO1_RAM.exited + 2, 1, 1);
        psx.write(SPYRO1_RAM.treasureIn + 4 * 5, 4, 50);
        expect(over(psx)).toEqual(['over_dark_hollow', 'over_sunny_flight']);
        /* all of the hill but one dragon, then that one too */
        psx.write(SPYRO1_RAM.treasureIn + 4 * HILL.at, 4, COUNTS.hillMost);
        expect(over(psx)).not.toContain('over_stone_hill');
        psx.write(SPYRO1_RAM.dragonsIn + 4 * HILL.at, 4, COUNTS.dragonsMost);
        expect(over(psx)).toContain('over_stone_hill');
        expect(Object.keys(stateOf(psx).flags)).not.toContain('over_artisans');
    });

    it('SPYRO1-20: the levels that open the last world’s gates are over by the whirlwind alone, as the gates are', () => {
        for (const id of ['gnorc_cove', 'twilight_harbor']) {
            const [level, psx] = [SPYRO1_PLACES.find(p => p.id === id), seedSpyro1Console()];
            if (!level) throw new Error(id);
            for (const [has, most, bytes] of [['treasureIn', 'treasureMost', 2], ['dragonsIn', 'dragonsMost', 1]] as const) {
                psx.write(SPYRO1_RAM[most] + bytes * level.at, bytes, 4);
                psx.write(SPYRO1_RAM[has] + 4 * level.at, 4, 4);
            }
            expect(stateOf(psx).flags[spyro1Over(level)]).toBe(false);
            psx.write(SPYRO1_RAM.exited + level.at, 1, 1);
            expect(stateOf(psx).flags[spyro1Over(level)]).toBe(true);
        }
    });

    it('SPYRO1-20: a boss is over by the mark on what he carried, not by who came home from his level', () => {
        /* The one given up at the last hit, by the disc's list and the hits in open-spyro's code: Toasty gives up another, 11, at the second of his three. */
        expect([...SPYRO1_BOSS_THINGS]).toEqual([['toasty', 51], ['doctor_shemp', 2], ['blowhard', 11], ['metalhead', 34], ['jacques', 42], ['gnasty_gnorc', 0]]);
        for (const boss of SPYRO1_PLACES.filter(({ kind }) => kind === 'boss')) {
            const psx = seedSpyro1Console();
            psx.write(SPYRO1_RAM.exited + boss.at, 1, 1);
            expect([boss.id, stateOf(psx).flags[spyro1Over(boss)]]).toEqual([boss.id, false]);
            const thing = SPYRO1_BOSS_THINGS.get(boss.id) ?? -1;
            psx.write(SPYRO1_RAM.taken + SPYRO1_TAKEN_BYTES * boss.at + (thing >> 3), 1, 1 << (thing & 7));
            expect([boss.id, stateOf(psx).flags[spyro1Over(boss)]]).toEqual([boss.id, true]);
        }
    });

    it('SPYRO1-03: gives the bit of each thing taken, by level', () => {
        const taken = stateOf().flagSets?.taken ?? [];
        expect(taken).toHaveLength(35 * 32);
        expect(taken.flatMap((byte, i) => (byte === 0 ? [] : [[i, byte]]))).toEqual([[32 * HILL.at + (TAKEN >> 3), 1 << (TAKEN & 7)]]);
    });

    it.each([
        [SPYRO1_DOING.load, 'loading'], [SPYRO1_DOING.pause, 'paused'], [SPYRO1_DOING.lists, 'paused'], [SPYRO1_DOING.respawn, 'loading'], [SPYRO1_DOING.gameOver, 'cutscene'], [SPYRO1_DOING.flightOver, 'paused'], [SPYRO1_DOING.dragon, 'cutscene'],
        [SPYRO1_DOING.arrival, 'in_stage'], [SPYRO1_DOING.menuOpens, 'paused'], [SPYRO1_DOING.save, 'paused'], [SPYRO1_DOING.talk, 'cutscene'], [SPYRO1_DOING.scene, 'cutscene'], [SPYRO1_DOING.credits, 'cutscene'],
    ] as const)('SPYRO1-04: while the game does %i it is %s', (doing, phase) => {
        const state = stateOf(seedSpyro1Console(doing));
        expect(state.phase).toBe(phase);
        expect(state.position === null).toBe(phase === 'loading');
        expect(state.flags.gameOver).toBe(doing === SPYRO1_DOING.gameOver);
    });

    it('SPYRO1-04: the title, and what it plays by itself, show nothing of the last game', () => {
        const playing = seedSpyro1Console();
        playing.write(SPYRO1_RAM.demo, 4, 1);
        for (const psx of [seedSpyro1Console(SPYRO1_DOING.title), playing]) {
            const { phase, locationId, position, counters, flagSets, flags } = stateOf(psx);
            expect({ phase, locationId, position, counters, flagSets, flags }).toEqual({ phase: 'title', locationId: 'menus', position: null, counters: undefined, flagSets: undefined, flags: {} });
        }
    });

    it('SPYRO1-05: says nothing of memory the game hasn’t filled, or of what it has no number for', () => {
        expect(poll(consolePsx('test'))).toBeNull();
        expect(poll(seedSpyro1Console(6))).toBeNull();
        const nowhere = seedSpyro1Console();
        nowhere.write(SPYRO1_RAM.level, 4, 19);
        expect(poll(nowhere)).toBeNull();
    });

    it('SPYRO1-05: gives no state when a read fails, or a frame goes by meanwhile', () => {
        const psx = seedSpyro1Console();
        const { reads, survivors } = readsThatDontAbort(psx.memory, readSpyro1Raw);
        expect(reads).toEqual(expect.arrayContaining(Object.values(SPYRO1_RAM)));
        expect(survivors).toEqual([]);
        let frame = 0;
        expect(readSpyro1Raw({ ...psx.memory, read: (address, n) => { if (Number(address) === SPYRO1_RAM.position) psx.write(SPYRO1_RAM.frames, 4, ++frame); return psx.memory.read(address, n); } })).toBeNull();
    });

    it('SPYRO1-06: reads the one build its addresses are proved on', () => {
        expect([...spyro1Source.supportedBuildIds.keys()]).toEqual(SPYRO1_BUILDS.map(b => b.id));
    });

    it('SPYRO1-01: a hit too many leaves Sparx at none', () => {
        const psx = seedSpyro1Console();
        psx.write(SPYRO1_RAM.sparx, 4, -1);
        expect(stateOf(psx).counters?.sparx).toBe(0);
    });
});
