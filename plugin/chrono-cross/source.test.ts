import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    checkCatalogue,
    evaluate,
    GameStateSchema,
    packViewsFor,
    type InputFile,
} from '@gameslate/sdk';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import {
    ADDR,
    BATTLE_COMBATANT,
    FIELD_ENTITY,
    OVERLAY,
    STAT_REC,
    SUBMODE,
} from './addresses.js';
import { CC_US_CD1_BUILD, CC_US_CD2_BUILD } from './assets.js';
import { CC_CHARACTERS, LYNX_MODEL_ID, LYNX_SPEC } from './characters.js';
import { readExeStringTable } from './disc-fs.js';
import { CC_CONSUMABLES, CC_GEAR_NAMES, CC_KEY_ITEMS, CC_MATERIALS } from './items.js';
import { CC_MISSIONS } from './missions.js';
import { ccPack } from './pack.js';
import { CC_ALL_GROUPS, CC_EVIDENCE_GROUPS, CC_TRACKED, type CcEvidenceGroup } from './evidence.js';
import { readReadme, untrackedGroupsIn } from '../readme-sections.js';
import type { GameMemory } from '@gameslate/sdk/plugin';
import { ccSession } from './source.js';

/* Decodes with every evidence group on, so a test of a read can fail while the shipped set is empty */
const allGroups = (memory: GameMemory) =>
    ccSession(memory, CC_ALL_GROUPS);
import { packedFlagToScriptVarBit } from './walkmesh.js';

function fileInput(filePath: string): InputFile {
    const fd = fs.openSync(filePath, 'r');
    const size = fs.fstatSync(fd).size;
    return {
        name: path.basename(filePath),
        size,
        read(offset, length) {
            const buf = new Uint8Array(length);
            const got = fs.readSync(fd, buf, 0, length, offset);
            return got === length ? buf : buf.subarray(0, got);
        },
    };
}

function seedActiveFieldConsole(buildId = CC_US_CD1_BUILD) {
    const psx = consolePsx(buildId);
    psx.write(ADDR.MASTER_MODE, 1, 0xa0);
    psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.FIELD);
    psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.FIELD);
    psx.write(ADDR.DISC_NUMBER, 1, 1);
    psx.writeU32(ADDR.PLAYTIME_FRAMES, 3600);
    psx.write(ADDR.LOADED_ROOM_ID, 2, 27);
    psx.write(ADDR.TARGET_ROOM_ID, 2, 27);
    psx.write(ADDR.ROOM_FILES_READY, 1, 1);
    psx.writeU32(ADDR.FIELD_EXIT_CODE, 0);
    psx.write(ADDR.SCENARIO, 2, 16);
    psx.writeU32(ADDR.GOLD, 1450);
    psx.write(ADDR.STARS_TOTAL, 2, 5);
    psx.write(ADDR.STARS_AVAILABLE, 2, 4);

    /* Party: Serge (0), Kid (1), empty (0xFF) */
    psx.write(ADDR.ACTIVE_PARTY, 1, 0);
    psx.write(ADDR.ACTIVE_PARTY + 1, 1, 1);
    psx.write(ADDR.ACTIVE_PARTY + 2, 1, 0xff);
    psx.writeU32(ADDR.RECRUITED_MASK, 0b0011);

    /* Serge stats */
    psx.write(ADDR.CHAR_STATS + STAT_REC.CURRENT_HP, 2, 180);
    psx.write(ADDR.CHAR_STATS + STAT_REC.MAX_HP, 2, 210);
    psx.write(ADDR.CHAR_STATS + STAT_REC.STRENGTH, 1, 19);
    psx.write(ADDR.CHAR_STATS + STAT_REC.RESILIENCE, 1, 15);
    psx.write(ADDR.CHAR_STATS + STAT_REC.DEXTERITY, 1, 92);
    psx.write(ADDR.CHAR_STATS + STAT_REC.AGILITY, 1, 18);
    psx.write(ADDR.CHAR_STATS + STAT_REC.MAGIC, 1, 14);
    psx.write(ADDR.CHAR_STATS + STAT_REC.MAGIC_RES, 1, 12);
    psx.write(ADDR.CHAR_STATS + STAT_REC.WEAPON_ID, 2, 33); /* Copper Swallow */
    psx.write(ADDR.CHAR_STATS + STAT_REC.ARMOR_ID, 2, 151); /* Bronze Mail */
    /* Equipped 4x Medicine (elem 97) on grid slot 0 */
    psx.write(ADDR.CHAR_STATS + STAT_REC.ELEMENT_GRID, 2, 0x4000 | 97);
    psx.write(ADDR.GRID_CONSUMABLE_QTY, 1, 4);

    /* Kid stats */
    const kidBase = ADDR.CHAR_STATS + STAT_REC.STRIDE;
    psx.write(kidBase + STAT_REC.MODEL_ID, 1, 1);
    psx.write(kidBase + STAT_REC.CURRENT_HP, 2, 155);
    psx.write(kidBase + STAT_REC.MAX_HP, 2, 170);
    psx.write(kidBase + STAT_REC.STRENGTH, 1, 17);
    psx.write(kidBase + STAT_REC.MAGIC, 1, 16);

    /* Key Items: Astral Amulet (3 -> bit 2) and Tele-Porter (1 -> bit 0) */
    psx.writeU32(ADDR.KEY_ITEMS_MASK, (1 << 0) | (1 << 2));
    /* Unallocated stock: 3x Medicine (97), Materials: 2x Copper (2) */
    psx.write(ADDR.ELEM_STOCK_IDS, 2, 97);
    psx.write(ADDR.ELEM_STOCK_QTY, 1, 3);
    psx.write(ADDR.ITEM_INV_IDS, 2, 2);
    psx.write(ADDR.ITEM_INV_QTY, 1, 2);

    /* Field entity array at 0x80100000: 0 = controller, 1 = Serge, 2 = Kid, 3 = Villager NPC */
    const heapBase = 0x80100000;
    psx.writeU32(ADDR.FIELD_ENTITY_COUNT, 4);
    psx.writeU32(ADDR.FIELD_ENTITY_ARRAY_PTR, heapBase);
    psx.write(ADDR.FIELD_CONTROLLED_ENTITY, 2, 1);
    psx.writeU32(ADDR.PARTY_ENTITY_IDX, 1);
    psx.writeU32(ADDR.PARTY_ENTITY_IDX + 4, 2);
    psx.writeU32(ADDR.PARTY_ENTITY_IDX + 8, 0xff);

    /* Entity 0: invisible controller (0x4000) */
    psx.writeU32(heapBase + FIELD_ENTITY.FLAGS38, 0x4000);
    /* Entity 1: Serge at (-200, -10, 1400), facing 1024 (+Z = 90 deg) */
    const sergeEnt = heapBase + FIELD_ENTITY.STRIDE;
    psx.write(sergeEnt + FIELD_ENTITY.POS_X_S16, 2, -200);
    psx.write(sergeEnt + FIELD_ENTITY.POS_Y_S16, 2, -10);
    psx.write(sergeEnt + FIELD_ENTITY.POS_Z_S16, 2, 1400);
    psx.write(sergeEnt + FIELD_ENTITY.FACING_U16, 2, 1024);
    psx.write(sergeEnt + FIELD_ENTITY.ACTOR_ID, 2, 0);
    /* Entity 2: Kid */
    const kidEnt = heapBase + 2 * FIELD_ENTITY.STRIDE;
    psx.write(kidEnt + FIELD_ENTITY.ACTOR_ID, 2, 1);
    /* Entity 3: visible Arni villager NPC at (120, 0, 900) */
    const npcEnt = heapBase + 3 * FIELD_ENTITY.STRIDE;
    psx.write(npcEnt + FIELD_ENTITY.POS_X_S16, 2, 120);
    psx.write(npcEnt + FIELD_ENTITY.POS_Y_S16, 2, 0);
    psx.write(npcEnt + FIELD_ENTITY.POS_Z_S16, 2, 900);
    psx.write(npcEnt + FIELD_ENTITY.FACING_U16, 2, 2048);
    psx.write(npcEnt + FIELD_ENTITY.ACTOR_ID, 2, 200);

    return psx;
}

describe('Chrono Cross pack & live RAM decoder', () => {
    it('passes the SDK catalogue contract check cleanly', () => {
        expect(checkCatalogue(ccPack.catalogue)).toEqual([]);
    });

    it('gates BIOS boot, Title Screen, and Attract Demos (`dem_01..12`) without leaking save inventory', () => {
        const psx = seedActiveFieldConsole();
        const session = allGroups(psx.memory);
        expect(session).not.toBeNull();

        /* Title Screen */
        psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.TITLE);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.TITLE);
        const atTitle = session?.poll();
        expect(atTitle?.phase).toBe('title');
        expect(atTitle?.locationId).toBe('menus');
        expect(atTitle?.position).toBeNull();
        expect(atTitle?.inventory).toBeUndefined();
        expect(atTitle?.counters).toEqual({});

        /* Attract Demo running inside field.prg (room 14 = dem_05) */
        psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.FIELD);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.FIELD);
        psx.write(ADDR.LOADED_ROOM_ID, 2, 14);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 14);
        const atDemo = session?.poll();
        expect(atDemo?.phase).toBe('title');
        expect(atDemo?.locationId).toBe('menus');
        expect(atDemo?.inventory).toBeUndefined();
    });

    it('decodes active Field exploration, party vitals, stacked consumables, NPCs, and pack views', () => {
        const psx = seedActiveFieldConsole();
        const session = allGroups(psx.memory);
        const state = session?.poll();
        expect(state).not.toBeNull();
        expect(GameStateSchema.safeParse(state).success).toBe(true);

        expect(state?.phase).toBe('in_stage');
        expect(state?.locationId).toBe('arni-village');
        expect(state?.position).toEqual({
            x: -200,
            y: -10,
            z: 1400,
            headingDeg: 90,
            roomId: 27,
        });
        expect(state?.npcs).toHaveLength(1);
        expect(state?.npcs?.[0]).toMatchObject({ x: 120, z: 900, headingDeg: 180, roomId: 27 });

        /* 4 equipped on Serge's grid + 3 in unallocated stock = 7 Medicine */
        expect(state?.counters?.held_medicine).toBe(7);
        expect(state?.counters?.held_mat_copper).toBe(2);
        expect(state?.inventory).toEqual(
            expect.arrayContaining([
                'key_tele_porter',
                'key_astral_amulet',
                'char_serge',
                'char_kid',
                'cons_medicine',
                'mat_copper',
            ]),
        );

        if (!state) throw new Error('expected state');
        const views = packViewsFor(ccPack, state);
        expect(views.statusStrip?.label).toBe('Chapter 3: Lizard Rock & Opassa Beach');
        expect(views.statusStrip?.detail).toContain('Serge 180/210 HP');
        expect(views.facts.join('\n')).toContain('Copper Swallow, Bronze Mail');
        expect(views.facts.join('\n')).toContain('Astral Amulet');

        /* Fail-loud check: empty counters must never invent Disc 1 or 0 G */
        const emptyViews = packViewsFor(ccPack, { ...state, counters: {} });
        expect(emptyViews.statusStrip?.right).toBeUndefined();
        expect(emptyViews.facts).not.toEqual(
            expect.arrayContaining([expect.stringMatching(/Disc 1|0 G/)]),
        );

        /* Live chest auto-hide via FIELD_SCRIPT_VARS (`0x800E57A0`) packed flag `0x1941` */
        const chestBit = packedFlagToScriptVarBit(0x1941);
        expect(chestBit).toEqual({ byteIndex: 0x194, mask: 0x02 });
        if (!chestBit) throw new Error('expected chestBit');
        const cond = {
            bit: { set: 'scriptVars', index: chestBit.byteIndex, mask: chestBit.mask },
        };
        expect(evaluate(cond, state)).toBe('unmet');
        psx.write(ADDR.FIELD_SCRIPT_VARS + chestBit.byteIndex, 1, chestBit.mask);
        const afterOpen = session?.poll();
        if (!afterOpen) throw new Error('expected state after chest open');
        expect(evaluate(cond, afterOpen)).toBe('met');
    });

    it('handles room loading transitions, Lynx body-swap form, Disc 2 slot reuse, and live Battle HP', () => {
        const psx = seedActiveFieldConsole(CC_US_CD2_BUILD);
        psx.write(ADDR.DISC_NUMBER, 1, 2);
        /* Lynx form on Slot 0 (`model_id == 49`) */
        psx.write(ADDR.CHAR_STATS + STAT_REC.MODEL_ID, 1, LYNX_MODEL_ID);
        /* Room transition to Chronopolis (480 on Disc 2): roomFilesReady = 0 */
        psx.write(ADDR.LOADED_ROOM_ID, 2, 251);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 480);
        psx.write(ADDR.ROOM_FILES_READY, 1, 0);

        const session = allGroups(psx.memory);
        const loading = session?.poll();
        expect(loading?.phase).toBe('loading');
        expect(loading?.locationId).toBe('chronopolis');
        expect(loading?.position).toBeNull();
        expect(loading?.flags.lynxForm).toBe(true);
        expect(loading?.inventory).toContain(LYNX_SPEC.id);
        expect(loading?.inventory).not.toContain('char_serge');

        /* Enter Battle (`battle.prg` tag 8) at Chronopolis with live combatant HP override */
        psx.write(ADDR.LOADED_ROOM_ID, 2, 480);
        psx.write(ADDR.ROOM_FILES_READY, 1, 1);
        psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.BATTLE);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.BATTLE);
        psx.write(ADDR.BATTLE_GROUP_ID, 2, 386); /* Fate */
        psx.write(ADDR.BATTLE_SLOT_MASK, 2, (1 << 0) | (1 << 1) | (1 << 3));
        /* Slot 0 (Lynx) live battle HP = 95/210; Slot 3 (Enemy 0) live HP = 2400/3000 */
        psx.write(ADDR.BATTLE_COMBATANTS + BATTLE_COMBATANT.CURRENT_HP, 2, 95);
        psx.write(ADDR.BATTLE_COMBATANTS + BATTLE_COMBATANT.MAX_HP, 2, 210);
        const foeBase = ADDR.BATTLE_COMBATANTS + 3 * BATTLE_COMBATANT.STRIDE;
        psx.write(foeBase + BATTLE_COMBATANT.CURRENT_HP, 2, 2400);
        psx.write(foeBase + BATTLE_COMBATANT.MAX_HP, 2, 3000);

        const battle = session?.poll();
        expect(battle?.phase).toBe('in_stage');
        expect(battle?.flags.inBattle).toBe(true);
        expect(battle?.counters?.hp).toBe(95);
        expect(battle?.counters?.battleEnemies).toBe(1);
        expect(battle?.counters?.enemyHp).toBe(2400);
        expect(battle?.counters?.enemyMaxHp).toBe(3000);

        /* Each read in battle, failing alone, aborts the sample: no stale or default value */
        const decode = (m: typeof psx.memory) => allGroups(m)?.poll() ?? null;
        const inBattle = readsThatDontAbort(psx.memory, decode);
        expect(inBattle.reads).toContain(ADDR.BATTLE_SLOT_MASK);
        expect(inBattle.survivors.map(a => a.toString(16))).toEqual([]);
    });

    it('covers BIOS boot, Room 8 pre-title movie, hardware 0xFFFF idle-ready, menu/shop/dialog/NG+ flags, battle fallbacks, a hacked save shown as held, and all 27 chapter boundaries', () => {
        /* 1. Real BIOS cold boot (zeroed RAM: OVERLAY.BOOT == 0, masterMode == 0) */
        const cold = consolePsx(CC_US_CD1_BUILD);
        expect(allGroups(cold.memory)?.poll()).toMatchObject({
            phase: 'loading',
            locationId: 'menus',
            counters: {},
        });

        const psx = seedActiveFieldConsole();
        const session = allGroups(psx.memory);

        /* 2. Pre-title opening movie (`field.prg` running Room 8) gates as title without leaking initial save stats */
        psx.write(ADDR.LOADED_ROOM_ID, 2, 0xffff);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 8);
        psx.write(ADDR.ROOM_FILES_READY, 1, 0);
        expect(session?.poll()).toMatchObject({
            phase: 'title',
            locationId: 'menus',
            counters: {},
        });

        /* 3. Real hardware idle-ready (`loadedRoomId = 0xFFFF, roomFilesReady = 0`) resolves room from g_script_vars[3] */
        psx.write(ADDR.TARGET_ROOM_ID, 2, 37);
        psx.write(ADDR.SCENARIO + 6, 2, 37);
        psx.write(ADDR.FIELD_SCRIPT_VARS + 6, 2, 37);
        const hwReady = session?.poll();
        expect(hwReady?.phase).toBe('in_stage');
        expect(hwReady?.locationId).toBe('opassa-beach-home');
        expect(hwReady?.position?.roomId).toBe(37);

        /* 4. Menu / Shop (`paused`), Dialog / Cutscene lock, World Map, and New Game+ flags */
        psx.writeU32(ADDR.FIELD_GFLAGS, 0x0002);
        psx.write(ADDR.FIELD_DIALOG_OPEN, 1, 1);
        psx.write(ADDR.NEW_GAME_PLUS_MODE, 2, 2);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 250);
        psx.write(ADDR.FIELD_SCRIPT_VARS + 6, 2, 250);
        const wm = session?.poll();
        expect(wm?.locationId).toBe('world-map-home');
        expect(wm?.flags).toMatchObject({
            dialogOpen: true,
            cutsceneLock: true,
            newGamePlus: true,
            worldMap: true,
            shopOpen: false,
        });

        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.MENU);
        psx.writeU32(ADDR.MENU_OVERLAY_TAG, 0x0c);
        const shop = session?.poll();
        expect(shop?.phase).toBe('paused');
        expect(shop?.flags.shopOpen).toBe(true);

        /* Each read in the menu, the overlay tag's included, failing alone aborts the sample */
        const inMenu = readsThatDontAbort(
            psx.memory,
            m => allGroups(m)?.poll() ?? null,
        );
        expect(inMenu.reads).toContain(ADDR.MENU_OVERLAY_TAG);
        expect(inMenu.survivors.map(a => a.toString(16))).toEqual([]);

        /* 5. Battle without live combatants omits stale saved HP AND preserves scriptVars chest bits from ADDR.SCENARIO */
        const chestBit = packedFlagToScriptVarBit(0x1941);
        if (!chestBit) throw new Error('expected chestBit');
        psx.write(ADDR.SCENARIO + chestBit.byteIndex, 1, chestBit.mask);
        psx.write(ADDR.FIELD_SCRIPT_VARS + chestBit.byteIndex, 1, 0); /* battle overwrote 0x800E57A0 */
        psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.BATTLE);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.BATTLE);
        psx.write(ADDR.BATTLE_SLOT_MASK, 2, 0); /* combatants not populated yet */
        const preCombatants = session?.poll();
        expect(preCombatants?.flags.inBattle).toBe(true);
        expect(preCombatants?.counters?.hp).toBeUndefined();
        if (!preCombatants) throw new Error('expected battle state');
        expect(
            evaluate(
                { bit: { set: 'scriptVars', index: chestBit.byteIndex, mask: chestBit.mask } },
                preCombatants,
            ),
        ).toBe('met');

        /* 6. Chapter boundary table test across all 27 CC_MISSIONS */
        psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.FIELD);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.FIELD);
        for (const mission of CC_MISSIONS) {
            psx.write(ADDR.SCENARIO, 2, mission.startScenario);
            psx.write(ADDR.FIELD_SCRIPT_VARS, 2, mission.startScenario);
            const atStart = session?.poll();
            if (!atStart) throw new Error(`expected state at scenario ${mission.startScenario}`);
            const startViews = packViewsFor(ccPack, atStart);
            expect(startViews.statusStrip?.label).toBe(mission.title);
            const catEntry = ccPack.catalogue.missions.find(m => m.id === mission.id);
            if (!catEntry) throw new Error(`missing mission ${mission.id}`);
            expect(evaluate(catEntry.done, atStart)).toBe('unmet');

            psx.write(ADDR.SCENARIO, 2, mission.doneScenario);
            psx.write(ADDR.FIELD_SCRIPT_VARS, 2, mission.doneScenario);
            const atDone = session?.poll();
            if (!atDone) throw new Error(`expected state at scenario ${mission.doneScenario}`);
            expect(evaluate(catEntry.done, atDone)).toBe('met');
        }

        /* 7. Live Field party fallback (`FIELD_ACTIVE_PARTY` u32[3] when `ACTIVE_PARTY` is 0xFF) & Triangle submenu pause (`FIELD_SUBMENU_OPEN == 1` while `SCREEN_SUBMODE == 0`) */
        psx.write(ADDR.TARGET_ROOM_ID, 2, 22);
        psx.write(ADDR.FIELD_SCRIPT_VARS + 6, 2, 22);
        psx.writeBytes(ADDR.ACTIVE_PARTY, new Uint8Array([0xff, 0xff, 0xff]));
        psx.writeU32(ADDR.FIELD_ACTIVE_PARTY + 0, 0);
        psx.writeU32(ADDR.FIELD_ACTIVE_PARTY + 4, 1);
        psx.writeU32(ADDR.FIELD_ACTIVE_PARTY + 8, 12);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.FIELD);
        psx.write(ADDR.FIELD_SUBMENU_OPEN, 1, 1);
        psx.writeU32(ADDR.MENU_OVERLAY_TAG, 0x0a);
        const triMenu = session?.poll();
        expect(triMenu?.phase).toBe('paused');
        expect(triMenu?.locationId).toBe('fort-dragonia-prologue');
        expect(triMenu?.counters).toMatchObject({
            party1Slot: 0,
            party2Slot: 1,
            party3Slot: 12,
        });
        psx.write(ADDR.FIELD_SUBMENU_OPEN, 1, 0);

        /* 8. A hacked save shows as the game holds it (fail-loud.md, decided 2026-12-17): stars
         * past 99, gold past 99,999,999, a story past 500 and HP over its maximum and over 9,999 */
        psx.write(ADDR.STARS_TOTAL, 2, 250);
        psx.write(ADDR.STARS_AVAILABLE, 2, 251);
        psx.writeU32(ADDR.GOLD, 150_000_000);
        psx.write(ADDR.SCENARIO, 2, 600);
        psx.write(ADDR.CHAR_STATS + STAT_REC.CURRENT_HP, 2, 12_000);
        psx.write(ADDR.CHAR_STATS + STAT_REC.MAX_HP, 2, 11_000);
        const hacked = session?.poll();
        expect(hacked).not.toBeNull();
        expect(hacked?.counters).toMatchObject({
            stars: 250,
            starsAvailable: 251,
            gold: 150_000_000,
            scenario: 600,
            hp: 12_000,
            maxHp: 11_000,
        });
        /* and failed RAM reads return null */
        expect(allGroups({ ...psx.memory, read: () => null })?.poll()).toBeNull();
    });

    const ccSnapshotsDir = process.env.CC_SNAPSHOTS;
    it.runIf(Boolean(ccSnapshotsDir))(
        'decodes real BizHawk snapshots across Title, Name Entry, Fort Dragonia movement, and poked Party Menu',
        () => {
            const loadFrame = (frame: string) => {
                const psx = consolePsx(CC_US_CD1_BUILD);
                psx.ram.set(fs.readFileSync(path.join(ccSnapshotsDir ?? '', frame, 'ram.bin')));
                const state = allGroups(psx.memory)?.poll() ?? null;
                if (!state) throw new Error(`expected state at frame ${frame}`);
                expect(GameStateSchema.safeParse(state).success, `schema ${frame}`).toBe(true);
                return state;
            };

            expect(loadFrame('002905')).toMatchObject({ phase: 'title', locationId: 'menus' });
            expect(loadFrame('003897')).toMatchObject({ phase: 'title', locationId: 'menus' });

            const stand = loadFrame('007635');
            expect(stand.phase).toBe('in_stage');
            expect(stand.locationId).toBe('fort-dragonia-prologue');
            expect(stand.position).toMatchObject({ headingDeg: 90, roomId: 22 });
            expect(stand.position?.z).toBeDefined();
            expect(stand.counters).toMatchObject({ hp: 243, maxHp: 243, stars: 20, gold: 100 });

            const walkedNorth = loadFrame('007690');
            expect(walkedNorth.position?.z).toBeGreaterThan(stand.position?.z ?? 0);
            expect(walkedNorth.position?.headingDeg).toBe(270);

            const menu = loadFrame('008130');
            expect(menu.phase).toBe('paused');
            expect(menu.locationId).toBe('fort-dragonia-prologue');
            expect(menu.counters).toMatchObject({ hp: 177, maxHp: 243, stars: 37, gold: 777 });
        },
    );

    const cd1Path = process.env.CC_CD1_ROM;
    it.runIf(Boolean(cd1Path))(
        'matches every character, key item, consumable, material, and equipment name against SLUS_010.41',
        () => {
            const disc = openPsxDisc(fileInput(cd1Path ?? ''));
            if (!disc) throw new Error('failed to open CC_CD1_ROM');
            const equipAndMats = readExeStringTable(disc.exe.bytes, 0);
            const charNames = readExeStringTable(disc.exe.bytes, 1);
            const elemNames = readExeStringTable(disc.exe.bytes, 4);
            const keyItemNames = readExeStringTable(disc.exe.bytes, 5);

            for (const ch of CC_CHARACTERS) {
                expect(charNames[ch.slot], `char slot ${ch.slot}`).toBe(ch.name);
            }
            expect(charNames[LYNX_MODEL_ID]).toBe(LYNX_SPEC.name);

            for (const k of CC_KEY_ITEMS) {
                expect(keyItemNames[k.code], `key item ${k.code}`).toBe(k.label);
            }
            for (const c of CC_CONSUMABLES) {
                expect(elemNames[c.elementId], `consumable ${c.elementId}`).toBe(c.label);
            }
            for (const m of CC_MATERIALS) {
                expect(equipAndMats[m.itemId], `material ${m.itemId}`).toBe(m.label);
            }
            for (const [idStr, gearName] of Object.entries(CC_GEAR_NAMES)) {
                expect(equipAndMats[Number(idStr)], `gear ${idStr}`).toBe(gearName);
            }
        },
    );
});

describe('Chrono Cross evidence groups (HONEST-02)', () => {
    const decodeWith = (
        psx: ReturnType<typeof seedActiveFieldConsole>,
        tracked: ReadonlySet<CcEvidenceGroup>,
    ) => ccSession(psx.memory, tracked).poll();

    /* A field sample holding something for every group: a key item, a recruit, a stack of each,
     * NG+, a chest bit, Lynx's body and the shop's menu tag left to the rows that set them */
    const seededField = () => {
        const psx = seedActiveFieldConsole();
        psx.write(ADDR.NEW_GAME_PLUS_MODE, 2, 2);
        return psx;
    };

    /* The values each group, alone, adds to a field sample */
    const valuesOf = (state: ReturnType<typeof decodeWith>) => {
        if (!state) throw new Error('no state');
        return {
            counters: Object.keys(state.counters ?? {}).sort(),
            flags: Object.keys(state.flags).sort(),
            flagSets: Object.keys(state.flagSets ?? {}),
            inventory: state.inventory ?? null,
        };
    };

    it('HONEST-02: ships no group on: every lead is left out of the state, never false or 0', () => {
        expect([...CC_TRACKED]).toEqual([]);
        const shipped = decodeWith(seededField(), CC_TRACKED);
        expect(shipped).not.toBeNull();
        expect(shipped?.inventory).toBeUndefined();
        expect(shipped?.inventoryUnread).toBeUndefined();
        expect(shipped?.flagSets).toBeUndefined();
        for (const id of ['scenario', 'disc', 'recruitedCount', 'held_medicine'])
            expect(shipped?.counters?.[id], id).toBeUndefined();
        for (const flag of ['inBattle', 'worldMap', 'lynxForm', 'newGamePlus', 'shopOpen'])
            expect(shipped?.flags[flag], flag).toBeUndefined();
        /* what the runs showed stays */
        expect(shipped?.counters).toMatchObject({ hp: 180, maxHp: 210, gold: 1450, stars: 5 });
        expect(shipped?.position).not.toBeNull();
    });

    it.each<[CcEvidenceGroup, Partial<ReturnType<typeof valuesOf>>]>([
        ['keyItems', { inventory: ['key_tele_porter', 'key_astral_amulet'] }],
        ['roster', { counters: ['recruitedCount'], flags: ['lynxForm'], inventory: ['char_serge', 'char_kid'] }],
        ['elements', { counters: ['held_medicine'], inventory: ['cons_medicine'] }],
        ['materials', { counters: ['held_mat_copper'], inventory: ['mat_copper'] }],
        ['story', { counters: ['scenario'], flags: ['newGamePlus'] }],
        ['battle', { flags: ['inBattle'] }],
        ['chests', { flagSets: ['scriptVars'] }],
        ['worldMap', { flags: ['worldMap'] }],
        ['shop', { flags: ['shopOpen'] }],
        ['disc2', { counters: ['disc'] }],
    ])('HONEST-02: %s alone adds only its own values', (group, added) => {
        const base = valuesOf(decodeWith(seededField(), new Set()));
        const alone = valuesOf(decodeWith(seededField(), new Set([group])));
        expect(alone.counters).toEqual([...base.counters, ...(added.counters ?? [])].sort());
        expect(alone.flags).toEqual([...base.flags, ...(added.flags ?? [])].sort());
        expect(alone.flagSets).toEqual(added.flagSets ?? []);
        expect(alone.inventory).toEqual(added.inventory ?? null);
    });

    it('HONEST-02: lists the items of the groups still off as unread, never as not held', () => {
        const state = decodeWith(seededField(), new Set(['keyItems']));
        expect(state?.inventoryUnread).toContain('cons_medicine');
        expect(state?.inventoryUnread).toContain('char_serge');
        expect(state?.inventoryUnread).not.toContain('key_astral_amulet');
        expect(decodeWith(seededField(), CC_ALL_GROUPS)?.inventoryUnread).toBeUndefined();
    });

    it('HONEST-02: in battle with the battle table untracked, leaves the party HP out, not the stale saved HP', () => {
        const psx = seededField();
        psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.BATTLE);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.BATTLE);
        psx.write(ADDR.BATTLE_SLOT_MASK, 2, 1 << 0);
        psx.write(ADDR.BATTLE_COMBATANTS + BATTLE_COMBATANT.CURRENT_HP, 2, 95);
        psx.write(ADDR.BATTLE_COMBATANTS + BATTLE_COMBATANT.MAX_HP, 2, 210);
        const shipped = decodeWith(psx, CC_TRACKED);
        expect(shipped?.counters?.['hp']).toBeUndefined();
        expect(shipped?.counters?.['str']).toBe(19);
        expect(decodeWith(psx, new Set(['battle']))?.counters?.['hp']).toBe(95);
    });

    it("HONEST-02: on Disc 2, untracked, a room slot Disc 2 uses for its own place is no place, not Disc 1's", () => {
        const psx = seedActiveFieldConsole(CC_US_CD2_BUILD);
        psx.write(ADDR.DISC_NUMBER, 1, 2);
        psx.write(ADDR.LOADED_ROOM_ID, 2, 480);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 480);
        expect(decodeWith(psx, new Set(['disc2']))?.locationId).toBe('chronopolis');
        expect(decodeWith(psx, CC_TRACKED)).toBeNull();
        /* a room both discs agree on still resolves */
        psx.write(ADDR.LOADED_ROOM_ID, 2, 27);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 27);
        expect(decodeWith(psx, CC_TRACKED)?.locationId).toBe(
            decodeWith(seedActiveFieldConsole(), CC_TRACKED)?.locationId,
        );
    });

    it("HONEST-02: lists every untracked evidence group in the README's Untracked table", () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        expect(untrackedGroupsIn(readme).sort()).toEqual(
            CC_EVIDENCE_GROUPS.filter(g => !CC_TRACKED.has(g)).sort(),
        );
    });
});
