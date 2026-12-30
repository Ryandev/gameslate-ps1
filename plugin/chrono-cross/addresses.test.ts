import fs from 'node:fs';
import path from 'node:path';
import type { InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { decodeItype, itypeName, opName } from '../mips.js';
import { openPsxDisc } from '../psx-iso.js';
import {
    ADDR,
    BATTLE_COMBATANT,
    FIELD_CAMERA_MOVE,
    FIELD_ENTITY,
    GRID_WORD,
    INVENTORY_LIMITS,
    OVERLAY,
    SCRIPT_ROOM,
    STAT_REC,
} from './addresses.js';
import { openCcDiscFs } from './disc-fs.js';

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

function wordReader(bytes: Uint8Array, loadBase: number): (vram: number) => number {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return vram => {
        const off = vram - loadBase;
        if (off < 0 || off + 4 > bytes.byteLength) {
            throw new Error(`VRAM 0x${vram.toString(16)} outside 0x${loadBase.toString(16)}`);
        }
        return view.getUint32(off, true);
    };
}

/** Resolves a `lui` + load/store/`addiu` pair into the 32-bit KSEG0 global address it targets. */
function resolveGlobalPair(
    readWord: (vram: number) => number,
    luiAt: number,
    useAt: number,
    expectedOp: string,
): number {
    const luiW = readWord(luiAt);
    const useW = readWord(useAt);
    expect(opName(luiW), `lui @ 0x${luiAt.toString(16)}`).toBe('lui');
    expect(opName(useW), `${expectedOp} @ 0x${useAt.toString(16)}`).toBe(expectedOp);
    const lui = decodeItype(luiW);
    const use = decodeItype(useW);
    return (((lui.imm & 0xffff) << 16) + use.imm) >>> 0;
}

describe('Chrono Cross RAM addresses & struct offsets vs decoded disc instructions', () => {
    const cd1Path = process.env.CC_CD1_ROM;

    it('keeps save-struct array bounds and strides internally consistent', () => {
        expect(ADDR.CHAR_STATS + STAT_REC.COUNT * STAT_REC.STRIDE).toBeLessThanOrEqual(
            ADDR.SCENARIO,
        );
        expect(ADDR.ITEM_INV_IDS + INVENTORY_LIMITS.ITEM_SLOTS * 2).toBe(ADDR.ITEM_INV_QTY);
        expect(ADDR.ITEM_INV_QTY + INVENTORY_LIMITS.ITEM_SLOTS).toBe(ADDR.ELEM_STOCK_IDS);
        expect(ADDR.ELEM_STOCK_IDS + INVENTORY_LIMITS.ELEM_STOCK_SLOTS * 2).toBe(
            ADDR.ELEM_STOCK_QTY,
        );
    });

    it.runIf(Boolean(cd1Path))(
        'verifies every ADDR global and STAT_REC / FIELD_ENTITY / BATTLE_COMBATANT offset in SLUS_010.41 and overlays',
        () => {
            const disc = openPsxDisc(fileInput(cd1Path ?? ''));
            if (!disc) throw new Error('failed to open CC_CD1_ROM');
            const fsView = openCcDiscFs(disc);

            const fieldBytes = fsView.readRecord(4);
            const miyatestBytes = fsView.readRecord(5);
            const battleBytes = fsView.readRecord(6);
            const titleBytes = fsView.readRecord(7);
            const namemenuBytes = fsView.readRecord(38);
            const menutestBytes = fsView.readRecord(40);
            if (
                !fieldBytes ||
                !miyatestBytes ||
                !battleBytes ||
                !titleBytes ||
                !namemenuBytes ||
                !menutestBytes
            ) {
                throw new Error('missing Chrono Cross overlay records on disc');
            }

            /* `disc.exe.bytes` begins with the 0x800-byte "PS-X EXE" header; code loads at `loadAddress`. */
            const exeWord = wordReader(disc.exe.bytes.subarray(0x800), disc.exe.loadAddress);
            const fieldWord = wordReader(fieldBytes, ADDR.OVERLAY_TAG);
            const battleWord = wordReader(battleBytes, ADDR.OVERLAY_TAG);
            const menuWord = wordReader(menutestBytes, ADDR.MENU_OVERLAY_TAG);

            /* 1. Overlay load addresses and first-word identity tags */
            expect(exeWord(0x80042ae0)).toBe(ADDR.OVERLAY_TAG);
            expect(fieldWord(0x800e21e4)).toBe(ADDR.MENU_OVERLAY_TAG);
            expect(fieldWord(ADDR.OVERLAY_TAG)).toBe(OVERLAY.FIELD);
            expect( wordReader(miyatestBytes, ADDR.OVERLAY_TAG)(ADDR.OVERLAY_TAG) ).toBe(
                OVERLAY.MIYATEST,
            );
            expect(battleWord(ADDR.OVERLAY_TAG)).toBe(OVERLAY.BATTLE);
            expect(wordReader(titleBytes, ADDR.OVERLAY_TAG)(ADDR.OVERLAY_TAG)).toBe(OVERLAY.TITLE);
            expect(menuWord(ADDR.MENU_OVERLAY_TAG)).toBe(0x0a);
            expect(wordReader(namemenuBytes, ADDR.MENU_OVERLAY_TAG)(ADDR.MENU_OVERLAY_TAG)).toBe(
                0x0b,
            );

            /* 2. Direct `lui` + load/store/`addiu` globals across SLUS_010.41, field.prg, and battle.prg */
            const directPairs: ReadonlyArray<
                readonly [string, (v: number) => number, number, number, string, number]
            > = [
                ['SCREEN_SUBMODE', exeWord, 0x80020924, 0x80020928, 'lbu', ADDR.SCREEN_SUBMODE],
                ['DISC_NUMBER', exeWord, 0x8001a46c, 0x8001a470, 'lbu', ADDR.DISC_NUMBER],
                ['PLAYTIME_FRAMES', exeWord, 0x8002222c, 0x80022234, 'sw', ADDR.PLAYTIME_FRAMES],
                ['MASTER_MODE', exeWord, 0x80019520, 0x80019528, 'lw', ADDR.MASTER_MODE],
                ['BATTLE_GROUP_ID', exeWord, 0x80019384, 0x80019388, 'lhu', ADDR.BATTLE_GROUP_ID],
                ['CHAR_STATS', exeWord, 0x8001983c, 0x80019840, 'addiu', ADDR.CHAR_STATS],
                ['SCENARIO', exeWord, 0x80040268, 0x8004026c, 'lhu', ADDR.SCENARIO],
                ['PARTY_ENTITY_IDX', exeWord, 0x8001ae00, 0x8001ae04, 'addiu', ADDR.PARTY_ENTITY_IDX],
                ['FIELD_EXIT_CODE', exeWord, 0x8001aa04, 0x8001aa10, 'sw', ADDR.FIELD_EXIT_CODE],
                ['LOADED_ROOM_ID', exeWord, 0x8001ac30, 0x8001ac48, 'sh', ADDR.LOADED_ROOM_ID],
                ['FIELD_ACTIVE_PARTY', exeWord, 0x8001ae4c, 0x8001ae50, 'addiu', ADDR.FIELD_ACTIVE_PARTY],
                ['FIELD_ACTIVE_PARTY (field.prg)', fieldWord, 0x800a91ec, 0x800a91f0, 'addiu', ADDR.FIELD_ACTIVE_PARTY],
                ['TARGET_ROOM_ID', exeWord, 0x8001aa88, 0x8001aa94, 'sw', ADDR.TARGET_ROOM_ID],
                ['ROOM_FILES_READY', exeWord, 0x8001abf8, 0x8001abfc, 'lbu', ADDR.ROOM_FILES_READY],
                ['NEW_GAME_PLUS_MODE', fieldWord, 0x800cdfdc, 0x800cdfe4, 'sh', ADDR.NEW_GAME_PLUS_MODE],
                ['ELEM_STOCK_IDS', fieldWord, 0x800dd264, 0x800dd268, 'addiu', ADDR.ELEM_STOCK_IDS],
                ['GOLD', fieldWord, 0x800bb7b4, 0x800bb7b8, 'lw', ADDR.GOLD],
                ['STARS_TOTAL', fieldWord, 0x800cd39c, 0x800cd3a0, 'lh', ADDR.STARS_TOTAL],
                ['STARS_AVAILABLE', battleWord, 0x800b8ccc, 0x800b8cd8, 'lh', ADDR.STARS_AVAILABLE],
                ['BATTLE_COMBATANTS', battleWord, 0x800b7224, 0x800b722c, 'addiu', ADDR.BATTLE_COMBATANTS],
                ['BATTLE_SLOT_MASK', battleWord, 0x800b7234, 0x800b7238, 'lhu', ADDR.BATTLE_SLOT_MASK],
                ['FIELD_ENTITY_ARRAY_PTR', fieldWord, 0x800a5988, 0x800a599c, 'lw', ADDR.FIELD_ENTITY_ARRAY_PTR],
                ['FIELD_DIALOG_OPEN', fieldWord, 0x800cf194, 0x800cf198, 'addiu', ADDR.FIELD_DIALOG_OPEN],
                ['FIELD_CONTROLLED_ENTITY', fieldWord, 0x800beabc, 0x800beacc, 'sh', ADDR.FIELD_CONTROLLED_ENTITY],
                ['FIELD_GFLAGS', fieldWord, 0x800a7a08, 0x800a7a0c, 'lw', ADDR.FIELD_GFLAGS],
                ['FIELD_SUBMENU_OPEN', fieldWord, 0x800a8fb0, 0x800a8fb8, 'sb', ADDR.FIELD_SUBMENU_OPEN],
                ['FIELD_SCRIPT_VARS', fieldWord, 0x800a6464, 0x800a6468, 'addiu', ADDR.FIELD_SCRIPT_VARS],
            ];
            for (const [name, reader, luiAt, useAt, op, expected] of directPairs) {
                expect(resolveGlobalPair(reader, luiAt, useAt, op), name).toBe(expected);
            }

            /* 3. Save-struct globals indexed off CHAR_STATS (`0x8006EBC8`) in SLUS_010.41 new-game init */
            expect(resolveGlobalPair(exeWord, 0x80019b40, 0x80019b44, 'addiu')).toBe(
                ADDR.CHAR_STATS,
            );
            const saveStructOffsets: ReadonlyArray<readonly [string, number, string, number]> = [
                ['ITEM_INV_QTY', 0x80019b50, 'sb', ADDR.ITEM_INV_QTY],
                ['ITEM_INV_IDS', 0x80019b54, 'sh', ADDR.ITEM_INV_IDS],
                ['ELEM_STOCK_QTY', 0x80019b7c, 'sb', ADDR.ELEM_STOCK_QTY],
                ['ELEM_STOCK_IDS', 0x80019b80, 'sh', ADDR.ELEM_STOCK_IDS],
                ['GRID_CONSUMABLE_QTY', 0x80019ba4, 'sb', ADDR.GRID_CONSUMABLE_QTY],
                ['GOLD', 0x80019bd0, 'sw', ADDR.GOLD],
                ['KEY_ITEMS_MASK', 0x8001b568, 'sw', ADDR.KEY_ITEMS_MASK],
                ['ACTIVE_PARTY', 0x8001b56c, 'sb', ADDR.ACTIVE_PARTY],
                ['RECRUITED_MASK', 0x8001b570, 'sw', ADDR.RECRUITED_MASK],
            ];
            for (const [name, at, op, expectedAddr] of saveStructOffsets) {
                const w = exeWord(at);
                expect(opName(w), name).toBe(op);
                expect((ADDR.CHAR_STATS + decodeItype(w).imm) >>> 0, name).toBe(expectedAddr);
            }

            /* An entity's "the pad moves it" bit, and a grid slot's closed bit and Element id */
            for (const [name, word, mask] of [
                ['ori', fieldWord(0x800c51fc), FIELD_ENTITY.PLAYER_MOVES_BIT],
                ['ori', fieldWord(0x800cd864), FIELD_ENTITY.PLAYER_MOVES_BIT],
                ['andi', menuWord(0x801e0118), GRID_WORD.CLOSED_BIT],
                ['andi', menuWord(0x801e012c), GRID_WORD.ELEMENT_ID_MASK],
            ] as const)
                expect([opName(word), decodeItype(word).imm]).toEqual([name, mask]);

            /* Inventory loop bounds in SLUS_010.41 */
            expect([itypeName(exeWord(0x80019b5c)), decodeItype(exeWord(0x80019b5c)).imm]).toEqual([
                'slti',
                INVENTORY_LIMITS.ITEM_SLOTS,
            ]);
            expect([itypeName(exeWord(0x80019b88)), decodeItype(exeWord(0x80019b88)).imm]).toEqual([
                'slti',
                INVENTORY_LIMITS.ELEM_STOCK_SLOTS,
            ]);
            expect([itypeName(exeWord(0x80019b94)), decodeItype(exeWord(0x80019b94)).imm]).toEqual([
                'li',
                STAT_REC.COUNT * INVENTORY_LIMITS.GRID_NIBBLE_BYTES_PER_CHAR - 1,
            ]);

            /* 4. FIELD_ENTITY_COUNT (`0x800E2508 + 0x70`) & FIELD_ENTITY_ARRAY_PTR (`+ 0x74`) */
            const entBase = resolveGlobalPair(fieldWord, 0x800a7dfc, 0x800a7e00, 'addiu');
            expect(opName(fieldWord(0x800a7e04))).toBe('lw');
            expect((entBase + decodeItype(fieldWord(0x800a7e04)).imm) >>> 0).toBe(
                ADDR.FIELD_ENTITY_COUNT,
            );
            expect(opName(fieldWord(0x800a7e24))).toBe('lw');
            expect((entBase + decodeItype(fieldWord(0x800a7e24)).imm) >>> 0).toBe(
                ADDR.FIELD_ENTITY_ARRAY_PTR,
            );

            /* The room's set-up: the new entities' count, the camera's move, the variables cleared, and only then the
             * room's own number, by the routine that stores variable `a0` (a byte offset) */
            const setUpBase = ADDR.FIELD_ENTITY_COUNT - 0x70;
            const storesAt = (at: number) => [opName(fieldWord(at)), (setUpBase + decodeItype(fieldWord(at)).imm) >>> 0];
            expect(storesAt(0x800a5e4c)).toEqual(['sw', FIELD_CAMERA_MOVE]);
            expect(storesAt(0x800a5f0c)).toEqual(['sw', ADDR.FIELD_ENTITY_COUNT]);
            expect(resolveGlobalPair(fieldWord, 0x800a6464, 0x800a6468, 'addiu')).toBe(ADDR.FIELD_SCRIPT_VARS);
            expect(resolveGlobalPair(fieldWord, 0x800a6578, 0x800a657c, 'lw')).toBe(ADDR.TARGET_ROOM_ID);
            const setVariable = ((0x80000000 | ((fieldWord(0x800a6580) & 0x03ffffff) * 4)) >>> 0);
            expect(opName(fieldWord(0x800a6580))).toBe('jal');
            expect([itypeName(fieldWord(0x800a6584)), decodeItype(fieldWord(0x800a6584)).imm]).toEqual(['li', SCRIPT_ROOM]);
            expect(resolveGlobalPair(fieldWord, setVariable + 4, setVariable + 8, 'addiu')).toBe(ADDR.FIELD_SCRIPT_VARS);

            /* 5. Struct strides, counts, and field offsets (`STAT_REC`, `FIELD_ENTITY`, `BATTLE_COMBATANT`) */
            const fieldOffsets: ReadonlyArray<
                readonly [string, (v: number) => number, number, string, number]
            > = [
                ['STAT_REC.COUNT', exeWord, 0x800199a0, 'slti', STAT_REC.COUNT],
                ['STAT_REC.STRIDE', exeWord, 0x800199a8, 'addiu', STAT_REC.STRIDE],
                ['STAT_REC.MAX_HP', menuWord, 0x801d7084, 'lh', STAT_REC.MAX_HP],
                ['STAT_REC.CURRENT_HP', menuWord, 0x801d709c, 'lh', STAT_REC.CURRENT_HP],
                ['STAT_REC.STRENGTH', menuWord, 0x801d70b4, 'lbu', STAT_REC.STRENGTH],
                ['STAT_REC.RESILIENCE', menuWord, 0x801d70c8, 'lbu', STAT_REC.RESILIENCE],
                ['STAT_REC.DEXTERITY', menuWord, 0x801d70b8, 'lbu', STAT_REC.DEXTERITY],
                ['STAT_REC.AGILITY', menuWord, 0x801d70d4, 'lbu', STAT_REC.AGILITY],
                ['STAT_REC.MAGIC', menuWord, 0x801d70bc, 'lbu', STAT_REC.MAGIC],
                ['STAT_REC.WEAPON_ID', menuWord, 0x801d2f50, 'addiu', STAT_REC.WEAPON_ID],
                ['STAT_REC.MODEL_ID', menuWord, 0x801d31cc, 'lbu', STAT_REC.MODEL_ID],
                ['STAT_REC.ELEMENT_GRID', menuWord, 0x801d339c, 'addiu', STAT_REC.ELEMENT_GRID],
                ['FIELD_ENTITY.STRIDE', fieldWord, 0x800a7e50, 'addiu', FIELD_ENTITY.STRIDE],
                ['FIELD_ENTITY.CUR_TRI', fieldWord, 0x800a69a4, 'sw', FIELD_ENTITY.CUR_TRI],
                ['FIELD_ENTITY.FLAGS38', fieldWord, 0x800a48cc, 'sw', FIELD_ENTITY.FLAGS38],
                ['FIELD_ENTITY.POS_X_S16', fieldWord, 0x800a7828, 'lh', FIELD_ENTITY.POS_X_S16],
                ['FIELD_ENTITY.POS_Y_S16', fieldWord, 0x800a7834, 'lh', FIELD_ENTITY.POS_Y_S16],
                ['FIELD_ENTITY.POS_Z_S16', fieldWord, 0x800a7840, 'lh', FIELD_ENTITY.POS_Z_S16],
                ['FIELD_ENTITY.FACING_U16', fieldWord, 0x800a7f74, 'lhu', FIELD_ENTITY.FACING_U16],
                ['FIELD_ENTITY.ACTOR_ID', fieldWord, 0x800b0164, 'sh', FIELD_ENTITY.ACTOR_ID],
                ['BATTLE_COMBATANT.SLOTS', battleWord, 0x800b72b0, 'slti', BATTLE_COMBATANT.SLOTS],
                ['BATTLE_COMBATANT.STRIDE', battleWord, 0x800b72b8, 'addiu', BATTLE_COMBATANT.STRIDE],
                ['BATTLE_COMBATANT.MAX_HP', battleWord, 0x800b9014, 'lhu', BATTLE_COMBATANT.MAX_HP],
                ['BATTLE_COMBATANT.CURRENT_HP', battleWord, 0x800b8ff0, 'lhu', BATTLE_COMBATANT.CURRENT_HP],
                ['BATTLE_COMBATANT.STAMINA', battleWord, 0x800b7294, 'lh', BATTLE_COMBATANT.STAMINA],
            ];
            for (const [label, reader, at, op, expectedImm] of fieldOffsets) {
                const w = reader(at);
                expect([opName(w), decodeItype(w).imm], label).toEqual([op, expectedImm]);
            }
        },
    );
});
