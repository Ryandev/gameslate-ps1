import type { GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import { SPYRO2_BUILDS, SPYRO2_DOING, SPYRO2_LEVELS, SPYRO2_RAM } from './addresses.js';
import { COLOSSUS, COUNTS, seedSpyro2Console, STANDS, SWIM, TAKEN, type Console } from './console.fixtures.js';
import { readSpyro2Raw } from './raw.js';
import { spyro2Heading, spyro2Source } from './source.js';

const poll = ({ memory }: Pick<Console, 'memory'>): GameState | null => {
    const session = spyro2Source.createSession(memory);
    if (!session) throw new Error('no session');
    return session.poll();
};
function stateOf(psx: Console = seedSpyro2Console()): GameState {
    const state = poll(psx);
    if (!state) throw new Error('no state');
    return state;
}

describe('Spyro 2: what is read', () => {
    it('SPYRO2-01: gives the level, his place and facing, and what is found', () => {
        const { phase, locationId, position, counters } = stateOf();
        expect([phase, locationId]).toEqual(['in_stage', 'colossus']);
        /* north is up on the Map, so what is further north has a smaller z */
        expect(position).toEqual({ x: 50, y: 9, z: -30, headingDeg: 0, roomId: COLOSSUS.number });
        expect(counters).toMatchObject({ gems_held: COUNTS.held, gems_found: COUNTS.inForest + COUNTS.inColossus, orbs: COUNTS.orbs, talismans: COUNTS.talismans, lives: COUNTS.lives, sparx: COUNTS.sparx, height: STANDS.z });
    });

    it.each([[0, 90], [1024, 0], [2048, 270], [3072, 180], [512, 45]])('SPYRO2-01: a facing of %i is %i degrees from north', (facing, heading) => {
        expect(spyro2Heading(facing)).toBe(heading);
    });

    it('SPYRO2-02: counts what is found in each level he has been in, the one he is in included, and names no other', () => {
        const { counters = {}, flags } = stateOf();
        expect(counters).toMatchObject({ gems_summer_forest: COUNTS.inForest, orbs_summer_forest: 1, gems_colossus: COUNTS.inColossus, orbs_colossus: 2, talisman_colossus: 1 });
        /* a home has no talisman */
        expect(counters).not.toHaveProperty('talisman_summer_forest');
        expect(Object.keys(counters).filter(id => id.includes('glimmer') || id.includes('autumn'))).toEqual([]);
        expect([flags.visited_summer_forest, flags.visited_colossus, flags.visited_glimmer]).toEqual([true, true, false]);
    });

    it('SPYRO2-03: a move is learned once it is paid for, and none is told of before its home was seen', () => {
        const psx = seedSpyro2Console();
        expect(stateOf(psx).counters).toMatchObject({ move_swim: 1 });
        expect(Object.keys(stateOf(psx).counters ?? {}).filter(id => id.startsWith('move_'))).toEqual(['move_swim']);
        psx.write(SPYRO2_RAM.tolls + 4 * SWIM + 2, 2, 0);
        psx.write(SPYRO2_RAM.visited + 9, 1, 1);
        expect(stateOf(psx).counters).toMatchObject({ move_swim: 0, move_climb: 0 });
    });

    it('SPYRO2-04: gives the bit of each thing taken, each orb and each thing paid for', () => {
        const psx = seedSpyro2Console();
        psx.write(SPYRO2_RAM.skills + 13, 1, 1);
        const { taken = [], orbs_got: orbs = [], paid = [], skills = [] } = stateOf(psx).flagSets ?? {};
        const set = (bytes: readonly number[]) => bytes.flatMap((byte, i) => (byte === 0 ? [] : [[i, byte]]));
        expect([taken.length, orbs.length, paid.length, skills.length]).toEqual([SPYRO2_LEVELS * 32, SPYRO2_LEVELS, 19, 17]);
        expect(set(taken)).toEqual([[32 * COLOSSUS.at + (TAKEN >> 3), 1 << (TAKEN & 7)]]);
        expect(set(orbs)).toEqual([[0, 0b0010], [COLOSSUS.at, 0b1101]]);
        expect(set(paid)).toEqual([[SWIM, 1]]);
        expect(set(skills)).toEqual([[13, 1]]);
    });

    it('SPYRO2-22: a level is over by the game’s own mark, a speedway once it has paid, and a home never', () => {
        const over = (change: (psx: Console) => void): string[] => {
            const psx = seedSpyro2Console();
            change(psx);
            return Object.entries(stateOf(psx).flags).filter(([id, is]) => id.startsWith('over_') && is).map(([id]) => id);
        };
        expect(over(() => undefined)).toEqual(['over_colossus']);
        /* ocean speedway is the eighth of the lists, crush the ninth, a level with no talisman the twenty-third */
        expect(over(({ write }) => { write(SPYRO2_RAM.gemsIn + 4 * 7, 4, 100); write(SPYRO2_RAM.talismansIn + 8, 1, 1); write(SPYRO2_RAM.talismansIn + 22, 1, 1); })).toEqual(['over_colossus', 'over_ocean_speedway', 'over_crushs_dungeon', 'over_mystic_marsh']);
        /* gems of a walked level, or a mark on a speedway or home, say nothing */
        expect(over(({ write }) => { write(SPYRO2_RAM.gemsIn + 4, 4, 400); write(SPYRO2_RAM.talismansIn + 7, 1, 1); write(SPYRO2_RAM.talismansIn, 1, 1); })).toEqual(['over_colossus']);
        expect(Object.keys(stateOf().flags).filter(id => /over_(summer_forest|dragon_shores)/.test(id))).toEqual([]);
    });

    it.each([
        [SPYRO2_DOING.talk, 'cutscene'], [SPYRO2_DOING.looksOn, 'cutscene'], [SPYRO2_DOING.respawn, 'loading'], [SPYRO2_DOING.pause, 'paused'], [SPYRO2_DOING.leaves, 'loading'], [SPYRO2_DOING.story, 'cutscene'],
        [SPYRO2_DOING.flies, 'loading'], [SPYRO2_DOING.scene, 'cutscene'], [SPYRO2_DOING.load, 'loading'], [SPYRO2_DOING.credits, 'cutscene'], [SPYRO2_DOING.beam, 'loading'],
    ] as const)('SPYRO2-05: while the game does %i it is %s', (doing, phase) => {
        const state = stateOf(seedSpyro2Console(doing));
        expect(state.phase).toBe(phase);
        expect(state.position === null).toBe(phase === 'loading');
    });

    it('SPYRO2-05: the title, what it plays by itself, and the story between levels show nothing of the last game', () => {
        const [playing, story] = [seedSpyro2Console(), seedSpyro2Console(SPYRO2_DOING.story)];
        playing.write(SPYRO2_RAM.demo, 4, 1);
        story.write(SPYRO2_RAM.level, 4, 71);
        for (const [psx, phase] of [[seedSpyro2Console(SPYRO2_DOING.title), 'title'], [playing, 'title'], [story, 'cutscene']] as const) {
            const state = stateOf(psx);
            expect([state.phase, state.locationId, state.position, state.counters, state.flagSets, state.flags]).toEqual([phase, 'menus', null, undefined, undefined, {}]);
        }
    });

    it('SPYRO2-06: says nothing of memory the game hasn’t filled, or of what it has no number for', () => {
        expect(poll(consolePsx('test'))).toBeNull();
        expect(poll(seedSpyro2Console(13))).toBeNull();
        const nowhere = seedSpyro2Console();
        nowhere.write(SPYRO2_RAM.level, 4, 19);
        expect(poll(nowhere)).toBeNull();
    });

    it('SPYRO2-06: gives no state when a read fails, or a turn goes by meanwhile', () => {
        const psx = seedSpyro2Console();
        const { reads, survivors } = readsThatDontAbort(psx.memory, readSpyro2Raw);
        expect(reads).toEqual(expect.arrayContaining(Object.values(SPYRO2_RAM)));
        expect(survivors).toEqual([]);
        let frame = 0;
        expect(readSpyro2Raw({ ...psx.memory, read: (address, n) => { if (Number(address) === SPYRO2_RAM.position) psx.write(SPYRO2_RAM.frames, 4, ++frame); return psx.memory.read(address, n); } })).toBeNull();
    });

    it('SPYRO2-07: reads the one build its addresses are proved on', () => {
        expect([...spyro2Source.supportedBuildIds.keys()]).toEqual(SPYRO2_BUILDS.map(b => b.id));
    });

    it('SPYRO2-01: a hit too many leaves Sparx at none', () => {
        const psx = seedSpyro2Console();
        psx.write(SPYRO2_RAM.sparx, 4, -1);
        expect(stateOf(psx).counters?.sparx).toBe(0);
    });
});
