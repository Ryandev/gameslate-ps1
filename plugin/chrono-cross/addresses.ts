/*
 * Verified PlayStation RAM addresses and struct layouts for Chrono Cross NTSC-U:
 * - Disc 1: `SLUS-01041.3d7086f2` (`SLUS_010.41;1`)
 * - Disc 2: `SLUS-01080.3d7086f2` (`SLUS_010.80;1`)
 * Both US discs execute byte-identical `PS-X EXE` (`0x80010000..0x800A37FF`) and `.prg` overlays
 * (`field.prg`, `battle.prg`, `title.prg`, `menutest.prg`), and every global and struct offset
 * below is machine-checked against decoded MIPS instructions in `plugin/chrono-cross/addresses.test.ts`.
 */

export const ADDR = {
    /** u8: 0 = Field/World Map, 1 = Battle, 2 = In-Game Menu/Shop/Save, 3 = Title (`SLUS_010.41` `0x80020928` `lbu`) */
    SCREEN_SUBMODE: 0x8006b479,
    /** u8: Active physical disc number (1 or 2) (`SLUS_010.41` `0x8001A470` `lbu`) */
    DISC_NUMBER: 0x8006b47a,
    /** u32: 60 Hz VSync / play-time frame counter (`SLUS_010.41` `0x80022234` `sw`) */
    PLAYTIME_FRAMES: 0x8006b488,
    /** u8: Top-level engine loop mode (`high nibble`: 0=boot, 2/10=field, 5=title, 8/9=battle, `0x80019528` `lw`) */
    MASTER_MODE: 0x8006ce2c,
    /** u16: Active battle encounter / boss group ID (`SLUS_010.41` `0x80019388` `lhu`) */
    BATTLE_GROUP_ID: 0x8006ebbe,
    /** StatRec[44] (`44 * 0xCC` = `0x2310` B): persistent character stats & save base (`0x80019840` `addiu`) */
    CHAR_STATS: 0x8006ebc8,
    /** u16 (`g_script_vars[0]`): monotonic main story progress integer `SCENARIO` (`0x8004026C` `lhu`) */
    SCENARIO: 0x80070ed8,
    /** u16 (`g_script_vars[0x7E / 2]`): 0 = normal, 2 = New Game+ (`field.prg` `0x800CDFE4` `sh`) */
    NEW_GAME_PLUS_MODE: 0x80070f56,
    /** u8[8] (`u64` LE): 64-bit Key Items owned bitmask (`CHAR_STATS + 0x2710`, `0x8001B568` `sw`) */
    KEY_ITEMS_MASK: 0x800712d8,
    /** u16[384]: Equipment & Smithing Material item IDs (`CHAR_STATS + 0x2718`, `0x80019B54` `sh`) */
    ITEM_INV_IDS: 0x800712e0,
    /** u8[384]: Equipment & Smithing Material item quantities (`CHAR_STATS + 0x2A18`, `0x80019B50` `sb`) */
    ITEM_INV_QTY: 0x800715e0,
    /** u16[192]: Unallocated Element & Consumable stock IDs (`CHAR_STATS + 0x2B98`, `0x80019B80` `sh`) */
    ELEM_STOCK_IDS: 0x80071760,
    /** u8[192]: Unallocated Element & Consumable stock quantities (`CHAR_STATS + 0x2D18`, `0x80019B7C` `sb`) */
    ELEM_STOCK_QTY: 0x800718e0,
    /** u32[2] (`u64` LE): Recruited party members bitmask (`CHAR_STATS + 0x2DD8`, `0x8001B570` `sw`) */
    RECRUITED_MASK: 0x800719a0,
    /** u32: Party Gold (`G`) (`CHAR_STATS + 0x2DE0`, `0x80019BD0` `sw`, `field.prg` `0x800BB7B8` `lw`) */
    GOLD: 0x800719a8,
    /** u8[3]: Active 3-member party character slot IDs (`CHAR_STATS + 0x2DE4..0x2DE6`, `0x8001B56C` `sb`) */
    ACTIVE_PARTY: 0x800719ac,
    /** u16: Total Star Level (`1..99`; `20` in prologue) (`field.prg` `0x800CD3A0` `lh`) */
    STARS_TOTAL: 0x80071c74,
    /** u16: Unspent Summon Stars (`0..STARS_TOTAL`) (`battle.prg` `0x800B8CD8` `lh`) */
    STARS_AVAILABLE: 0x80071c76,
    /** u8[44][24]: Packed 4-bit nibble consumable element stack counts (`CHAR_STATS + 0x3374`, `0x80019BA4` `sb`) */
    GRID_CONSUMABLE_QTY: 0x80071f3c,
    /** u32[3]: Spawned field entity indices for Active Party Slots 0..2 (`SLUS_010.41` `0x8001AE04` `addiu`) */
    PARTY_ENTITY_IDX: 0x800724f0,
    /** u32: Field loop exit/transition request (`0` = active exploration, `SLUS_010.41` `0x8001AA10` `sw`) */
    FIELD_EXIT_CODE: 0x8007252c,
    /** u16: Streaming Room ID during CD load (`0xFFFF` once unpacked, `SLUS_010.41` `0x8001AC48` `sh`) */
    LOADED_ROOM_ID: 0x8007e6a8,
    /** u32[3]: Live Field party character slot IDs (`0..43` or `0xFF`, `SLUS_010.41` `0x8001AE50` & `field.prg` `0x800A91F0` `addiu`) */
    FIELD_ACTIVE_PARTY: 0x8007e6c0,
    /** u16 (low half of u32): Target Field / World-Map Room ID (`SLUS_010.41` `0x8001AA94` `sw`) */
    TARGET_ROOM_ID: 0x8007e6e8,
    /** u8: CD room I/O busy flag (`0` = idle/ready, non-zero = streaming, `SLUS_010.41` `0x8001ABFC` `lbu`) */
    ROOM_FILES_READY: 0x8007e7b8,
    /** u32: Primary overlay load slot & first-word tag (`SLUS_010.41` `0x80042AE0` data word) */
    OVERLAY_TAG: 0x800a3308,
    /** Combatant[9] (`9 * 0x438` B, valid when `OVERLAY_TAG == 8`, `battle.prg` `0x800B722C` `addiu`) */
    BATTLE_COMBATANTS: 0x800db078,
    /** u16 (valid when `OVERLAY_TAG == 8`): active battle combatant slot mask (`battle.prg` `0x800B7238` `lhu`) */
    BATTLE_SLOT_MASK: 0x800ddf40,
    /** u32 (valid when `OVERLAY_TAG == 6`): active entity count (`0x800E2508 + 0x70`, `field.prg` `0x800A7E04` `lw`) */
    FIELD_ENTITY_COUNT: 0x800e2578,
    /** u32 (valid when `OVERLAY_TAG == 6`): `FieldEntity*` array (`0x800E2508 + 0x74`, `field.prg` `0x800A599C` `lw`) */
    FIELD_ENTITY_ARRAY_PTR: 0x800e257c,
    /** u32 (valid when `OVERLAY_TAG == 6`): the room's script, as unpacked from its file: the set-up stores it (`field.prg` `0x800A60A4` `sw`), the script's own look-ups load it (`0x800B5ADC` `lw`) */
    FIELD_SCRIPT_PTR: 0x800e3a48,
    /** u8[4] (valid when `OVERLAY_TAG == 6`): open dialogue box window flags (`field.prg` `0x800CF198` `addiu`) */
    FIELD_DIALOG_OPEN: 0x800e3a04,
    /** u16 (valid when `OVERLAY_TAG == 6`): controlled entity index (`field.prg` `0x800BEACC` `sh`) */
    FIELD_CONTROLLED_ENTITY: 0x800e3cca,
    /** u32 (valid when `OVERLAY_TAG == 6`): global Field VM state bitmask (`field.prg` `0x800A7A0C` `lw`) */
    FIELD_GFLAGS: 0x800e411c,
    /** u8 (valid when `OVERLAY_TAG == 6`): `1` while in-game Party/Shop/Save sub-overlay at `0x801D2800` is open (`field.prg` `0x800A8FB8` `sb`) */
    FIELD_SUBMENU_OPEN: 0x800e41d8,
    /** u8[0x400] (valid when `OVERLAY_TAG == 6`): working copy of `g_script_vars` (`field.prg` `0x800A6468` `addiu`) */
    FIELD_SCRIPT_VARS: 0x800e57a0,
    /** u32 (valid when `SCREEN_SUBMODE == 2` or `FIELD_SUBMENU_OPEN != 0`): menu overlay load slot & tag (`field.prg` `0x800E21E4` data word) */
    MENU_OVERLAY_TAG: 0x801d2800,
} as const;

export const SCRIPT_VARS_BYTES = 0x400;

/** Byte offset in the script variables (u16) of the room whose people and camera are set up. The room's set-up
 * writes it after both (`field.prg` `0x800A6580`), so through a door it stays the old room's until they're the new one's. */
export const SCRIPT_ROOM = 6;
/** The rooms' camera, as each room's set-up copies it from the room's file (`0x800E2508 + 0x48`, `field.prg`
 * `0x800A5E4C` `sw`): s32[3], its move. Only the tests read it, to tell whose room is on the screen. */
export const FIELD_CAMERA_MOVE = 0x800e2550;

/** The script variables' bytes that hold the chests' opened bits (`end` excluded): the bytes before and after them change all the time. */
export const CC_CHESTS_SET = 'chestFlags';
export const CC_CHEST_FLAGS = { start: 128, end: 816 } as const;

export const OVERLAY = {
    BOOT: 0,
    FIELD: 6, // disc record 4 first word
    MIYATEST: 7, // disc record 5 first word
    BATTLE: 8, // disc record 6 first word
    TITLE: 9, // disc record 7 first word
} as const;

export const SUBMODE = {
    FIELD: 0,
    BATTLE: 1,
    MENU: 2,
    TITLE: 3,
} as const;

export const STAT_REC = {
    STRIDE: 0xcc, // SLUS_010.41 0x800199A8 addiu +0xCC
    COUNT: 44, // SLUS_010.41 0x800199A0 slti 44
    INNATE_COLOR: 0x01,
    MAX_HP: 0x16, // menutest.prg 0x801D7084 lh +0x16
    STRENGTH: 0x18, // menutest.prg 0x801D70B4 lbu +0x18
    RESILIENCE: 0x19, // menutest.prg 0x801D70C8 lbu +0x19
    DEXTERITY: 0x1a, // menutest.prg 0x801D70B8 lbu +0x1A
    AGILITY: 0x1b, // menutest.prg 0x801D70D4 lbu +0x1B
    MAGIC: 0x1c, // menutest.prg 0x801D70BC lbu +0x1C
    MAGIC_RES: 0x1d,
    STAMINA_REC: 0x1f,
    WEAPON_ID: 0x20, // menutest.prg 0x801D2F50 addiu +0x20
    ARMOR_ID: 0x22,
    ACCESSORY_1: 0x24,
    ACCESSORY_2: 0x26,
    ACCESSORY_3: 0x28,
    MODEL_ID: 0x2d, // menutest.prg 0x801D31CC lbu +0x2D
    ELEMENT_GRID: 0x40, // menutest.prg 0x801D339C addiu +0x40
    GRID_SLOTS: 48,
    STATUS_MASK: 0xb0,
    CURRENT_HP: 0xb8, // menutest.prg 0x801D709C lh +0xB8
} as const;

export const FIELD_ENTITY = {
    STRIDE: 0x278, // field.prg 0x800A7E50 addiu +0x278
    MAX_COUNT: 128,
    MIN_HEAP_PTR: 0x800e6970,
    MAX_HEAP_PTR: 0x801f8000,
    CUR_TRI: 0x20, // field.prg 0x800A69A4 sw +0x20
    WALK_LEVEL: 0x22,
    FLAGS38: 0x38, // field.prg 0x800A48CC sw +0x38
    /** Visible 3D actor iff `(flags38 & 0x4030) === 0` (not 0x4000 model-less, 0x0010 off, 0x0020 hidden) */
    HIDDEN_OR_CONTROLLER_MASK: 0x4030,
    /** Who the pad moves: Serge's party leader, or the boat on the World Map's sea */
    PLAYER_MOVES_BIT: 0x1, // field.prg 0x800C51FC and 0x800CD864 ori 0x1
    POS_X_S16: 0x3e, // field.prg 0x800A7828 lh +0x3E
    POS_Y_S16: 0x42, // field.prg 0x800A7834 lh +0x42
    POS_Z_S16: 0x46, // field.prg 0x800A7840 lh +0x46
    /** Its body, null without one: in every recorded snapshot, what every drawn entity has set */
    BODY_PTR: 0xd8,
    /** u16 in the body: how many bones it has, the count its model's own bone list on the disc starts with (`evidence-runs.test.ts`) */
    BODY_BONES: 0x12,
    FACING_U16: 0xfa, // field.prg 0x800A7F74 lhu +0xFA
    ACTOR_ID: 0xfe, // field.prg 0x800B0164 sh +0xFE
    NO_CONTROLLED: 0x00ff,
} as const;

/** An Element grid slot's word (u16), as the Element menu reads it */
export const GRID_WORD = {
    /** the slot isn't open yet */
    CLOSED_BIT: 0x4000, // menutest.prg 0x801E0118 andi 0x4000
    ELEMENT_ID_MASK: 0x3fff, // menutest.prg 0x801E012C andi 0x3fff
} as const;

export const BATTLE_COMBATANT = {
    STRIDE: 0x438, // battle.prg 0x800B72B8 addiu +0x438
    SLOTS: 9, // battle.prg 0x800B72B0 slti 9
    PARTY_SLOTS: 3,
    MAX_HP: 0x16, // battle.prg 0x800B9014 lhu +0x16
    CURRENT_HP: 0xb8, // battle.prg 0x800B8FF0 lhu +0xB8
    STAMINA: 0x16c, // battle.prg 0x800B7294 lh +0x16C
} as const;

export const INVENTORY_LIMITS = {
    ITEM_SLOTS: 384, // SLUS_010.41 0x80019B5C slti 384
    ELEM_STOCK_SLOTS: 192, // SLUS_010.41 0x80019B88 slti 192
    GRID_NIBBLE_BYTES_PER_CHAR: 24, // SLUS_010.41 0x80019B94 li 44*24 - 1
} as const;

/** Holds while a script's bit is set: `byte` as the scripts count them, one of `CC_CHEST_FLAGS`' own. */
export const scriptBitSet = (byte: number, mask: number) => ({
    bit: { set: CC_CHESTS_SET, index: byte - CC_CHEST_FLAGS.start, mask },
});
