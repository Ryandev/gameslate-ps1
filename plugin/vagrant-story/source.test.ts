import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkCatalogue, evaluate, GameManifestSchema, GameStateSchema, packViewsFor, reachedAreas } from '@mabelguide/sdk';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import {
    VS_ACTOR,
    VS_ACTIONS,
    VS_ADDR,
    VS_ARTS_STATUS,
    VS_BATTLE_MODE,
    VS_ENTITY,
    VS_MAP_STATUS,
    VS_SLOT0,
    VS_START_STATE,
    VS_STATE_FLAGS_BASE,
    VS_STATS,
    VS_STORY,
    VS_US_BUILD,
    VS_EXE_ARTS_POINTS_FILE_OFFSET,
} from './addresses.js';
import { VS_ACTIONS_SET, VS_AREAS_SET, VS_ROOMS_SET, vsBit } from './checklists.js';
import { decodeVsString, VS_BOSS_MISSIONS } from './items.js';
import { vsPack } from './pack.js';
import { VS_AREAS, VS_REGISTRY_LOCATIONS } from './places.js';
import { VS_EVIDENCE_GROUPS, VS_TRACKED } from './evidence.js';
import { caveatAbout, readReadme, untrackedGroupsIn } from '../readme-sections.js';
import { orByte, seedWineCellarConsole } from './source.fixtures.js';
import { readVsRaw, vsSource, vsState } from './source.js';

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
            y: 64,
            z: 1536,
            headingDeg: 180,
            roomId: 25,
        });
        expect(state?.enemies).toHaveLength(1);
        expect(state?.enemies?.[0]).toMatchObject({ x: 960, y: 64, z: 1920, roomId: 25 });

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
            roomsVisited: 3,
            chestsOpened: 2,
            spellsLearned: 2,
            breakArtsLearned: 1,
            battleAbilitiesLearned: 1,
            maxChain: 12,
            artKills1: 21,
            artKills2: 0,
        });
        /* what each checklist's rows read: the bits, by room, area and action id */
        const met = (set: string, id: number) =>
            state ? evaluate(vsBit(set, id), state) : 'no state';
        expect([3, 25, 26, 27, 54, 55].map(id => met(VS_ROOMS_SET, id))).toEqual([
            'met', 'met', 'met', 'unmet', 'unmet', 'met',
        ]);
        expect([1, 2, 3].map(id => met(VS_AREAS_SET, id))).toEqual(['met', 'unmet', 'met']);
        expect([22, 23, 92, 96, 184].map(id => met(VS_ACTIONS_SET, id))).toEqual([
            'met', 'unmet', 'met', 'met', 'met',
        ]);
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
            expect.arrayContaining([expect.stringMatching(/0 spells|0\/361/)]),
        );
    });

    it('VS-06, VS-07, VS-09: reads the whole of each bit set, and 16 bits of kills', () => {
        const psx = seedWineCellarConsole();
        /* the last room the game counts, an area past the first byte and one past the first word */
        orByte(psx, VS_ADDR.MAP_STATUS, 411);
        for (const scene of [9, 33]) orByte(psx, VS_ADDR.MAP_STATUS + VS_MAP_STATUS.AREA_FLAGS, scene);
        psx.write(VS_ADDR.MAIN_ACTIONS + 223 * VS_ACTIONS.STRIDE + VS_ACTIONS.UNLOCKED_BYTE, 1, VS_ACTIONS.UNLOCKED_MASK);
        for (const [category, kills] of [[0, 256], [9, 300]] as const) {
            psx.write(VS_ADDR.ARTS_STATUS + VS_ARTS_STATUS.KILLS + 2 * category, 2, kills);
        }
        const state = vsSource.createSession(psx.memory)?.poll();
        if (!state) throw new Error('expected a state');
        const met = (set: string, id: number) => evaluate(vsBit(set, id), state);
        expect([410, 411].map(id => met(VS_ROOMS_SET, id))).toEqual(['unmet', 'met']);
        expect([8, 9, 32, 33].map(id => met(VS_AREAS_SET, id))).toEqual(['unmet', 'met', 'unmet', 'met']);
        expect([222, 223].map(id => met(VS_ACTIONS_SET, id))).toEqual(['unmet', 'met']);
        expect(state.counters).toMatchObject({ roomsVisited: 4, breakArtsLearned: 2, artKills0: 256, artKills9: 300 });
    });

    describe('a game begun again, and what is used up', () => {
        /** The seeded console with these `vs_Flags` bytes. */
        const withFlags = (bytes: ReadonlyArray<readonly [number, number]>) => {
            const psx = seedWineCellarConsole();
            for (const [offset, value] of bytes) psx.write(VS_STATE_FLAGS_BASE + offset, 1, value);
            const state = vsSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('expected a state');
            return state;
        };
        const CHAMOMILE = 0x388;
        const missionsDone = (state: ReturnType<typeof withFlags>) =>
            vsPack.catalogue.missions.filter(m => evaluate(m.done, state) === 'met').map(m => m.id);

        it('VS-22: the weapon’s DP rounds up, as the game’s Equip page has it', () => {
            /* 83.01 of 91.1 in the fixture */
            expect(withFlags([]).counters).toMatchObject({ weaponDp: 84, weaponMaxDp: 92 });
        });

        it.each([
            ['never found', 0, false],
            ['in hand', 1, true],
            ['used up on its door', 2, false],
        ])('VS-18: a sigil %s', (_, value, held) => {
            const state = withFlags([[CHAMOMILE, value]]);
            expect(state.inventory?.includes('sigil_chamomile')).toBe(held);
            /* a key's own door never takes it */
            expect(state.inventory).toContain('key_bronze');
        });

        it('VS-18: the sigils are shown as what is in hand, with no total to reach', () => {
            const grid = vsPack.catalogue.inventoryLayouts?.find(l => l.id === 'lea_monde_sigils');
            expect(grid).toMatchObject({ kind: 'slotGrid', title: 'Sigils in Hand', count: false });
        });

        it('VS-19: the chests are this game’s', () => {
            /* the fixture's best game opened 41 */
            expect(withFlags([]).counters?.chestsOpened).toBe(2);
        });

        it('VS-20: a boss beaten in an earlier game leaves its mission open, and Ref told', () => {
            /* the fixture's save has the Minotaur's kill bit, which New Game+ keeps */
            const again = withFlags([]);
            expect(again.flags.beaten_minotaur).toBe(true);
            expect(missionsDone(again)).toEqual([]);
            expect(packViewsFor(vsPack, again).facts.join(' ')).toContain('0/11 tracked bosses');
        });

        it('VS-23: the app names the areas the game’s own map has, on any device', () => {
            const file = path.join(__dirname, '../registry/games/vagrant-story/manifest.json');
            const { locations } = GameManifestSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
            for (const area of VS_AREAS)
                expect(locations[area.id]?.reachedWhen).toEqual(vsBit(VS_AREAS_SET, area.sceneId));
            expect(reachedAreas(locations, withFlags([]), {})).toEqual(['wine-cellar', 'sanctum']);
        });

        it('VS-20: a mission names its area as the game does', () => {
            const places = vsPack.catalogue.missions.map(m => m.location);
            expect(places).toContain('Wine Cellar');
            for (const place of places) expect(Object.values(VS_REGISTRY_LOCATIONS)).toContain(place);
        });

        it.each<[string, number, number]>([
            ['boss_minotaur', VS_STORY.ROUTE, 2],
            ['boss_dullahan', VS_STORY.ROUTE, 3],
            ['boss_golem', VS_STORY.ROUTE, 7],
            ['boss_dragon', VS_STORY.ROUTE, 8],
            ['boss_wyvern', VS_STORY.ROUTE, 12],
            ['boss_earth_dragon', VS_STORY.ROUTE, 21],
            ['boss_ogre_lord', 0xe6, 20],
            ['boss_iron_golem', 0x11b, 10],
            ['boss_kali', VS_STORY.ROUTE, 36],
            ['boss_arch_dragon', 0x112, 1],
            ['boss_guildenstern', VS_STORY.PROGRESS, 81],
        ])('VS-20: %s is done at the value its fight’s script sets, and not before', (id, offset, value) => {
            expect(missionsDone(withFlags([[offset, value - 1]]))).not.toContain(id);
            expect(missionsDone(withFlags([[offset, value]]))).toContain(id);
        });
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

        /* 3. Mode table: INIT -> loading, MENU -> paused, an action's effect in play, CUTSCENE -> cutscene, GAME_OVER -> cutscene+gameOver, COMBAT_TARGET -> combatSphere */
        const modeTable: ReadonlyArray<{
            battleMode: number;
            gameOverFlag?: number;
            phase: string;
            gameOver?: boolean;
            combatSphere?: boolean;
        }> = [
            { battleMode: VS_BATTLE_MODE.INIT, phase: 'loading' },
            { battleMode: VS_BATTLE_MODE.MENU, phase: 'paused', combatSphere: false },
            { battleMode: VS_BATTLE_MODE.ACTION_EFFECT, phase: 'in_stage' },
            { battleMode: VS_BATTLE_MODE.FREE_LOOK, phase: 'in_stage' },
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
        psx.write(npcEnt + VS_ENTITY.POS_Y, 2, 0x10000 - 256);
        psx.write(npcEnt + VS_ENTITY.POS_Z, 2, 640);
        const withNpc = session?.poll();
        expect(withNpc?.enemies).toEqual([]);
        expect(withNpc?.npcs).toHaveLength(1);
        expect(withNpc?.npcs?.[0]).toMatchObject({ x: 320, y: 256, z: 640, roomId: 25 });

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
         * decided 2026-12-17): RISK past 100, HP and MP past 999 and their maximums */
        psx.write(0x80121000 + VS_STATS.RISK, 2, 150);
        psx.write(0x80121000 + VS_STATS.CURRENT_HP, 2, 1500);
        psx.write(0x80121000 + VS_STATS.MAX_HP, 2, 1200);
        psx.write(0x80121000 + VS_STATS.CURRENT_MP, 2, 1300);
        psx.write(0x80121000 + VS_STATS.MAX_MP, 2, 1000);
        const hacked = session?.poll();
        expect(hacked).not.toBeNull();
        expect(hacked?.counters).toMatchObject({
            risk: 150,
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
            const pollFrame = (frame: string) => {
                const psx = consolePsx(VS_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(vsSnapshotsDir ?? '', frame, 'ram.bin')));
                return vsSource.createSession(psx.memory)?.poll() ?? null;
            };
            const loadFrame = (frame: string) => {
                const state = pollFrame(frame);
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

            /* the Ogre Lord's bits first set between these frames, in the Limestone Quarry, where his mission says he is */
            expect(loadFrame('180000').flags.beaten_ogre_lord).toBe(false);
            const quarry = loadFrame('210000');
            expect(quarry.flags.beaten_ogre_lord).toBe(true);
            expect(quarry.locationId).toBe('limestone-quarry');
            expect(VS_BOSS_MISSIONS.find(b => b.id === 'boss_ogre_lord')?.location).toBe(quarry.locationId);

            /* VS-20: a first game's story values and its kill bits say the same of every boss */
            for (const frame of fs.readdirSync(vsSnapshotsDir ?? '').filter(f => /^\d+$/.test(f))) {
                const state = pollFrame(frame);
                if (state?.phase !== 'in_stage') continue;
                for (const b of VS_BOSS_MISSIONS) {
                    expect(evaluate(b.done, state) === 'met', `${b.id} at ${frame}`).toBe(state.flags[b.flagId]);
                }
            }

            /* the live counts, over every snapshot of the run in play, only rise and stay within
             * their maximum */
            const counted = ['roomsVisited', 'spellsLearned', 'breakArtsLearned', 'battleAbilitiesLearned'];
            const last: Record<string, number> = {};
            const frames = fs.readdirSync(vsSnapshotsDir ?? '').filter(f => /^\d+$/.test(f)).sort();
            let inPlay = 0;
            for (const frame of frames) {
                const state = pollFrame(frame);
                if (state?.phase !== 'in_stage') continue;
                inPlay += 1;
                for (const id of counted) {
                    const now = state.counters?.[id] ?? -1;
                    expect(now, `${id} at ${frame}`).toBeGreaterThanOrEqual(last[id] ?? 0);
                    const max = vsPack.catalogue.counters.find(c => c.id === id)?.max;
                    expect(now, `${id} at ${frame}`).toBeLessThanOrEqual(typeof max === 'number' ? max : -1);
                    last[id] = now;
                }
                /* the room Ashley stands in is one he has been in, in an area he has entered */
                const room = state.position?.roomId;
                if (typeof room === 'number') {
                    expect(evaluate(vsBit(VS_ROOMS_SET, room), state), `room ${room} at ${frame}`).toBe('met');
                }
            }
            expect(inPlay).toBeGreaterThan(5);
            /* its one Break Art came once its staff kills reached what the art takes */
            const learnedArt = loadFrame('210000');
            expect(evaluate(vsBit(VS_ACTIONS_SET, 204), learnedArt)).toBe('met');
            /* the boot program is in RAM, so the snapshot holds the kills each art takes: four
               16-bit counts a weapon class, the Staff the seventh */
            const ram = fs.readFileSync(path.join(vsSnapshotsDir ?? '', '210000', 'ram.bin'));
            const exeFileInRam = 0x10000 - 0x800;
            const takes = ram.readUInt16LE(exeFileInRam + VS_EXE_ARTS_POINTS_FILE_OFFSET + 6 * 4 * 2);
            expect(takes).toBeGreaterThan(0);
            expect(loadFrame('180000').counters?.artKills6).toBeLessThan(takes);
            expect(learnedArt.counters?.artKills6).toBeGreaterThanOrEqual(takes);

            const afterFinalBoss = loadFrame('293000');
            expect(afterFinalBoss.flags.beaten_guildenstern).toBe(true);
            expect(loadFrame('294500').phase).toBe('loading');
        },
    );

    describe('what ships untested, and what stays off', () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));

        it('VS-17: the open menu reads as paused, and keeps the place, the keys and the numbers', () => {
            const psx = seedWineCellarConsole();
            const playing = readVsRaw(psx.memory);
            psx.writeU32(VS_ADDR.BATTLE_MODE, VS_BATTLE_MODE.MENU);
            const raw = readVsRaw(psx.memory);
            expect(raw).not.toBeNull();
            if (!raw || !playing) return;
            expect(VS_TRACKED.has('pauseMenu')).toBe(true);
            const paused = vsState(raw, 0);
            expect(paused?.phase).toBe('paused');
            expect({ ...paused, phase: 'in_stage' }).toEqual(vsState(playing, 0));
        });

        it('HONEST-02: the README has an Untracked row for each group still off', () => {
            expect(untrackedGroupsIn(readme).sort()).toEqual(
                VS_EVIDENCE_GROUPS.filter(g => !VS_TRACKED.has(g)).sort(),
            );
        });

        it("HONEST-01: the README's Caveats mark Sydney's dot untested", () => {
            expect(caveatAbout(readme, 'Sydney at Ashley’s side')).toMatch(/\(untested\)/);
        });
    });
});
