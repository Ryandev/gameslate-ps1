import { consolePsx } from '../fake-psx.js';
import { ADDR, FIELD_ENTITY, OVERLAY, SCRIPT_ROOM, STAT_REC, SUBMODE } from './addresses.js';
import { CC_US_CD1_BUILD } from './assets.js';

export const FIELD_HEAP = { entities: 0x80100000, script: 0x80110000, body: 0x80120000 } as const;
const SLOTS = 32;
const [INIT, TALK] = [0, 2];

/** A script of an entity's that only others call. */
interface CalledScript {
    readonly entity: number;
    readonly slot: number;
    readonly ops: readonly number[];
}

/** A room's script in which each entity's talk is these bytes; one with none has no talk. */
export function roomScript(talks: readonly (readonly number[])[], called?: CalledScript): Uint8Array {
    const codeAt = 0x84 + 2 * SLOTS * talks.length;
    /* the code starts with a byte nothing points at, as a slot of 0 is one the entity hasn't */
    const code = [0, 0];
    const view = new DataView(new ArrayBuffer(0x1000));
    view.setUint32(0x80, talks.length, true);
    talks.forEach((talk, entity) => {
        view.setUint16(0x84 + 2 * (SLOTS * entity + INIT), 1, true);
        if (talk.length === 0) return;
        view.setUint16(0x84 + 2 * (SLOTS * entity + TALK), code.length, true);
        code.push(...talk);
    });
    if (called) {
        view.setUint16(0x84 + 2 * (SLOTS * called.entity + called.slot), code.length, true);
        code.push(...called.ops);
    }
    const script = new Uint8Array(view.buffer);
    script.set(code, codeAt);
    return script;
}

/** Turns to the player, says a line, and is done. */
export const PERSON_TALK = [0x2e, 0xff, 0xe0, 0, 0, 0, 0] as const;
/** Only says a line. */
export const LINE_TALK = [0xe0, 0, 0, 0, 0] as const;

/*
 * Test support: fake console memory on a field map in Arni, as the live pack reads it (Serge and
 * Kid in the party, a key item, a stack of Medicine, an NPC). Only tests import it.
 */
export function seedActiveFieldConsole(buildId = CC_US_CD1_BUILD) {
    const psx = consolePsx(buildId);
    psx.write(ADDR.MASTER_MODE, 1, 0xa0);
    psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.FIELD);
    psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.FIELD);
    psx.write(ADDR.DISC_NUMBER, 1, 1);
    psx.writeU32(ADDR.PLAYTIME_FRAMES, 3600);
    psx.write(ADDR.LOADED_ROOM_ID, 2, 27);
    psx.write(ADDR.TARGET_ROOM_ID, 2, 27);
    psx.write(ADDR.FIELD_SCRIPT_VARS + SCRIPT_ROOM, 2, 27);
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
    psx.write(ADDR.CHAR_STATS + STAT_REC.ELEMENT_GRID, 2, 97);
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
    const heapBase = FIELD_HEAP.entities;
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
    /* out of sight, as in a room the party has just come into */
    psx.writeU32(kidEnt + FIELD_ENTITY.FLAGS38, 0x40002c);
    /* Entity 3: visible Arni villager NPC at (120, -70, 900) */
    const npcEnt = heapBase + 3 * FIELD_ENTITY.STRIDE;
    psx.write(npcEnt + FIELD_ENTITY.POS_X_S16, 2, 120);
    psx.write(npcEnt + FIELD_ENTITY.POS_Y_S16, 2, 0x10000 - 70);
    psx.write(npcEnt + FIELD_ENTITY.POS_Z_S16, 2, 900);
    psx.write(npcEnt + FIELD_ENTITY.FACING_U16, 2, 2048);
    psx.write(npcEnt + FIELD_ENTITY.ACTOR_ID, 2, 0xffff);
    psx.writeU32(npcEnt + FIELD_ENTITY.BODY_PTR, FIELD_HEAP.body);
    psx.write(FIELD_HEAP.body + FIELD_ENTITY.BODY_BONES, 2, 22);
    psx.writeU32(ADDR.FIELD_SCRIPT_PTR, FIELD_HEAP.script);
    psx.writeBytes(FIELD_HEAP.script, roomScript([[], [], [], PERSON_TALK]));

    return psx;
}
