import fs from 'node:fs';
import path from 'node:path';
import { createEvaluationContext, evaluate, findCounterChecklist, findItemCount, GameStateSchema, getCollectibleStatus, layoutSlotViews, packViewsFor, resolveNamedConditions, variantShuffling, type GameState } from '@mabelguide/sdk';
import { enemyListEntered, rareDropHad } from './enemies.js';
import { maxUpsIn, SOTN_PICKUP_SET } from './pickups.js';
import { describe, expect, it } from 'vitest';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import {
    SOTN_ADDR_API_EQUIP_DEFS,
    SOTN_ADDR_API_OVERLAY,
    SOTN_ADDR_API_ROOMS_PTR,
    SOTN_ADDR_CASTLE_FLAGS,
    SOTN_ADDR_CASTLE_BLUEPRINT,
    SOTN_ADDR_CASTLE_MAP,
    SOTN_ADDR_CURRENT_ROOM_LOAD_PTR,
    SOTN_ADDR_DEMO_MODE,
    SOTN_ADDR_ENTITIES,
    SOTN_ADDR_GAME_ENGINE_STEP,
    SOTN_ADDR_GAME_STATE,
    SOTN_ADDR_GAME_STEP,
    SOTN_ADDR_IS_MOVIE_PLAYING,
    SOTN_ADDR_MAP_OPEN,
    SOTN_ADDR_PLAYABLE_CHARACTER,
    SOTN_ADDR_PLAYER_STATUS_BITS,
    SOTN_ADDR_PLAYER_X,
    SOTN_ADDR_PLAYER_Y,
    SOTN_ADDR_ROOM_COUNT,
    SOTN_ADDR_SERVANT,
    SOTN_ADDR_STAGE_ID,
    SOTN_ADDR_STATUS,
    SOTN_ADDR_TILEMAP,
    SOTN_ADDR_TIME_ATTACK,
    SOTN_ADDR_BOSSES_MET,
    SOTN_ADDR_GAME_CLEAR_FLAG,
    SOTN_CASTLE_FLAG,
    SOTN_ENEMY_LIST_FLAG_BYTES,
    SOTN_RARE_DROP_FLAG_BYTES,
    SOTN_RARE_DROP_FLAGS_OFF,
    SOTN_ENEMY_LIST_FLAGS_OFF,
    SOTN_PICKUP_FLAG_BYTES,
    SOTN_PICKUP_FLAGS_OFF,
    SOTN_DRA_ENEMY_DEFS_OFF,
    SOTN_DRA_ENEMY_STRIDE,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_EXP_NEXT_OFF,
    SOTN_DRA_LOAD_ADDR,
    SOTN_ENGINE_CUTSCENE,
    SOTN_ENGINE_DEATH,
    SOTN_ENGINE_MAP,
    SOTN_ENGINE_MENU,
    SOTN_ENGINE_NORMAL,
    SOTN_ENGINE_RICHTER_PAUSE,
    SOTN_ENTITY,
    SOTN_ENEMY_DEF,
    SOTN_ENTITY_STRIDE,
    SOTN_PLAY_STEP_DEFAULT,
    SOTN_PLAYER_FORM_BAT,
    SOTN_PLAYER_STATUS_POISON,
    SOTN_STAGE_ENTITY_START,
    SOTN_STATE_BOOT,
    SOTN_STATE_ENDING,
    SOTN_STATE_GAME_OVER,
    SOTN_STATE_INIT,
    SOTN_STATE_MAIN_MENU,
    SOTN_STATE_NOW_LOADING,
    SOTN_STATE_PLAY,
    SOTN_STATE_PROLOGUE_END,
    SOTN_STATE_TITLE,
    SOTN_STATE_VIDEO,
    SOTN_FAMILIAR,
    SOTN_FAMILIAR_STRIDE,
    SOTN_RICHTER_ELIMINATED_EVENTS,
    SOTN_STATUS,
    SOTN_TILEMAP,
    SOTN_US_BUILD,
} from './addresses.js';
import { SOTN_BAG_ITEMS } from './equipment.js';
import { sotnPack } from './pack.js';
import { SOTN_SWITCH_SET } from './switches.js';
import {
    familiarExpCounter,
    familiarLevelCounter,
    SOTN_FAMILIARS,
    SOTN_MILESTONES,
    SOTN_RELICS,
    SOTN_SPELLS,
} from './items.js';
import { SOTN_BOSSES, SOTN_OWN_FULL_HIT_POINTS } from './live-enemies.js';
import { decodeSotnMenuString, readSotnRaw, sotnSource } from './source.js';

/* `PlayerStatus.statsTotal`: the damage formulas' stats, which the screens don't show */
const SOTN_STATUS_STATS_TOTAL = 0x274;

const EXP_NEXT = SOTN_DRA_LOAD_ADDR + SOTN_DRA_EXP_NEXT_OFF;

function seedAlucardConsole() {
    const psx = consolePsx(SOTN_US_BUILD);
    psx.writeU32(
        SOTN_ADDR_API_OVERLAY + (0x8003c830 - SOTN_ADDR_API_OVERLAY),
        SOTN_DRA_LOAD_ADDR + SOTN_DRA_EQUIP_DEFS_OFF,
    );
    psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_PLAY);
    psx.writeU32(SOTN_ADDR_GAME_STEP, SOTN_PLAY_STEP_DEFAULT);
    psx.writeU32(SOTN_ADDR_GAME_ENGINE_STEP, SOTN_ENGINE_NORMAL);
    psx.writeU32(SOTN_ADDR_DEMO_MODE, 0);
    psx.writeU32(SOTN_ADDR_PLAYABLE_CHARACTER, 0);
    psx.writeU32(SOTN_ADDR_STAGE_ID, 0x07); // Castle Entrance (NP3)
    psx.writeU32(SOTN_ADDR_ROOM_COUNT, 471); // 50.0%
    psx.writeU32(SOTN_ADDR_API_ROOMS_PTR, 0x80180100);
    psx.writeU32(SOTN_ADDR_CURRENT_ROOM_LOAD_PTR, 0x80180100 + 3 * 8 + 4); // roomIndex 3
    /* the stage's rooms: two one-cell rooms, a load zone (no cells), the 4x1 room the player is in */
    psx.writeBytes(
        0x80180100,
        Uint8Array.from([
            1, 38, 1, 38, 0, 0, 0, 0,
            6, 38, 6, 38, 0, 0, 0, 0,
            7, 38, 7, 38, 0, 0xff, 0, 0,
            2, 38, 5, 38, 0, 0, 0, 0,
            2, 39, 4, 39, 0, 0, 0, 0,
            0x40,
        ]),
    );
    /* g_CastleMap: (2, 38) and (3, 38) entered; (1, 38) only shown by the bought map */
    psx.write(SOTN_ADDR_CASTLE_MAP + (2 >> 2) + 38 * 16, 1, (1 << 2) | 1 | (2 << 4));

    /* the castle's own map: every room but the one-cell (1, 38), and the entrance's three sealed cells below */
    for (const [x, y] of [[2, 38], [3, 38], [4, 38], [5, 38], [6, 38], [2, 39], [3, 39], [4, 39]] as const)
        psx.write(SOTN_ADDR_CASTLE_BLUEPRINT + (y * 4 + 2) * 128 + x * 2 + 1, 1, 0x01);

    /* Tilemap: 4x1 room at (2, 38)..(5, 38) */
    psx.write(SOTN_ADDR_TILEMAP + SOTN_TILEMAP.scrollXHi, 2, 256);
    psx.write(SOTN_ADDR_TILEMAP + SOTN_TILEMAP.scrollYHi, 2, 0);
    psx.writeU32(SOTN_ADDR_TILEMAP + SOTN_TILEMAP.hSize, 4);
    psx.writeU32(SOTN_ADDR_TILEMAP + SOTN_TILEMAP.vSize, 1);
    psx.writeU32(SOTN_ADDR_TILEMAP + SOTN_TILEMAP.left, 2);
    psx.writeU32(SOTN_ADDR_TILEMAP + SOTN_TILEMAP.top, 38);
    psx.writeU32(SOTN_ADDR_TILEMAP + SOTN_TILEMAP.right, 5);
    psx.writeU32(SOTN_ADDR_TILEMAP + SOTN_TILEMAP.bottom, 38);

    psx.writeU32(SOTN_ADDR_PLAYER_X, 320);
    psx.writeU32(SOTN_ADDR_PLAYER_Y, 180);
    psx.write(SOTN_ADDR_ENTITIES + SOTN_ENTITY.facingLeft, 2, 0); // facing Right -> 90 deg

    /* Vitals & RPG stats */
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.hp, 45);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.hpMax, 240);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.mp, 68);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.mpMax, 90);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.hearts, 75);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.heartsMax, 120);
    /* base STR 20, CON 17, INT 22, LCK 19, gear +4, +4, +4, -1: shown 24, 21, 26, 18 */
    for (const [i, base, gear] of [
        [0, 20, 4],
        [1, 17, 4],
        [2, 22, 4],
        [3, 19, -1],
    ] as const) {
        psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.statsBase + i * 4, base);
        psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.statsEquip + i * 4, gear >>> 0);
    }
    /* `statsTotal` (0x274) as the game keeps it, CON's gear times 8 and INT's times 4 */
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS_STATS_TOTAL + 4, 17 + 4 * 8);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS_STATS_TOTAL + 8, 22 + 4 * 4);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.attackHands, 52);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.attackHands + 4, 14);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.defenseEquip, 31);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.level, 19);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.exp, 14500);
    /* a hand-made table: only the next level's entry gives 1,234 */
    psx.writeU32(EXP_NEXT + 19 * 4, 14_000);
    psx.writeU32(EXP_NEXT + 20 * 4, 15_734);
    psx.writeU32(EXP_NEXT + 21 * 4, 17_000);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.gold, 3420);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.killCount, 285);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.subWeapon, 4); // Cross
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.timerHours, 1);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.timerMinutes, 20);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.timerSeconds, 30);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.timerFrames, 30);

    /* Relics: Soul of Bat (0), Form of Mist (7), Jewel of Open (16), Heart of Vlad (25) */
    psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.relics + 0, 1, 3);
    psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.relics + 7, 1, 3);
    psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.relics + 16, 1, 3);
    psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.relics + 25, 1, 3);

    /* Key Gear: Gold Ring (body 72 in bag), Silver Ring (body 73 equipped in acc1), Alucard Sword (hand 123 equipped right) */
    psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.equipBodyCount + 72, 1, 1);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.wornEquipment + 3 * 4, 73);
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.equipment + 4, 123);

    /* Spells: Hellfire (bit 0) & Soul Steal (bit 4) */
    psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.spellsLearnt, (1 << 2) | (1 << 5)); // Hellfire, Soul Steal

    /* Time Attack milestones: Prologue Dracula (0) & Slogra/Gaibon (6) */
    psx.writeU32(SOTN_ADDR_TIME_ATTACK + 0 * 4, 142);
    psx.writeU32(SOTN_ADDR_TIME_ATTACK + 6 * 4, 835);

    /* Active Enemy in slot 64 + something dropped on the floor in slot 65 */
    const foeBase = SOTN_ADDR_ENTITIES + SOTN_STAGE_ENTITY_START * SOTN_ENTITY_STRIDE;
    psx.write(foeBase + SOTN_ENTITY.posXHi, 2, 140);
    psx.write(foeBase + SOTN_ENTITY.posYHi, 2, 176);
    psx.write(foeBase + SOTN_ENTITY.entityId, 2, 0x22);
    psx.writeU32(foeBase + SOTN_ENTITY.pfnUpdate, 0x80182340);
    psx.write(foeBase + SOTN_ENTITY.enemyId, 2, 24);
    psx.write(foeBase + SOTN_ENTITY.hitPoints, 2, 35);

    const dropBase = foeBase + SOTN_ENTITY_STRIDE;
    psx.write(dropBase + SOTN_ENTITY.posXHi, 2, 90);
    psx.write(dropBase + SOTN_ENTITY.posYHi, 2, 168);
    psx.write(dropBase + SOTN_ENTITY.entityId, 2, 0x0c);
    psx.writeU32(dropBase + SOTN_ENTITY.pfnUpdate, 0x800b4100);
    psx.write(dropBase + SOTN_ENTITY.enemyId, 2, 1);

    return psx;
}

describe('Castlevania: Symphony of the Night live PS1 RAM decoder', () => {
    it('decodes 0xFF-terminated 8x8 menu strings where 0x00 is ASCII space', () => {
        const raw = Uint8Array.from([
            0x21, 0x4c, 0x55, 0x43, 0x41, 0x52, 0x44, 0x00, 0x53, 0x48, 0x49, 0x45, 0x4c, 0x44,
            0xff, 0x22,
        ]);
        expect(decodeSotnMenuString(raw)).toBe('Alucard shield');
    });

    it('decodes Alucard gameplay state, relics, rings, spells, entities, and pack views', () => {
        const psx = seedAlucardConsole();
        psx.writeU32(
            SOTN_ADDR_PLAYER_STATUS_BITS,
            SOTN_PLAYER_FORM_BAT | SOTN_PLAYER_STATUS_POISON,
        );
        /* Spells: Soul Steal alone (bit 5) while g_Status.spells[0] holds 0x85 (learned-order slot 0) */
        psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.spells, 1, 0x85);
        psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.spellsLearnt, 1 << 5);
        const stateSoulOnly = sotnSource.createSession(psx.memory)?.poll();
        expect(stateSoulOnly?.flags.spell_2).toBe(false); // Hellfire NOT falsely marked!
        expect(stateSoulOnly?.flags.spell_5).toBe(true);

        /* Restore Hellfire (bit 2) + Soul Steal (bit 5) */
        psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.spellsLearnt, (1 << 2) | (1 << 5));
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        if (!state) return;
        expect(GameStateSchema.safeParse(state).success).toBe(true);
        expect(state).toMatchObject({
            phase: 'in_stage',
            variant: 'alucard',
            locationId: 'castle-entrance',
            position: {
                x: 2 * 256 + 320,
                y: 0,
                z: -(38 * 256 + 180),
                headingDeg: 90,
                roomId: 3,
            },
        });
        expect(state.counters).toMatchObject({
            hp: 45,
            maxHp: 240,
            mp: 68,
            maxMp: 90,
            hearts: 75,
            maxHearts: 120,
            level: 19,
            str: 24,
            con: 21,
            int: 26,
            lck: 18,
            attRight: 52,
            attLeft: 14,
            def: 31,
            gold: 3420,
            /* SOTN-04: Heart of Vlad waits for the second castle; the first's relics count alone */
            relicsFound: 3,
            spellsKnown: 2,
            roomsExplored: 471,
            roomsTotal: 942,
            mapCoverage: 500,
            bossesDefeated: 2,
            enemiesInRoom: 1,
            playtimeMs: 4_830_500,
        });
        expect(state.inventory).toEqual(
            expect.arrayContaining([
                'relic_soul_of_bat',
                'relic_form_of_mist',
                'relic_jewel_of_open',
                'relic_heart_of_vlad',
                'subwpn_cross',
                'gear_gold_ring',
                'gear_silver_ring',
                'gear_alucard_sword',
            ]),
        );
        expect(state.flags).toMatchObject({
            isRichter: false,
            inInvertedCastle: false,
            formBat: true,
            poisoned: true,
            spell_2: true,
            spell_5: true,
            ta_0: true,
            ta_6: true,
        });
        expect(state.enemies).toHaveLength(1);
        /* SOTN-93: what lies on the floor is nobody, though slot 65 holds it */
        expect(state.npcs).toBeUndefined();
        expect(state.enemies?.map(e => e.id)).toEqual(['ent_64']);

        const views = packViewsFor(sotnPack, state);
        expect(views.statusStrip?.tone).toBe('warning'); // 45 * 4 <= 240
        /* read, but the pack's revealWhen keeps them back until the second castle opens */
        expect(state.counters).toMatchObject({ secondCastleRelics: 1, vladRelics: 1 });
        expect(views.statusStrip?.right).toBe('Relics 3/21 · 50.0%');
        expect(views.facts.join('\n')).toContain('Bat form');
        expect(views.facts.join('\n')).toContain('Soul of Bat');
        expect(views.facts.join('\n')).toContain('Poisoned');
    });

    describe('SOTN-54: the EXP to the next level, as the Status screen works out NEXT', () => {
        const next = (level: number, exp: number) => {
            const psx = seedAlucardConsole();
            psx.writeU32(EXP_NEXT + 1 * 4, 100);
            psx.writeU32(EXP_NEXT + 98 * 4, 700_000);
            psx.writeU32(EXP_NEXT + 99 * 4, 800_000);
            /* past the table's end: a level 99 that read on would show this */
            psx.writeU32(EXP_NEXT + 100 * 4, 999_999);
            psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.level, level);
            psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.exp, exp);
            const state = sotnSource.createSession(psx.memory)?.poll();
            expect(state?.counters?.level).toBe(level);
            return { toNext: state?.counters?.expToNext, step: state?.counters?.expStep };
        };

        it.each([
            { level: 0, exp: 40, want: 60, step: 100, why: "the table's second entry" },
            { level: 19, exp: 14_500, want: 1_234, step: 1_734, why: 'mid-game' },
            { level: 19, exp: 15_734, want: undefined, step: 1_734, why: 'the moment before the game gives the level' },
            { level: 98, exp: 800_000, want: undefined, step: 100_000, why: 'the moment before the last level' },
            { level: 98, exp: 799_999, want: 1, step: 100_000, why: 'the last level to gain' },
            { level: 99, exp: 800_000, want: 0, step: undefined, why: 'no level left' },
            { level: 1234, exp: 5, want: undefined, step: undefined, why: "an edited save past the game's table" },
        ])('level $level: $why (SOTN-58: and what the level takes)', ({ level, exp, want, step }) => {
            expect(next(level, exp)).toEqual({ toNext: want, step });
        });

        it("stands beside Level in the Vitals, and isn't sent in Richter's game, which has no levels", () => {
            const vitals = sotnPack.catalogue.inventoryLayouts?.find(l => l.id === 'alucard_vitals');
            const counters = vitals?.kind === 'counters' ? vitals.counters : [];
            expect(counters[counters.indexOf('level') + 1]).toBe('expToNext');
            /* and is the level bar's (SOTN-58) */
            expect(sotnPack.catalogue.levelProgress).toEqual({ toNext: 'expToNext', step: 'expStep', level: 'level' });
            const psx = seedAlucardConsole();
            psx.writeU32(SOTN_ADDR_PLAYABLE_CHARACTER, 1);
            const state = sotnSource.createSession(psx.memory)?.poll();
            expect(state?.variant).toBe('richter_game');
            expect(state?.counters).not.toHaveProperty('expToNext');
            expect(state?.counters).not.toHaveProperty('expStep');
        });

        it('a failed read of the table aborts the sample', () => {
            const psx = seedAlucardConsole();
            const { reads, survivors } = readsThatDontAbort(
                psx.memory,
                memory => sotnSource.createSession(memory)?.poll() ?? null,
            );
            expect(reads).toContain(EXP_NEXT + 19 * 4);
            expect(survivors).not.toContain(EXP_NEXT + 19 * 4);
        });
    });

    describe("SOTN-61, SOTN-63: a live enemy's health, and which is the boss", () => {
        const FOE = SOTN_ADDR_ENTITIES + SOTN_STAGE_ENTITY_START * SOTN_ENTITY_STRIDE;
        const rowOf = (enemyId: number) =>
            SOTN_DRA_LOAD_ADDR + SOTN_DRA_ENEMY_DEFS_OFF + enemyId * SOTN_DRA_ENEMY_STRIDE;
        const NAMED_ON_FIRST_HIT = 0x01000000;
        interface Foe {
            enemyId?: number | undefined;
            left?: number;
            full?: number;
            flags?: number;
            rowFlags?: number;
            hitboxState?: number;
            parent?: number;
            entityId?: number;
            lesserDemonHeld?: number;
            step?: number;
        }
        /** The seeded castle with these entities from slot 64 on, each at the seeded enemy's place. */
        const withFoes = (foes: Foe[], stageId?: number) => {
            const psx = seedAlucardConsole();
            for (const [i, foe] of foes.entries()) {
                const at = FOE + i * SOTN_ENTITY_STRIDE;
                const { enemyId = 24, left = 20, full = 20, hitboxState = 3 } = foe;
                psx.write(at + SOTN_ENTITY.posXHi, 2, 140);
                psx.write(at + SOTN_ENTITY.posYHi, 2, 176);
                psx.write(at + SOTN_ENTITY.entityId, 2, foe.entityId ?? 0x22);
                psx.writeU32(at + SOTN_ENTITY.pfnUpdate, 0x80182340);
                psx.write(at + SOTN_ENTITY.enemyId, 2, enemyId);
                psx.write(at + SOTN_ENTITY.hitPoints, 2, left);
                psx.write(at + SOTN_ENTITY.hitboxState, 2, hitboxState);
                psx.writeU32(at + SOTN_ENTITY.flags, foe.flags ?? 0);
                psx.writeU32(at + SOTN_ENTITY.parent, foe.parent ?? 0);
                psx.write(at + SOTN_ENTITY.lesserDemonHeld, 2, foe.lesserDemonHeld ?? 0);
                psx.write(at + SOTN_ENTITY.step, 2, foe.step ?? 5);
                psx.write(rowOf(enemyId) + SOTN_ENEMY_DEF.hitPoints, 2, full);
                psx.writeU32(rowOf(enemyId) + SOTN_ENEMY_DEF.flags, foe.rowFlags ?? 0);
            }
            if (stageId !== undefined) psx.writeU32(SOTN_ADDR_STAGE_ID, stageId);
            return psx;
        };
        const read = (foes: Foe[], stageId?: number) =>
            readSotnRaw(withFoes(foes, stageId).memory)
                ?.actors.map(({ slot, health, boss }) => ({ slot, health, boss }));

        it('sends each its health and the boss his flag, and neither where there is none', () => {
            const enemyId = SOTN_BOSSES.ENEMY_GALAMOTH?.enemyId;
            const { memory } = withFoes([{ left: 7 }, { left: 21 }, { left: 0x7fff }, { enemyId, left: 9 }]);
            const sent = sotnSource.createSession(memory)?.poll()?.enemies ?? [];
            const keys = ['id', 'health', 'boss'];
            expect(sent.map(e => Object.fromEntries(Object.entries(e).filter(([k]) => keys.includes(k))))).toEqual([
                { id: 'ent_64', health: { left: 7, full: 20 } },
                { id: 'ent_65', health: { left: 21 } },
                { id: 'ent_66' },
                { id: 'ent_67', health: { left: 9, full: 20 }, boss: true },
            ]);
        });

        it('SOTN-148: names each its own row of the notes, a boss met as an enemy elsewhere apart', () => {
            const demon = SOTN_BOSSES.ENEMY_LESSER_DEMON?.enemyId;
            const [ordinaryStage] = SOTN_BOSSES.ENEMY_LESSER_DEMON?.ordinaryIn ?? [];
            const notes = (stageId?: number) =>
                sotnSource.createSession(withFoes([{}, { enemyId: demon }], stageId).memory)?.poll()?.enemies?.map(e => e.notes);
            expect(notes()).toEqual(['enemy-id-24', 'enemy-id-23-boss']);
            expect(notes(ordinaryStage)).toEqual(['enemy-id-24', 'enemy-id-23']);
            /* a boss who is one everywhere has the one row */
            const galamoth = withFoes([{ enemyId: SOTN_BOSSES.ENEMY_GALAMOTH?.enemyId }]);
            expect(sotnSource.createSession(galamoth.memory)?.poll()?.enemies?.map(e => e.notes)).toEqual(['enemy-id-198']);
        });

        it('follows one through its fight: less after each hit, and gone once it dies', () => {
            const psx = withFoes([{}]);
            const session = sotnSource.createSession(psx.memory);
            const foes = () => session?.poll()?.enemies?.map(e => e.health);
            expect(foes()).toEqual([{ left: 20, full: 20 }]);
            for (const left of [12, 4]) {
                psx.write(FOE + SOTN_ENTITY.hitPoints, 2, left);
                expect(foes()).toEqual([{ left, full: 20 }]);
            }
            psx.write(FOE + SOTN_ENTITY.hitPoints, 2, 0);
            psx.writeU32(FOE + SOTN_ENTITY.flags, 0x00000100);
            expect(foes()).toEqual([]);
        });

        it('reads what is left and what it started with', () => {
            expect(read([{ left: 7 }])).toEqual([{ slot: 64, health: { left: 7, full: 20 }, boss: false }]);
        });

        it("doesn't say the full amount of one with more left than its row", () => {
            expect(read([{ left: 21 }])).toEqual([{ slot: 64, health: { left: 21 }, boss: false }]);
        });

        it('gives no health to a part whose hits another entity takes, or to what cannot be hurt', () => {
            expect(read([{}, { parent: FOE }, { left: 0x7fff }, { left: 0x7ffe }])).toEqual([
                { slot: 64, health: { left: 20, full: 20 }, boss: false },
                { slot: 65, health: null, boss: false },
                { slot: 66, health: null, boss: false },
                { slot: 67, health: null, boss: false },
            ]);
        });

        it('SOTN-63: an enemy the Faerie Scroll named on its first hit stays; a part flagged from the start does not', () => {
            const flags = NAMED_ON_FIRST_HIT;
            expect(read([{ left: 7, flags }])).toEqual([{ slot: 64, health: { left: 7, full: 20 }, boss: false }]);
            /* a hit that took nothing off */
            expect(read([{ flags }])).toHaveLength(1);
            /* a blade that only hurts, a part that takes no hits, one its row says is no enemy */
            expect(read([{ flags, hitboxState: 1 }])).toEqual([]);
            expect(read([{ flags, left: 0x7fff }])).toEqual([]);
            expect(read([{ flags, left: 7, parent: FOE }])).toEqual([]);
            expect(read([{ flags, left: 7, rowFlags: flags }])).toEqual([]);
        });

        it('a boss of several entities is one boss, with its health once: on the one that takes the hits', () => {
            const enemyId = SOTN_BOSSES.ENEMY_GALAMOTH?.enemyId;
            const part = { enemyId, left: 9 };
            expect(read([{ ...part, parent: FOE + SOTN_ENTITY_STRIDE }, part, part])).toEqual([
                { slot: 64, health: null, boss: false },
                { slot: 65, health: { left: 9, full: 20 }, boss: true },
                { slot: 66, health: null, boss: false },
            ]);
        });

        const DEAD = 0x00000100;
        const [alchemyLaboratory, cave] = [0x0c, 0x25];

        it("a boss who is dying is still the boss: a piece he leaves with his row doesn't take his place", () => {
            const enemyId = SOTN_BOSSES.ENEMY_GAIBON?.enemyId;
            const leg = { enemyId, entityId: 0x44, hitboxState: 0 };
            expect(read([{ enemyId, flags: DEAD }, leg], alchemyLaboratory)).toEqual([]);
            /* hit points gone, or out of view, before the flag is set */
            expect(read([{ enemyId, left: 0 }, leg], alchemyLaboratory)).toEqual([]);
            /* and one that can be hit is drawn, with no health of its own */
            expect(read([{ enemyId, flags: DEAD }, { ...leg, hitboxState: 3 }], alchemyLaboratory)).toEqual([
                { slot: 65, health: null, boss: false },
            ]);
        });

        it("an ordinary enemy's untouchable piece isn't a second enemy, and another of its kind is", () => {
            const enemyId = SOTN_BOSSES.ENEMY_GAIBON?.enemyId;
            const leg = { enemyId, entityId: 0x1a, hitboxState: 0 };
            expect(read([{ enemyId }, leg, { enemyId, hitboxState: 0 }], cave)?.map(a => a.slot)).toEqual([64, 66]);
            expect(read([{ enemyId, flags: DEAD }, leg], cave)).toEqual([]);
            /* what is left of a dead one, exploding, isn't the kind's first */
            expect(read([{ enemyId, entityId: 2, left: 0 }, { enemyId, hitboxState: 0 }], cave)?.map(a => a.slot)).toEqual([65]);
        });

        it("a Vandal Sword's full amount is what its own code gives it, not its row's", () => {
            const { enemyId, hitPoints = NaN } = SOTN_OWN_FULL_HIT_POINTS.ENEMY_VANDAL_SWORD ?? {};
            expect(read([{ enemyId, left: 5, full: 120 }])?.[0]?.health).toEqual({ left: 5, full: hitPoints });
        });

        it('a Lesser Demon keeps its health while it summons and cannot be hurt', () => {
            const enemyId = SOTN_BOSSES.ENEMY_LESSER_DEMON?.enemyId;
            const summoning = { enemyId, left: 0x7fff, lesserDemonHeld: 11 };
            expect(read([summoning])?.[0]).toEqual({ slot: 64, health: { left: 11, full: 20 }, boss: true });
            expect(read([{ ...summoning, enemyId: 24 }])?.[0]?.health).toBeNull();
        });

        it.each([
            ['ENEMY_SUCCUBUS', 3],
            ['ENEMY_DRACULA_LV98', 1],
        ])("SOTN-64: %s isn't on the Map, nor its name, until the scene has shown who it is", (row, last) => {
            const enemyId = SOTN_BOSSES[row]?.enemyId;
            expect(read([{ enemyId, step: 0 }])).toEqual([]);
            expect(read([{ enemyId, step: last }])).toEqual([]);
            expect(read([{ enemyId, step: last + 1 }])).toEqual([
                { slot: 64, health: { left: 20, full: 20 }, boss: true },
            ]);
        });

        it("the prologue's Dracula is read though his row says he's no enemy; his body isn't", () => {
            const { enemyId, entityId = NaN } = SOTN_BOSSES.ENEMY_DRACULA ?? {};
            const flags = NAMED_ON_FIRST_HIT;
            const him = { enemyId, flags, rowFlags: flags };
            expect(read([{ ...him, entityId: entityId + 3 }, { ...him, entityId }])).toEqual([
                { slot: 65, health: { left: 20, full: 20 }, boss: true },
            ]);
        });

        it("a boss's kind met again as an ordinary enemy is no boss, and each has its own health", () => {
            const enemyId = SOTN_BOSSES.ENEMY_SLOGRA?.enemyId;
            const pair = [{ enemyId, left: 5 }, { enemyId, left: 6 }];
            expect(read(pair, cave)).toEqual([
                { slot: 64, health: { left: 5, full: 20 }, boss: false },
                { slot: 65, health: { left: 6, full: 20 }, boss: false },
            ]);
            expect(read(pair, alchemyLaboratory)?.map(a => a.boss)).toEqual([true, false]);
        });

        it('a failed read of the row aborts the sample', () => {
            const { reads, survivors } = readsThatDontAbort(withFoes([{ left: 7 }]).memory, readSotnRaw);
            expect(reads).toContain(rowOf(24));
            expect(survivors).not.toContain(rowOf(24));
        });
    });

    it('SOTN-01: a failed read of the castle flags aborts the sample', () => {
        const psx = seedAlucardConsole();
        const decode = (memory: typeof psx.memory) => sotnSource.createSession(memory)?.poll() ?? null;
        const { reads, survivors } = readsThatDontAbort(psx.memory, decode);
        expect(reads).toContain(SOTN_ADDR_CASTLE_FLAGS);
        expect(survivors).not.toContain(SOTN_ADDR_CASTLE_FLAGS);
    });

    it("SOTN-55: streams the castle's switch flags, the pickups' bytes after them apart", () => {
        const psx = seedAlucardConsole();
        psx.write(SOTN_ADDR_CASTLE_FLAGS + 0x10, 1, 1);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_PICKUP_FLAGS_OFF, 1, 0b111);
        const flags = sotnSource.createSession(psx.memory)?.poll()?.flagSets?.[SOTN_SWITCH_SET];
        expect(flags).toHaveLength(SOTN_PICKUP_FLAGS_OFF);
        expect(flags?.flatMap((byte, at) => (byte === 0 ? [] : [[at, byte]]))).toEqual([[0x10, 1]]);
    });

    it('SOTN-01: story flags and name cards come from g_CastleFlags', () => {
        const psx = seedAlucardConsole();
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.cenOpen, 1, 1);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + 0x90, 1, 1); // TOP_STAGE_FLAG: Castle Keep's name card
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        expect(state?.flags).toMatchObject({
            cenOpen: true,
            metMariaInCen: false,
            invertedCastleUnlocked: false,
            'seen_castle-keep': true,
            'seen_clock-tower': false,
        });
    });

    it("SOTN-37: streams each entry's rare-drop bit, from the castle flags' own bytes, apart from the list's", () => {
        const psx = seedAlucardConsole();
        /* the bytes either side, and the list's own, seeded apart, must not be in it */
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_RARE_DROP_FLAGS_OFF - 1, 1, 0xee);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_ENEMY_LIST_FLAGS_OFF, 1, 0xff);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_RARE_DROP_FLAGS_OFF, 1, 0x04);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_RARE_DROP_FLAGS_OFF + SOTN_RARE_DROP_FLAG_BYTES - 1, 1, 0x02);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_RARE_DROP_FLAGS_OFF + SOTN_RARE_DROP_FLAG_BYTES, 1, 0xdd);
        const state = sotnSource.createSession(psx.memory)?.poll();
        if (!state) throw new Error('no state');
        expect(state.flagSets?.rareDrops).toHaveLength(SOTN_RARE_DROP_FLAG_BYTES);
        /* entry 2's rare drop had, 0's and 1's not (the list's own byte is all set); the last, 145, had */
        expect([0, 1, 2, 145].map(i => evaluate(rareDropHad(i), state))).toEqual(['unmet', 'unmet', 'met', 'met']);
    });

    it("SOTN-23: streams the Enemy List's bits, from the castle flags' own bytes", () => {
        const psx = seedAlucardConsole();
        /* the byte before and the byte after the list's, seeded apart, must not be in it */
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_ENEMY_LIST_FLAGS_OFF - 1, 1, 0xee);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_ENEMY_LIST_FLAGS_OFF, 1, 0x05);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_ENEMY_LIST_FLAGS_OFF + SOTN_ENEMY_LIST_FLAG_BYTES - 1, 1, 0x02);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_ENEMY_LIST_FLAGS_OFF + SOTN_ENEMY_LIST_FLAG_BYTES, 1, 0xdd);
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        const list = state?.flagSets?.enemyList;
        expect(list).toHaveLength(SOTN_ENEMY_LIST_FLAG_BYTES);
        expect(list?.[0]).toBe(0x05);
        expect(list?.at(-1)).toBe(0x02);
        if (!state) throw new Error('no state');
        /* entries 0 and 2 met, 1 not; the last entry, 145, is bit 1 of the last byte */
        expect([0, 1, 2, 145].map(i => evaluate(enemyListEntered(i), state))).toEqual([
            'met',
            'unmet',
            'met',
            'met',
        ]);
    });

    it("SOTN-25: streams the pickups' bits and counts the Max-Ups and items taken against the castles open", () => {
        const psx = seedAlucardConsole();
        /* the bytes either side of the pickups', seeded apart, must not be in them */
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_PICKUP_FLAGS_OFF - 1, 1, 0xff);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_PICKUP_FLAGS_OFF + SOTN_PICKUP_FLAG_BYTES, 1, 0xff);
        /* NO0's pickups 0 (a Life Max-Up), 1 (an item) and 2 (a Heart Max-Up): bits 0..2 */
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_PICKUP_FLAGS_OFF, 1, 0b111);
        /* RNZ1's pickup 10, a Heart Max-Up at bit 0x2e2: the second castle's, counted though it's shut */
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_PICKUP_FLAGS_OFF + (0x2e2 >> 3), 1, 1 << (0x2e2 & 7));
        const closed = sotnSource.createSession(psx.memory)?.poll();
        if (!closed) throw new Error('no state');
        const bits = closed.flagSets?.[SOTN_PICKUP_SET];
        expect(bits).toHaveLength(SOTN_PICKUP_FLAG_BYTES);
        expect(bits?.[0]).toBe(0b111);
        expect(bits?.at(-1)).toBe(0);
        expect(closed.counters).toMatchObject({
            lifeMaxUps: 1,
            heartMaxUps: 2,
            roomItems: 1,
            lifeMaxUpsTotal: maxUpsIn(false).life,
            heartMaxUpsTotal: maxUpsIn(false).heart,
            roomItemsTotal: maxUpsIn(false).items,
        });
        /* SOTN-155: one card for each count, never the first castle's beside both's */
        const shown = (s: GameState | null | undefined) =>
            Object.keys(s?.counters ?? {}).filter(id => /^(lifeMaxUps|heartMaxUps|roomItems)(Both)?$/.test(id));
        expect(shown(closed)).toEqual(['lifeMaxUps', 'heartMaxUps', 'roomItems']);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.invertedCastleUnlocked, 1, 1);
        const open = sotnSource.createSession(psx.memory)?.poll();
        expect(open?.counters).toMatchObject({
            lifeMaxUpsTotal: maxUpsIn(false).life + maxUpsIn(true).life,
            heartMaxUpsTotal: maxUpsIn(false).heart + maxUpsIn(true).heart,
            roomItemsTotal: maxUpsIn(false).items + maxUpsIn(true).items,
        });
        expect(shown(open)).toEqual(['lifeMaxUpsBoth', 'heartMaxUpsBoth', 'roomItemsBoth']);
        expect(open?.counters).toMatchObject({ lifeMaxUpsBoth: 1, heartMaxUpsBoth: 2, roomItemsBoth: 1 });
    });

    it.each([false, true])('SOTN-155: every checklist that takes its total from a counter finds it in the state (second castle open: %s)', open => {
        const psx = seedAlucardConsole();
        if (open) psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.invertedCastleUnlocked, 1, 1);
        const state = sotnSource.createSession(psx.memory)?.poll();
        if (!state) throw new Error('no state');
        expect(state.flags.invertedCastleUnlocked).toBe(open);
        const named = sotnPack.catalogue.collectibles.flatMap(s => (s.counter === undefined ? [] : [[s.id, s.counter] as const]));
        expect(named.length).toBeGreaterThan(0);
        expect(named.filter(([, counter]) => state.counters?.[counter] === undefined)).toEqual([]);
    });

    it.each([false, true])('SOTN-155: a Max-Ups list counts by its rows what its card counts (second castle open: %s)', open => {
        const psx = seedAlucardConsole();
        if (open) psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.invertedCastleUnlocked, 1, 1);
        /* NO0's pickups 0 (Life) and 2 (Heart) */
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_PICKUP_FLAGS_OFF, 1, 0b101);
        const state = sotnSource.createSession(psx.memory)?.poll();
        if (!state) throw new Error('no state');
        const cat = sotnPack.catalogue;
        for (const kind of ['lifeMaxUps', 'heartMaxUps']) {
            const card = cat.counters.find(c => c.id === (open ? `${kind}Both` : kind));
            if (!card?.max) throw new Error(`no card for ${kind}`);
            const rows = (findCounterChecklist(cat, card.id)?.entries ?? []).filter(e => !e.when || evaluate(e.when, state) === 'met');
            const got = rows.map(e => getCollectibleStatus(e, state));
            expect([got.filter(s => s === 'collected').length, got.length], card.id).toEqual([state.counters?.[card.id], state.counters?.[card.max]]);
            expect(got.filter(s => s === 'untracked'), card.id).toEqual([]);
        }
    });

    it('SOTN-04: once the second castle opens, its relics and rooms count too', () => {
        const psx = seedAlucardConsole();
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.invertedCastleUnlocked, 1, 1);
        psx.writeU32(SOTN_ADDR_ROOM_COUNT, 1890);
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        if (!state) return;
        expect(state.counters).toMatchObject({
            relicsFound: 3,
            secondCastleRelics: 1,
            vladRelics: 1,
            roomsExplored: 1890,
            roomsTotal: 1890,
            mapCoverage: 2006,
        });
        const views = packViewsFor(sotnPack, state);
        /* SOTN-116: in the first castle and the second alike */
        expect(packViewsFor(sotnPack, { ...state, flags: { ...state.flags, inInvertedCastle: true } }).statusStrip?.right).toBe(views.statusStrip?.right);
        expect(views.statusStrip?.right).toBe('Relics 3/21 · Vlad 1/5');
        expect(views.facts.join('\n')).toContain('1/5 Relics of Vlad');
    });

    it('SOTN-04, SOTN-07: before it opens, nothing counts or names the second castle', () => {
        const psx = seedAlucardConsole();
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        if (!state) return;
        const facts = packViewsFor(sotnPack, state).facts.join('\n');
        expect(facts).toContain('471 of 942 rooms explored (50.0%)');
        expect(facts).toContain('3/21 Castle Relics');
        expect(facts).not.toMatch(/Vlad|Inverted|Reverse/);
        expect(facts).toContain('nothing past the Castle Keep throne room is open yet');
        expect(facts).toMatch(/walkthrough: chapter "[^"]+", next step "[^"]+"/);
    });

    it('SOTN-07: the story so far reaches the AI', () => {
        const psx = seedAlucardConsole();
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.metLibrarian, 1, 1);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.cenOpen, 1, 1);
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        if (!state) return;
        const facts = packViewsFor(sotnPack, state).facts.join('\n');
        expect(facts).toContain(
            'story so far: the player has met the Master Librarian; has opened Castle Center with both rings',
        );
    });

    it('SOTN-06: a hacked save past both castles and past 999 shows as the game holds it', () => {
        const psx = seedAlucardConsole();
        const status = (field: keyof typeof SOTN_STATUS, value: number, i = 0) =>
            psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS[field] + i * 4, value);
        psx.writeU32(SOTN_ADDR_ROOM_COUNT, 1960);
        status('hp', 1500);
        status('hpMax', 9999);
        status('mp', 1200);
        status('mpMax', 1300);
        status('hearts', 2000);
        status('heartsMax', 2500);
        status('level', 1234);
        status('exp', 12_345_678);
        status('gold', 1_500_000);
        status('killCount', 99_999);
        for (let i = 0; i < 4; i++) {
            status('statsBase', 1100 + i, i);
            status('statsEquip', 10, i);
        }
        status('attackHands', 1450, 0);
        status('attackHands', 1460, 1);
        status('defenseEquip', 1999);
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        if (!state) return;
        expect(state.counters).toMatchObject({
            roomsExplored: 1960,
            mapCoverage: 2080,
            hp: 1500,
            maxHp: 9999,
            mp: 1200,
            maxMp: 1300,
            hearts: 2000,
            maxHearts: 2500,
            level: 1234,
            exp: 12_345_678,
            gold: 1_500_000,
            kills: 99_999,
            str: 1110,
            con: 1111,
            int: 1112,
            lck: 1113,
            attRight: 1450,
            attLeft: 1460,
            def: 1999,
        });
        expect(GameStateSchema.safeParse(state).success).toBe(true);
        const views = packViewsFor(sotnPack, state);
        /* the game's own figure past 200.6% */
        expect(views.statusStrip?.right).toBe('Relics 3/21 · 208.0%');
        expect(views.statusStrip?.detail).toBe('Lv 1234 · HP 1500/9999 · MP 1200/1300');
    });

    it('SOTN-06: a value is shown as read, never lifted by a clamp', () => {
        const psx = seedAlucardConsole();
        for (const field of ['hpMax', 'heartsMax', 'mpMax', 'level'] as const)
            psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS[field], 0);
        psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.gold, -5 >>> 0);
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        expect(state?.counters).toMatchObject({ maxHp: 0, maxHearts: 0, maxMp: 0, level: 0, gold: -5 });
    });

    it("SOTN-26: each familiar's level and the EXP its screen shows, from its own row, as the game holds them", () => {
        const psx = seedAlucardConsole();
        /* rows seeded apart; the Faerie's hacked past the game's cap, the Demon's negative */
        const rows: Record<string, [number, number]> = {
            bat: [3, 245],
            ghost: [1, 7],
            faerie: [120, 12_345],
            demon: [-2, -150],
            sword: [99, 9899],
        };
        for (const f of SOTN_FAMILIARS) {
            const at = SOTN_ADDR_STATUS + SOTN_STATUS.statsFamiliars + f.statsIndex * SOTN_FAMILIAR_STRIDE;
            const [level, exp] = rows[f.id] ?? [0, 0];
            psx.writeU32(at + SOTN_FAMILIAR.level, level >>> 0);
            psx.writeU32(at + SOTN_FAMILIAR.exp, exp >>> 0);
        }
        /* every card held but the Ghost's: its row, though read, isn't shown */
        for (const f of SOTN_FAMILIARS) {
            const relic = SOTN_RELICS.find(r => r.id === f.cardRelicId);
            if (relic && f.id !== 'ghost') psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.relics + relic.relicIndex, 1, 1);
        }
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        expect(state?.counters?.familiar_ghost_level).toBeUndefined();
        expect(state?.counters?.familiar_ghost_exp).toBeUndefined();
        expect(state?.counters).toMatchObject({
            familiar_bat_level: 3,
            familiar_bat_exp: 45,
            familiar_faerie_level: 120,
            familiar_faerie_exp: 45,
            familiar_demon_level: -2,
            familiar_demon_exp: -50,
            familiar_sword_level: 99,
            familiar_sword_exp: 99,
        });
    });

    it("SOTN-26: a familiar's counters show once its card is held", () => {
        const counters = new Map(sotnPack.catalogue.counters.map(c => [c.id, c]));
        for (const f of SOTN_FAMILIARS)
            for (const id of [familiarLevelCounter(f), familiarExpCounter(f)])
                expect(counters.get(id)?.revealWhen, id).toEqual({ has: f.cardRelicId });
        expect(SOTN_FAMILIARS.map(f => f.cardRelicId).filter(id => !SOTN_RELICS.some(r => r.id === id))).toEqual([]);
    });

    it('SOTN-06: a familiar id past the familiar table leaves out its level alone', () => {
        const psx = seedAlucardConsole();
        psx.writeU32(SOTN_ADDR_SERVANT, 9);
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        expect(state?.counters?.familiarLevel).toBeUndefined();
        expect(state?.counters?.hp).toBe(45);
    });

    it('SOTN-27: a boss fight begun and not won reads met; its step strikes through; beaten stays done', () => {
        const psx = seedAlucardConsole();
        /* the seed has beaten events 0 and 6; Beelzebub (8) begun; Karasuman (10) neither */
        psx.writeU32(SOTN_ADDR_BOSSES_MET, (1 << 0) | (1 << 6) | (1 << 8));
        /* the words either side, seeded apart, aren't the bits */
        psx.writeU32(SOTN_ADDR_BOSSES_MET - 4, 0xffffffff);
        psx.writeU32(SOTN_ADDR_BOSSES_MET + 4, 0xffffffff);
        const state = sotnSource.createSession(psx.memory)?.poll();
        if (!state) throw new Error('no state');
        expect(state.flags).toMatchObject({ ta_8: false, ta_8_met: true, ta_10: false, ta_10_met: false, ta_6: true, ta_6_met: true });
        /* events that aren't bosses get no met flag */
        expect(state.flags?.ta_23_met).toBeUndefined();
        const mission = (id: string) => {
            const m = sotnPack.catalogue.missions.find(x => x.id === id);
            if (!m) throw new Error(id);
            return m;
        };
        const stepDone = (id: string) => evaluate(mission(id).steps?.[0]?.done ?? { flag: 'none' }, state);
        expect(stepDone('boss_beelzebub')).toBe('met');
        expect(stepDone('boss_karasuman')).toBe('unmet');
        expect(evaluate(mission('boss_beelzebub').done, state)).toBe('unmet');
        expect(mission('event_meet_death').steps).toBeUndefined();
    });

    it("SOTN-28: the Librarian's stock counts the game's rules, the game beaten making it 8; owned pieces count held and worn", () => {
        const psx = seedAlucardConsole();
        /* the seed holds Soul of Bat, one rule; three more below */
        expect(sotnSource.createSession(psx.memory)?.poll()?.counters?.librarianStock).toBe(1);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.metMariaInCen, 1, 1);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.deathFightScene, 1, 1);
        /* Galamoth's clear time */
        psx.writeU32(SOTN_ADDR_TIME_ATTACK + 21 * 4, 50_000);
        /* a hand item in the bag twice, another held, a worn piece, and none of the rest */
        psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.equipHandCount + 30, 1, 2);
        psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.equipment, 31);
        psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.wornEquipment, 12);
        const state = sotnSource.createSession(psx.memory)?.poll();
        if (!state) throw new Error('no state');
        expect(state.counters?.librarianStock).toBe(4);
        const owned = state.flagSets?.equipOwned ?? [];
        expect(owned).toHaveLength(169 + 90);
        expect([owned[30], owned[31], owned[169 + 12], owned[29], owned[169 + 11]]).toEqual([2, 1, 1, 0, 0]);
        /* the other three rules, one at a time, each one more */
        const stock = () => sotnSource.createSession(psx.memory)?.poll()?.counters?.librarianStock;
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.metMariaAfterHippogryph, 1, 1);
        expect(stock()).toBe(5);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.richterSceneAfterMinotaurWerewolf, 1, 1);
        expect(stock()).toBe(6);
        psx.write(SOTN_ADDR_CASTLE_FLAGS + SOTN_CASTLE_FLAG.invertedCastleUnlocked, 1, 1);
        expect(stock()).toBe(7);
        psx.writeU32(SOTN_ADDR_GAME_CLEAR_FLAG, 1);
        expect(stock()).toBe(8);
    });

    it('SOTN-47: a count for each piece he owns, one for each hand or slot wearing it, a two-handed weapon once; none for what he doesn\'t own', () => {
        const counts = (setUp: (psx: ReturnType<typeof seedAlucardConsole>) => void) => {
            const psx = seedAlucardConsole();
            setUp(psx);
            const state = sotnSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('no state');
            const held = Object.entries(state.counters ?? {}).filter(([k]) => k.startsWith('held_'));
            /* each piece owned, and no other, is in the inventory: what draws its slot */
            const pieces = SOTN_BAG_ITEMS.filter(b => held.some(([k]) => k === b.countId)).map(b => b.id);
            expect((state.inventory ?? []).filter(id => id.startsWith('piece_'))).toEqual(pieces);
            return Object.fromEntries(held);
        };
        const hand = (i: number, n: number) => (psx: ReturnType<typeof seedAlucardConsole>) =>
            psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.equipHandCount + i, 1, n);
        /* the seed: a Gold Ring in the bag, the Silver Ring worn, the Alucard sword in the right
         * hand, the rest empty; then three Potions, a Short sword held with another in the bag,
         * a Cloth tunic worn and a second Gold Ring */
        expect(
            counts(psx => {
                hand(159, 3)(psx);
                hand(19, 1)(psx);
                psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.equipment, 19);
                psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.wornEquipment + 4, 1);
                psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.equipBodyCount + 72, 1, 2);
            }),
        ).toEqual({
            held_potion: 3,
            held_short_sword: 2,
            held_cloth_tunic: 1,
            held_gear_gold_ring: 2,
            held_gear_silver_ring: 1,
            held_gear_alucard_sword: 1,
        });
        /* a Short sword in each hand, none in the bag: two */
        expect(
            counts(psx => {
                psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.equipment, 19);
                psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.equipment + 4, 19);
            }).held_short_sword,
        ).toBe(2);
        /* a Claymore, two-handed, fills both hands as one */
        expect(
            counts(psx => {
                psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.equipment, 98);
                psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.equipment + 4, 98);
            }).held_claymore,
        ).toBe(1);
        /* a Lapis lazuli in each accessory slot: two */
        expect(
            counts(psx => {
                psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.wornEquipment + 3 * 4, 70);
                psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.wornEquipment + 4 * 4, 70);
            }).held_lapis_lazuli,
        ).toBe(2);
        /* the key gear's slots show their counts */
        const gold = sotnPack.catalogue.items.find(i => i.id === 'gear_gold_ring');
        if (!gold) throw new Error('no Gold Ring');
        const psx = seedAlucardConsole();
        const state = sotnSource.createSession(psx.memory)?.poll();
        if (!state) throw new Error('no state');
        expect(findItemCount(gold, state)).toBe(1);
    });

    it('SOTN-112: a Richter game gives no count of relics, which it marks all found as it starts', () => {
        const psx = seedAlucardConsole();
        const read = () => {
            const state = sotnSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('no state');
            return { variant: state.variant, relicCounts: Object.keys(state.counters ?? {}).filter(k => /relic/i.test(k)).sort() };
        };
        expect(read()).toEqual({ variant: 'alucard', relicCounts: ['relicsFound', 'secondCastleRelics', 'vladRelics'] });
        psx.writeU32(SOTN_ADDR_PLAYABLE_CHARACTER, 1);
        expect(read()).toEqual({ variant: 'richter_game', relicCounts: [] });
    });

    it('SOTN-08: beaten story bosses list their clear times, in the order beaten, under the story, and no optional one', () => {
        const psx = seedAlucardConsole();
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        if (!state) return;
        const [clears, ...rest] = packViewsFor(sotnPack, state).timelines;
        expect(rest).toEqual([]);
        expect(clears?.entries.map(e => [e.when, e.status])).toEqual([
            ['0:01:42', 'done'],
            ['0:08:35', 'done'],
        ]);
        expect(clears?.group).toBe('main');
        /* Karasuman beaten between the two: Side Quests lists him */
        psx.writeU32(SOTN_ADDR_TIME_ATTACK + 10 * 4, 20_000);
        const after = sotnSource.createSession(psx.memory)?.poll();
        if (!after) throw new Error('no state');
        expect(after.flags?.ta_10).toBe(true);
        expect(packViewsFor(sotnPack, after).timelines[0]?.entries).toHaveLength(2);
    });

    it('SOTN-12, SOTN-97: rooms explored here count the stage’s cells the game marks entered, of those a player can enter', () => {
        const psx = seedAlucardConsole();
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        expect(state?.counters).toMatchObject({ roomsHere: 2, roomsHereTotal: 5 });
        expect(state?.flagSets?.castleMap).toHaveLength(0x800);
        expect(state?.flagSets?.castleMap?.[608]).toBe(0x25);
    });

    it.each([
        [0x07, 'the Castle Entrance', true],
        [0x41, 'the Castle Entrance on the way in', true],
        [0x1f, 'the prologue, off the map', false],
        [0x12, 'the nightmare, off the map', false],
        [0x1a, 'the Doppleganger’s own room', false],
        [0x17, 'the Clock Room’s scene', false],
    ])('SOTN-97: stage id %i, %s: counted %s', (stageId, _name, isCounted) => {
        const psx = seedAlucardConsole();
        psx.writeU32(SOTN_ADDR_STAGE_ID, stageId);
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state?.counters?.roomsExplored).toBe(471);
        expect(state?.counters?.roomsHereTotal !== undefined).toBe(isCounted);
        expect(state?.counters?.roomsHere !== undefined).toBe(isCounted);
    });

    it('SOTN-12: a failed read of the castle map or the room list aborts the sample', () => {
        const psx = seedAlucardConsole();
        const decode = (memory: typeof psx.memory) => sotnSource.createSession(memory)?.poll() ?? null;
        const { reads, survivors } = readsThatDontAbort(psx.memory, decode);
        expect(reads).toEqual(expect.arrayContaining([SOTN_ADDR_CASTLE_MAP, SOTN_ADDR_CASTLE_BLUEPRINT, 0x80180100]));
        expect(survivors).not.toContain(SOTN_ADDR_CASTLE_BLUEPRINT);
        expect(survivors).not.toContain(SOTN_ADDR_CASTLE_MAP);
        expect(survivors).not.toContain(0x80180100);
    });

    it.each([
        /* sotn-decomp `SpellIds`; a shared save's Special Moves list showed Soul Steal for bit 5 */
        [0, 'Dark Metamorphosis'],
        [1, 'Summon Spirit'],
        [2, 'Hellfire'],
        [3, 'Tetra Spirit'],
        [4, 'Wolf Charge'],
        [5, 'Soul Steal'],
        [6, 'Wing Smash'],
        [7, 'Sword Brothers'],
    ])('reads spellsLearnt bit %i as %s alone', (bit, title) => {
        const psx = seedAlucardConsole();
        psx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.spellsLearnt, 1 << bit);
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        expect(SOTN_SPELLS.filter(sp => state?.flags[sp.flagId]).map(sp => sp.title)).toEqual([title]);
    });

    /*
     * SOTN-41: the records a Richter game sets at its start, each at his clock then, beside two real
     * clears (Prologue Dracula 0, Slogra and Gaibon 6, from the seed); a row per event, so each is
     * shown to drop alone
     */
    it.each(SOTN_RICHTER_ELIMINATED_EVENTS.map(e => [e]))(
        "SOTN-41: in Richter's game, record %i marks what he can't play: not done, not a boss beaten, no clear time",
        event => {
            const ms = SOTN_MILESTONES.find(m => m.eventIndex === event);
            if (!ms) throw new Error(`no milestone for event ${event}`);
            const read = (character: number) => {
                const psx = seedAlucardConsole();
                psx.writeU32(SOTN_ADDR_TIME_ATTACK + event * 4, 18);
                psx.writeU32(SOTN_ADDR_PLAYABLE_CHARACTER, character);
                const state = sotnSource.createSession(psx.memory)?.poll();
                expect(state).not.toBeNull();
                if (!state) throw new Error('null state');
                return state;
            };
            const alucard = read(0);
            expect(alucard.flags[ms.flagId]).toBe(true);
            expect(alucard.counters?.[`clear_${ms.flagId}`]).toBe(18);
            const richter = read(1);
            expect(richter.variant).toBe('richter_game');
            expect(richter.flags[ms.flagId]).toBe(false);
            expect(richter.counters?.[`clear_${ms.flagId}`]).toBeUndefined();
            /* the seed's real clears still count */
            expect(richter.flags['ta_0']).toBe(true);
            expect(richter.flags['ta_6']).toBe(true);
            /*
             * the prologue (stage 0x1F) is Richter played at the start of Alucard's game, with the
             * playable character still Alucard: a new file is Richter's only when named RICHTER
             * (`st/sel/select.c`), and `dra/5F60C.c` tells the prologue by its stage. A clear there counts.
             */
            const prologue = (() => {
                const psx = seedAlucardConsole();
                psx.writeU32(SOTN_ADDR_TIME_ATTACK + event * 4, 18);
                psx.writeU32(SOTN_ADDR_STAGE_ID, 0x1f);
                return sotnSource.createSession(psx.memory)?.poll();
            })();
            expect(prologue?.flags?.['isRichter']).toBe(true);
            expect(prologue?.flags?.['richterGame']).toBe(false);
            expect(prologue?.flags?.[ms.flagId]).toBe(true);
            /* SOTN-119: the core draws Next for a variant the pack lists, and not for one it doesn't */
            const next = (st: GameState | null | undefined) => (st ? variantShuffling(st, sotnPack.catalogue) : undefined);
            expect([next(alucard), next(prologue), next(richter)]).toEqual(['plain', 'plain', 'unknown']);
            expect(richter.flags['richterGame']).toBe(true);
            const bosses = (s: GameState) => s.counters?.['bossesDefeated'];
            expect(bosses(alucard)).toBe((bosses(richter) ?? 0) + (ms.id.startsWith('boss_') ? 1 : 0));
        },
    );

    describe('SOTN-121: Richter, for whom the game marks every relic found', () => {
        const RELIC_IDS = new Set(SOTN_RELICS.map(r => r.id));
        const everyRelicSet = (who: { character?: number; stage?: number }): GameState => {
            const psx = seedAlucardConsole();
            for (const r of SOTN_RELICS) psx.write(SOTN_ADDR_STATUS + SOTN_STATUS.relics + r.relicIndex, 1, 3);
            if (who.character !== undefined) psx.writeU32(SOTN_ADDR_PLAYABLE_CHARACTER, who.character);
            if (who.stage !== undefined) psx.writeU32(SOTN_ADDR_STAGE_ID, who.stage);
            const state = sotnSource.createSession(psx.memory)?.poll();
            if (!state) throw new Error('no state');
            return state;
        };
        const heldRelics = (s: GameState) => (s.inventory ?? []).filter(id => RELIC_IDS.has(id));
        const relicFlags = (s: GameState) => Object.entries(s.flags).filter(([k, on]) => on && /^(owned|active)_/.test(k));
        /** every `{ has: <a relic> }` in the catalogue, with where it stands */
        const relicReads = (node: unknown, at = ''): Array<{ at: string; id: string }> => {
            if (Array.isArray(node)) return node.flatMap((n, i) => relicReads(n, `${at}/${i}`));
            if (typeof node !== 'object' || node === null) return [];
            const own = 'has' in node && typeof node.has === 'string' && RELIC_IDS.has(node.has) ? [{ at, id: node.has }] : [];
            return [...own, ...Object.entries(node).flatMap(([k, v]) => relicReads(v, `${at}/${k}`))];
        };
        const reads = relicReads(sotnPack.catalogue);

        it.each([
            ['his own game', { character: 1 }],
            ['the prologue', { stage: 0x1f }],
        ])('in %s none is held, and no condition of the catalogue reads one as held', (_, who) => {
            const his = everyRelicSet(who);
            expect(his.flags['isRichter']).toBe(true);
            expect(heldRelics(his)).toEqual([]);
            expect(relicFlags(his)).toEqual([]);
            const ctx = createEvaluationContext(sotnPack.catalogue, his);
            expect(reads.length).toBeGreaterThan(80);
            expect(reads.filter(r => evaluate({ has: r.id }, his, ctx) !== 'unmet')).toEqual([]);
            for (const c of ['relicsFound', 'secondCastleRelics', 'vladRelics']) expect(his.counters).not.toHaveProperty(c);
        });

        it('Alucard, with the same bits, holds them all, and each of those conditions says so', () => {
            const alucard = everyRelicSet({});
            expect(heldRelics(alucard)).toHaveLength(SOTN_RELICS.length);
            const ctx = createEvaluationContext(sotnPack.catalogue, alucard);
            expect(reads.filter(r => evaluate({ has: r.id }, alucard, ctx) !== 'met')).toEqual([]);
        });

        it('Items leaves out his relic, card and heirloom grids, and keeps the sub-weapons, all nine his to pick up', () => {
            /* as the app reads it: a slot's condition can be a name */
            const catalogue = resolveNamedConditions(sotnPack.catalogue);
            const drawn = (s: GameState) =>
                catalogue.inventoryLayouts.flatMap(l =>
                    l.kind === 'slotGrid' && layoutSlotViews(l, s, createEvaluationContext(catalogue, s)).length > 0 ? [l.id] : [],
                );
            expect(drawn(everyRelicSet({ character: 1 }))).toEqual(['subweapon_slot']);
            const alucards = ['subweapon_slot', 'movement_ability_relics_grid', 'familiar_cards_grid', 'vlad_relics_grid', 'key_gear_grid'];
            expect(drawn(everyRelicSet({}))).toEqual(alucards);
            /* the prologue is the start of Alucard's game: his grids, with nothing found yet */
            expect(drawn(everyRelicSet({ stage: 0x1f }))).toEqual(alucards);
        });
    });

    it("reads Richter's pause as paused, not as the map, though it sets the map-open word too", () => {
        const psx = seedAlucardConsole();
        const session = sotnSource.createSession(psx.memory);
        /* the game's START for Richter (sotn-decomp `5087C.c`): `D_800974A4 = 1`, step 0x70 */
        psx.writeU32(SOTN_ADDR_MAP_OPEN, 1);
        psx.writeU32(SOTN_ADDR_GAME_ENGINE_STEP, SOTN_ENGINE_RICHTER_PAUSE);
        const state = session?.poll();
        expect(state?.phase).toBe('paused');
        expect(state?.flags['inMapScreen']).toBe(false);
    });

    /*
     * Each row starts from a console left in play (Alucard in the Castle Entrance), as RAM is after
     * an emulator reset, and changes only the words the boot or the scene writes, so a row that
     * reads the play state instead of the boot's words fails
     */
    const bootRows: ReadonlyArray<{
        readonly name: string;
        readonly write: (psx: ReturnType<typeof seedAlucardConsole>) => void;
        readonly phase: GameState['phase'];
    }> = [
        {
            name: "BIOS boot: the BIOS shell's code over g_api, a play state left beside it",
            write: psx => psx.writeU32(SOTN_ADDR_API_EQUIP_DEFS, 0x27bdffe8),
            phase: 'title',
        },
        {
            name: "the boot executable loading DRA.BIN: g_api cleared, g_GameState holding a sector count",
            write: psx => {
                psx.writeU32(SOTN_ADDR_API_EQUIP_DEFS, 0);
                psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_PLAY);
            },
            phase: 'title',
        },
        {
            name: "the engine up before Game_Init: g_api set, g_GameState still F_MAP.BIN's sector count, stage 0",
            write: psx => {
                /* main.c's last count: F_MAP.BIN's 32 KB in 2 KB sectors */
                psx.writeU32(SOTN_ADDR_GAME_STATE, 0x8000 / 0x800);
                psx.writeU32(SOTN_ADDR_STAGE_ID, 0);
            },
            phase: 'title',
        },
        {
            name: "Game_Boot, main.c's count before DRA.BIN is up",
            write: psx => psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_BOOT),
            phase: 'title',
        },
        {
            name: "Game_99, the EU's return to the title",
            write: psx => psx.writeU32(SOTN_ADDR_GAME_STATE, 99),
            phase: 'title',
        },
        {
            name: 'the intro movie before any save: Game_Init, a movie playing',
            write: psx => {
                psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_INIT);
                psx.writeU32(SOTN_ADDR_IS_MOVIE_PLAYING, 1);
            },
            phase: 'title',
        },
        {
            name: 'Game_Init loading the title overlay, no movie yet',
            write: psx => psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_INIT),
            phase: 'title',
        },
        {
            name: 'the title screen',
            write: psx => psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_TITLE),
            phase: 'title',
        },
        {
            name: 'the File Select',
            write: psx => psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_MAIN_MENU),
            phase: 'title',
        },
        {
            name: 'loading a save from the File Select',
            write: psx => psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_NOW_LOADING),
            phase: 'loading',
        },
        {
            name: "a new game's opening movie (Game_VideoPlayback)",
            write: psx => {
                psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_VIDEO);
                psx.writeU32(SOTN_ADDR_IS_MOVIE_PLAYING, 1);
            },
            phase: 'cutscene',
        },
        {
            name: "the prologue's end",
            write: psx => psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_PROLOGUE_END),
            phase: 'cutscene',
        },
        {
            name: 'the ending',
            write: psx => psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_ENDING),
            phase: 'cutscene',
        },
        {
            name: 'a movie in play',
            write: psx => psx.writeU32(SOTN_ADDR_IS_MOVIE_PLAYING, 1),
            phase: 'cutscene',
        },
        {
            name: 'a scene in a stage',
            write: psx => psx.writeU32(SOTN_ADDR_GAME_ENGINE_STEP, SOTN_ENGINE_CUTSCENE),
            phase: 'cutscene',
        },
    ];

    it('SOTN-40: the console left in play reads in_stage, so each boot row starts from play', () => {
        const state = sotnSource.createSession(seedAlucardConsole().memory)?.poll();
        expect(state).not.toBeNull();
        expect(state?.phase).toBe('in_stage');
    });

    it('SOTN-40: a negative g_GameState word, which nothing writes, refuses the sample', () => {
        const psx = seedAlucardConsole();
        psx.writeU32(SOTN_ADDR_GAME_STATE, 0xfffffffe);
        expect(sotnSource.createSession(psx.memory)?.poll()).toBeNull();
    });

    it.each(bootRows)('SOTN-40: $name reads $phase', ({ write, phase }) => {
        const psx = seedAlucardConsole();
        write(psx);
        const state = sotnSource.createSession(psx.memory)?.poll();
        expect(state).not.toBeNull();
        expect(state?.phase).toBe(phase);
        if (phase === 'title') {
            /* nothing of the play state left in RAM is told as the title's */
            expect(state?.locationId).toBe('menus');
            expect(state?.position).toBeNull();
            expect(state?.counters).toEqual({});
            expect(state?.flags).toEqual({});
            expect(state?.variant).toBeUndefined();
        }
    });

    it('covers BIOS boot, title attract demo filter, menus, map screen, cutscene, Inverted Castle, and Game Over', () => {
        const cold = consolePsx(SOTN_US_BUILD);
        expect(sotnSource.createSession(cold.memory)?.poll()).toMatchObject({
            phase: 'title',
            locationId: 'menus',
            counters: {},
        });

        const psx = seedAlucardConsole();
        const session = sotnSource.createSession(psx.memory);

        /* Attract demo (`g_DemoMode != 0`) reports title rather than fake gameplay */
        psx.writeU32(SOTN_ADDR_DEMO_MODE, 1);
        expect(session?.poll()).toMatchObject({ phase: 'title', locationId: 'menus' });
        psx.writeU32(SOTN_ADDR_DEMO_MODE, 0);

        /* Title & File Select */
        psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_TITLE);
        expect(session?.poll()?.phase).toBe('title');
        psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_MAIN_MENU);
        expect(session?.poll()?.phase).toBe('title');

        /* Top-level Game Over */
        psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_GAME_OVER);
        expect(session?.poll()).toMatchObject({
            phase: 'cutscene',
            flags: { gameOver: true },
        });
        psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_PLAY);

        /* Subscreen Menu, Map Screen, Cutscene, Death, and Inverted Castle */
        psx.writeU32(SOTN_ADDR_GAME_ENGINE_STEP, SOTN_ENGINE_MENU);
        expect(session?.poll()?.phase).toBe('paused');
        psx.writeU32(SOTN_ADDR_GAME_ENGINE_STEP, SOTN_ENGINE_MAP);
        expect(session?.poll()).toMatchObject({
            phase: 'paused',
            flags: expect.objectContaining({ inMapScreen: true }),
        });
        psx.writeU32(SOTN_ADDR_GAME_ENGINE_STEP, SOTN_ENGINE_CUTSCENE);
        expect(session?.poll()?.phase).toBe('cutscene');
        psx.writeU32(SOTN_ADDR_GAME_ENGINE_STEP, SOTN_ENGINE_DEATH);
        expect(session?.poll()).toMatchObject({
            phase: 'cutscene',
            flags: expect.objectContaining({ gameOver: true }),
        });

        psx.writeU32(SOTN_ADDR_GAME_ENGINE_STEP, SOTN_ENGINE_NORMAL);
        psx.writeU32(SOTN_ADDR_STAGE_ID, 0x26); // Anti-Chapel
        expect(session?.poll()).toMatchObject({
            phase: 'in_stage',
            locationId: 'anti-chapel',
            flags: expect.objectContaining({ inInvertedCastle: true }),
        });

        /* Unknown live stageId returns null rather than pretending to be 'loading' at 'menus' */
        psx.writeU32(SOTN_ADDR_STAGE_ID, 0x50);
        expect(session?.poll()).toBeNull();
        psx.writeU32(SOTN_ADDR_STAGE_ID, 0x07);

        /* Video cutscene in a real zone with empty counters omits unknown counters instead of showing 0/28 or 0.0% */
        psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_VIDEO);
        const videoState = session?.poll();
        expect(videoState).toMatchObject({
            phase: 'cutscene',
            locationId: 'castle-entrance',
            counters: {},
        });
        if (videoState) {
            const cutsceneViews = packViewsFor(sotnPack, videoState);
            expect(cutsceneViews.statusStrip?.right).toBeUndefined();
            expect(cutsceneViews.statusStrip?.detail).toBeUndefined();
            expect(cutsceneViews.facts.join('\n')).not.toMatch(/0\/28|0\.0%|0 bosses|Gold 0/);
        }

        /* The same with Richter and in the Inverted Castle: no "Vlad 0/5", "HP 0" or "Hearts 0" */
        const flagRows: Array<Record<string, boolean>> = [{ isRichter: true }, { inInvertedCastle: true }];
        for (const flags of flagRows) {
            const views = packViewsFor(sotnPack, {
                phase: 'in_stage',
                locationId: 'castle-entrance',
                provenance: { source: 'ram', asOf: 0 },
                position: null,
                objectives: {},
                counters: {},
                flags,
            });
            const text = [views.statusStrip?.right, views.statusStrip?.detail, ...views.facts].join('\n');
            expect(text, JSON.stringify(flags)).not.toMatch(/0\/5|0\/28|0\.0%|HP 0|Hearts 0|♥ 0|Gold 0/);
        }
        psx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_PLAY);

        /* Failed stage entity read aborts the sample (returns null) instead of reporting 0 enemies */
        const failingEntityMemory = {
            ...psx.memory,
            read(guest: bigint, length: number) {
                if (
                    Number(guest) ===
                    SOTN_ADDR_ENTITIES + SOTN_STAGE_ENTITY_START * SOTN_ENTITY_STRIDE
                ) {
                    return null;
                }
                return psx.memory.read(guest, length);
            },
        };
        expect(sotnSource.createSession(failingEntityMemory)?.poll()).toBeNull();
    });

    const snapshotsDir = process.env.SOTN_SNAPSHOTS;
    it.runIf(Boolean(snapshotsDir))(
        'decodes real BizHawk 2.10 TAS 6684M snapshots across boot, File Select, Alchemy Lab Axe Knight, and Royal Chapel',
        () => {
            const loadFrame = (frame: string) => {
                const psx = consolePsx(SOTN_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(snapshotsDir ?? '', frame, 'ram.bin')));
                const state = sotnSource.createSession(psx.memory)?.poll();
                expect(state, `frame ${frame}`).not.toBeNull();
                if (!state) throw new Error(`null state at ${frame}`);
                expect(GameStateSchema.safeParse(state).success, `schema ${frame}`).toBe(true);
                return state;
            };

            const frames = fs
                .readdirSync(snapshotsDir ?? '')
                .filter(f => fs.existsSync(path.join(snapshotsDir ?? '', f, 'ram.bin')))
                .sort();
            expect(frames.length).toBeGreaterThanOrEqual(8);
            /* SOTN-40: no frame before the run's first stage reads as a scene or as play */
            const states = frames.map(f => [f, loadFrame(f)] as const);
            const phases = states.map(([, state]) => state.phase);
            /* SOTN-47: nothing is carried in Richter's game, nor read on the boot screens */
            for (const [f, state] of states) {
                if (state.variant === 'alucard') continue;
                expect(Object.keys(state.counters ?? {}).filter(k => k.startsWith('held_')), f).toEqual([]);
                expect((state.inventory ?? []).filter(id => /^(gear|piece)_/.test(id)), f).toEqual([]);
            }
            const firstStage = phases.indexOf('in_stage');
            expect(firstStage).toBeGreaterThan(0);
            for (const phase of phases.slice(0, firstStage)) {
                expect(['title', 'loading']).toContain(phase);
            }

            /* 000400: the PS1 BIOS boot, read as the title (SOTN-40) */
            expect(loadFrame('000400')).toMatchObject({
                phase: 'title',
                locationId: 'menus',
            });

            /* 001200: the boot executable loading DRA.BIN, g_api still cleared (SOTN-40) */
            expect(loadFrame('001200')).toMatchObject({
                phase: 'title',
                locationId: 'menus',
            });

            /* 002000: File Select ("Checking Memory Card") */
            expect(loadFrame('002000')).toMatchObject({
                phase: 'title',
                locationId: 'menus',
            });

            /* 002800..003600: Castle Entrance progression (HP 50/50, 30 Hearts, roomsExplored 5 -> 15) */
            expect(loadFrame('002800')).toMatchObject({
                phase: 'in_stage',
                variant: 'richter_game',
                locationId: 'castle-entrance',
                counters: expect.objectContaining({ hp: 50, maxHp: 50, hearts: 30, roomsExplored: 5 }),
            });
            expect(loadFrame('003600')).toMatchObject({
                phase: 'in_stage',
                variant: 'richter_game',
                locationId: 'castle-entrance',
                counters: expect.objectContaining({ hp: 50, maxHp: 50, hearts: 30, roomsExplored: 15 }),
            });

            /* 009500: Marble Gallery (99 Hearts, 73 rooms explored) */
            expect(loadFrame('009500')).toMatchObject({
                phase: 'in_stage',
                variant: 'richter_game',
                locationId: 'marble-gallery',
                counters: expect.objectContaining({ hearts: 99, roomsExplored: 73 }),
            });

            /* 007000: Richter Blade Dashing right (90 deg) in Alchemy Laboratory with 37 Hearts on HUD facing Axe Knight */
            const alchemy = loadFrame('007000');
            expect(alchemy).toMatchObject({
                phase: 'in_stage',
                variant: 'richter_game',
                locationId: 'alchemy-laboratory',
            });
            expect(alchemy.position?.headingDeg).toBe(90);
            expect(alchemy.counters?.hearts).toBe(37);
            expect(alchemy.enemies?.some(e => e.label === 'Axe Knight')).toBe(true);
            expect(alchemy.enemies?.some(e => e.label === 'Spittle Bone')).toBe(true);

            /* 015000: Richter crossing Olrox's Quarters outer roof left (270 deg) with 66 Hearts and Holy Water on HUD */
            const olroxRoof = loadFrame('015000');
            expect(olroxRoof).toMatchObject({
                phase: 'in_stage',
                variant: 'richter_game',
                locationId: 'olroxs-quarters',
            });
            expect(olroxRoof.position?.headingDeg).toBe(270);
            expect(olroxRoof.counters?.hearts).toBe(66);
            expect(olroxRoof.inventory).toContain('subwpn_holy_water');

            /*
             * SOTN-41: no Richter frame counts the records his game set at its start: every boss
             * beaten is one whose record the frame holds and the start didn't set, read here
             */
            for (const frame of frames) {
                const state = loadFrame(frame);
                if (state.variant !== 'richter_game' || state.phase !== 'in_stage') continue;
                const ram = fs.readFileSync(path.join(snapshotsDir ?? '', frame, 'ram.bin'));
                const record = (e: number) => ram.readInt32LE((SOTN_ADDR_TIME_ATTACK & 0x1fffff) + e * 4);
                const set = SOTN_RICHTER_ELIMINATED_EVENTS.filter(e => record(e) !== 0);
                expect(set, frame).toEqual([...SOTN_RICHTER_ELIMINATED_EVENTS]);
                for (const e of SOTN_RICHTER_ELIMINATED_EVENTS) expect(state.flags?.[`ta_${e}`], `${frame} ta_${e}`).toBe(false);
                const beaten = SOTN_MILESTONES.filter(
                    ms => ms.id.startsWith('boss_') && record(ms.eventIndex) > 0 && !SOTN_RICHTER_ELIMINATED_EVENTS.includes(ms.eventIndex),
                );
                expect(state.counters?.['bossesDefeated'], frame).toBe(beaten.length);
            }

            /* SOTN-119: the walkthrough is Alucard's, so no frame of Richter's game offers its Next */
            const his = states.filter(([, state]) => state.flags?.['richterGame'] === true);
            expect(his.length).toBeGreaterThan(5);
            for (const [f, state] of his) {
                expect(variantShuffling(state, sotnPack.catalogue), f).toBe('unknown');
                /* SOTN-121: every relic is set in these frames' memory, and none is told as held */
                expect(state.inventory?.filter(id => id.startsWith('relic_')), f).toEqual([]);
            }

            /* 018000: Richter climbing Royal Chapel bell-tower stairs (83 Hearts, 144 rooms explored) */
            const chapel = loadFrame('018000');
            expect(chapel).toMatchObject({
                phase: 'in_stage',
                variant: 'richter_game',
                locationId: 'royal-chapel',
            });
            expect(chapel.counters?.hearts).toBe(83);
            expect(chapel.counters?.roomsExplored).toBe(144);
        },
        /* room for a loaded check: it decodes every snapshot, synchronously; not a budget */
        60_000,
    );
});
