import fs from 'node:fs';
import path from 'node:path';
import { GameStateSchema, packViewsFor } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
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
    FFT_ADDR_DEPLOY_SQUAD_COUNT,
    FFT_ADDR_EXE_BASE,
    FFT_ADDR_GIL,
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
    FFT_ADDR_STORY_PROGRESS,
    FFT_ADDR_TERRAIN_WIDTH,
    FFT_ADDR_TREASURE_BITS,
    FFT_ADDR_UNEXPLORED_LANDS,
    FFT_ADDR_WLD_SELECTED_LOC,
    FFT_ADDR_WLD_TRAVEL,
    FFT_ADDR_WORLD_FORMATION_ACTIVE,
    FFT_ADDR_WORLD_LOCATION,
    FFT_ADDR_WORLD_MAP_FLAGS,
    FFT_ADDR_WORLD_SHOP_STEP,
    FFT_BATTLE_UNIT,
    FFT_BATTLE_UNIT_STRIDE,
    FFT_COMPANION_ATTACK_MAGIC_4,
    FFT_EXE_MAGIC_0,
    FFT_EXE_MAGIC_1,
    FFT_OVERLAY_BATTLE_MAGIC,
    FFT_OVERLAY_OPEN_MAGIC,
    FFT_OVERLAY_WLDCORE_MAGIC,
    FFT_OVERLAY_WORLD_MAGIC,
    FFT_PARTY_UNIT,
    FFT_US_BUILD,
} from './addresses.js';
import { fftPack } from './pack.js';
import { fftChapterForProgress, fftHasTreasure, fftSource } from './source.js';

function seedFftBattleConsole() {
    const psx = consolePsx(FFT_US_BUILD);
    psx.writeU32(FFT_ADDR_EXE_BASE, FFT_EXE_MAGIC_0);
    psx.writeU32(FFT_ADDR_EXE_BASE + 4, FFT_EXE_MAGIC_1);
    psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_BATTLE_MAGIC);
    psx.writeU32(FFT_ADDR_BATTLE_INIT_STEP, 13);
    psx.writeU32(FFT_ADDR_BATTLE_STATE, 4);
    psx.writeU32(FFT_ADDR_BATTLE_MAP_ID, 56); // Orbonne Monastery (10x14)
    psx.write(FFT_ADDR_TERRAIN_WIDTH, 1, 10);
    psx.write(FFT_ADDR_TERRAIN_WIDTH + 4, 1, 14);
    psx.writeU32(FFT_ADDR_DEPLOY_SQUAD_COUNT, 5);
    psx.writeU32(FFT_ADDR_WORLD_LOCATION, 18); // Orbonne Monastery
    psx.writeU32(FFT_ADDR_STORY_PROGRESS, 37); // Chapter 3
    psx.writeU32(FFT_ADDR_GIL, 18500);
    psx.writeU32(FFT_ADDR_PLAYTIME_FRAMES + 4, 45);
    psx.writeU32(FFT_ADDR_PLAYTIME_FRAMES + 8, 12);
    psx.writeU32(FFT_ADDR_PLAYTIME_FRAMES + 12, 5);

    /* Treasures: Germonik Scriptures (t=31 -> byte 4 bit 0), Aries (t=34 -> byte 4 bit 3), Scorpio (t=41 -> byte 5 bit 2) */
    psx.write(FFT_ADDR_TREASURE_BITS + 4, 1, (1 << 0) | (1 << 3));
    psx.write(FFT_ADDR_TREASURE_BITS + 5, 1, 1 << 2);
    psx.write(FFT_ADDR_UNEXPLORED_LANDS, 2, 0x001f); // 5 lands

    /* Inventory: Excalibur (35) in bag, Materia Blade (32) equipped on Ramza */
    psx.write(FFT_ADDR_ITEM_QUANTITIES + 35, 1, 1);

    /* Ramza persistent slot 0 */
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.spriteSet, 1, 2); // Ch2-3 Ramza
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.partyId, 1, 0);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.jobId, 1, 2);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.equipment + 3, 1, 32); // Materia Blade
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.level, 1, 28);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.exp, 1, 64);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.brave, 1, 82);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.faith, 1, 70);
    psx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.unlockedJobs, 1, 0xfc); // 6 jobs

    /* Battle unit slot 16: Ramza at (4, 3) facing North (2 -> 0 deg) */
    const ramzaBase = FFT_ADDR_BATTLE_UNITS + 16 * FFT_BATTLE_UNIT_STRIDE;
    psx.write(ramzaBase + FFT_BATTLE_UNIT.identity, 1, 2);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.activeId, 1, 16);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.jobId, 1, 2);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.teamFlags, 1, 0x08); // Blue + player-controlled
    psx.write(ramzaBase + FFT_BATTLE_UNIT.level, 1, 28);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.exp, 1, 64);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.brave, 1, 82);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.faith, 1, 70);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.hp, 2, 42);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.maxHp, 2, 210);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.mp, 2, 38);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.maxMp, 2, 55);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.pa, 1, 11);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.ma, 1, 9);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.speed, 1, 8);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.ct, 1, 80);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.gridX, 1, 4);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.gridY, 1, 3);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.posFlags, 1, 2); // North -> 0 deg
    psx.write(ramzaBase + FFT_BATTLE_UNIT.name, 1, 0xfe);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.jobName, 1, 0xfe);
    psx.write(ramzaBase + FFT_BATTLE_UNIT.existence, 1, 1);

    /* Battle unit slot 0: Guest Agrias at (5, 4) facing East (3 -> 90 deg) */
    const agriasBase = FFT_ADDR_BATTLE_UNITS;
    psx.write(agriasBase + FFT_BATTLE_UNIT.identity, 1, 30);
    psx.write(agriasBase + FFT_BATTLE_UNIT.activeId, 1, 0);
    psx.write(agriasBase + FFT_BATTLE_UNIT.jobId, 1, 30); // Holy Knight
    psx.write(agriasBase + FFT_BATTLE_UNIT.teamFlags, 1, 0x00); // Blue AI Guest
    psx.write(agriasBase + FFT_BATTLE_UNIT.level, 1, 14);
    psx.write(agriasBase + FFT_BATTLE_UNIT.exp, 1, 19);
    psx.write(agriasBase + FFT_BATTLE_UNIT.brave, 1, 71);
    psx.write(agriasBase + FFT_BATTLE_UNIT.faith, 1, 63);
    psx.write(agriasBase + FFT_BATTLE_UNIT.hp, 2, 195);
    psx.write(agriasBase + FFT_BATTLE_UNIT.maxHp, 2, 195);
    psx.write(agriasBase + FFT_BATTLE_UNIT.gridX, 1, 5);
    psx.write(agriasBase + FFT_BATTLE_UNIT.gridY, 1, 4);
    psx.write(agriasBase + FFT_BATTLE_UNIT.posFlags, 1, 3); // East -> 90 deg
    psx.write(agriasBase + FFT_BATTLE_UNIT.name, 1, 0xfe);
    psx.write(agriasBase + FFT_BATTLE_UNIT.jobName, 1, 0xfe);
    psx.write(agriasBase + FFT_BATTLE_UNIT.existence, 1, 1);

    /* Battle unit slot 1: Enemy Knight at (4, 9) facing South (0 -> 180 deg) */
    const foeBase = FFT_ADDR_BATTLE_UNITS + FFT_BATTLE_UNIT_STRIDE;
    psx.write(foeBase + FFT_BATTLE_UNIT.identity, 1, 0x80);
    psx.write(foeBase + FFT_BATTLE_UNIT.activeId, 1, 1);
    psx.write(foeBase + FFT_BATTLE_UNIT.jobId, 1, 76); // Knight
    psx.write(foeBase + FFT_BATTLE_UNIT.teamFlags, 1, 0x10); // Red Enemy
    psx.write(foeBase + FFT_BATTLE_UNIT.hp, 2, 134);
    psx.write(foeBase + FFT_BATTLE_UNIT.maxHp, 2, 160);
    psx.write(foeBase + FFT_BATTLE_UNIT.gridX, 1, 4);
    psx.write(foeBase + FFT_BATTLE_UNIT.gridY, 1, 9);
    psx.write(foeBase + FFT_BATTLE_UNIT.posFlags, 1, 0); // South -> 180 deg
    psx.write(foeBase + FFT_BATTLE_UNIT.name, 1, 0xfe);
    psx.write(foeBase + FFT_BATTLE_UNIT.jobName, 1, 0xfe);
    psx.write(foeBase + FFT_BATTLE_UNIT.existence, 1, 1);

    return psx;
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

    it('decodes tactical combat state, Ramza/Guest/Enemy grid coordinates, leader fallback, Zodiac Stones, and pack views', () => {
        const psx = seedFftBattleConsole();
        const state = fftSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        if (!state) return;
        expect(GameStateSchema.safeParse(state).success).toBe(true);
        expect(state).toMatchObject({
            phase: 'in_stage',
            locationId: 'orbonne-monastery',
            position: {
                x: 450,
                y: 0,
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
        expect(views.facts.join('\n')).toContain('Aries (Belias)');
        expect(views.facts.join('\n')).toContain('Excalibur');

        /* Leader fallback without Ramza: Agrias becomes leader, is NOT duplicated in npcs, and does NOT clobber ramza* counters */
        const ramzaBase = FFT_ADDR_BATTLE_UNITS + 16 * FFT_BATTLE_UNIT_STRIDE;
        psx.write(ramzaBase + FFT_BATTLE_UNIT.existence, 1, 0);
        const fallback = fftSource.createSession(psx.memory)?.poll();
        expect(fallback?.position).toMatchObject({ x: 550, z: 450, headingDeg: 90, roomId: 56 });
        expect(fallback?.npcs).toEqual([]);
        expect(fallback?.counters).toMatchObject({
            hp: 195,
            maxHp: 195,
            ramzaLevel: 28,
            ramzaExp: 64,
            ramzaBrave: 82,
            ramzaFaith: 70,
        });
    });

    it('covers BIOS boot, CD transfer guard, OPEN.BIN, WLDCORE World Map, Deployment, Battle Menu, Game Over variants, and fail-loud reads', () => {
        const cold = consolePsx(FFT_US_BUILD);
        expect(fftSource.createSession(cold.memory)?.poll()).toMatchObject({
            phase: 'loading',
            locationId: 'menus',
            counters: {},
        });

        const psx = seedFftBattleConsole();
        const session = fftSource.createSession(psx.memory);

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

        /* WLDCORE.BIN: Ivalice World Map reports position: null (no committed node coordinates) & Formation Menu */
        psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_WLDCORE_MAGIC);
        psx.writeU32(FFT_ADDR_WORLD_MAP_FLAGS, 1);
        psx.writeU32(FFT_ADDR_WLD_SELECTED_LOC, 10);
        expect(session?.poll()).toMatchObject({
            phase: 'in_stage',
            locationId: 'ivalice-world-map',
            position: null,
        });
        psx.writeU32(FFT_ADDR_OVERLAY_WORLD, FFT_OVERLAY_WORLD_MAGIC);
        psx.write(FFT_ADDR_WORLD_FORMATION_ACTIVE, 1, 1);
        expect(session?.poll()?.phase).toBe('paused');
        psx.write(FFT_ADDR_WORLD_FORMATION_ACTIVE, 1, 0);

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
        expect(session?.poll()?.flags.gameOver).toBeUndefined();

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

        /* Mode-specific failed memory reads abort the sample (return null) */
        for (const blockedAddr of [
            FFT_ADDR_BATTLE_STATE,
            FFT_ADDR_BATTLE_UNITS,
            FFT_ADDR_WLD_TRAVEL,
            FFT_ADDR_WORLD_SHOP_STEP,
            FFT_ADDR_OPEN_HANDLERS,
        ]) {
            if (blockedAddr === FFT_ADDR_WLD_TRAVEL || blockedAddr === FFT_ADDR_WORLD_SHOP_STEP) {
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
            expect(
                fftSource.createSession(failingMem)?.poll(),
                `blocked 0x${blockedAddr.toString(16)}`,
            ).toBeNull();
        }
    });

    const snapshotsDir = process.env.FFT_SNAPSHOTS;
    it.runIf(Boolean(snapshotsDir))(
        'decodes real BizHawk 2.10 blind boot-recipe snapshots across boot, Title/Name Entry, Orbonne Chapel (MAP062), and Orbonne Exterior live combat & Status Screen (MAP056)',
        () => {
            const loadFrame = (frame: string) => {
                const psx = consolePsx(FFT_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(snapshotsDir ?? '', frame, 'ram.bin')));
                const state = fftSource.createSession(psx.memory)?.poll();
                expect(state, `frame ${frame}`).not.toBeNull();
                if (!state) throw new Error(`null state at ${frame}`);
                expect(GameStateSchema.safeParse(state).success, `schema ${frame}`).toBe(true);
                return state;
            };

            expect(loadFrame('001400')).toMatchObject({ phase: 'loading', locationId: 'menus' });
            expect(loadFrame('003200')).toMatchObject({ phase: 'title', locationId: 'menus' });
            expect(loadFrame('021200')).toMatchObject({ phase: 'title', locationId: 'menus' });

            /* 038000: Orbonne Monastery Chapel (`MAP062`, 14x10, cutscene) */
            const chapel = loadFrame('038000');
            expect(chapel).toMatchObject({
                phase: 'cutscene',
                locationId: 'orbonne-monastery',
                position: {
                    x: 0,
                    y: 0,
                    z: 0,
                    headingDeg: 90,
                    roomId: 62,
                },
            });
            expect(chapel.counters).toMatchObject({
                chapter: 1,
                hp: 51,
                maxHp: 51,
                mp: 15,
                maxMp: 15,
                ramzaLevel: 1,
                ramzaExp: 16,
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
                position: {
                    x: 0,
                    y: 0,
                    z: 0,
                    headingDeg: 180,
                    roomId: 56,
                },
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
                position: { x: 0, y: 0, z: 0, headingDeg: 180, roomId: 56 },
            });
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
