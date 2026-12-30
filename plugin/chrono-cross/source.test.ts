import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    checkCatalogue,
    evaluate,
    GameStateSchema,
    packViewsFor,
    type InputFile,
} from '@mabelguide/sdk';
import { consolePsx, readsThatDontAbort } from '../fake-psx.js';
import { FIELD_HEAP, LINE_TALK, PERSON_TALK, roomScript, seedActiveFieldConsole } from './field.fixtures.js';
import { openPsxDisc } from '../psx-iso.js';
import {
    ADDR,
    CC_CHESTS_SET,
    BATTLE_COMBATANT,
    FIELD_ENTITY,
    INVENTORY_LIMITS,
    OVERLAY,
    SCRIPT_ROOM,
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
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { ccSession } from './source.js';

/* Decodes with every evidence group on, so a test of a read can fail while the shipped set is empty */
const allGroups = (memory: GameMemory) =>
    ccSession(memory, CC_ALL_GROUPS);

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
            y: 10,
            z: 1400,
            headingDeg: 90,
            roomId: 27,
        });
        expect(state?.npcs).toHaveLength(1);
        expect(state?.npcs?.[0]).toMatchObject({ x: 120, y: 70, z: 900, headingDeg: 180, roomId: 27 });

        /* 4 on Serge's grid + 3 in unallocated stock = 7 Medicine */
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

    });

    it('CC-32: marks who answers the player, and never a statue, a curtain, a chest or a monster drawn beside them', () => {
        const psx = seedActiveFieldConsole();
        const labels = (talk: readonly number[], bones: number) => {
            psx.write(FIELD_HEAP.body + FIELD_ENTITY.BODY_BONES, 2, bones);
            psx.writeBytes(FIELD_HEAP.script, roomScript([[], [], [], talk]));
            const state = allGroups(psx.memory).poll();
            expect(state).not.toBeNull();
            return state?.npcs?.map(n => n.label);
        };
        expect(labels(PERSON_TALK, 22)).toEqual(['Resident']);
        /* someone who doesn't look up as they answer; a small one who does */
        expect(labels(LINE_TALK, 22)).toEqual(['Resident']);
        expect(labels([0xe3, 0x8c, 0, 0, 0, 0], 22)).toEqual(['Resident']);
        expect(labels(PERSON_TALK, 13)).toEqual(['Resident']);
        /* a valve, a chest */
        expect(labels(LINE_TALK, 3)).toEqual([]);
        /* a statue; a monster, a bird: a body, and nothing to say */
        expect(labels([], 2)).toEqual([]);
        expect(labels([0], 40)).toEqual([]);
        /* turns away without a word */
        expect(labels([0x2e, 0xff, 0], 22)).toEqual([]);
        /* a script that can't be read, or isn't there: nobody can be told apart */
        expect(labels([0xfe, 0x99], 22)).toEqual([]);
        psx.writeU32(ADDR.FIELD_SCRIPT_PTR, 0);
        expect(allGroups(psx.memory).poll()?.npcs).toEqual([]);
    });

    it('CC-32: each room’s people are told by its own script, though two rooms’ scripts lie in one place', () => {
        const psx = seedActiveFieldConsole();
        const session = allGroups(psx.memory);
        expect(session.poll()?.npcs).toHaveLength(1);
        for (const at of [ADDR.LOADED_ROOM_ID, ADDR.TARGET_ROOM_ID, ADDR.FIELD_SCRIPT_VARS + SCRIPT_ROOM]) psx.write(at, 2, 28);
        psx.writeBytes(FIELD_HEAP.script, roomScript([[], [], [], []]));
        expect(session.poll()?.npcs).toEqual([]);
    });

    it('CC-32: a room polled before its script is unpacked, over the last room’s or half of its own, has its own people once it is', () => {
        const psx = seedActiveFieldConsole();
        const session = allGroups(psx.memory);
        const people = () => session.poll()?.npcs?.length;
        const [silent, own] = [roomScript([[], [], [], []]), roomScript([[], [], [], PERSON_TALK])];
        psx.writeBytes(FIELD_HEAP.script, silent);
        expect(people()).toBe(0);
        for (const at of [ADDR.LOADED_ROOM_ID, ADDR.TARGET_ROOM_ID, ADDR.FIELD_SCRIPT_VARS + SCRIPT_ROOM]) psx.write(at, 2, 28);
        expect(people()).toBe(0);
        /* its last ops still to come; then nothing of it */
        psx.writeBytes(FIELD_HEAP.script, own.map((b, i) => (i < own.lastIndexOf(0xe0) ? b : 0)));
        expect(people()).toBe(0);
        psx.writeBytes(FIELD_HEAP.script, new Uint8Array(own.length));
        expect(people()).toBe(0);
        psx.writeBytes(FIELD_HEAP.script, own);
        expect(people()).toBe(1);
    });

    it('CC-32: one whose talk only runs another’s script answers with what that says, and a beast someone remarks on doesn’t', () => {
        const psx = seedActiveFieldConsole();
        /* entity 2 speaks from its slot 5; entity 3 is the one drawn */
        const people = (talk: readonly number[]) => {
            psx.writeBytes(FIELD_HEAP.script, roomScript([[], [], [], talk], { entity: 2, slot: 5, ops: LINE_TALK }));
            return allGroups(psx.memory).poll()?.npcs?.length;
        };
        psx.write(FIELD_HEAP.body + FIELD_ENTITY.BODY_BONES, 2, 22);
        expect(people([0x07, 2, 5, 0])).toBe(1);
        expect(people([0x07, 2, 6, 0])).toBe(0);
        /* calls that go round */
        expect(people([0x07, 3, 2, 0])).toBe(0);
        /* its own cry first */
        expect(people([0xc6, 0, 0, 0, 0, 0, 0x07, 2, 5, 0])).toBe(0);
        /* a door that has someone speak */
        psx.write(FIELD_HEAP.body + FIELD_ENTITY.BODY_BONES, 2, 3);
        expect(people([0x07, 2, 5, 0])).toBe(0);
    });

    it('CC-33: the party’s others are marked by name while the game draws them, and the player is the arrow alone', () => {
        const psx = seedActiveFieldConsole();
        const kid = FIELD_HEAP.entities + 2 * FIELD_ENTITY.STRIDE;
        psx.write(kid + FIELD_ENTITY.POS_X_S16, 2, 90);
        const names = () => allGroups(psx.memory).poll()?.npcs?.map(n => n.label);
        expect(names()).toEqual(['Resident']);
        psx.writeU32(kid + FIELD_ENTITY.FLAGS38, 0x40000c);
        expect(names()).toEqual(['Kid', 'Resident']);
        expect(allGroups(psx.memory).poll()?.npcs?.[0]).toMatchObject({ x: 90, roomId: 27 });
    });

    it('CC-32: a failed read of the script or of a body aborts the sample', () => {
        const { reads, survivors } = readsThatDontAbort(seedActiveFieldConsole().memory, m => allGroups(m).poll());
        expect(reads).toEqual(expect.arrayContaining([ADDR.FIELD_SCRIPT_PTR, FIELD_HEAP.script, FIELD_HEAP.body + FIELD_ENTITY.BODY_BONES]));
        expect(survivors).toEqual([]);
    });

    it('CC-09: at sea, the player is the boat the pad moves, not the party hidden where it boarded', () => {
        const psx = seedActiveFieldConsole();
        const entity = (n: number) => 0x80100000 + n * FIELD_ENTITY.STRIDE;
        psx.write(ADDR.LOADED_ROOM_ID, 2, 250);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 250);
        psx.write(ADDR.FIELD_SCRIPT_VARS + SCRIPT_ROOM, 2, 250);
        psx.write(ADDR.FIELD_CONTROLLED_ENTITY, 2, FIELD_ENTITY.NO_CONTROLLED);
        /* on foot the pad moves Serge, and the flag says so */
        psx.writeU32(entity(1) + FIELD_ENTITY.FLAGS38, 0x42000d);
        expect(allGroups(psx.memory)?.poll()?.position).toMatchObject({ x: -200, z: 1400, headingDeg: 90 });
        /* aboard: Serge hidden, the boat (entity 3) moved */
        psx.writeU32(entity(1) + FIELD_ENTITY.FLAGS38, 0x40002c);
        psx.writeU32(entity(3) + FIELD_ENTITY.FLAGS38, 0x20010f);
        const atSea = allGroups(psx.memory)?.poll();
        expect(atSea?.position).toEqual({ x: 120, y: 70, z: 900, headingDeg: 180, roomId: 250 });
        expect(atSea?.npcs).toEqual([]);
        /* a scene where the pad moves no one: the party's leader */
        psx.writeU32(entity(3) + FIELD_ENTITY.FLAGS38, 0x20010e);
        const scene = allGroups(psx.memory)?.poll();
        expect(scene?.position).toMatchObject({ x: -200, z: 1400 });
        /* and the ships in sight are no residents, on any World Map */
        for (const room of [250, 252, 253]) {
            psx.write(ADDR.LOADED_ROOM_ID, 2, room);
            psx.write(ADDR.TARGET_ROOM_ID, 2, room);
            psx.write(ADDR.FIELD_SCRIPT_VARS + SCRIPT_ROOM, 2, room);
            expect(allGroups(psx.memory)?.poll()?.npcs, `${room}`).toEqual([]);
        }
        /* the field's own word for who is controlled comes before the flag */
        psx.writeU32(entity(3) + FIELD_ENTITY.FLAGS38, 0x20010f);
        psx.write(ADDR.FIELD_CONTROLLED_ENTITY, 2, 1);
        expect(allGroups(psx.memory)?.poll()?.position).toMatchObject({ x: -200, z: 1400 });
    });

    it('CC-20: through a door, no one is placed until the people in memory are the new room’s', () => {
        const psx = seedActiveFieldConsole();
        const poll = () => allGroups(psx.memory).poll();
        const setUp = (room: number) => psx.write(ADDR.FIELD_SCRIPT_VARS + SCRIPT_ROOM, 2, room);
        /* the door names room 28, whose files aren't asked for yet: still room 27, and everyone in it */
        psx.write(ADDR.LOADED_ROOM_ID, 2, 0xffff);
        psx.write(ADDR.ROOM_FILES_READY, 1, 0);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 28);
        expect(poll()?.position).toMatchObject({ x: -200, z: 1400, roomId: 27 });
        expect(poll()?.npcs).toHaveLength(1);
        /* a door out of the village: the place is still the village, or the app would open another room of the next */
        psx.write(ADDR.TARGET_ROOM_ID, 2, 250);
        psx.write(ADDR.LOADED_ROOM_ID, 2, 250);
        expect(poll()).toMatchObject({ phase: 'in_stage', locationId: 'arni-village', position: null, flags: { worldMap: false } });
        setUp(250);
        expect(poll()).toMatchObject({ locationId: 'world-map-home', position: { roomId: 250 }, flags: { worldMap: true } });
        /* cleared for an instant in the set-up: no room's own, so the door's */
        setUp(0);
        expect(poll()).toMatchObject({ locationId: 'world-map-home', position: null });
        setUp(27);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 28);
        /* room 28 loads over room 27's people; its set-up then clears the variables before naming itself */
        psx.write(ADDR.LOADED_ROOM_ID, 2, 28);
        for (const room of [27, 0]) {
            setUp(room);
            const changing = poll();
            expect(changing, `${room}`).toMatchObject({ phase: 'in_stage', locationId: 'arni-village', position: null });
            expect(changing?.npcs, `${room}`).toBeUndefined();
        }
        /* cleared, with the files no longer asked for: the door's room, and still no one in it */
        psx.write(ADDR.LOADED_ROOM_ID, 2, 0xffff);
        expect(poll()).toMatchObject({ phase: 'in_stage', position: null });
        psx.write(ADDR.LOADED_ROOM_ID, 2, 28);
        setUp(28);
        expect(poll()?.position).toMatchObject({ x: -200, z: 1400, roomId: 28 });
        expect(poll()?.npcs).toHaveLength(1);
        /* the read this rests on, failing, aborts the sample */
        const reads = readsThatDontAbort(psx.memory, m => allGroups(m).poll());
        expect(reads.reads).toContain(ADDR.FIELD_SCRIPT_VARS);
        expect(reads.survivors.map(a => a.toString(16))).toEqual([]);
    });

    it('CC-11: counts the Consumable Elements on open grid slots, of members in the party only', () => {
        const psx = seedActiveFieldConsole();
        const slot = (char: number, cell: number, word: number, qty: number) => {
            psx.write(ADDR.CHAR_STATS + char * STAT_REC.STRIDE + STAT_REC.ELEMENT_GRID + 2 * cell, 2, word);
            const at = ADDR.GRID_CONSUMABLE_QTY + char * INVENTORY_LIMITS.GRID_NIBBLE_BYTES_PER_CHAR + (cell >> 1);
            nibbles.set(at, (nibbles.get(at) ?? 0) | (qty << (4 * (cell & 1))));
            psx.write(at, 1, nibbles.get(at) ?? 0);
        };
        const nibbles = new Map<number, number>();
        slot(1, 0, 105, 5);
        slot(1, 3, 105, 2);
        /* a slot not open yet, an Element that isn't a consumable, and someone not recruited */
        slot(1, 5, 0x4000 | 105, 5);
        slot(1, 6, 0x1a, 5);
        slot(2, 0, 105, 5);
        const state = allGroups(psx.memory)?.poll();
        expect(state?.counters?.held_tablet).toBe(7);
        expect(state?.counters?.held_medicine).toBe(7);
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

        /* the last enemy beaten leaves the mask and keeps its maximum: none alive, not unknown */
        psx.write(foeBase + BATTLE_COMBATANT.CURRENT_HP, 2, 0);
        psx.write(ADDR.BATTLE_SLOT_MASK, 2, 0b0011);
        expect(session?.poll()?.counters?.battleEnemies).toBe(0);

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
        expect(hwReady?.locationId).toBe('arni-village');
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

        /* 5. Battle without live combatants omits stale saved HP */
        psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.BATTLE);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.BATTLE);
        psx.write(ADDR.BATTLE_SLOT_MASK, 2, 0); /* combatants not populated yet */
        const preCombatants = session?.poll();
        expect(preCombatants?.flags.inBattle).toBe(true);
        expect(preCombatants?.counters?.hp).toBeUndefined();
        expect(preCombatants?.counters).not.toHaveProperty('battleEnemies');
        if (!preCombatants) throw new Error('expected battle state');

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

    const without = (group: CcEvidenceGroup) => new Set([...CC_ALL_GROUPS].filter(g => g !== group));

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

    it('names the stats as the game\'s menu does: accuracy and agility are no percentages', () => {
        const labelOf = (id: string) => ccPack.catalogue.counters.find(c => c.id === id)?.label;
        expect(['mres', 'dex', 'agl'].map(labelOf)).toEqual(['Magic Res.', 'Accuracy', 'Agility']);
    });

    it('HONEST-02: ships every group, as a run showed each', () => {
        expect([...CC_TRACKED].sort()).toEqual([...CC_EVIDENCE_GROUPS].sort());
        const shipped = decodeWith(seededField(), CC_TRACKED);
        expect(shipped?.inventory).toEqual(['key_tele_porter', 'key_astral_amulet', 'char_serge', 'char_kid', 'cons_medicine', 'mat_copper']);
        expect(shipped?.inventoryUnread).toBeUndefined();
        expect(Object.keys(shipped?.flagSets ?? {})).toEqual([CC_CHESTS_SET]);
        expect(shipped?.counters).toMatchObject({ hp: 180, maxHp: 210, gold: 1450, stars: 5, disc: 1, recruitedCount: 2 });
        expect(shipped?.flags).toMatchObject({ inBattle: false, lynxForm: false, newGamePlus: true, shopOpen: false });
        expect(shipped?.position).not.toBeNull();
    });

    it.each<[CcEvidenceGroup, Partial<ReturnType<typeof valuesOf>>]>([
        ['keyItems', { inventory: ['key_tele_porter', 'key_astral_amulet'] }],
        ['roster', { counters: ['recruitedCount'], flags: ['lynxForm'], inventory: ['char_serge', 'char_kid'] }],
        ['elements', { counters: ['held_medicine'], inventory: ['cons_medicine'] }],
        ['materials', { counters: ['held_mat_copper'], inventory: ['mat_copper'] }],
        ['story', { counters: ['scenario'] }],
        ['newGamePlus', { flags: ['newGamePlus'] }],
        ['battle', { flags: ['inBattle'] }],
        ['chests', { flagSets: [CC_CHESTS_SET] }],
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

    describe('a battle table that is not one yet', () => {
        const at = (slot: number, field: number) => ADDR.BATTLE_COMBATANTS + slot * BATTLE_COMBATANT.STRIDE + field;
        const battleWith = (mask: number, rows: ReadonlyArray<readonly [slot: number, hp: number, maxHp: number]>) => {
            const psx = seedActiveFieldConsole();
            psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.BATTLE);
            psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.BATTLE);
            psx.write(ADDR.BATTLE_SLOT_MASK, 2, mask);
            for (const [slot, hp, maxHp] of rows) {
                psx.write(at(slot, BATTLE_COMBATANT.CURRENT_HP), 2, hp & 0xffff);
                psx.write(at(slot, BATTLE_COMBATANT.MAX_HP), 2, maxHp);
            }
            const state = decodeWith(psx, CC_TRACKED);
            expect(state?.flags.inBattle).toBe(true);
            return ['hp', 'p2Hp', 'p3Hp', 'battleEnemies', 'enemyHp'].filter(c => state?.counters?.[c] !== undefined);
        };
        const party = [[0, 95, 210], [1, 80, 90]] as const;

        it('reads a whole one', () => expect(battleWith(0b1011, [...party, [3, 50, 60]])).toEqual(['hp', 'p2Hp', 'battleEnemies', 'enemyHp']));
        it('says nothing of the enemies before any is in it', () => expect(battleWith(0b0011, party)).toEqual(['hp', 'p2Hp']));
        it.each([
            ['the leader isn\'t in it', 0b1010, [...party, [3, 50, 60]]],
            ['someone\'s HP is negative', 0b1111, [...party, [2, -40, 35971], [3, 50, 60]]],
            ['someone\'s HP is above its maximum', 0b1011, [...party, [3, 61, 60]]],
        ] as const)('gives no value while %s', (_, mask, rows) => expect(battleWith(mask, rows)).toEqual([]));
    });

    it('HONEST-02: in battle with the battle table untracked, leaves the party HP out, not the stale saved HP', () => {
        const psx = seededField();
        psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.BATTLE);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.BATTLE);
        psx.write(ADDR.BATTLE_SLOT_MASK, 2, 1 << 0);
        psx.write(ADDR.BATTLE_COMBATANTS + BATTLE_COMBATANT.CURRENT_HP, 2, 95);
        psx.write(ADDR.BATTLE_COMBATANTS + BATTLE_COMBATANT.MAX_HP, 2, 210);
        const untracked = decodeWith(psx, without('battle'));
        expect(untracked?.counters?.['hp']).toBeUndefined();
        expect(untracked?.counters?.['str']).toBe(19);
        expect(decodeWith(psx, CC_TRACKED)?.counters?.['hp']).toBe(95);
    });

    it("HONEST-02: on Disc 2, untracked, a room slot Disc 2 uses for its own place is no place, not Disc 1's", () => {
        const psx = seedActiveFieldConsole(CC_US_CD2_BUILD);
        psx.write(ADDR.DISC_NUMBER, 1, 2);
        psx.write(ADDR.LOADED_ROOM_ID, 2, 480);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 480);
        psx.write(ADDR.FIELD_SCRIPT_VARS + SCRIPT_ROOM, 2, 480);
        expect(decodeWith(psx, CC_TRACKED)?.locationId).toBe('chronopolis');
        expect(decodeWith(psx, without('disc2'))).toBeNull();
        /* a room both discs agree on still resolves */
        psx.write(ADDR.LOADED_ROOM_ID, 2, 27);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 27);
        psx.write(ADDR.FIELD_SCRIPT_VARS + SCRIPT_ROOM, 2, 27);
        expect(decodeWith(psx, without('disc2'))?.locationId).toBe(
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
