import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkCatalogue, GameStateSchema, packViewsFor } from '@gameslate/sdk';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import {
    VS_ACTIONS,
    VS_ACTOR,
    VS_ADDR,
    VS_BATTLE_MODE,
    VS_ENTITY,
    VS_SLOT0,
    VS_START_STATE,
    VS_STATS,
    VS_US_BUILD,
} from './addresses.js';
import { decodeVsString } from './items.js';
import { vsPack } from './pack.js';
import { VS_ALL_GROUPS, VS_EVIDENCE_GROUPS, VS_TRACKED } from './evidence.js';
import { caveatAbout, readReadme, untrackedGroupsIn } from '../readme-sections.js';
import { readVsRaw, vsSource, vsState } from './source.js';

function seedWineCellarConsole() {
    const psx = consolePsx(VS_US_BUILD);
    psx.writeU32(VS_ADDR.SLOT0_SIGNATURE, VS_SLOT0.BATTLE_PRG);
    psx.write(VS_ADDR.IN_GAME, 4, 1);
    psx.write(VS_ADDR.START_STATE, 4, VS_START_STATE.NEW_GAME);
    psx.writeU32(VS_ADDR.BATTLE_MODE, VS_BATTLE_MODE.FREE_ROAM);
    psx.write(VS_ADDR.ROOM_LOADED, 1, 1);
    psx.write(VS_ADDR.ZONE_ZND_ID, 4, 9);
    psx.write(VS_ADDR.ZONE_MAP_ID, 4, 15);
    psx.write(VS_ADDR.ZONE_SCENE_ID, 4, 1); /* Wine Cellar */

    /* Map (znd=9, map=15) -> mpdId 25 ("The Hero's Winehall") */
    psx.write(VS_ADDR.LOCATION_ZONE_MAP_IDS + 25 * 2, 1, 9);
    psx.write(VS_ADDR.LOCATION_ZONE_MAP_IDS + 25 * 2 + 1, 1, 15);

    /* Clock: 01:15:30.00, 18 rooms visited, 3 chests opened, max chain 12 */
    psx.writeBytes(VS_ADDR.GAMETIME, new Uint8Array([0, 30, 15, 1]));
    psx.write(VS_ADDR.MAX_CHAIN, 2, 12);
    psx.writeU32(VS_ADDR.MAP_COMPLETION, 18);
    psx.writeU32(VS_ADDR.OPENED_CHEST_COUNT, 3);
    /* Keys: Bronze Key (0) + Iron Key (1); Sigils: Chamomile (0); Chest 3 opened */
    psx.write(VS_ADDR.KEYS_OBTAINED, 1, 1);
    psx.write(VS_ADDR.KEYS_OBTAINED + 1, 1, 1);
    psx.write(VS_ADDR.SIGILS_OBTAINED, 1, 1);
    psx.write(VS_ADDR.CHESTS_OPENED + 3, 1, 1);
    /* Boss Minotaur (bit 114 -> word 3 bit 18) defeated */
    psx.writeU32(VS_ADDR.ENEMY_KILL_FLAGS + 3 * 4, 1 << (114 - 96));

    /* Learned actions in vs_main_actions: Heal (65, spell), Whistle Sting (184, break art), Heavy Shot (22, chain) */
    for (const [actionId, actionType] of [
        [65, VS_ACTIONS.TYPE_SPELL],
        [92, VS_ACTIONS.TYPE_SPELL],
        [184, VS_ACTIONS.TYPE_BREAK_ART],
        [22, VS_ACTIONS.TYPE_BATTLE_ABILITY],
    ] as const) {
        const actionBase = VS_ADDR.MAIN_ACTIONS + actionId * VS_ACTIONS.STRIDE;
        psx.write(actionBase + VS_ACTIONS.TYPE_BYTE, 1, actionType << 1);
        psx.write(actionBase + VS_ACTIONS.UNLOCKED_BYTE, 1, VS_ACTIONS.UNLOCKED_MASK);
    }

    /* Ashley Actor @ 0x80120000, Stats @ 0x80121000, Entity @ 0x80122000 */
    const ashActor = 0x80120000;
    const ashStats = 0x80121000;
    const ashEnt = 0x80122000;
    psx.writeU32(VS_ADDR.ASHLEY_ACTOR_PTR, ashActor);
    psx.writeU32(VS_ADDR.BATTLE_ACTORS, ashActor);
    psx.writeU32(VS_ADDR.ENTITY_PTRS, ashEnt);
    psx.write(ashActor + VS_ACTOR.ROLE, 2, VS_ACTOR.ROLE_ASHLEY);
    psx.write(ashActor + VS_ACTOR.WEAPON_DRAWN, 4, 1);
    psx.writeU32(ashActor + VS_ACTOR.STATS_PTR, ashStats);
    psx.writeU32(ashActor + VS_ACTOR.ENTITY_PTR, ashEnt);

    psx.write(ashStats + VS_STATS.CURRENT_HP, 2, 220);
    psx.write(ashStats + VS_STATS.MAX_HP, 2, 250);
    psx.write(ashStats + VS_STATS.CURRENT_MP, 2, 74);
    psx.write(ashStats + VS_STATS.MAX_MP, 2, 95);
    psx.write(ashStats + VS_STATS.RISK, 2, 64);
    psx.write(ashStats + VS_STATS.TOTAL_STR, 2, 118);
    psx.write(ashStats + VS_STATS.TOTAL_INT, 2, 102);
    psx.write(ashStats + VS_STATS.TOTAL_AGL, 2, 99);
    psx.write(ashStats + VS_STATS.WEAPON_CUR_DP, 2, 8400);
    psx.write(ashStats + VS_STATS.WEAPON_MAX_DP, 2, 9200);
    psx.write(ashStats + VS_STATS.WEAPON_CUR_PP, 2, 65);
    psx.write(ashStats + VS_STATS.WEAPON_MAX_PP, 2, 100);

    psx.write(ashEnt + VS_ENTITY.POS_X, 2, 960);
    psx.write(ashEnt + VS_ENTITY.POS_Y, 2, -64);
    psx.write(ashEnt + VS_ENTITY.POS_Z, 2, 1536);
    psx.write(ashEnt + VS_ENTITY.FACING, 2, 0x800); /* North */

    /* Slot 1 Enemy @ 0x80123000, Entity @ 0x80124000 */
    const foeActor = 0x80123000;
    const foeEnt = 0x80124000;
    psx.writeU32(VS_ADDR.BATTLE_ACTORS + 4, foeActor);
    psx.writeU32(VS_ADDR.ENTITY_PTRS + 4, foeEnt);
    psx.write(foeActor + VS_ACTOR.ROLE, 2, 0x04); /* Engaged enemy */
    psx.write(foeActor + VS_ACTOR.DEFEATED, 1, 0);
    psx.writeU32(foeActor + VS_ACTOR.ENTITY_PTR, foeEnt);
    psx.write(foeEnt + VS_ENTITY.POS_X, 2, 960);
    psx.write(foeEnt + VS_ENTITY.POS_Y, 2, -64);
    psx.write(foeEnt + VS_ENTITY.POS_Z, 2, 1920);
    psx.write(foeEnt + VS_ENTITY.FACING, 2, 0x000); /* South */

    return psx;
}

describe('Vagrant Story pack & live RAM decoder', () => {
    it('passes the SDK catalogue contract check and decodes vsString bytes', () => {
        expect(checkCatalogue(vsPack.catalogue)).toEqual([]);
        /* "Fandango" in vsString: F=0x0F, a=0x24, n=0x31, d=0x27, a=0x24, n=0x31, g=0x2A, o=0x32, end=0xE7 */
        expect(
            decodeVsString(
                new Uint8Array([0x0f, 0x24, 0x31, 0x27, 0x24, 0x31, 0x2a, 0x32, 0xe7]),
            ),
        ).toBe('Fandango');
    });

    it('gates TITLE.PRG and real-time BATTLE.PRG attract demos (`startState` 3 & 4) as title/menus', () => {
        const psx = seedWineCellarConsole();
        const session = vsSource.createSession(psx.memory);

        /* Attract demo 1 running inside BATTLE.PRG */
        psx.write(VS_ADDR.START_STATE, 4, VS_START_STATE.ATTRACT_DEMO_1);
        const demo = session?.poll();
        expect(demo?.phase).toBe('title');
        expect(demo?.locationId).toBe('menus');
        expect(demo?.position).toBeNull();
        expect(demo?.inventory).toBeUndefined();

        /* TITLE.PRG loaded in Slot 0 */
        psx.writeU32(VS_ADDR.SLOT0_SIGNATURE, VS_SLOT0.TITLE_PRG);
        psx.write(VS_ADDR.IN_GAME, 4, 0);
        const title = session?.poll();
        expect(title?.phase).toBe('title');
        expect(title?.locationId).toBe('menus');
        expect(title?.inventory).toBeUndefined();
    });

    it('decodes Ashley Riot vitals, RISK, weapon DP/PP, enemies, keys/sigils, and chest/boss flags', () => {
        const psx = seedWineCellarConsole();
        const session = vsSource.createSession(psx.memory);
        const state = session?.poll();
        expect(state).not.toBeNull();

        /* Each read (actor tables, Ashley's actor and stats, the enemies'), failing alone,
           aborts the sample: no default vitals or positions */
        const reads = readsThatDontAbort(
            psx.memory,
            m => vsSource.createSession(m)?.poll() ?? null,
        );
        expect(reads.reads).toEqual(
            expect.arrayContaining([VS_ADDR.ASHLEY_ACTOR_PTR, VS_ADDR.BATTLE_ACTORS]),
        );
        expect(reads.survivors.map(a => a.toString(16))).toEqual([]);
        expect(GameStateSchema.safeParse(state).success).toBe(true);

        expect(state?.phase).toBe('in_stage');
        expect(state?.locationId).toBe('wine-cellar');
        expect(state?.position).toEqual({
            x: 960,
            y: -64,
            z: 1536,
            headingDeg: 180,
            roomId: 25,
        });
        expect(state?.enemies).toHaveLength(1);
        expect(state?.enemies?.[0]).toMatchObject({ x: 960, z: 1920, roomId: 25 });

        expect(state?.counters).toMatchObject({
            hp: 220,
            maxHp: 250,
            mp: 74,
            maxMp: 95,
            risk: 64,
            weaponDp: 84,
            weaponMaxDp: 92,
            weaponPp: 65,
            weaponMaxPp: 100,
            roomsVisited: 18,
            chestsOpened: 3,
            spellsLearned: 2,
            breakArtsLearned: 1,
            battleAbilitiesLearned: 1,
            maxChain: 12,
        });
        expect(state?.inventory).toEqual(['key_bronze', 'key_iron', 'sigil_chamomile']);
        expect(state?.flags.chest_3).toBe(true);
        expect(state?.flags.beaten_minotaur).toBe(true);

        if (!state) throw new Error('expected state');
        const views = packViewsFor(vsPack, state);
        expect(views.statusStrip?.tone).toBe('warning'); /* RISK 64 >= 60 */
        expect(views.statusStrip?.right).toBe('Battle');
        expect(views.facts.join('\n')).toContain('Bronze Key, Iron Key');

        const emptyViews = packViewsFor(vsPack, { ...state, counters: {} });
        expect(emptyViews.facts).not.toEqual(
            expect.arrayContaining([expect.stringMatching(/0 spells|0\/409/)]),
        );
    });

    it('covers BIOS boot, ENDING.PRG, all BATTLE.PRG mode transitions, unresolved MPD guard, NPCs, and a hacked save shown as held', () => {
        /* 1. BIOS cold boot (zeroed RAM: slot0Sig == 0) */
        const cold = consolePsx(VS_US_BUILD);
        expect(vsSource.createSession(cold.memory)?.poll()).toMatchObject({
            phase: 'loading',
            locationId: 'menus',
            counters: {},
        });

        const psx = seedWineCellarConsole();
        const session = vsSource.createSession(psx.memory);

        /* 2. ENDING.PRG overlay */
        psx.writeU32(VS_ADDR.SLOT0_SIGNATURE, VS_SLOT0.ENDING_PRG);
        expect(session?.poll()).toMatchObject({
            phase: 'cutscene',
            locationId: 'ending',
            counters: {},
        });
        psx.writeU32(VS_ADDR.SLOT0_SIGNATURE, VS_SLOT0.BATTLE_PRG);

        /* 3. Mode table: INIT -> loading, MAIN_MENU -> in play while `pauseMenu` is off (HONEST-02), CUTSCENE -> cutscene, GAME_OVER -> cutscene+gameOver, COMBAT_TARGET -> combatSphere */
        const modeTable: ReadonlyArray<{
            battleMode: number;
            gameOverFlag?: number;
            phase: string;
            gameOver?: boolean;
            combatSphere?: boolean;
        }> = [
            { battleMode: VS_BATTLE_MODE.INIT, phase: 'loading' },
            { battleMode: VS_BATTLE_MODE.MAIN_MENU, phase: 'in_stage' },
            { battleMode: VS_BATTLE_MODE.CUTSCENE, phase: 'cutscene', gameOver: false },
            { battleMode: VS_BATTLE_MODE.GAME_OVER, phase: 'cutscene', gameOver: true },
            { battleMode: VS_BATTLE_MODE.FREE_ROAM, gameOverFlag: 1, phase: 'cutscene', gameOver: true },
            { battleMode: VS_BATTLE_MODE.COMBAT_TARGET, phase: 'in_stage', combatSphere: true },
        ];
        for (const row of modeTable) {
            psx.writeU32(VS_ADDR.BATTLE_MODE, row.battleMode);
            psx.write(VS_ADDR.GAME_OVER_FLAG, 1, row.gameOverFlag ?? 0);
            const st = session?.poll();
            expect(st?.phase, `mode ${row.battleMode}`).toBe(row.phase);
            if (row.gameOver !== undefined) expect(st?.flags.gameOver).toBe(row.gameOver);
            if (row.combatSphere !== undefined) expect(st?.flags.combatSphere).toBe(row.combatSphere);
        }
        psx.writeU32(VS_ADDR.BATTLE_MODE, VS_BATTLE_MODE.FREE_ROAM);
        psx.write(VS_ADDR.GAME_OVER_FLAG, 1, 0);

        /* 4. Defeated enemy is excluded while friendly ROLE_NPC is classified into state.npcs */
        const foeActor = 0x80123000;
        psx.write(foeActor + VS_ACTOR.DEFEATED, 1, 1);
        const npcActor = 0x80125000;
        const npcEnt = 0x80126000;
        psx.writeU32(VS_ADDR.BATTLE_ACTORS + 8, npcActor);
        psx.write(npcActor + VS_ACTOR.ROLE, 2, VS_ACTOR.ROLE_NPC);
        psx.writeU32(npcActor + VS_ACTOR.ENTITY_PTR, npcEnt);
        psx.write(npcEnt + VS_ENTITY.POS_X, 2, 320);
        psx.write(npcEnt + VS_ENTITY.POS_Z, 2, 640);
        const withNpc = session?.poll();
        expect(withNpc?.enemies).toEqual([]);
        expect(withNpc?.npcs).toHaveLength(1);
        expect(withNpc?.npcs?.[0]).toMatchObject({ x: 320, z: 640, roomId: 25 });

        /* 5. Unresolved (zndId, mapId) yields phase: 'loading' and position: null (never MAP000) */
        psx.write(VS_ADDR.ZONE_ZND_ID, 4, 99);
        const unresolved = session?.poll();
        expect(unresolved?.phase).toBe('loading');
        expect(unresolved?.position).toBeNull();
        psx.write(VS_ADDR.ZONE_ZND_ID, 4, 9);

        /* 6. Null Ashley pointer reports 'RISK ?' rather than 'RISK 0' */
        psx.writeU32(VS_ADDR.ASHLEY_ACTOR_PTR, 0);
        const noAshley = session?.poll();
        expect(noAshley?.phase).toBe('loading');
        expect(noAshley?.counters?.risk).toBeUndefined();
        if (!noAshley) throw new Error('expected loading state');
        expect(packViewsFor(vsPack, noAshley).statusStrip?.detail).toContain('RISK ?');
        psx.writeU32(VS_ADDR.ASHLEY_ACTOR_PTR, 0x80120000);

        /* 7. Great Cathedral Atrium & Dome (znd 26..27, mpd 100..102) store sceneId 0 -> effective scene 12 (great-cathedral-l4) + Guildenstern kill bit 173 */
        psx.write(VS_ADDR.ZONE_ZND_ID, 4, 27);
        psx.write(VS_ADDR.ZONE_MAP_ID, 4, 1);
        psx.write(VS_ADDR.ZONE_SCENE_ID, 4, 0);
        psx.write(VS_ADDR.LOCATION_ZONE_MAP_IDS + 101 * 2, 1, 27);
        psx.write(VS_ADDR.LOCATION_ZONE_MAP_IDS + 101 * 2 + 1, 1, 1);
        psx.writeU32(VS_ADDR.ENEMY_KILL_FLAGS + 5 * 4, 1 << (173 - 160));
        const dome = session?.poll();
        expect(dome?.phase).toBe('in_stage');
        expect(dome?.locationId).toBe('great-cathedral-l4');
        expect(dome?.position?.roomId).toBe(101);
        expect(dome?.flags.beaten_guildenstern).toBe(true);
        psx.write(VS_ADDR.ZONE_ZND_ID, 4, 9);
        psx.write(VS_ADDR.ZONE_MAP_ID, 4, 15);
        psx.write(VS_ADDR.ZONE_SCENE_ID, 4, 1);

        /* 8. A hacked save shows as the game holds it (fail-loud.md, "The game's own value",
         * decided 2026-12-17): RISK past 100, rooms past 512, HP and MP past 999 and their maximums */
        psx.write(0x80121000 + VS_STATS.RISK, 2, 150);
        psx.writeU32(VS_ADDR.MAP_COMPLETION, 600);
        psx.write(0x80121000 + VS_STATS.CURRENT_HP, 2, 1500);
        psx.write(0x80121000 + VS_STATS.MAX_HP, 2, 1200);
        psx.write(0x80121000 + VS_STATS.CURRENT_MP, 2, 1300);
        psx.write(0x80121000 + VS_STATS.MAX_MP, 2, 1000);
        const hacked = session?.poll();
        expect(hacked).not.toBeNull();
        expect(hacked?.counters).toMatchObject({
            risk: 150,
            roomsVisited: 600,
            hp: 1500,
            maxHp: 1200,
            mp: 1300,
            maxMp: 1000,
        });
        /* and failed RAM sub-reads return null */
        expect(vsSource.createSession({ ...psx.memory, read: () => null })?.poll()).toBeNull();
    });

    const vsSnapshotsDir = process.env.VS_SNAPSHOTS;
    it.runIf(Boolean(vsSnapshotsDir))(
        'decodes real BizHawk TAS 6315M snapshots across title, cutscenes, bosses, and Great Cathedral Dome',
        () => {
            const loadFrame = (frame: string) => {
                const psx = consolePsx(VS_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(vsSnapshotsDir ?? '', frame, 'ram.bin')));
                const state = vsSource.createSession(psx.memory)?.poll() ?? null;
                if (!state) throw new Error(`expected state at frame ${frame}`);
                expect(GameStateSchema.safeParse(state).success, `schema ${frame}`).toBe(true);
                return state;
            };

            expect(loadFrame('001800')).toMatchObject({ phase: 'title', locationId: 'menus' });
            expect(loadFrame('018000').phase).toBe('cutscene');

            const wineCellar = loadFrame('024000');
            expect(wineCellar.phase).toBe('in_stage');
            expect(wineCellar.locationId).toBe('wine-cellar');

            expect(loadFrame('060000').counters).toMatchObject({
                hp: 115,
                maxHp: 250,
                mp: 53,
                maxMp: 53,
                risk: 41,
            });
            expect(loadFrame('090000').counters).toMatchObject({
                hp: 104,
                maxHp: 250,
                mp: 61,
                maxMp: 61,
                risk: 83,
            });
            expect(loadFrame('180000').counters).toMatchObject({
                hp: 50,
                maxHp: 250,
                mp: 2,
                maxMp: 75,
                risk: 62,
            });

            const dome = loadFrame('285000');
            expect(dome.phase).toBe('in_stage');
            expect(dome.locationId).toBe('great-cathedral-l4');
            expect(dome.counters).toMatchObject({
                hp: 10,
                maxHp: 281,
                mp: 75,
                maxMp: 75,
                risk: 100,
            });

            const afterFinalBoss = loadFrame('293000');
            expect(afterFinalBoss.flags.beaten_guildenstern).toBe(true);
            expect(loadFrame('294500').phase).toBe('loading');
        },
    );

    describe('what ships untested, and what stays off', () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));

        it('HONEST-02: the pause menu rests on an unnamed mode word, so the shipped set reads it as play; every group on reads paused', () => {
            const psx = seedWineCellarConsole();
            psx.writeU32(VS_ADDR.BATTLE_MODE, VS_BATTLE_MODE.MAIN_MENU);
            const raw = readVsRaw(psx.memory);
            expect(raw).not.toBeNull();
            if (!raw) return;
            expect(VS_TRACKED.has('pauseMenu')).toBe(false);
            expect(vsState(raw, 0)?.phase).toBe('in_stage');
            expect(vsState(raw, 0, VS_ALL_GROUPS)?.phase).toBe('paused');
        });

        it('HONEST-02: the README has an Untracked row for each group still off', () => {
            expect(untrackedGroupsIn(readme).sort()).toEqual(
                VS_EVIDENCE_GROUPS.filter(g => !VS_TRACKED.has(g)).sort(),
            );
        });

        it("HONEST-01: the README's Caveats mark the friendly NPC dots untested", () => {
            expect(caveatAbout(readme, 'Friendly NPC dots')).toMatch(/\(untested\)/);
        });
    });
});
