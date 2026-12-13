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
    FFT_ADDR_STORY_PROGRESS,
    FFT_ADDR_TERRAIN_WIDTH,
    FFT_ADDR_TREASURE_BITS,
    FFT_ADDR_UNEXPLORED_LANDS,
    FFT_ADDR_WLD_SELECTED_LOC,
    FFT_ADDR_WORLD_FORMATION_ACTIVE,
    FFT_ADDR_WORLD_LOCATION,
    FFT_ADDR_WORLD_MAP_FLAGS,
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
    it('derives Chapters 1..4 and Brave Story treasure bits accurately', () => {
        expect(fftChapterForProgress(0, 1, 1)).toBe(1);
        expect(fftChapterForProgress(14, 1, 40)).toBe(1);
        expect(fftChapterForProgress(15, 2, 50)).toBe(2);
        expect(fftChapterForProgress(41, 2, 120)).toBe(3);
        expect(fftChapterForProgress(41, 3, 121)).toBe(4);
        expect(fftChapterForProgress(53, 3, 200)).toBe(4);
        expect(fftHasTreasure([0, 0, 0, 0, 0x09, 0x04], 31)).toBe(true); // Germonik
        expect(fftHasTreasure([0, 0, 0, 0, 0x09, 0x04], 34)).toBe(true); // Aries
        expect(fftHasTreasure([0, 0, 0, 0, 0x09, 0x04], 41)).toBe(true); // Scorpio
    });

    it('decodes tactical combat state, Ramza/Guest/Enemy grid coordinates, Zodiac Stones, and pack views', () => {
        const psx = seedFftBattleConsole();
        const state = fftSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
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
        expect(state!.counters).toMatchObject({
            chapter: 3,
            storyProgress: 37,
            hp: 42,
            maxHp: 210,
            mp: 38,
            maxMp: 55,
            ct: 80,
            ramzaLevel: 28,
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
        expect(state!.inventory).toEqual(
            expect.arrayContaining([
                'stone_aries',
                'stone_scorpio',
                'treasure_germonik',
                'item_excalibur',
                'item_materia_blade',
            ]),
        );
        expect(state!.npcs).toHaveLength(1);
        expect(state!.npcs?.[0]).toMatchObject({
            x: 550,
            z: 450,
            headingDeg: 90,
            roomId: 56,
        });
        expect(state!.enemies).toHaveLength(1);
        expect(state!.enemies?.[0]).toMatchObject({
            x: 450,
            z: 950,
            headingDeg: 180,
            roomId: 56,
        });

        const views = packViewsFor(fftPack, state!);
        expect(views.statusStrip?.tone).toBe('warning'); // 42 * 4 <= 210
        expect(views.statusStrip?.right).toBe('Foes 1 · Ch.3');
        expect(views.facts.join('\n')).toContain('Aries (Belias)');
        expect(views.facts.join('\n')).toContain('Excalibur');
    });

    it('covers BIOS boot, CD transfer guard, OPEN.BIN Title/Ending, WLDCORE World Map & Formation, Deployment, Battle Menu, and Game Over', () => {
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

        /* WLDCORE.BIN: Ivalice World Map cursor at Dorter Trade City (node 9 -> selectedLoc 10) & Formation Menu */
        psx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_WLDCORE_MAGIC);
        psx.writeU32(FFT_ADDR_WORLD_MAP_FLAGS, 1);
        psx.writeU32(FFT_ADDR_WLD_SELECTED_LOC, 10); // node 9 = Dorter
        expect(session?.poll()).toMatchObject({
            phase: 'in_stage',
            locationId: 'ivalice-world-map',
            position: { x: 0, y: 0, z: 0, headingDeg: 0 },
        });
        psx.writeU32(FFT_ADDR_OVERLAY_WORLD, FFT_OVERLAY_WORLD_MAGIC);
        psx.write(FFT_ADDR_WORLD_FORMATION_ACTIVE, 1, 1);
        expect(session?.poll()?.phase).toBe('paused');
        psx.write(FFT_ADDR_WORLD_FORMATION_ACTIVE, 1, 0);

        /* BATTLE.BIN: Deployment screen, In-Battle Unit List, and Ramza Death Game Over */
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
        psx.writeU32(FFT_ADDR_BATTLE_COMPANION_STATE, 2); // BUNIT
        expect(session?.poll()?.phase).toBe('paused');
        psx.writeU32(FFT_ADDR_BATTLE_COMPANION_STATE, 0);

        psx.writeU32(FFT_ADDR_BATTLE_STATE, 52);
        psx.writeU32(FFT_ADDR_CURRENT_EVENT, 0x190); // Party wipeout Game Over
        expect(session?.poll()).toMatchObject({
            phase: 'cutscene',
            flags: expect.objectContaining({ gameOver: true }),
        });
    });

    const snapshotsDir = process.env.FFT_SNAPSHOTS;
    it.runIf(Boolean(snapshotsDir))(
        'decodes real BizHawk 2.10 New Game snapshots across boot, Title/Name Entry, Orbonne Chapel cutscene, and Orbonne Monastery battle',
        () => {
            const loadFrame = (frame: string) => {
                const psx = consolePsx(FFT_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(snapshotsDir ?? '', frame, 'ram.bin')));
                const state = fftSource.createSession(psx.memory)?.poll();
                expect(state, `frame ${frame}`).not.toBeNull();
                expect(GameStateSchema.safeParse(state).success, `schema ${frame}`).toBe(true);
                return state!;
            };

            const frames = fs
                .readdirSync(snapshotsDir ?? '')
                .filter(f => fs.existsSync(path.join(snapshotsDir ?? '', f, 'ram.bin')))
                .sort();
            expect(frames.length).toBeGreaterThanOrEqual(6);
            for (const f of frames) {
                loadFrame(f);
            }

            expect(loadFrame('001400')).toMatchObject({ phase: 'loading', locationId: 'menus' });
            expect(loadFrame('003200')).toMatchObject({ phase: 'title', locationId: 'menus' });
            expect(loadFrame('021200')).toMatchObject({ phase: 'title', locationId: 'menus' });

            /* Unpoked BATTLE.BIN Orbonne Monastery Chapel (`MAP062`, 14x10) */
            const unpoked = loadFrame('039500');
            expect(unpoked).toMatchObject({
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
            expect(unpoked.counters).toMatchObject({
                chapter: 1,
                hp: 51,
                maxHp: 51,
                alliesDeployed: 6,
                enemiesRemaining: 2,
                gil: 2000,
                zodiacStones: 0,
            });
            expect(unpoked.npcs?.map(n => n.label)).toEqual(
                expect.arrayContaining([
                    expect.stringContaining('Ovelia'),
                    expect.stringContaining('Simon'),
                    expect.stringContaining('Agrias'),
                    expect.stringContaining('Gafgarion'),
                    expect.stringContaining('Rad'),
                ]),
            );
            expect(unpoked.enemies).toHaveLength(2);
            expect(unpoked.enemies?.[0]).toMatchObject({ headingDeg: 180, roomId: 62 });

            /* Poked War Funds (`7777` Gil) + Aries Zodiac Stone & Germonik Scriptures at `041600` */
            const poked = loadFrame('041600');
            expect(poked.counters).toMatchObject({
                gil: 7777,
                zodiacStones: 1,
                scripturesAndNovels: 1,
            });
            expect(poked.inventory).toEqual(
                expect.arrayContaining(['stone_aries', 'treasure_germonik']),
            );
        },
        30_000,
    );
});
