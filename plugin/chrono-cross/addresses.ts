/*
 * Verified PlayStation RAM addresses and struct layouts for Chrono Cross NTSC-U:
 * - Disc 1: `SLUS-01041.3d7086f2` (`SLUS_010.41;1`)
 * - Disc 2: `SLUS-01080.3d7086f2` (`SLUS_010.80;1`)
 * Both US discs execute 100% byte-identical `PS-X EXE` (`0x80010000..0x800A37FF`) and `.prg`
 * overlays (`field.prg`, `battle.prg`, `title.prg`, `menutest.prg`), so every address below is
 * shared across Disc 1 and Disc 2.
 */

export const ADDR = {
    /** u8: 0 = Field/World Map, 1 = Battle, 2 = In-Game Menu/Shop/Save, 3 = Title Screen */
    SCREEN_SUBMODE: 0x8006b479,
    /** u8: Active physical disc number (1 or 2) (`SLUS_010.41` `0x8001A630`) */
    DISC_NUMBER: 0x8006b47a,
    /** u32: 60 Hz VSync / play-time frame counter (`SLUS_010.41` `0x8003F430`) */
    PLAYTIME_FRAMES: 0x8006b488,
    /** u8: Top-level engine loop mode (`high nibble`: 0=boot, 2/10=field, 5=title, 8/9=battle) */
    MASTER_MODE: 0x8006ce2c,
    /** u16: Active battle encounter / boss group ID (`SLUS_010.41` `0x80019388`) */
    BATTLE_GROUP_ID: 0x8006ebbe,
    /** StatRec[44] (`44 * 0xCC` = `0x2310` bytes): persistent character stats (`0x80019A3C`) */
    CHAR_STATS: 0x8006ebc8,
    /** u16 (`g_script_vars[0]`): monotonic main story progress integer `SCENARIO` (`0..215+`) */
    SCENARIO: 0x80070ed8,
    /** u16 (`g_script_vars[0x7E / 2]`): 0 = normal, 2 = New Game+ (`0x80070ED8 + 0x7E`) */
    NEW_GAME_PLUS_MODE: 0x80070f56,
    /** u8[8] (`u64` LE): 64-bit Key Items owned bitmask (`menutest.prg` `0x801F0718`) */
    KEY_ITEMS_MASK: 0x800712d8,
    /** u16[384]: Equipment & Smithing Material item IDs (`SLUS_010.41` `0x80019B50`) */
    ITEM_INV_IDS: 0x800712e0,
    /** u8[384]: Equipment & Smithing Material item quantities (`SLUS_010.41` `0x80019B54`) */
    ITEM_INV_QTY: 0x800715e0,
    /** u16[192]: Unallocated Element & Consumable stock IDs (`SLUS_010.41` `0x80019B7C`) */
    ELEM_STOCK_IDS: 0x80071760,
    /** u8[192]: Unallocated Element & Consumable stock quantities (`SLUS_010.41` `0x80019B80`) */
    ELEM_STOCK_QTY: 0x800718e0,
    /** u32[2] (`u64` LE): Recruited party members bitmask for slots 0..43 (`0x8001B570`) */
    RECRUITED_MASK: 0x800719a0,
    /** u32: Party Gold (`G`) (`SLUS_010.41` `0x80019BD0`) */
    GOLD: 0x800719a8,
    /** u8[3]: Active 3-member party character slot IDs (`0..43`, `0xFF` = empty) */
    ACTIVE_PARTY: 0x800719ac,
    /** u16: Total Star Level (`1..99`; `20` in opening dream prologue) (`0x8001A014`) */
    STARS_TOTAL: 0x80071c74,
    /** u16: Unspent Summon Stars (`0..STARS_TOTAL`) (`0x8001A010`) */
    STARS_AVAILABLE: 0x80071c76,
    /** u8[44][24]: Packed 4-bit nibble consumable element stack counts on each character's grid */
    GRID_CONSUMABLE_QTY: 0x80071f3c,
    /** u32[3]: Spawned field entity indices for Active Party Slots 0..2 (`field.prg` `0x800AA3F8`) */
    PARTY_ENTITY_IDX: 0x800724f0,
    /** u32: Field loop exit/transition request (0 = active exploration, non-zero = leaving room) */
    FIELD_EXIT_CODE: 0x8007252c,
    /** u16: Currently loaded Field / World-Map Room ID (`8..544`) (`SLUS_010.41` `0x8001AC48`) */
    LOADED_ROOM_ID: 0x8007e6a8,
    /** u16 (low half of u32): Target Field / World-Map Room ID (`SLUS_010.41` `0x8001AC24`) */
    TARGET_ROOM_ID: 0x8007e6e8,
    /** u8: Room assets ready gate (1 = loaded and active, 0 = loading/unloading) (`0x8001AD10`) */
    ROOM_FILES_READY: 0x8007e7b8,
    /** u32: Primary overlay identity tag (`0`=boot, `6`=field, `7`=miyatest, `8`=battle, `9`=title) */
    OVERLAY_TAG: 0x800a3308,
    /** Combatant[9] (`9 * 0x438` B, valid when `OVERLAY_TAG == 8`): live battle combatants */
    BATTLE_COMBATANTS: 0x800db078,
    /** u16 (valid when `OVERLAY_TAG == 8`): bitmask of active battle combatant slots `0..8` */
    BATTLE_SLOT_MASK: 0x800ddf40,
    /** u32 (valid when `OVERLAY_TAG == 6`): active entity count in current room (`1..128`) */
    FIELD_ENTITY_COUNT: 0x800e2578,
    /** u32 (valid when `OVERLAY_TAG == 6`): KSEG0 pointer to `FieldEntity[FIELD_ENTITY_COUNT]` */
    FIELD_ENTITY_ARRAY_PTR: 0x800e257c,
    /** u8[4] (valid when `OVERLAY_TAG == 6`): open dialogue box window flags */
    FIELD_DIALOG_OPEN: 0x800e3a04,
    /** u16 (valid when `OVERLAY_TAG == 6`): controlled entity index (`0x00FF` when script-locked) */
    FIELD_CONTROLLED_ENTITY: 0x800e3cca,
    /** u32 (valid when `OVERLAY_TAG == 6`): global Field VM state bitmask (`0x0002` = input lock) */
    FIELD_GFLAGS: 0x800e411c,
    /** u8[0x400] (valid when `OVERLAY_TAG == 6`): working copy of persistent `g_script_vars[0..511]` */
    FIELD_SCRIPT_VARS: 0x800e57a0,
    /** u32 (valid when `SCREEN_SUBMODE == 2`): `0x0A`=menutest, `0x0B`=namemenu, `0x0C`=shopmenu */
    MENU_OVERLAY_TAG: 0x801d2800,
} as const;

export const SCRIPT_VARS_BYTES = 0x400;

export const OVERLAY = {
    BOOT: 0,
    FIELD: 6,
    MIYATEST: 7,
    BATTLE: 8,
    TITLE: 9,
} as const;

export const SUBMODE = {
    FIELD: 0,
    BATTLE: 1,
    MENU: 2,
    TITLE: 3,
} as const;

export const STAT_REC = {
    STRIDE: 0xcc,
    COUNT: 44,
    INNATE_COLOR: 0x01,
    MAX_HP: 0x16,
    STRENGTH: 0x18,
    RESILIENCE: 0x19,
    DEXTERITY: 0x1a,
    AGILITY: 0x1b,
    MAGIC: 0x1c,
    MAGIC_RES: 0x1d,
    STAMINA_REC: 0x1f,
    WEAPON_ID: 0x20,
    ARMOR_ID: 0x22,
    ACCESSORY_1: 0x24,
    ACCESSORY_2: 0x26,
    ACCESSORY_3: 0x28,
    MODEL_ID: 0x2d,
    ELEMENT_GRID: 0x40,
    GRID_SLOTS: 48,
    STATUS_MASK: 0xb0,
    CURRENT_HP: 0xb8,
} as const;

export const FIELD_ENTITY = {
    STRIDE: 0x278,
    MAX_COUNT: 128,
    MIN_HEAP_PTR: 0x800e6970,
    MAX_HEAP_PTR: 0x801f8000,
    CUR_TRI: 0x20,
    WALK_LEVEL: 0x22,
    FLAGS38: 0x38,
    /** Visible 3D actor iff `(flags38 & 0x4030) === 0` (not 0x4000 model-less, 0x0010 off, 0x0020 hidden) */
    HIDDEN_OR_CONTROLLER_MASK: 0x4030,
    POS_X_S16: 0x3e,
    POS_Y_S16: 0x42,
    POS_Z_S16: 0x46,
    FACING_U16: 0xfa,
    ACTOR_ID: 0xfe,
    NO_CONTROLLED: 0x00ff,
} as const;

export const BATTLE_COMBATANT = {
    STRIDE: 0x438,
    SLOTS: 9,
    PARTY_SLOTS: 3,
    MAX_HP: 0x16,
    CURRENT_HP: 0xb8,
    STAMINA: 0x16c,
} as const;

export const INVENTORY_LIMITS = {
    ITEM_SLOTS: 384,
    ELEM_STOCK_SLOTS: 192,
    GRID_NIBBLE_BYTES_PER_CHAR: 24,
} as const;
