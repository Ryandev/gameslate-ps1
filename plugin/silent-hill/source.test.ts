import fs from 'node:fs';
import { GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { readsThatDontAbort } from '../fake-psx.js';
import plugin from '../live.js';
import { SH_BUILDS, SH_CHARACTER, SH_GAME_ID, SH_GAME_STATE, SH_RAM, SH_SAVE, SH_SYS_STATE, SH_WORK } from './addresses.js';
import { FRAMES, HEALTH, ROUNDS, seedShConsole, setFlag, sheetsOf, STANDS, writeItems, writeOther, type Console } from './console.fixtures.js';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_ALL_GROUPS, SH_EVIDENCE_GROUPS, SH_TRACKED, type ShEvidenceGroup } from './evidence.js';
import { shItemId } from './items.js';
import { SH_MENUS_ID } from './places.js';
import { readShRaw } from './raw.js';
import { shPhase, shSource, shSourceFor, shState } from './source.js';

const stateOf = (psx: Console, tracked: ReadonlySet<ShEvidenceGroup> = SH_ALL_GROUPS): GameState | null => {
    const raw = readShRaw(psx.memory);
    const state = raw && shState(raw, 1, sheetsOf(psx), tracked);
    if (state) GameStateSchema.parse(state);
    return state;
};
/** The state, which must be there: a row on a field of a null state would pass for the wrong reason. */
const wholeState = (psx: Console, tracked?: ReadonlySet<ShEvidenceGroup>): GameState => {
    const state = stateOf(psx, tracked);
    if (!state) throw new Error('no state');
    return state;
};
const without = (group: ShEvidenceGroup) => new Set(SH_EVIDENCE_GROUPS.filter(g => g !== group));

describe('Silent Hill: refusing to attach', () => {
    const manifest = fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8');

    it('SH1-01: supports no build, and is not in the plugin, until a disc has been read; and is once one has', () => {
        const pinned = SH_BUILDS.length > 0;
        expect([...shSource.supportedBuildIds.keys()]).toEqual(SH_BUILDS.map(b => b.id));
        expect({
            manifest: manifest.includes(`"${SH_GAME_ID}"`),
            source: plugin.sources.some(s => s.gameId === SH_GAME_ID),
            pack: plugin.packs.some(p => p.id === SH_GAME_ID),
        }).toEqual({ manifest: pinned, source: pinned, pack: pinned });
    });

    it('SH1-01: names a build by a disc that was read: its serial, its program and its sha1', () => {
        for (const build of SH_BUILDS) {
            expect(build.id).toMatch(/^SLUS-00707\.[0-9a-f]{8}$/);
            expect(build.sha1s.length).toBeGreaterThan(0);
            for (const sha1 of build.sha1s) expect(sha1).toMatch(/^[0-9a-f]{40}$/);
        }
        const made = shSourceFor([{ id: 'SLUS-00707.00000000', sha1s: ['0'.repeat(40)] }]);
        expect([...made.supportedBuildIds.keys()]).toEqual(['SLUS-00707.00000000']);
    });

    it('SH1-01: takes the published copy of the disc beside ours, the same ones in the manifest as here', () => {
        const Pins = z.object({ games: z.array(z.object({ id: z.string(), builds: z.array(z.object({ id: z.string(), sha1s: z.array(z.string()).optional() })) })) });
        const game = Pins.parse(JSON.parse(manifest)).games.find(g => g.id === SH_GAME_ID);
        expect(game?.builds).toEqual(SH_BUILDS);
        expect(SH_BUILDS.map(b => b.sha1s.length)).toEqual([2]);
    });

    it('SH1-02: ships no value that no run has shown', () => {
        const shipped = wholeState(seedShConsole(), SH_TRACKED);
        expect(shipped.counters).toHaveProperty('health');
        for (const unseen of ['creaturesNear', 'gameOver']) expect({ ...shipped.counters, ...shipped.flags }).not.toHaveProperty(unseen);
        expect(wholeState(seedShConsole()).counters).toHaveProperty('creaturesNear');
        expect(stateOf(seedShConsole(), new Set())).toBeNull();
        const placeOnly = wholeState(seedShConsole(), new Set<ShEvidenceGroup>(['place']));
        expect(placeOnly).toMatchObject({ phase: 'in_stage', locationId: 'old-town', position: null });
        expect(placeOnly.flags).toEqual({ bagRead: false });
        expect(placeOnly.counters).toEqual({});
        for (const key of ['inventory', 'enemies', 'difficulty']) expect(placeOnly).not.toHaveProperty(key);
    });
});

describe('Silent Hill: a sample', () => {
    it('SH1-03: a failed read gives no state at all', () => {
        const { reads, survivors } = readsThatDontAbort(seedShConsole().memory, memory => {
            const raw = readShRaw(memory);
            return raw && shState(raw, 1, sheetsOf({ memory }), SH_ALL_GROUPS);
        });
        /* and the five parts of the program its paper maps are in, and the map's own file */
        expect(reads).toHaveLength(11);
        expect(survivors).toEqual([]);
    });

    it('SH1-03: gives none when the game moved on while it was taken', () => {
        const psx = seedShConsole();
        let frame = FRAMES;
        const moving = {
            ...psx.memory,
            read: (address: bigint, n: number) => {
                if (Number(address) === SH_RAM.frames && n === 4) psx.writeU32(SH_RAM.frames, frame++);
                return psx.memory.read(address, n);
            },
        };
        expect(readShRaw(moving)).toBeNull();
        expect(readShRaw(psx.memory)).not.toBeNull();
    });

    it.each([
        ['a map the game has not got', SH_SAVE.map, 43],
        ['a map below nought', SH_SAVE.map, -1],
    ])('SH1-03: gives none for %s', (_, offset, value) => {
        const psx = seedShConsole();
        psx.write(SH_RAM.save + offset, 1, value);
        expect(stateOf(psx)).toBeNull();
    });
});

describe('Silent Hill: what is going on', () => {
    const { play, event, inventory, sheet, save, options, loading, title, loadMenu, credits, openingFilm, film } = SH_GAME_STATE;
    /** What the game was doing before it loaded a save by “Continue”, as every run from power-on shows it. */
    const CONTINUED = 4;
    it.each<[string, { gameState: number; prevGameState?: number; sysState?: number; sysFlags?: number }, GameState['phase'] | null]>([
        ['starting up', { gameState: 0 }, 'title'],
        ['the title', { gameState: title }, 'title'],
        ['the opening film', { gameState: openingFilm }, 'title'],
        ['options opened from the title', { gameState: options, prevGameState: title }, 'title'],
        ['options opened in play', { gameState: options, prevGameState: play }, 'paused'],
        ['a demo of itself', { gameState: play, sysFlags: CONSTANTS.SysFlag_DemoActive }, 'title'],
        ['walking', { gameState: play }, 'in_stage'],
        ['a scene', { gameState: play, sysFlags: CONSTANTS.SysFlag_CutsceneActive }, 'cutscene'],
        ['a scene of the place’s own', { gameState: event }, 'cutscene'],
        ['a film', { gameState: play, sysState: SH_SYS_STATE.film }, 'cutscene'],
        ['a film between places', { gameState: film }, 'cutscene'],
        ['Game Over', { gameState: play, sysState: SH_SYS_STATE.gameOver }, 'cutscene'],
        ['the credits', { gameState: credits }, 'cutscene'],
        ['reading a note', { gameState: play, sysState: SH_SYS_STATE.message }, 'paused'],
        ['paused', { gameState: play, sysState: SH_SYS_STATE.paused }, 'paused'],
        ['the inventory', { gameState: inventory }, 'paused'],
        ['the paper map', { gameState: sheet }, 'paused'],
        ['saving', { gameState: save }, 'paused'],
        ['a door to another map', { gameState: play, sysState: SH_SYS_STATE.loadMap }, 'loading'],
        ['a door to another room', { gameState: play, sysState: SH_SYS_STATE.loadRoom }, 'loading'],
        ['loading a game', { gameState: loading }, 'loading'],
        ['a state the game has not got', { gameState: 99 }, null],
    ])('%s', (_, raw, phase) => {
        expect(shPhase({ prevGameState: loading, sysState: SH_SYS_STATE.play, sysFlags: 0, ...raw })).toBe(phase);
    });

    it('SH1-02: gives no place, things or story of a save that isn’t being played', () => {
        for (const psx of [seedShConsole(title), ...[loadMenu, title, openingFilm, CONTINUED].map(before => seedShConsole(loading, SH_SYS_STATE.play, before))]) {
            const state = wholeState(psx);
            expect(state).toMatchObject({ locationId: SH_MENUS_ID, position: null });
            /* known not to be read, so no slot is drawn as one that isn't tracked */
            expect(state.flags).toEqual({ bagRead: false });
            expect(state.counters).toEqual({});
            expect(state).not.toHaveProperty('inventory');
        }
    });

    it('says Game Over only when it is', () => {
        expect(wholeState(seedShConsole()).flags.gameOver).toBe(false);
        expect(wholeState(seedShConsole(play, SH_SYS_STATE.gameOver)).flags.gameOver).toBe(true);
    });
});

describe('Silent Hill: Harry', () => {
    it('SH1-04: is where the game has him now, on the sheet the game opens there', () => {
        expect(wholeState(seedShConsole())).toMatchObject({ locationId: 'old-town', position: { ...STANDS, headingDeg: 90, roomId: CONSTANTS.PaperMapIdx_OldTown } });
        expect(wholeState(seedShConsole(), without('position')).position).toBeNull();
    });

    it('SH1-04: is nowhere while a door loads, or before the game has made him', () => {
        expect(wholeState(seedShConsole(SH_GAME_STATE.play, SH_SYS_STATE.loadRoom)).position).toBeNull();
        const psx = seedShConsole();
        psx.write(SH_RAM.sysWork + SH_WORK.player + SH_CHARACTER.kind, 1, CONSTANTS.Chara_None);
        const state = wholeState(psx);
        expect(state.position).toBeNull();
        expect(state.counters).not.toHaveProperty('health');
    });

    it.each([
        [HEALTH.live, 63],
        [100, 100],
        [0.01, 1],
        [0, 0],
        [-3, 0],
    ])('SH1-05: shows his health now, not the save’s: %d is %d', (health, shown) => {
        const psx = seedShConsole();
        psx.write(SH_RAM.sysWork + SH_WORK.player + SH_CHARACTER.health, 4, Math.round(health * SH_CHARACTER.one));
        expect(wholeState(psx).counters?.health).toBe(shown);
    });

    it('SH1-05: counts the rounds in the gun in hand, and those to spare for it', () => {
        expect(wholeState(seedShConsole()).counters).toMatchObject({ weapon: CONSTANTS.InvItemId_Handgun, roundsLoaded: ROUNDS.live, roundsSpare: ROUNDS.spare });
        const rifle = seedShConsole();
        rifle.write(SH_RAM.save + SH_SAVE.weapon, 1, CONSTANTS.InvItemId_HuntingRifle);
        expect(wholeState(rifle).counters).toMatchObject({ roundsSpare: 0 });
    });

    it.each(['InvItemId_SteelPipe', 'InvItemId_HyperBlaster', 'InvItemId_Unequipped'] as const)('SH1-05: counts no rounds for %s', weapon => {
        const psx = seedShConsole();
        psx.write(SH_RAM.save + SH_SAVE.weapon, 1, CONSTANTS[weapon]);
        const { counters } = wholeState(psx);
        expect(counters?.weapon).toBe(CONSTANTS[weapon]);
        expect(counters).not.toHaveProperty('roundsLoaded');
        expect(counters).not.toHaveProperty('roundsSpare');
    });

    it('gives the time played and the difficulty', () => {
        const psx = seedShConsole();
        expect(wholeState(psx)).toMatchObject({ counters: { playtimeMs: 3_661_500 }, difficulty: 'normal' });
        for (const [nibble, difficulty] of [[1, 'hard'], [15, 'easy'], [7, undefined]] as const) {
            /* the low 28 bits are the game's own business */
            psx.writeU32(SH_RAM.save + SH_SAVE.difficulty, ((nibble << 28) | 0x0abcdef) >>> 0);
            expect(wholeState(psx).difficulty).toBe(difficulty);
        }
    });
});

describe('Silent Hill: what he carries', () => {
    it('SH1-06: lists what is held, and how many of what is used up', () => {
        const state = wholeState(seedShConsole());
        expect(state.inventory).toEqual(
            (['Handgun', 'HandgunBullets', 'HealthDrink', 'Flashlight', 'PocketRadio', 'HouseKey'] as const).map(shItemId).concat('map_old_town'),
        );
        expect(state.counters).toMatchObject({ [shItemId('HandgunBullets')]: ROUNDS.spare, [shItemId('HealthDrink')]: 3 });
        /* the number beside a gun is its rounds, not how many guns */
        expect(state.counters).not.toHaveProperty(shItemId('Handgun'));
        expect(wholeState(seedShConsole(), without('items'))).not.toHaveProperty('inventory');
        expect(wholeState(seedShConsole(), without('sheets'))).not.toHaveProperty('inventory');
    });

    it('SH1-06: leaves out an item number the game has no name for', () => {
        const psx = seedShConsole();
        writeItems(psx, [[86, 1], [CONSTANTS.InvItemId_Axe, 1], [0, 0]]);
        expect(wholeState(psx).inventory).toEqual([shItemId('Axe'), 'map_old_town']);
    });

    it('SH1-06: says whether the light and the radio are on, only once he has them', () => {
        const psx = seedShConsole();
        expect(wholeState(psx).flags).toMatchObject({ lightOn: true, radioOn: true });
        psx.write(SH_RAM.save + SH_SAVE.toggles, 4, CONSTANTS.ItemToggleFlag_FlashlightOff);
        expect(wholeState(psx).flags).toMatchObject({ lightOn: false, radioOn: false });
        writeItems(psx, []);
        const { flags } = wholeState(psx);
        expect(flags).not.toHaveProperty('lightOn');
        expect(flags).not.toHaveProperty('radioOn');
    });

    it('SH1-07: holds a town’s or a building’s map once any sheet of it is picked up', () => {
        const psx = seedShConsole();
        const maps = (bits: number): string[] => {
            psx.writeU32(SH_RAM.save + SH_SAVE.sheets, bits >>> 0);
            return wholeState(psx).inventory?.filter(id => id.startsWith('map_')) ?? [];
        };
        expect(maps(0)).toEqual([]);
        expect(maps(1 << CONSTANTS.PaperMapIdx_FogHospitalBF)).toEqual(['map_hospital']);
        expect(maps(0xfffffe)).toEqual(['map_old_town', 'map_school', 'map_central', 'map_hospital', 'map_sewers', 'map_resort', 'map_lake_sewers']);
    });
});

describe('Silent Hill: the story and the others there', () => {
    it('SH1-08: reads each named mark of the save, on and off', () => {
        const psx = seedShConsole();
        expect(wholeState(psx).flags).toMatchObject({ reachedCafe: true, houseKey: true, lionKey: false });
        setFlag(psx, CONSTANTS.EventFlag_M2S00_PickupKeyOfLion);
        expect(wholeState(psx).flags).toMatchObject({ lionKey: true, woodmanKey: false });
        expect(wholeState(psx, without('story')).flags).not.toHaveProperty('houseKey');
    });

    it('SH1-09: counts the living creatures about, and names none', () => {
        const psx = seedShConsole();
        expect(wholeState(psx)).toMatchObject({ counters: { creaturesNear: 0 } });
        writeOther(psx, 0, CONSTANTS.CHARA_LAST_ENEMY_ID, 40, 10, -20);
        /* beaten, a person, and the first kind there is */
        writeOther(psx, 1, CONSTANTS.CHARA_LAST_ENEMY_ID, 0);
        writeOther(psx, 2, CONSTANTS.CHARA_LAST_ENEMY_ID + 1, 100);
        writeOther(psx, 5, CONSTANTS.Chara_Harry + 1, 5, 3, 4);
        const state = wholeState(psx);
        /* the game's paper maps never show one, so neither does ours */
        expect(state).not.toHaveProperty('enemies');
        expect(state.counters?.creaturesNear).toBe(2);
        expect(wholeState(psx, without('enemies')).counters).not.toHaveProperty('creaturesNear');
    });

    it('SH1-09: counts none while a place loads: the last one’s are still in memory', () => {
        const psx = seedShConsole(SH_GAME_STATE.play, SH_SYS_STATE.loadMap);
        writeOther(psx, 0, 4, 40);
        const state = wholeState(psx);
        expect(state.counters).not.toHaveProperty('creaturesNear');
    });

    it('SH1-04: keeps the place, the things and the story through a door, which takes seconds', () => {
        /* the door itself, then the seconds of loading behind it: the same number as a saved game's, but come to from play */
        const { play, loading } = SH_GAME_STATE;
        for (const psx of [seedShConsole(play, SH_SYS_STATE.loadRoom), seedShConsole(loading, SH_SYS_STATE.play, play)]) {
            writeOther(psx, 0, 4, 40);
            const state = wholeState(psx);
            expect(state).toMatchObject({ phase: 'loading', locationId: 'old-town', position: null, flags: { houseKey: true, bagRead: true } });
            expect(state.counters).not.toHaveProperty('health');
            expect(state.counters).not.toHaveProperty('creaturesNear');
            expect(state.inventory).toContain(shItemId('HouseKey'));
        }
    });
});
