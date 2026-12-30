import fs from 'node:fs';
import path from 'node:path';
import { evaluate, GameStateSchema, packViewsFor } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import {
    FFT_ADDR_BATTLE_COMPANION_STATE,
    FFT_ADDR_BATTLE_DEPLOY_FINISHED,
    FFT_ADDR_BATTLE_DEPLOY_SKIPPED,
    FFT_ADDR_BATTLE_INIT_STEP,
    FFT_ADDR_BATTLE_MAP_ID,
    FFT_ADDR_BATTLE_STATE,
    FFT_ADDR_BATTLE_STATUS_SELECTED,
    FFT_ADDR_BATTLE_UNITS,
    FFT_ADDR_CD_DEST,
    FFT_ADDR_CD_STATE,
    FFT_ADDR_CURRENT_EVENT,
    FFT_ADDR_ITEM_LOCATION_FLAGS,
    FFT_ADDR_ITEM_QUANTITIES,
    FFT_ADDR_OPEN_DEPTH,
    FFT_ADDR_OPEN_HANDLERS,
    FFT_ADDR_OVERLAY_COMPANION,
    FFT_ADDR_OVERLAY_MAIN,
    FFT_ADDR_OVERLAY_WORLD,
    FFT_ADDR_PARTY_UNITS,
    FFT_ADDR_PLAYTIME_FRAMES,
    FFT_ADDR_SCENARIO_FINISH_OPS,
    FFT_ADDR_SCRIPT_MAP_ID,
    FFT_ADDR_WLD_SELECTED_LOC,
    FFT_ADDR_WLD_MARKER,
    FFT_WLD_MARKER,
    FFT_ADDR_WLD_MENU_DEPTH,
    FFT_ADDR_WLD_MENU_TYPES,
    FFT_ADDR_WORLD_SCREEN_REQ,
    FFT_ADDR_WORLD_SHOP_MENU_RUNNING,
    FFT_ADDR_WORLD_MAP_FLAGS,
    FFT_WORLD_MAP_FLAG,
    FFT_ADDR_FORMATION_MENU,
    FFT_ADDR_FORMATION_RUNNING,
    FFT_ADDR_FORMATION_UNITS_UP,
    FFT_ADDR_WORLD_PLACES,
    FFT_ADDR_WORLD_SHOP_STEP,
    FFT_BATTLE_UNIT,
    FFT_BATTLE_UNIT_STRIDE,
    FFT_COMPANION_ATTACK_MAGIC_4,
    FFT_OVERLAY_BATTLE_MAGIC,
    FFT_OVERLAY_OPEN_MAGIC,
    FFT_OVERLAY_WLDCORE_MAGIC,
    FFT_OVERLAY_WORLD_MAGIC,
    FFT_PARTY_UNIT,
    FFT_US_BUILD,
    FFT_ADDR_TERRAIN_WIDTH,
    FFT_ADDR_TILES,
    FFT_TILE_BYTES,
} from './addresses.js';
import { fftPack } from './pack.js';
import { fftPlaceOnMap, FFT_WORLD_NODES } from './places.js';
import { seedFftBattleConsole } from './source.fixtures.js';
import { FFT_STEP_UNITS } from './units.js';
import { FFT_ALL_GROUPS, FFT_EVIDENCE_GROUPS, FFT_TRACKED } from './evidence.js';
import { fftChapterForProgress, fftHasTreasure, fftSource, fftState, readFftRaw } from './source.js';

/* The decoder with every evidence group on: what the evidence runs will turn on */
function decodeAll(memory: Parameters<typeof readFftRaw>[0]) {
    const raw = readFftRaw(memory);
    if (!raw) return null;
    return fftState(raw, 0, FFT_ALL_GROUPS);
}

function sessionWithAll(memory: Parameters<typeof readFftRaw>[0]) {
    return { poll: () => decodeAll(memory) };
}


describe('Final Fantasy Tactics live PS1 RAM decoder', () => {
    it('derives Chapters 1..4 and Brave Story treasure bits (true and false rows) accurately', () => {
        expect(fftChapterForProgress(0, 1)).toBe(1);
        expect(fftChapterForProgress(14, 1)).toBe(1);
        expect(fftChapterForProgress(15, 2)).toBe(2);
        expect(fftChapterForProgress(30, 2)).toBe(2);
        expect(fftChapterForProgress(31, 2)).toBe(3);
        expect(fftChapterForProgress(41, 2)).toBe(3);
        expect(fftChapterForProgress(41, 3)).toBe(4);
        expect(fftChapterForProgress(53, 3)).toBe(4);

        const bytes = [0, 0, 0, 0, 0x09, 0x04];
        expect(fftHasTreasure(bytes, 31)).toBe(true); // Germonik
        expect(fftHasTreasure(bytes, 34)).toBe(true); // Aries
        expect(fftHasTreasure(bytes, 41)).toBe(true); // Scorpio
        expect(fftHasTreasure(bytes, 0)).toBe(false);
        expect(fftHasTreasure(bytes, 16)).toBe(false);
        expect(fftHasTreasure(bytes, 30)).toBe(false);
        expect(fftHasTreasure(bytes, 32)).toBe(false);
        expect(fftHasTreasure(bytes, 35)).toBe(false);
        expect(fftHasTreasure(bytes, 46)).toBe(false);
        expect(fftHasTreasure([], 31)).toBe(false);
    });

    it('decodes tactical combat state, Ramza/Guest/Enemy grid coordinates, no leader fallback, Zodiac Stones, and pack views', () => {
        const psx = seedFftBattleConsole();
        const state = decodeAll(psx.memory);
        expect(state).not.toBeNull();
        if (!state) return;
        expect(GameStateSchema.safeParse(state).success).toBe(true);
        expect(state).toMatchObject({
            phase: 'in_stage',
            locationId: 'orbonne-monastery',
            position: {
                x: 450,
                y: 5.5 * FFT_STEP_UNITS,
                z: 350,
                headingDeg: 0,
                roomId: 56,
            },
        });
        expect(state.counters).toMatchObject({
            chapter: 3,
            storyProgress: 37,
            hp: 42,
            maxHp: 210,
            mp: 38,
            maxMp: 55,
            ct: 80,
            ramzaLevel: 28,
            ramzaExp: 64,
            expToNext: 36,
            expStep: 100,
            ramzaBrave: 82,
            ramzaFaith: 70,
            pa: 11,
            ma: 9,
            speed: 8,
            unlockedJobs: 6,
            zodiacStones: 2,
            scripturesAndNovels: 1,
            unexploredLands: 5,
            alliesDeployed: 2,
            enemiesRemaining: 1,
            gil: 18500,
        });
        expect(state.inventory).toEqual(
            expect.arrayContaining([
                'stone_aries',
                'stone_scorpio',
                'treasure_germonik',
                'item_excalibur',
                'item_materia_blade',
            ]),
        );
        expect(state.npcs).toHaveLength(1);
        expect(state.npcs?.[0]).toMatchObject({
            /* FFT-23: the upper level she is on */
            y: 9 * FFT_STEP_UNITS,
            x: 550,
            z: 450,
            headingDeg: 90,
            roomId: 56,
        });
        expect(state.enemies).toHaveLength(1);
        expect(state.enemies?.[0]).toMatchObject({
            x: 450,
            z: 950,
            headingDeg: 180,
            roomId: 56,
        });

        const views = packViewsFor(fftPack, state);
        expect(views.statusStrip?.tone).toBe('warning'); // 42 * 4 <= 210
        expect(views.statusStrip?.right).toBe('Foes 1 · Ch.3');
        expect(views.facts.join('\n')).toContain('Aries');
        expect(views.facts.join('\n')).toContain('Excalibur');

        /* Without Ramza on the field there is no leader: no marker, no vitals, Agrias stays a dot,
           and Ramza's counters come from his record (27/12/60/55), not from a guest */
        const ramzaBase = FFT_ADDR_BATTLE_UNITS + 16 * FFT_BATTLE_UNIT_STRIDE;
        psx.write(ramzaBase + FFT_BATTLE_UNIT.existence, 1, 0);
        const noLeader = decodeAll(psx.memory);
        expect(noLeader?.position).toBeNull();
        expect(noLeader?.npcs?.map(n => n.id)).toEqual(['bally_0']);
        expect(noLeader?.counters?.['hp']).toBeUndefined();
        expect(noLeader?.counters).toMatchObject({
            ramzaLevel: 27,
            ramzaExp: 12,
            expToNext: 88,
            ramzaBrave: 60,
            ramzaFaith: 55,
        });

        /* On his turn the CT gauge reads 100 whatever the counter holds */
        psx.write(ramzaBase + FFT_BATTLE_UNIT.existence, 1, 1);
        psx.write(ramzaBase + FFT_BATTLE_UNIT.hasTurn, 1, 1);
        expect(decodeAll(psx.memory)?.counters?.['ct']).toBe(100);
        psx.write(ramzaBase + FFT_BATTLE_UNIT.hasTurn, 1, 0);
        expect(decodeAll(psx.memory)?.counters?.['ct']).toBe(80);
    });

    it('FFT-10: the marker is the unit of the player’s whose turn it is, else Ramza, never an enemy or a guest', () => {
        const psx = seedFftBattleConsole();
        const unit = (slot: number, field: keyof typeof FFT_BATTLE_UNIT) =>
            FFT_ADDR_BATTLE_UNITS + slot * FFT_BATTLE_UNIT_STRIDE + FFT_BATTLE_UNIT[field];
        const seen = () => {
            const s = decodeAll(psx.memory);
            if (!s) throw new Error('expected a state');
            return {
                marker: s.position && [s.position.x, s.position.z, s.position.headingDeg],
                allies: s.npcs?.map(n => n.id),
                vitals: ['hp', 'maxHp', 'mp', 'maxMp', 'ct', 'pa', 'ma', 'speed'].map(
                    id => s.counters?.[id],
                ),
            };
        };
        const vitals = [42, 210, 38, 55, 80, 11, 9, 8];
        const none = vitals.map(() => undefined);
        const onRamza = { marker: [450, 350, 0], allies: ['bally_0'], vitals };
        expect(seen()).toEqual(onRamza);

        /* An enemy's turn, then a guest's: the game plays both, so Ramza stays the marker */
        psx.write(unit(1, 'hasTurn'), 1, 1);
        expect(seen()).toEqual(onRamza);
        psx.write(unit(1, 'hasTurn'), 1, 0);
        psx.write(unit(0, 'hasTurn'), 1, 1);
        expect(seen()).toEqual(onRamza);

        /* An enemy the byte calls controlled is still no marker */
        psx.write(unit(0, 'hasTurn'), 1, 0);
        psx.write(unit(1, 'hasTurn'), 1, 1);
        psx.write(unit(1, 'teamFlags'), 1, 0x18);
        expect(seen()).toEqual(onRamza);
        psx.write(unit(1, 'hasTurn'), 1, 0);

        /* The player's own unit: the marker is on it, Ramza is a dot, the vitals are still his */
        psx.write(unit(0, 'hasTurn'), 1, 1);
        psx.write(unit(0, 'teamFlags'), 1, 0x08);
        expect(seen()).toEqual({ marker: [550, 450, 90], allies: ['bally_16'], vitals });

        /* One that is a crystal now has no turn to follow */
        psx.write(unit(0, 'currentStatus'), 1, 0x40);
        expect(seen()).toEqual({ ...onRamza, allies: ['bdrop_0'] });
        psx.write(unit(0, 'currentStatus'), 1, 0);

        /* With Ramza off the field the marker still follows the turn, and goes with it */
        psx.write(unit(16, 'existence'), 1, 0);
        expect(seen()).toEqual({ marker: [550, 450, 90], allies: [], vitals: none });
        psx.write(unit(0, 'hasTurn'), 1, 0);
        expect(seen()).toEqual({ marker: null, allies: ['bally_0'], vitals: none });
    });

    it('FFT-10: a fallen enemy goes from the map, and what it leaves takes its tile', () => {
        const psx = seedFftBattleConsole();
        const foe = FFT_ADDR_BATTLE_UNITS + FFT_BATTLE_UNIT_STRIDE;
        const status = foe + FFT_BATTLE_UNIT.currentStatus;
        const dots = () => {
            const s = decodeAll(psx.memory);
            return [...(s?.enemies ?? []), ...(s?.npcs ?? [])].map(a => [a.id, a.x, a.z, a.roomId]);
        };
        const ally = ['bally_0', 550, 450, 56];
        const drop = ['bdrop_1', 450, 950, 56];
        expect(dots()).toEqual([['bunit_1', 450, 950, 56], ally]);
        psx.write(status, 1, 0x20); // dead
        expect(dots()).toEqual([ally]);
        psx.write(status, 1, 0x40); // a crystal
        expect(dots()).toEqual([ally, drop]);
        psx.write(status, 1, 0);
        psx.write(status + 1, 1, 0x01); // a chest
        expect(dots()).toEqual([ally, drop]);
        psx.write(foe + FFT_BATTLE_UNIT.existence, 1, 0);
        expect(dots()).toEqual([ally]);
    });

    it('ships every group a run has shown, and leaves one that is off out, never false or 0', () => {
        expect([...FFT_TRACKED].sort()).toEqual([...FFT_EVIDENCE_GROUPS].sort());
        const psx = seedFftBattleConsole();
        const all = fftSource.createSession(psx.memory)?.poll();
        for (const id of ['gil', 'chapter', 'storyProgress', 'injured', 'casualties', 'playtimeMs']) {
            expect(all?.counters?.[id], id).toBeTypeOf('number');
        }
        const some = new Set(['treasures', 'arms', 'roster', 'hiddenItems', 'worldMap'] as const);
        const poll = () => {
            const raw = readFftRaw(psx.memory);
            return raw && fftState(raw, 0, some);
        };
        const state = poll();
        if (!state) throw new Error('expected state');
        /* The battle units the run's screens show stay tracked */
        expect(state.counters).toMatchObject({ hp: 42, maxHp: 210, ct: 80, ramzaLevel: 28 });
        expect(state.counters).toMatchObject({ zodiacStones: 2, unexploredLands: 5, partySize: 1, unlockedJobs: 6 });
        expect(state.inventory).toEqual(expect.arrayContaining(['stone_aries', 'item_excalibur']));
        for (const id of ['gil', 'chapter', 'storyProgress', 'injured', 'casualties', 'playtimeMs']) {
            expect(state.counters?.[id], id).toBeUndefined();
        }
        expect(state.flags['onWorldMap']).toBe(false);

        /* A game-over event isn't read: the scene stays a cutscene with no game over */
        psx.writeU32(FFT_ADDR_BATTLE_STATE, 52);
        psx.writeU32(FFT_ADDR_CURRENT_EVENT, 0x190);
        const scene = poll();
        expect(scene?.phase).toBe('cutscene');
        expect(scene?.flags['gameOver']).toBeUndefined();
        expect(fftSource.createSession(psx.memory)?.poll()?.flags['gameOver']).toBe(true);
    });

    it('turns on one group at a time: only its counters, and no inventory until both its parts are', () => {
        const psx = seedFftBattleConsole();
        psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_WLDCORE_MAGIC);
        psx.writeU32(FFT_ADDR_WORLD_MAP_FLAGS, 1);
        psx.writeU32(FFT_ADDR_WLD_MENU_DEPTH, 1);
        const raw = readFftRaw(psx.memory);
        if (!raw) throw new Error('expected raw');
        const alone: Record<string, readonly string[]> = {
            campaign: ['casualties', 'chapter', 'gil', 'injured', 'playtimeMs', 'storyProgress'],
            treasures: ['rareTreasures', 'scripturesAndNovels', 'unexploredLands', 'zodiacStones'],
            arms: [],
            roster: ['expStep', 'expToNext', 'guestsInCompany', 'highestLevel', 'partySize', 'ramzaBrave', 'ramzaExp', 'ramzaFaith', 'ramzaLevel', 'unlockedJobs'],
            hiddenItems: [],
            worldMap: [],
            deployment: [],
            gameOver: [],
        };
        expect(Object.keys(alone).sort()).toEqual([...FFT_EVIDENCE_GROUPS].sort());
        for (const group of FFT_EVIDENCE_GROUPS) {
            const state = fftState(raw, 0, new Set([group]));
            expect(Object.keys(state?.counters ?? {}).sort(), group).toEqual(alone[group]);
            expect(state?.inventory, group).toBeUndefined();
        }
        expect(fftState(raw, 0, new Set(['treasures', 'arms'] as const))?.inventory).toBeDefined();
    });

    it('leaves the World Map, its submenu split and the deployment screen out while untracked', () => {
        const psx = seedFftBattleConsole();
        const shipped = () => fftSource.createSession(psx.memory)?.poll();

        /* Between battles: only "loading into the menus", no World Map location or flags */
        psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_WLDCORE_MAGIC);
        psx.writeU32(FFT_ADDR_WORLD_MAP_FLAGS, 1);
        psx.writeU32(FFT_ADDR_WLD_MENU_DEPTH, 1);
        const raw = readFftRaw(psx.memory);
        const world = raw && fftState(raw, 0, new Set(['treasures']));
        expect(world).toMatchObject({ phase: 'loading', locationId: 'menus' });
        expect(world?.flags['onWorldMap']).toBeUndefined();
        expect(world?.flags['inTacticalBattle']).toBeUndefined();
        expect(shipped()).toMatchObject({
            locationId: 'ivalice-world-map',
            flags: { onWorldMap: true },
        });

        /* Before a battle starts, on what the decomp calls the deployment screen: a load */
        psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_BATTLE_MAGIC);
        psx.writeU32(FFT_ADDR_BATTLE_INIT_STEP, 10);
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_SKIPPED, 0);
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_FINISHED, 0);
        psx.writeU32(FFT_ADDR_OVERLAY_COMPANION + 4, FFT_COMPANION_ATTACK_MAGIC_4);
        const before = readFftRaw(psx.memory);
        const deploy = before && fftState(before, 0, new Set(['treasures']));
        expect(deploy?.phase).toBe('loading');
        expect(deploy?.flags['onDeployment']).toBeUndefined();
        expect(shipped()).toMatchObject({ phase: 'paused', flags: { onDeployment: true } });

        /* FFT-27: the screen's program is loaded, the map hasn't begun to: the screen is still black */
        psx.writeU32(FFT_ADDR_BATTLE_INIT_STEP, 0);
        expect(shipped()).toMatchObject({ phase: 'loading', flags: { onDeployment: false } });
        psx.writeU32(FFT_ADDR_BATTLE_INIT_STEP, 3);
        expect(shipped()).toMatchObject({ phase: 'paused', flags: { onDeployment: true } });
    });

    it('shows a CT gauge past 100 off the unit turn as the game holds it, never capped', () => {
        const psx = seedFftBattleConsole();
        const ramzaBase = FFT_ADDR_BATTLE_UNITS + 16 * FFT_BATTLE_UNIT_STRIDE;
        psx.write(ramzaBase + FFT_BATTLE_UNIT.ct, 1, 120);
        expect(decodeAll(psx.memory)?.counters?.['ct']).toBe(120);
        psx.write(ramzaBase + FFT_BATTLE_UNIT.hasTurn, 1, 1);
        expect(decodeAll(psx.memory)?.counters?.['ct']).toBe(100);
    });

    it("lists every untracked evidence group in the README's Untracked table", () => {
        const readme = fs.readFileSync(path.join(import.meta.dirname, 'README.md'), 'utf8');
        const table = readme.slice(readme.indexOf('### Untracked'));
        for (const group of FFT_EVIDENCE_GROUPS) {
            if (FFT_TRACKED.has(group)) continue;
            expect(table, group).toContain(`| \`${group}\` |`);
        }
    });

    it('FFT-17: counts Ramza’s EXP down to the next level, his unit’s in a battle, and 0 at level 99', () => {
        const psx = seedFftBattleConsole();
        const unit = FFT_ADDR_BATTLE_UNITS + 16 * FFT_BATTLE_UNIT_STRIDE;
        const level = (lv: number, exp: number) => {
            psx.write(unit + FFT_BATTLE_UNIT.level, 1, lv);
            psx.write(unit + FFT_BATTLE_UNIT.exp, 1, exp);
            const { ramzaExp, expToNext, expStep } = decodeAll(psx.memory)?.counters ?? {};
            return { ramzaExp, expToNext, expStep };
        };
        expect(level(1, 0)).toEqual({ ramzaExp: 0, expToNext: 100, expStep: 100 });
        expect(level(98, 99)).toEqual({ ramzaExp: 99, expToNext: 1, expStep: 100 });
        expect(level(99, 40)).toEqual({ ramzaExp: 40, expToNext: 0, expStep: undefined });
        /* his party record still says 88 to go: a battle's own answer, or none */
        expect(level(36, 250)).toEqual({ ramzaExp: 250, expToNext: undefined, expStep: undefined });

        const vitals = fftPack.catalogue.inventoryLayouts.find(l => l.id === 'ramza_and_battle_vitals');
        expect(vitals?.kind === 'counters' && vitals.counters.slice(3, 6)).toEqual(['ramzaLevel', 'ramzaExp', 'expToNext']);
        /* and the level bar's */
        expect(fftPack.catalogue.levelProgress).toEqual({ toNext: 'expToNext', step: 'expStep', level: 'ramzaLevel' });
    });

    it('shows a hacked save as the game holds it instead of blanking the state', () => {
        /* fail-loud.md, "The game's own value" (decided 2026-12-17) */
        const psx = seedFftBattleConsole();
        psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.spriteSet, 1, 0);
        const ramzaBase = FFT_ADDR_BATTLE_UNITS + 16 * FFT_BATTLE_UNIT_STRIDE;
        psx.write(ramzaBase + FFT_BATTLE_UNIT.level, 1, 0);
        psx.write(ramzaBase + FFT_BATTLE_UNIT.hp, 2, 1500);
        psx.write(ramzaBase + FFT_BATTLE_UNIT.maxHp, 2, 1200);
        psx.writeU32(FFT_ADDR_PLAYTIME_FRAMES + 4, 75);
        const hacked = decodeAll(psx.memory);
        expect(hacked).not.toBeNull();
        expect(hacked?.counters).toMatchObject({ partySize: 0, ramzaLevel: 0, hp: 1500, maxHp: 1200 });
        /* the seed's 5:12 and a clock's 75 s, summed as held */
        expect(hacked?.counters?.['playtimeMs']).toBe(((5 * 60 + 12) * 60 + 75) * 1000);
    });

    it('covers BIOS boot, CD transfer guard, OPEN.BIN, WLDCORE World Map, Deployment, Battle Menu, Game Over variants, and fail-loud reads', () => {
        const cold = consolePsx(FFT_US_BUILD);
        expect(fftSource.createSession(cold.memory)?.poll()).toMatchObject({
            phase: 'loading',
            locationId: 'menus',
            counters: {},
        });

        const psx = seedFftBattleConsole();
        const session = sessionWithAll(psx.memory);

        /* Active CD overlay read into 0x80067000 forces loading */
        psx.writeU32(FFT_ADDR_CD_STATE, 3);
        psx.writeU32(FFT_ADDR_CD_DEST, FFT_ADDR_OVERLAY_MAIN);
        expect(session?.poll()?.phase).toBe('loading');
        psx.writeU32(FFT_ADDR_CD_STATE, 0);

        /* OPEN.BIN: Title (handler 2) vs Ending Credits (handler 10) */
        psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_OPEN_MAGIC);
        psx.writeU32(FFT_ADDR_OPEN_DEPTH, 1);
        psx.writeU32(FFT_ADDR_OPEN_HANDLERS, 2);
        expect(session?.poll()).toMatchObject({ phase: 'title', locationId: 'menus' });
        psx.writeU32(FFT_ADDR_OPEN_HANDLERS, 10);
        expect(session?.poll()).toMatchObject({ phase: 'cutscene', locationId: 'menus' });

        /* WLDCORE.BIN: the World Map's marker, y down the map, angle 0 facing down it; then the Formation menu */
        psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_WLDCORE_MAGIC);
        psx.writeU32(FFT_ADDR_WORLD_MAP_FLAGS, 1);
        psx.writeU32(FFT_ADDR_WLD_SELECTED_LOC, 10);
        /* FFT-14: the title's Tutorial, in the same program: no place, no arrow */
        psx.writeU32(FFT_ADDR_WLD_MENU_DEPTH, 1);
        psx.writeU32(FFT_ADDR_WORLD_MAP_FLAGS, FFT_WORLD_MAP_FLAG.running | FFT_WORLD_MAP_FLAG.titleTutorial);
        const tutorial = session?.poll();
        expect(tutorial).toMatchObject({ locationId: 'menus', position: null });
        expect(tutorial?.flags['onWorldMap']).toBeUndefined();
        psx.writeU32(FFT_ADDR_WORLD_MAP_FLAGS, FFT_WORLD_MAP_FLAG.running);
        /* FFT-14: the program is up before its marker has a place: no arrow in the middle of the map */
        psx.writeU32(FFT_ADDR_WLD_MENU_DEPTH, 0);
        expect(session?.poll()).toMatchObject({ phase: 'loading', position: null });
        psx.writeU32(FFT_ADDR_WLD_MENU_DEPTH, 1);
        for (const [angle, headingDeg] of [
            [0, 180],
            [0x400, 270],
            [0x800, 0],
            [0xc00, 90],
            [-0xc00 >>> 0, 270],
        ] as const) {
            psx.writeU32(FFT_ADDR_WLD_MARKER + FFT_WLD_MARKER.angle, angle);
            psx.write(FFT_ADDR_WLD_MARKER + FFT_WLD_MARKER.x, 2, -45 & 0xffff);
            psx.write(FFT_ADDR_WLD_MARKER + FFT_WLD_MARKER.y, 2, 30);
            expect(session?.poll()).toMatchObject({
                phase: 'in_stage',
                locationId: 'ivalice-world-map',
                position: { x: -45, y: 0, z: -30, headingDeg },
            });
        }
        psx.writeU32(FFT_ADDR_OVERLAY_WORLD, FFT_OVERLAY_WORLD_MAGIC);
        /* FFT-15: what each screen holds, in the World Map run or by the decomp's names for the menus */
        for (const [screen, depth, top, request, shopStep, shopMenu, phase] of [
            ['the map, no shop entered yet', 1, 0, 0, 0, 0, 'in_stage'],
            ["a town's own menu", 2, 4, 0, 0, 0, 'in_stage'],
            ['a text window', 2, 2, 0, 0, 0, 'in_stage'],
            ['a message', 2, 3, 0, 0, 0, 'in_stage'],
            ['the change to an event', 2, 35, 0, 0, 0, 'in_stage'],
            ['the focus on a place', 2, 50, 0, 0, 0, 'in_stage'],
            ['a road being drawn', 2, 53, 0, 0, 0, 'in_stage'],
            ['a place coming into sight', 2, 54, 0, 0, 0, 'in_stage'],
            ['the Brave Story', 2, 28, 0, 0, 0, 'paused'],
            ['the menu', 2, 1, 0, 0, 0, 'paused'],
            ['the bar', 2, 5, 0, 0, 0, 'paused'],
            ['Formation', 1, 0, 1, 0, 0, 'paused'],
            ["the shop's first menu", 1, 0, 0, 0, 1, 'paused'],
            ["the shop's list", 1, 0, 0, 1, 0, 'paused'],
            ['the map, after a shop', 1, 0, 0, 0xffff, 0, 'in_stage'],
        ] as const) {
            psx.writeU32(FFT_ADDR_WLD_MENU_DEPTH, depth);
            psx.writeU32(FFT_ADDR_WLD_MENU_TYPES + 4 * (depth - 1), top);
            psx.write(FFT_ADDR_WORLD_SCREEN_REQ, 2, request);
            psx.write(FFT_ADDR_WORLD_SHOP_STEP, 2, shopStep);
            psx.write(FFT_ADDR_WORLD_SHOP_MENU_RUNNING, 1, shopMenu);
            expect(session?.poll()?.phase, screen).toBe(phase);
            psx.writeU32(FFT_ADDR_WLD_MENU_TYPES + 4 * (depth - 1), 0);
        }
        /* the shops' program gone from memory: what lies at its addresses is something else's */
        psx.writeU32(FFT_ADDR_WLD_MENU_DEPTH, 1);
        psx.write(FFT_ADDR_WORLD_SCREEN_REQ, 2, 1);
        psx.write(FFT_ADDR_WORLD_SHOP_STEP, 2, 1);
        psx.writeU32(FFT_ADDR_OVERLAY_WORLD, 0);
        expect(session?.poll()?.phase).toBe('in_stage');
        psx.writeU32(FFT_ADDR_OVERLAY_WORLD, FFT_OVERLAY_WORLD_MAGIC);
        psx.write(FFT_ADDR_WORLD_SCREEN_REQ, 2, 0);

        /* BATTLE.BIN: Deployment screen, In-Battle Status & Unit List, Unknown mapId -> null */
        psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_BATTLE_MAGIC);
        psx.writeU32(FFT_ADDR_BATTLE_INIT_STEP, 10);
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_SKIPPED, 0);
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_FINISHED, 0);
        psx.writeU32(FFT_ADDR_OVERLAY_COMPANION + 4, FFT_COMPANION_ATTACK_MAGIC_4);
        expect(session?.poll()).toMatchObject({
            phase: 'paused',
            locationId: 'orbonne-monastery',
            flags: expect.objectContaining({ onDeployment: true }),
        });

        /* Deployment steps: skipped or finished -> still loading the battle, not the screen */
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_SKIPPED, 1);
        expect(session?.poll()).toMatchObject({
            phase: 'loading',
            locationId: 'orbonne-monastery',
            flags: expect.objectContaining({ onDeployment: false }),
        });
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_SKIPPED, 0);
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_FINISHED, 1);
        expect(session?.poll()?.flags['onDeployment']).toBe(false);
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_FINISHED, 0);

        /* An unknown map before the battle starts: the deployment screen can't be placed (null),
           anything else is a load into the menus */
        psx.writeU32(FFT_ADDR_BATTLE_MAP_ID, 125);
        psx.writeU32(FFT_ADDR_SCRIPT_MAP_ID, 125);
        expect(session?.poll()).toBeNull();
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_SKIPPED, 1);
        expect(session?.poll()).toMatchObject({ phase: 'loading', locationId: 'menus' });
        psx.writeU32(FFT_ADDR_BATTLE_DEPLOY_SKIPPED, 0);
        psx.writeU32(FFT_ADDR_BATTLE_MAP_ID, 56);
        psx.writeU32(FFT_ADDR_SCRIPT_MAP_ID, 56);

        psx.writeU32(FFT_ADDR_BATTLE_INIT_STEP, 13);
        psx.writeU32(FFT_ADDR_BATTLE_MAP_ID, 125);
        psx.writeU32(FFT_ADDR_SCRIPT_MAP_ID, 125);
        expect(session?.poll()).toBeNull();
        psx.writeU32(FFT_ADDR_BATTLE_MAP_ID, 56);
        psx.writeU32(FFT_ADDR_SCRIPT_MAP_ID, 56);

        psx.writeU32(FFT_ADDR_BATTLE_STATUS_SELECTED, 1);
        expect(session?.poll()?.phase).toBe('paused');
        psx.writeU32(FFT_ADDR_BATTLE_STATUS_SELECTED, 0);

        psx.writeU32(FFT_ADDR_BATTLE_COMPANION_STATE, 2); // BUNIT
        expect(session?.poll()?.phase).toBe('paused');
        psx.writeU32(FFT_ADDR_BATTLE_COMPANION_STATE, 0);

        /* Game Over: 0x190, 0x194, finish-op 0x82xx, and 0x12c exclusion */
        psx.writeU32(FFT_ADDR_BATTLE_STATE, 52);
        psx.writeU32(FFT_ADDR_CURRENT_EVENT, 0x190);
        expect(session?.poll()?.flags.gameOver).toBe(true);

        psx.writeU32(FFT_ADDR_CURRENT_EVENT, 0x194);
        expect(session?.poll()?.flags.gameOver).toBe(true);

        psx.writeU32(FFT_ADDR_CURRENT_EVENT, 0x050);
        psx.write(FFT_ADDR_SCENARIO_FINISH_OPS + 0x050 * 2, 2, 0x8201);
        expect(session?.poll()?.flags.gameOver).toBe(true);

        psx.writeU32(FFT_ADDR_CURRENT_EVENT, 0x12c);
        psx.write(FFT_ADDR_SCENARIO_FINISH_OPS + 0x12c * 2, 2, 0x8201);
        const notOver = session?.poll();
        if (!notOver) throw new Error('expected a decoded 0x12c scene');
        expect(notOver.phase).toBe('cutscene');
        expect(notOver.flags['gameOver']).toBeUndefined();

        /* Empty counters in packViewsFor omit unknown fields instead of inventing 0 / 1 / 2 */
        const emptyViews = packViewsFor(fftPack, {
            phase: 'cutscene',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'orbonne-monastery',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        });
        expect(emptyViews.statusStrip?.right).toBeUndefined();
        expect(emptyViews.statusStrip?.detail).toBeUndefined();
        expect(emptyViews.facts.join('\n')).not.toMatch(/Foes 0|Ch\.1|Squad 1|0 Gil|2\/20/);

        /* The same on the World Map and in a live battle */
        const rows: Array<{ phase: 'in_stage'; locationId: string; flags: Record<string, boolean> }> = [
            { phase: 'in_stage', locationId: 'ivalice-world-map', flags: { onWorldMap: true } },
            {
                phase: 'in_stage',
                locationId: 'orbonne-monastery',
                flags: { onWorldMap: false, inTacticalBattle: true },
            },
        ];
        for (const row of rows) {
            const views = packViewsFor(fftPack, {
                ...row,
                provenance: { source: 'ram', asOf: 0 },
                position: null,
                objectives: {},
                counters: {},
            });
            const text = [views.statusStrip?.right, views.statusStrip?.detail, ...views.facts].join('\n');
            expect(text, row.locationId).not.toMatch(/Foes 0|Ch\.1|Squad 1|0 Gil|2\/20|HP 0|Lv 1/);
        }

        /* Mode-specific failed memory reads abort the sample (return null) */
        for (const blockedAddr of [
            FFT_ADDR_BATTLE_STATE,
            FFT_ADDR_BATTLE_UNITS,
            FFT_ADDR_WLD_MARKER,
            FFT_ADDR_WORLD_SHOP_STEP,
            FFT_ADDR_OPEN_HANDLERS,
        ]) {
            if (blockedAddr === FFT_ADDR_WLD_MARKER || blockedAddr === FFT_ADDR_WORLD_SHOP_STEP) {
                psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_WLDCORE_MAGIC);
                psx.writeU32(FFT_ADDR_OVERLAY_WORLD, FFT_OVERLAY_WORLD_MAGIC);
            } else if (blockedAddr === FFT_ADDR_OPEN_HANDLERS) {
                psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_OPEN_MAGIC);
            } else {
                psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_BATTLE_MAGIC);
                psx.writeU32(FFT_ADDR_BATTLE_INIT_STEP, 13);
            }
            const failingMem = {
                ...psx.memory,
                read(guest: bigint, length: number) {
                    if (Number(guest) === blockedAddr) return null;
                    return psx.memory.read(guest, length);
                },
            };
            expect(decodeAll(failingMem), `blocked 0x${blockedAddr.toString(16)}`).toBeNull();
        }
    });

    /* What memory holds on each, in the README's shared-save runs of the back-to-back battles, but the last */
    it.each([
        ['the black before it, its program just read', 1, 0, 0, 'loading'],
        ['the units', 1, 1, 0, 'paused'],
        ['the Ability menu', 1, 0, 2, 'paused'],
        ['the job wheel', 1, 0, 3, 'paused'],
        ['the black after it', 0, 0, 0, 'loading'],
        /* not seen in a run: left, whatever its other two still hold */
        ['left, with its last menu still in memory', 0, 1, 2, 'loading'],
    ] as const)('FFT-29: Formation between two battles, with no World Map behind it: %s', (_screen, running, unitsUp, menu, phase) => {
        const psx = seedFftBattleConsole();
        psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_WLDCORE_MAGIC);
        psx.writeU32(FFT_ADDR_OVERLAY_WORLD, FFT_OVERLAY_WORLD_MAGIC);
        psx.writeU32(FFT_ADDR_WORLD_MAP_FLAGS, 0);
        psx.write(FFT_ADDR_FORMATION_RUNNING, 1, running);
        psx.write(FFT_ADDR_FORMATION_UNITS_UP, 1, unitsUp);
        psx.writeU32(FFT_ADDR_FORMATION_MENU, menu);
        const state = fftSource.createSession(psx.memory)?.poll();
        expect(state).toMatchObject({ phase, position: null });
        /* another program at its addresses says nothing of it */
        psx.writeU32(FFT_ADDR_OVERLAY_WORLD, 0);
        expect(fftSource.createSession(psx.memory)?.poll()?.phase).toBe('loading');
    });

    it('FFT-28: a place is reached once the save has it on the World Map, and by its own bit alone', () => {
        const psx = seedFftBattleConsole();
        const reached = () => {
            const state = fftSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('expected state');
            return FFT_WORLD_NODES.filter(n => evaluate(fftPlaceOnMap(n.nodeId), state) === 'met').map(n => n.nodeId);
        };
        expect(reached()).toEqual([]);
        for (const { nodeId } of FFT_WORLD_NODES) {
            psx.write(FFT_ADDR_WORLD_PLACES + (nodeId >> 3), 1, 1 << (nodeId & 7));
            expect(reached()).toEqual([nodeId]);
            psx.write(FFT_ADDR_WORLD_PLACES + (nodeId >> 3), 1, 0);
        }
        /* unread, unknown: never "not reached" */
        const raw = readFftRaw(psx.memory);
        const off = raw && fftState(raw, 0, new Set(['treasures']));
        if (!off) throw new Error('expected state');
        expect(evaluate(fftPlaceOnMap(0), off)).toBe('unknown');
    });

    it('every read, failing alone, aborts the sample, in a battle and on the World Map', () => {
        const psx = seedFftBattleConsole();
        const modes = {
            battle: () => undefined,
            world: () => {
                psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_WLDCORE_MAGIC);
                psx.writeU32(FFT_ADDR_OVERLAY_WORLD, FFT_OVERLAY_WORLD_MAGIC);
            },
        };
        for (const [mode, enter] of Object.entries(modes)) {
            enter();
            expect(decodeAll(psx.memory), mode).not.toBeNull();
            const { reads, survivors } = readsThatDontAbort(psx.memory, decodeAll);
            expect(reads, mode).toEqual(
                expect.arrayContaining([
                    FFT_ADDR_PARTY_UNITS,
                    FFT_ADDR_CURRENT_EVENT,
                    FFT_ADDR_ITEM_QUANTITIES,
                    FFT_ADDR_ITEM_LOCATION_FLAGS,
                ]),
            );
            expect(survivors.map(a => a.toString(16)), mode).toEqual([]);
        }
    });

    const snapshotsDir = process.env.FFT_SNAPSHOTS;
    it.runIf(Boolean(snapshotsDir))(
        'decodes real BizHawk 2.10 blind boot-recipe snapshots across boot, Title/Name Entry, Orbonne Chapel (MAP062), and Orbonne Exterior live combat & Status Screen (MAP056)',
        () => {
            const loadFrame = (frame: string) => {
                const psx = consolePsx(FFT_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(snapshotsDir ?? '', frame, 'ram.bin')));
                const state = decodeAll(psx.memory);
                expect(state, `frame ${frame}`).not.toBeNull();
                if (!state) throw new Error(`null state at ${frame}`);
                expect(GameStateSchema.safeParse(state).success, `schema ${frame}`).toBe(true);
                return state;
            };
            /* FFT-23: how high the unit's own tile is, in the snapshot's own table (these stand on the ground, not over it) */
            const groundUnder = (frame: string, at: { x: number; z: number } | null | undefined): number => {
                if (!at) throw new Error(`no position at ${frame}`);
                const ram = fs.readFileSync(path.join(snapshotsDir ?? '', frame, 'ram.bin'));
                const place = Math.floor(at.z / 100) * ram.readUInt8(FFT_ADDR_TERRAIN_WIDTH & 0x1fffffff) + Math.floor(at.x / 100);
                const tile = (FFT_ADDR_TILES & 0x1fffffff) + place * FFT_TILE_BYTES;
                return (ram.readUInt8(tile + 2) + (ram.readUInt8(tile + 3) & 31) / 2) * FFT_STEP_UNITS;
            };

            /* Every snapshot of the run decodes to a valid state, not only the ones named below */
            const frames = fs
                .readdirSync(snapshotsDir ?? '')
                .filter(f => fs.existsSync(path.join(snapshotsDir ?? '', f, 'ram.bin')))
                .sort();
            expect(frames.length).toBeGreaterThanOrEqual(6);
            let inBattle = 0;
            const turns = new Set<number>();
            for (const f of frames) {
                const state = loadFrame(f);
                const c = state.counters ?? {};
                /* FFT-10: the marker is on the unit the snapshot's own bytes give the turn to */
                if (state.position?.roomId !== undefined && state.phase === 'in_stage') {
                    const ram = fs.readFileSync(path.join(snapshotsDir ?? '', f, 'ram.bin'));
                    const byte = (slot: number, off: number) =>
                        ram[(FFT_ADDR_BATTLE_UNITS & 0x1fffff) + slot * FFT_BATTLE_UNIT_STRIDE + off];
                    const slots = Array.from({ length: 21 }, (_, i) => i).filter(
                        i => byte(i, FFT_BATTLE_UNIT.existence) === 1,
                    );
                    const acting = slots.find(i => byte(i, FFT_BATTLE_UNIT.hasTurn) === 1);
                    if (acting !== undefined) turns.add(acting);
                    const own =
                        acting !== undefined &&
                        ((byte(acting, FFT_BATTLE_UNIT.teamFlags) ?? 0) & 0x38) === 0x08;
                    const ramza = slots.find(i => [1, 2, 3].includes(byte(i, FFT_BATTLE_UNIT.identity) ?? 0));
                    const at = own ? acting : ramza;
                    if (at === undefined) throw new Error(`${f}: no Ramza`);
                    expect([state.position.x, state.position.z], f).toEqual([
                        (byte(at, FFT_BATTLE_UNIT.gridX) ?? 0) * 100 + 50,
                        (byte(at, FFT_BATTLE_UNIT.gridY) ?? 0) * 100 + 50,
                    ]);
                }
                if (c['partySize'] === undefined) continue;
                inBattle++;
                /* a new game: Ramza alone in the company, the two starting jobs, nothing found */
                expect(c, f).toMatchObject({
                    partySize: 1,
                    guestsInCompany: 0,
                    unlockedJobs: 2,
                    zodiacStones: 0,
                    scripturesAndNovels: 0,
                    rareTreasures: 0,
                    unexploredLands: 0,
                });
            }
            expect(inBattle).toBeGreaterThan(0);
            expect(turns.size, 'a turn of Ramza’s and one of a guest’s').toBeGreaterThan(1);

            expect(loadFrame('001400')).toMatchObject({ phase: 'loading', locationId: 'menus' });
            expect(loadFrame('003200')).toMatchObject({ phase: 'title', locationId: 'menus' });
            expect(loadFrame('021200')).toMatchObject({ phase: 'title', locationId: 'menus' });

            /* 038000: Orbonne Monastery Chapel (`MAP062`, 14x10, cutscene) */
            const chapel = loadFrame('038000');
            expect(chapel).toMatchObject({
                phase: 'cutscene',
                locationId: 'orbonne-monastery',
                /* Room and facing only: no tile positions from the run in this file */
                position: { y: groundUnder('038000', chapel.position), headingDeg: 90, roomId: 62 },
            });
            expect(chapel.counters).toMatchObject({
                chapter: 1,
                hp: 51,
                maxHp: 51,
                mp: 15,
                maxMp: 15,
                ramzaLevel: 1,
                ramzaExp: 16,
                expToNext: 84,
                alliesDeployed: 6,
                enemiesRemaining: 2,
                gil: 2000,
                zodiacStones: 0,
            });
            expect(chapel.npcs?.map(n => n.label)).toEqual(
                expect.arrayContaining([
                    expect.stringContaining('Ovelia'),
                    expect.stringContaining('Simon'),
                    expect.stringContaining('Agrias'),
                    expect.stringContaining('Gafgarion'),
                    expect.stringContaining('Rad'),
                ]),
            );
            expect(chapel.enemies).toHaveLength(2);

            /* 045871: Orbonne Monastery Exterior (`MAP056`, live combat — Gafgarion casting Night Sword) */
            const combat1 = loadFrame('045871');
            expect(combat1).toMatchObject({
                phase: 'in_stage',
                locationId: 'orbonne-monastery',
                position: { y: groundUnder('045871', combat1.position), headingDeg: 180, roomId: 56 },
            });
            expect(combat1.counters).toMatchObject({
                hp: 155,
                maxHp: 155,
                mp: 25,
                maxMp: 25,
                ct: 90,
                ramzaLevel: 9,
                ramzaExp: 68,
                ramzaBrave: 45,
                ramzaFaith: 74,
                pa: 6,
                ma: 4,
                speed: 6,
                alliesDeployed: 6,
                enemiesRemaining: 5,
            });
            expect(combat1.enemies?.some(e => e.label.includes('57/57'))).toBe(true);

            /* 047500: Ramza's active turn Menu on MAP056 (`screen.png`: Lv.09 Exp.68 HP 155/155 MP 025/025 CT 100/100 Brave 45 Faith 74; Archer damaged 57/57 -> 15/57) */
            const combat2 = loadFrame('047500');
            expect(combat2).toMatchObject({
                phase: 'in_stage',
                locationId: 'orbonne-monastery',
            });
            /* Ramza hasn't moved between the two combat frames */
            expect(combat2.position).toEqual(combat1.position);
            expect(combat2.counters).toMatchObject({
                hp: 155,
                maxHp: 155,
                mp: 25,
                maxMp: 25,
                ct: 100,
                ramzaLevel: 9,
                ramzaExp: 68,
                ramzaBrave: 45,
                ramzaFaith: 74,
            });
            expect(combat2.enemies?.some(e => e.label.includes('15/57'))).toBe(true);

            /* 048000: Ramza's full Status Screen (`screen.png`: Move 5, Jump 3, Speed 06, AT 06, MA 04, Mythril Sword; phase: 'paused') */
            const statusScreen = loadFrame('048000');
            expect(statusScreen).toMatchObject({
                phase: 'paused',
                locationId: 'orbonne-monastery',
            });
            expect(statusScreen.counters).toMatchObject({
                hp: 155,
                maxHp: 155,
                mp: 25,
                maxMp: 25,
                ct: 100,
                pa: 6,
                ma: 4,
                speed: 6,
            });
        },
        30_000,
    );
});
