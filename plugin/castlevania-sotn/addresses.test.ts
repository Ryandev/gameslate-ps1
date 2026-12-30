import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AddressSpecSchema, buildAddressTable, expandEnv } from '@mabelguide/sdk/host';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { SOTN_SWITCH_FLAG } from './switch-spec.js';
import {
    SOTN_ADDR_BOSSES_MET,
    SOTN_ADDR_API_EQUIP_DEFS,
    SOTN_ADDR_API_OVERLAY,
    SOTN_ADDR_API_ROOMS_PTR,
    SOTN_ADDR_CASTLE_FLAGS,
    SOTN_ADDR_CASTLE_MAP,
    SOTN_CASTLE_FLAG,
    SOTN_ENEMY_LIST_ENTRIES,
    SOTN_FAMILIAR,
    SOTN_FAMILIAR_STRIDE,
    SOTN_PICKUP_FLAG_BYTES,
    SOTN_PICKUP_FLAGS_OFF,
    SOTN_ENEMY_LIST_FLAG_BYTES,
    SOTN_ENEMY_LIST_FLAGS_OFF,
    SOTN_RARE_DROP_FLAG_BYTES,
    SOTN_RARE_DROP_FLAGS_OFF,
    SOTN_CASTLE_FLAGS_BYTES,
    SOTN_ADDR_CURRENT_ROOM_LOAD_PTR,
    SOTN_ADDR_CUTSCENE_CONTROL,
    SOTN_ADDR_DEMO_MODE,
    SOTN_ADDR_ENDING_VARIANT,
    SOTN_ADDR_ENTITIES,
    SOTN_ADDR_GAME_CLEAR_FLAG,
    SOTN_ADDR_GAME_ENGINE_STEP,
    SOTN_ADDR_GAME_STATE,
    SOTN_ADDR_GAME_STEP,
    SOTN_ADDR_GAME_TIMER,
    SOTN_ADDR_IS_MOVIE_PLAYING,
    SOTN_ADDR_IS_USING_CD,
    SOTN_ADDR_MAP_OPEN,
    SOTN_ADDR_MENU_ACTIVE,
    SOTN_ADDR_MENU_STEP,
    SOTN_ADDR_PLAYABLE_CHARACTER,
    SOTN_ADDR_PLAYER_STATE,
    SOTN_ADDR_PLAYER_STATUS_BITS,
    SOTN_ADDR_PLAYER_X,
    SOTN_ADDR_PLAYER_Y,
    SOTN_ADDR_ROOM_COUNT,
    SOTN_ADDR_SERVANT,
    SOTN_ADDR_SETTINGS,
    SOTN_ADDR_STAGE_ID,
    SOTN_ADDR_STATUS,
    SOTN_ADDR_TILEMAP,
    SOTN_ADDR_TIME_ATTACK,
    SOTN_ADDR_TIMER,
    SOTN_DRA_ACCESSORY_STRIDE,
    SOTN_ACCESSORY_DEF,
    SOTN_EQUIP_DEF,
    SOTN_DRA_ENEMY_STRIDE,
    SOTN_DRA_EQUIP_STRIDE,
    SOTN_DRA_EXP_NEXT_OFF,
    SOTN_DRA_LOAD_ADDR,
    SOTN_MAX_LEVEL,
    SOTN_SWITCH_FLAGS_BYTES,
    SOTN_DRA_RELIC_DEFS_OFF,
    SOTN_DRA_RELIC_STRIDE,
    SOTN_ENEMY_DEF,
    SOTN_ENTITY,
    SOTN_NAME_CARD_FLAG,
    SOTN_ENTITY_STRIDE,
    SOTN_STAGE_OVERLAY_ADDR,
    SOTN_STATUS,
    SOTN_STATUS_SIZE,
    SOTN_TILEMAP,
    SOTN_TILEMAP_SIZE,
    SOTN_US_BUILD,
    SOTN_TIME_ATTACK_COUNT,
    SOTN_ALUCARDS_EVENTS,
    SOTN_RICHTER_ELIMINATED_EVENTS,
} from './addresses.js';
import { hasMetStep, SOTN_FAMILIARS, SOTN_MET_EVENTS_NOT_DECOMPILED, SOTN_MILESTONES, SOTN_RELICS } from './items.js';

const OP_LUI = 0x0f;
const OP_LW = 0x23;
/** how many instructions after a `lui` its `lw` may follow */
const PAIR_REACH = 8;

/** The addresses a stretch of MIPS code loads words from through a `lui`/`lw` pair. */
function wordsLoadedFrom(view: DataView, from: number, to: number): Set<number> {
    const loaded = new Set<number>();
    for (let at = from; at < to; at += 4) {
        const lui = view.getUint32(at, true);
        if (lui >>> 26 !== OP_LUI) continue;
        for (let next = at + 4; next < Math.min(to, at + PAIR_REACH * 4); next += 4) {
            const lw = view.getUint32(next, true);
            if (lw >>> 26 !== OP_LW || ((lw >>> 21) & 31) !== ((lui >>> 16) & 31)) continue;
            loaded.add(((((lui & 0xffff) << 16) >>> 0) + (((lw & 0xffff) << 16) >> 16)) >>> 0);
        }
    }
    return loaded;
}

function probeSotnSpec(decompPath: string) {
    const absSpec = path.resolve('tools/sotn-addresses.json');
    const spec = AddressSpecSchema.parse(
        expandEnv(JSON.parse(fs.readFileSync(absSpec, 'utf8')), {
            ...process.env,
            SOTN_DECOMP: decompPath,
            CLANG_INCLUDE: process.env.CLANG_INCLUDE ?? '/usr/lib/llvm-18/lib/clang/18/include',
        }),
    );
    const decomp = path.resolve(path.dirname(absSpec), spec.decomp);
    return buildAddressTable(spec, {
        read: file => fs.readFileSync(path.join(decomp, file), 'utf8'),
        compile: source => {
            const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sotn-probe-'));
            try {
                const probe = path.join(tmp, 'probe.c');
                fs.writeFileSync(probe, source);
                return execFileSync(
                    spec.clang.binary,
                    [...spec.clang.args, '-S', '-o', '-', probe],
                    {
                        cwd: decomp,
                        encoding: 'utf8',
                    },
                );
            } finally {
                fs.rmSync(tmp, { recursive: true, force: true });
            }
        },
    });
}

describe('Castlevania: Symphony of the Night addresses & binary tables', () => {
    const decompDir = process.env.SOTN_DECOMP;
    const romPath = process.env.SOTN_ROM;

    it('reads every milestone\'s time-attack record: no event past the records read', () => {
        expect(SOTN_MILESTONES.filter(ms => ms.eventIndex < 0 || ms.eventIndex >= SOTN_TIME_ATTACK_COUNT)).toEqual([]);
    });

    it('keeps tools/sotn-addresses.json schema-valid with placeholder env expansion', () => {
        const parsed = AddressSpecSchema.safeParse(
            expandEnv(JSON.parse(fs.readFileSync(path.resolve('tools/sotn-addresses.json'), 'utf8')), {
                SOTN_DECOMP: '/tmp/sotn-decomp',
                CLANG_INCLUDE: '/usr/lib/llvm-18/lib/clang/18/include',
            }),
        );
        expect(parsed.success).toBe(true);
    });

    it.skipIf(!decompDir)(
        'matches symbol addresses and clang-18 MIPS32 struct offsets/sizes against SOTN_DECOMP',
        () => {
            const table = probeSotnSpec(decompDir ?? '');
            expect(table.symbols.g_GameClearFlag).toBe(SOTN_ADDR_GAME_CLEAR_FLAG);
            expect(table.symbols.g_CastleFlags).toBe(SOTN_ADDR_CASTLE_FLAGS);
            expect(table.symbols.g_CutsceneHasControl).toBe(SOTN_ADDR_CUTSCENE_CONTROL);
            expect(table.symbols.g_IsMoviePlaying).toBe(SOTN_ADDR_IS_MOVIE_PLAYING);
            expect(table.symbols.g_GameState).toBe(SOTN_ADDR_GAME_STATE);
            expect(table.symbols.g_RoomCount).toBe(SOTN_ADDR_ROOM_COUNT);
            expect(table.symbols.g_api).toBe(SOTN_ADDR_API_OVERLAY);
            expect(table.symbols.g_api_o_rooms).toBe(SOTN_ADDR_API_ROOMS_PTR);
            expect(table.symbols.g_api_equipDefs).toBe(SOTN_ADDR_API_EQUIP_DEFS);
            expect(SOTN_ADDR_API_OVERLAY + (table.offsets['GameApi.o.rooms'] ?? 0)).toBe(
                SOTN_ADDR_API_ROOMS_PTR,
            );
            expect(SOTN_ADDR_API_OVERLAY + (table.offsets['GameApi.equipDefs'] ?? 0)).toBe(
                SOTN_ADDR_API_EQUIP_DEFS,
            );
            expect(table.symbols.g_StageOverlay).toBe(SOTN_STAGE_OVERLAY_ADDR);
            expect(table.symbols.g_GameTimer).toBe(SOTN_ADDR_GAME_TIMER);
            expect(table.symbols.g_Timer).toBe(SOTN_ADDR_TIMER);
            expect(table.symbols.g_PlayableCharacter).toBe(SOTN_ADDR_PLAYABLE_CHARACTER);
            expect(table.symbols.g_GameEngineStep).toBe(SOTN_ADDR_GAME_ENGINE_STEP);
            expect(table.symbols.g_Settings).toBe(SOTN_ADDR_SETTINGS);
            expect(table.symbols['GameSettings.timeAttackRecords']).toBeUndefined();
            expect(SOTN_ADDR_SETTINGS + (table.offsets['GameSettings.timeAttackRecords'] ?? 0)).toBe(
                SOTN_ADDR_TIME_ATTACK,
            );
            /* SOTN-27: the bosses-met bits */
            expect(SOTN_ADDR_SETTINGS + (table.offsets['GameSettings.D_8003CB00'] ?? 0)).toBe(SOTN_ADDR_BOSSES_MET);
            expect(table.symbols.g_CastleMap).toBe(SOTN_ADDR_CASTLE_MAP);
            expect(table.symbols.g_IsUsingCd).toBe(SOTN_ADDR_IS_USING_CD);
            expect(table.symbols.g_Servant).toBe(SOTN_ADDR_SERVANT);
            expect(table.symbols.g_Player).toBe(SOTN_ADDR_PLAYER_STATE);
            expect(SOTN_ADDR_PLAYER_STATE + (table.offsets['PlayerState.status'] ?? 0)).toBe(
                SOTN_ADDR_PLAYER_STATUS_BITS,
            );
            expect(table.symbols.g_GameStep).toBe(SOTN_ADDR_GAME_STEP);
            expect(table.symbols.g_Tilemap).toBe(SOTN_ADDR_TILEMAP);
            expect(table.symbols.g_Entities).toBe(SOTN_ADDR_ENTITIES);
            expect(table.symbols.g_PlayerX).toBe(SOTN_ADDR_PLAYER_X);
            expect(table.symbols.g_PlayerY).toBe(SOTN_ADDR_PLAYER_Y);
            expect(table.symbols.g_StageId).toBe(SOTN_ADDR_STAGE_ID);
            expect(table.symbols.g_EndingVariant).toBe(SOTN_ADDR_ENDING_VARIANT);
            expect(table.symbols.g_MenuStep).toBe(SOTN_ADDR_MENU_STEP);
            expect(table.symbols.g_DemoMode).toBe(SOTN_ADDR_DEMO_MODE);
            expect(table.symbols.g_Status).toBe(SOTN_ADDR_STATUS);

            /* SOTN-03: the story's castle flags at the decomp's own `CastleFlagOffsets` */
            expect(table.constants.sizeof_g_CastleFlags).toBe(SOTN_CASTLE_FLAGS_BYTES);
            expect(table.constants.CEN_OPEN).toBe(SOTN_CASTLE_FLAG.cenOpen);
            expect(table.constants.MET_LIBRARIAN).toBe(SOTN_CASTLE_FLAG.metLibrarian);
            expect(table.constants.RICHTER_CS_AFTER_M_AND_W).toBe(SOTN_CASTLE_FLAG.richterSceneAfterMinotaurWerewolf);
            expect(table.constants.DEATH_FIGHT_CS).toBe(SOTN_CASTLE_FLAG.deathFightScene);
            expect(table.constants.BOUGHT_CASTLE_MAP).toBe(SOTN_CASTLE_FLAG.boughtCastleMap);
            expect(table.constants.SHAFT_ORB_DEFEATED).toBe(SOTN_CASTLE_FLAG.shaftOrbDefeated);
            expect(table.constants.INVERTED_CASTLE_UNLOCKED).toBe(
                SOTN_CASTLE_FLAG.invertedCastleUnlocked,
            );
            expect(table.constants.MET_MARIA_IN_CEN).toBe(SOTN_CASTLE_FLAG.metMariaInCen);
            expect(table.constants.MET_MARIA_IN_NZ0).toBe(SOTN_CASTLE_FLAG.metMariaInNz0);
            expect(table.constants.MET_MARIA_IN_DAI).toBe(SOTN_CASTLE_FLAG.metMariaInDai);
            expect(table.constants.MET_MARIA_AFTER_HIPPOGRYPH).toBe(SOTN_CASTLE_FLAG.metMariaAfterHippogryph);
            expect(table.constants.MET_FERRYMAN_1).toBe(SOTN_CASTLE_FLAG.metFerrymanLeft);
            expect(table.constants.MET_FERRYMAN_2).toBe(SOTN_CASTLE_FLAG.metFerrymanRight);
            expect(table.constants.RCEN_OPEN).toBe(SOTN_CASTLE_FLAG.rcenOpen);
            expect(table.constants.WRP_UNLOCKS).toBe(SOTN_CASTLE_FLAG.warpRoomsEntered);
            /* SOTN-55: the switches' flags, and none past the set they stream in */
            for (const [name, at] of Object.entries(SOTN_SWITCH_FLAG)) {
                expect(table.constants[name], name).toBe(at);
                expect(at, name).toBeLessThan(SOTN_SWITCH_FLAGS_BYTES);
            }
            /* SOTN-23: the Enemy List's bits, first and last byte */
            expect(table.constants.ENEMY_LIST_190).toBe(SOTN_ENEMY_LIST_FLAGS_OFF);
            expect(table.constants.ENEMY_LIST_1A2).toBe(
                SOTN_ENEMY_LIST_FLAGS_OFF + SOTN_ENEMY_LIST_FLAG_BYTES - 1,
            );
            /* SOTN-37: the rare drops' bits, first and last byte */
            expect(table.constants.ENEMY_LIST_RAREDROP_1B0).toBe(SOTN_RARE_DROP_FLAGS_OFF);
            expect(table.constants.ENEMY_LIST_RAREDROP_1C2).toBe(SOTN_RARE_DROP_FLAGS_OFF + SOTN_RARE_DROP_FLAG_BYTES - 1);
            /* SOTN-25: the pickups' bits start at the first collectibles byte, and its last named byte lies inside them */
            expect(table.constants.CASTLE_COLLECTIBLES_100).toBe(SOTN_PICKUP_FLAGS_OFF);
            expect(table.constants.CASTLE_COLLECTIBLES_15C).toBeLessThan(SOTN_PICKUP_FLAGS_OFF + SOTN_PICKUP_FLAG_BYTES);
            /* every entry's bit lies in those bytes */
            expect(Math.ceil(SOTN_ENEMY_LIST_ENTRIES / 8)).toBeLessThanOrEqual(SOTN_ENEMY_LIST_FLAG_BYTES);
            const nameCards: Record<string, string> = {
                'marble-gallery': 'NO0',
                'outer-wall': 'NO1',
                'olroxs-quarters': 'NO2',
                catacombs: 'CAT',
                'abandoned-mine': 'CHI',
                'royal-chapel': 'DAI',
                'long-library': 'LIB',
                'alchemy-laboratory': 'NZ0',
                'castle-keep': 'TOP',
                'clock-tower': 'NZ1',
                colosseum: 'ARE',
                'underground-caverns': 'NO4',
                nightmare: 'DRE',
            };
            expect(Object.keys(SOTN_NAME_CARD_FLAG).sort()).toEqual(Object.keys(nameCards).sort());
            for (const [zone, stage] of Object.entries(nameCards))
                expect(table.constants[`${stage}_STAGE_FLAG`], zone).toBe(SOTN_NAME_CARD_FLAG[zone]);

            expect(table.sizes.PlayerStatus).toBe(SOTN_STATUS_SIZE);
            expect(table.sizes.Entity).toBe(SOTN_ENTITY_STRIDE);
            expect(table.sizes.Tilemap).toBe(SOTN_TILEMAP_SIZE);
            expect(table.sizes.Equipment).toBe(SOTN_DRA_EQUIP_STRIDE);
            expect(table.sizes.Accessory).toBe(SOTN_DRA_ACCESSORY_STRIDE);
            for (const [field, off] of Object.entries(SOTN_EQUIP_DEF))
                expect(table.offsets[`Equipment.${field}`], field).toBe(off);
            for (const [field, off] of Object.entries(SOTN_ACCESSORY_DEF))
                expect(table.offsets[`Accessory.${field}`], field).toBe(off);
            expect(table.sizes.RelicDesc).toBe(SOTN_DRA_RELIC_STRIDE);
            expect(table.sizes.EnemyDef).toBe(SOTN_DRA_ENEMY_STRIDE);

            expect(table.offsets['PlayerStatus.relics']).toBe(SOTN_STATUS.relics);
            expect(table.offsets['PlayerStatus.spells']).toBe(SOTN_STATUS.spells);
            expect(table.offsets['PlayerStatus.equipHandCount']).toBe(SOTN_STATUS.equipHandCount);
            expect(table.offsets['PlayerStatus.equipBodyCount']).toBe(SOTN_STATUS.equipBodyCount);
            expect(table.offsets['PlayerStatus.spellsLearnt']).toBe(SOTN_STATUS.spellsLearnt);
            expect(table.offsets['PlayerStatus.hp']).toBe(SOTN_STATUS.hp);
            expect(table.offsets['PlayerStatus.hpMax']).toBe(SOTN_STATUS.hpMax);
            expect(table.offsets['PlayerStatus.hearts']).toBe(SOTN_STATUS.hearts);
            expect(table.offsets['PlayerStatus.heartsMax']).toBe(SOTN_STATUS.heartsMax);
            expect(table.offsets['PlayerStatus.mp']).toBe(SOTN_STATUS.mp);
            expect(table.offsets['PlayerStatus.mpMax']).toBe(SOTN_STATUS.mpMax);
            expect(table.offsets['PlayerStatus.statsBase']).toBe(SOTN_STATUS.statsBase);
            expect(table.offsets['PlayerStatus.statsEquip']).toBe(SOTN_STATUS.statsEquip);
            expect(table.offsets['PlayerStatus.level']).toBe(SOTN_STATUS.level);
            expect(table.offsets['PlayerStatus.exp']).toBe(SOTN_STATUS.exp);
            expect(table.offsets['PlayerStatus.gold']).toBe(SOTN_STATUS.gold);
            expect(table.offsets['PlayerStatus.killCount']).toBe(SOTN_STATUS.killCount);
            expect(table.offsets['PlayerStatus.subWeapon']).toBe(SOTN_STATUS.subWeapon);
            expect(table.offsets['PlayerStatus.equipment']).toBe(SOTN_STATUS.equipment);
            expect(table.offsets['PlayerStatus.wornEquipment']).toBe(SOTN_STATUS.wornEquipment);
            expect(table.offsets['PlayerStatus.attackHands']).toBe(SOTN_STATUS.attackHands);
            expect(table.offsets['PlayerStatus.defenseEquip']).toBe(SOTN_STATUS.defenseEquip);
            expect(table.offsets['PlayerStatus.timerHours']).toBe(SOTN_STATUS.timerHours);
            expect(table.offsets['PlayerStatus.timerMinutes']).toBe(SOTN_STATUS.timerMinutes);
            expect(table.offsets['PlayerStatus.timerSeconds']).toBe(SOTN_STATUS.timerSeconds);
            expect(table.offsets['PlayerStatus.timerFrames']).toBe(SOTN_STATUS.timerFrames);
            expect(table.offsets['PlayerStatus.statsFamiliars']).toBe(SOTN_STATUS.statsFamiliars);
            expect(table.sizes.FamiliarStats).toBe(SOTN_FAMILIAR_STRIDE);
            expect(table.offsets['FamiliarStats.level']).toBe(SOTN_FAMILIAR.level);
            expect(table.offsets['FamiliarStats.exp']).toBe(SOTN_FAMILIAR.exp);
            /* SOTN-26: each familiar's row of statsFamiliars */
            expect(SOTN_FAMILIARS.map(f => table.constants[`FAM_STATS_${f.id.toUpperCase()}`])).toEqual(
                SOTN_FAMILIARS.map(f => f.statsIndex),
            );

            expect(table.offsets['Entity.posX.i.hi']).toBe(SOTN_ENTITY.posXHi);
            expect(table.offsets['Entity.posY.i.hi']).toBe(SOTN_ENTITY.posYHi);
            expect(table.offsets['Entity.facingLeft']).toBe(SOTN_ENTITY.facingLeft);
            expect(table.offsets['Entity.entityId']).toBe(SOTN_ENTITY.entityId);
            expect(table.offsets['Entity.pfnUpdate']).toBe(SOTN_ENTITY.pfnUpdate);
            expect(table.offsets['Entity.params']).toBe(SOTN_ENTITY.params);
            expect(table.offsets['Entity.flags']).toBe(SOTN_ENTITY.flags);
            expect(table.offsets['Entity.enemyId']).toBe(SOTN_ENTITY.enemyId);
            expect(table.offsets['Entity.step']).toBe(SOTN_ENTITY.step);
            expect(table.offsets['Entity.hitboxState']).toBe(SOTN_ENTITY.hitboxState);
            expect(table.offsets['Entity.hitPoints']).toBe(SOTN_ENTITY.hitPoints);
            expect(table.offsets['Entity.parent']).toBe(SOTN_ENTITY.parent);
            expect(table.offsets['Entity.ext.lesserDemon.unk8C']).toBe(SOTN_ENTITY.lesserDemonHeld);
            expect(table.offsets['EnemyDef.hitPoints']).toBe(SOTN_ENEMY_DEF.hitPoints);
            expect(table.offsets['EnemyDef.flags']).toBe(SOTN_ENEMY_DEF.flags);
            expect(table.offsets['Entity.unk68']).toBe(SOTN_ENTITY.unk68);

            expect(table.offsets['Tilemap.scrollX.i.hi']).toBe(SOTN_TILEMAP.scrollXHi);
            expect(table.offsets['Tilemap.scrollY.i.hi']).toBe(SOTN_TILEMAP.scrollYHi);
            expect(table.offsets['Tilemap.hSize']).toBe(SOTN_TILEMAP.hSize);
            expect(table.offsets['Tilemap.vSize']).toBe(SOTN_TILEMAP.vSize);
            expect(table.offsets['Tilemap.left']).toBe(SOTN_TILEMAP.left);
            expect(table.offsets['Tilemap.top']).toBe(SOTN_TILEMAP.top);
            expect(table.offsets['Tilemap.right']).toBe(SOTN_TILEMAP.right);
            expect(table.offsets['Tilemap.bottom']).toBe(SOTN_TILEMAP.bottom);

            /* Splat implicit D_<ADDR> symbols in game.h & src/dra/5087C.c */
            const gameHeader = fs.readFileSync(path.join(decompDir ?? '', 'include/game.h'), 'utf8');
            const roomEngine = fs.readFileSync(
                path.join(decompDir ?? '', 'src/dra/5087C.c'),
                'utf8',
            );
            /* The decomp leaves both unnamed; its declarations' comments are what say what they
               are, and the menu code is what sets the menu flag (a lead: no run has opened the
               menu yet, README "Verification") */
            const declaration = (address: number) =>
                new RegExp(`^extern s32 D_${address.toString(16).toUpperCase()}; // (.+)$`, 'm').exec(
                    gameHeader,
                )?.[1];
            expect(declaration(SOTN_ADDR_MENU_ACTIVE)).toBe('flag to check if the menu is shown');
            expect(declaration(SOTN_ADDR_MAP_OPEN)).toBe('map open');
            const menuCode = fs.readFileSync(path.join(decompDir ?? '', 'src/dra/menu.c'), 'utf8');
            expect(menuCode).toContain(`D_${SOTN_ADDR_MENU_ACTIVE.toString(16).toUpperCase()} = 1;`);
            expect(roomEngine).toContain(
                `D_${SOTN_ADDR_CURRENT_ROOM_LOAD_PTR.toString(16).toUpperCase()}`,
            );
            expect(SOTN_ADDR_PLAYER_X - 4).toBe(SOTN_ADDR_MENU_ACTIVE);
            expect(SOTN_ADDR_STAGE_ID + 4).toBe(SOTN_ADDR_MAP_OPEN);
        },
    );

    it.skipIf(!decompDir)("SOTN-27: each boss's fight is marked begun by a SET_VISITED call the decomp has, but the three not decompiled", () => {
        const root = path.join(decompDir ?? '', 'src');
        const events = path.join(decompDir ?? '', 'include/game.h');
        const names = [...fs.readFileSync(events, 'utf8').matchAll(/^\s+(TIMEATTACK_EVENT_\w+|NUM_TIMEATTACK_EVENTS)(?: = (\d+))?,/gm)];
        const indexOf = new Map<string, number>();
        let next = 0;
        for (const [, name = '', at] of names) {
            next = at === undefined ? next : Number(at);
            indexOf.set(name, next++);
        }
        const visited = new Set<number>();
        const walk = (dir: string): void => {
            for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
                const p = path.join(dir, e.name);
                if (e.isDirectory()) walk(p);
                else if (e.name.endsWith('.c'))
                    for (const m of fs.readFileSync(p, 'utf8').matchAll(/TimeAttackController\(\s*(\w+),\s*TIMEATTACK_SET_VISITED/g))
                        visited.add(indexOf.get(m[1] ?? '') ?? -1);
            }
        };
        walk(root);
        const bosses = SOTN_MILESTONES.filter(hasMetStep).map(ms => ms.eventIndex);
        expect(bosses.filter(e => !visited.has(e)).sort((a, b) => a - b)).toEqual([...SOTN_MET_EVENTS_NOT_DECOMPILED]);
    }, /* room, not a budget: it reads every source file of the decomp, 7 s in a loaded check */ 120_000);

    it.skipIf(!decompDir)("SOTN-41: the records a Richter game sets at its start are the decomp's, by its event names", () => {
        const events = fs.readFileSync(path.join(decompDir ?? '', 'include/game.h'), 'utf8');
        const indexOf = new Map<string, number>();
        let next = 0;
        for (const [, name = '', at] of events.matchAll(/^\s+(TIMEATTACK_EVENT_\w+)(?: = (\d+))?,/gm)) {
            next = at === undefined ? next : Number(at);
            indexOf.set(name, next++);
        }
        const code = fs.readFileSync(path.join(decompDir ?? '', 'src/dra/5F60C.c'), 'utf8');
        /* the Richter branch's own block, from its comment to the stage check that ends it */
        const block = code.match(/Eliminate the time attacks that Richter can't do[\s\S]*?if \(g_StageId == STAGE_NO3\) \{([\s\S]*?)\n\s*\}/)?.[1];
        expect(block).toBeDefined();
        const set = [...(block ?? '').matchAll(/TimeAttackController\(\s*(\w+),\s*TIMEATTACK_SET_RECORD\)/g)].map(
            m => indexOf.get(m[1] ?? '') ?? -1,
        );
        expect(set.sort((a, b) => a - b)).toEqual([...SOTN_RICHTER_ELIMINATED_EVENTS]);
    });

    it.skipIf(!decompDir)("SOTN-161: the prologue, Death's theft and the Holy Glasses are no part of Richter's game in the decomp", () => {
        const read = (file: string) => fs.readFileSync(path.join(decompDir ?? '', file), 'utf8');
        expect(SOTN_ALUCARDS_EVENTS).toEqual([0, 23, 24]);
        /* a new game that isn't Alucard's has the prologue done and Death's theft behind it as it starts */
        const handlers = read('src/dra/game_handlers.c');
        expect(handlers).toMatch(/g_StageId == STAGE_NO3 && g_PlayableCharacter != PLAYER_ALUCARD\) \{\s*D_8006C374 = 0x11;\s*g_CastleFlags\[PROLOGUE_COMPLETE\] = 1;/);
        expect(handlers).toMatch(/if \(g_PlayableCharacter != PLAYER_ALUCARD\) \{\s*g_CastleFlags\[IVE_BEEN_ROBBED\] = 1;/);
        expect(read('src/st/no3/cutscene.c')).toMatch(/\(g_PlayableCharacter != PLAYER_ALUCARD\)\) \{[^}]*DestroyEntity\(self\);/);
        /* the way to the Holy Glasses opens for the two rings, worn; he starts with nothing worn, and has no menu to wear it by */
        expect(read('src/st/no0/clock_room.c')).toMatch(/if \(!g_CastleFlags\[CEN_OPEN\]\)[\s\S]{0,400}i == ITEM_GOLD_RING \|\| i == ITEM_SILVER_RING/);
        expect(read('src/dra/5F60C.c')).toMatch(/g_PlayableCharacter != PLAYER_ALUCARD\)[\s\S]*?ACCESSORY_1_SLOT\] = ITEM_NO_ACCESSORY;\s*g_Status\.equipment\[ACCESSORY_2_SLOT\] = ITEM_NO_ACCESSORY;[\s\S]*?Eliminate the time attacks/);
    });

    it.skipIf(!romPath)(
        'verifies DRA.BIN Relic table icons/names and SLUS_000.67 g_GameState load on retail SOTN_ROM',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const stat = fs.fstatSync(fd);
                const disc = openPsxDisc({
                    name: 'sotn.bin',
                    size: stat.size,
                    read(offset, length) {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('expected SotN US disc');
                expect(disc.buildId).toBe(SOTN_US_BUILD);
                /* Verify byte-identical SHA-1 match with Xeeynamo/sotn-decomp config/check.us.sha */
                const exeSha1 = crypto
                    .createHash('sha1')
                    .update(disc.exe.bytes)
                    .digest('hex');
                expect(exeSha1).toBe('54828d4e44ea9575f2a0917ff63def42a304abff');
                const exeView = new DataView(
                    disc.exe.bytes.buffer,
                    disc.exe.bytes.byteOffset,
                    disc.exe.bytes.byteLength,
                );
                /* At vaddr 0x80010f14 (PS-EXE offset 0x800 + 0x0f14 = 0x1714): lui v0, 0x8004; lw .., -0x38cc(v0) -> 0x8003c734 */
                expect(exeView.getUint32(0x1714, true)).toBe(0x3c028004);
                expect(exeView.getUint32(0x1718, true) & 0xffff).toBe(0xc734);

                const draEntry = disc.findFile('DRA.BIN');
                if (!draEntry) throw new Error('missing DRA.BIN');
                const dra = disc.readRange(draEntry.lba, draEntry.size);
                const draSha1 = crypto.createHash('sha1').update(dra).digest('hex');
                expect(draSha1).toBe('2eac5f7162e77416166c2511c787995488f01c37');
                if (decompDir) {
                    const checkSha = fs.readFileSync(
                        path.join(decompDir, 'config/check.us.sha'),
                        'utf8',
                    );
                    expect(checkSha).toContain(`${exeSha1}  build/us/main.exe`);
                    expect(checkSha).toContain(`${draSha1}  build/us/DRA.BIN`);
                }
                const draView = new DataView(dra.buffer, dra.byteOffset, dra.byteLength);

                /* SOTN-54: `g_ExpNext`, a rising entry for each level, and the EXP counter's cap its last */
                const expNext = Array.from({ length: SOTN_MAX_LEVEL + 1 }, (_, i) =>
                    draView.getInt32(SOTN_DRA_EXP_NEXT_OFF + i * 4, true),
                );
                /* levels 0 and 1 both start at 0; each after them costs more */
                expect(expNext.slice(0, 2)).toEqual([0, 0]);
                for (const [i, exp] of expNext.entries())
                    if (i > 1) expect(exp, `level ${i}`).toBeGreaterThan(expNext[i - 1] ?? Infinity);
                /* the Status screen's code (`menu`) and the level-up's (`5D5BC`), by the decomp's
                 * segments, load `[level + 1]` from it, and the level-up its last entry */
                const expNextAddr = SOTN_DRA_LOAD_ADDR + SOTN_DRA_EXP_NEXT_OFF;
                expect(wordsLoadedFrom(draView, 0x5483c, 0x5d5bc)).toContain(expNextAddr + 4);
                const levelUp = wordsLoadedFrom(draView, 0x5d5bc, 0x5f60c);
                expect(levelUp).toContain(expNextAddr + 4);
                expect(levelUp).toContain(expNextAddr + SOTN_MAX_LEVEL * 4);

                for (const relic of SOTN_RELICS) {
                    const off = SOTN_DRA_RELIC_DEFS_OFF + relic.relicIndex * SOTN_DRA_RELIC_STRIDE;
                    const nameOff = draView.getUint32(off, true) - 0x800a0000;
                    const icon = draView.getUint16(off + 8, true);
                    const pal = draView.getUint16(off + 10, true);
                    expect(icon).toBe(relic.draIconIndex);
                    expect(pal).toBe(relic.draPaletteIndex);

                    const chars: string[] = [];
                    for (let i = nameOff; i < dra.length && dra[i] !== 0; i++) {
                        chars.push(String.fromCharCode(dra[i] ?? 0));
                    }
                    expect(chars.join('').trim()).toBe(relic.label);
                }
            } finally {
                fs.closeSync(fd);
            }
        },
    );
});
