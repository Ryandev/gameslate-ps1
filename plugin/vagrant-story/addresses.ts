/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
/*
 * Verified US PlayStation RAM addresses and struct offsets for Vagrant Story (`SLUS-01040.130240e8`),
 * derived from `ser-pounce/rood-reverse` (CC0-1.0) and verified byte-for-byte against `SLUS_010.40`
 * and `BATTLE/BATTLE.PRG`.
 */

export const VS_US_BUILD = 'SLUS-01040.130240e8';

export const VS_ADDR = {
    /** vs_main_actions[256] (`256 * 52` B): `+0x02` `(b>>1)&7` type, `+0x0D` bit 7 (`0x80`) unlocked */
    MAIN_ACTIONS: 0x8004b9dc,
    /** u8[1024] (512 `(zndId, mapId)` pairs): maps `(zndId, mapId)` -> `mpdId` (`0..511`) */
    LOCATION_ZONE_MAP_IDS: 0x8004f0cc,
    /** s32: 0=New Game, 1=Continue init, 3=Attract Demo 1, 4=Attract Demo 2, 5=Active Continue */
    START_STATE: 0x80050470,
    /** s32: 1 while `BATTLE.PRG` is active, 0 in boot / `TITLE.PRG` / `ENDING.PRG` */
    IN_GAME: 0x8005e240,
    /** u16: Highest combat chain streak achieved (`vs_main_scoredata + 0x84`) */
    MAX_CHAIN: 0x8005ff24,
    /** u32: Visited room count (`409` = 100% map completion) (`vs_main_scoredata + 0x90`) */
    MAP_COMPLETION: 0x8005ff30,
    /** u32: Opened treasure chest count (`vs_main_scoredata + 0x94`) */
    OPENED_CHEST_COUNT: 0x8005ff34,
    /** u32[26]: 832-bit defeated monster/boss `subType` bitset (`vs_main_scoredata + 0x98`) */
    ENEMY_KILL_FLAGS: 0x8005ff38,
    /** u8[4]: Play time clock (`+0`=frames 0..59, `+1`=seconds, `+2`=minutes, `+3`=hours) */
    GAMETIME: 0x80061074,
    /** u8: Game Over flag inside `vs_main_stateFlags` (`0x80061598 + 0xA4`) */
    GAME_OVER_FLAG: 0x8006163c,
    /** u8[8]: All 8 Keys obtained (`0x80061598 + 0x380`, Bronze..Chest Key) */
    KEYS_OBTAINED: 0x80061918,
    /** u8[24]: All 24 Sigils obtained/used (`0x80061598 + 0x388`, Chamomile..Mandrake) */
    SIGILS_OBTAINED: 0x80061920,
    /** u8[64]: Per-chest opened flags (`0x80061598 + 0x3C0`) */
    CHESTS_OPENED: 0x80061958,
    /** u16/u8/s8[64][4]: Resident misc item bag (`u16 itemId, u8 count, s8 index`) */
    INVENTORY_MISC: 0x80060f68,
    /** u32: Overlay Slot 0 first word (`0x8006C684`=BATTLE, `0x30307562`=TITLE, `0x80069794`=ENDING) */
    SLOT0_SIGNATURE: 0x80068800,
    /** s32 (valid in `BATTLE.PRG`): active Zone ID (`0..255`) */
    ZONE_ZND_ID: 0x800f1880,
    /** s32 (valid in `BATTLE.PRG`): active 0-based MPD index inside the Zone */
    ZONE_MAP_ID: 0x800f18b4,
    /** s32 (valid in `BATTLE.PRG`): active Lea Monde Area `sceneId` (`0..30`) */
    ZONE_SCENE_ID: 0x800f18e8,
    /** u32[16] (valid in `BATTLE.PRG`): `Actor*` pointer table (slot 0 = Ashley, 1..15 = room actors) */
    BATTLE_ACTORS: 0x800f1928,
    /** u32 (valid in `BATTLE.PRG`): gameplay state (`1`=free-roam, `2`=combat sphere, `3`=cutscene, `4`=menu) */
    BATTLE_MODE: 0x800f196c,
    /** u32 (valid in `BATTLE.PRG`): `Actor*` pointer to Ashley Riot (`== BATTLE_ACTORS[0]`) */
    ASHLEY_ACTOR_PTR: 0x800f19fc,
    /** u8 (valid in `BATTLE.PRG`): `1` when current `.MPD` room is allocated and parsed in RAM */
    ROOM_LOADED: 0x800f1bf8,
    /** u32[16] (valid in `BATTLE.PRG`): 3D `EntityBase*` character pointer array */
    ENTITY_PTRS: 0x800f4538,
} as const;

export const VS_EXE_ZONE_MAP_FILE_OFFSET = 0x3f8cc;

export const VS_SLOT0 = {
    BATTLE_PRG: 0x8006c684,
    TITLE_PRG: 0x30307562,
    ENDING_PRG: 0x80069794,
} as const;

export const VS_START_STATE = {
    NEW_GAME: 0,
    CONTINUE_INIT: 1,
    ATTRACT_DEMO_1: 3,
    ATTRACT_DEMO_2: 4,
    CONTINUE_ACTIVE: 5,
} as const;

export const VS_BATTLE_MODE = {
    INIT: 0,
    FREE_ROAM: 1,
    COMBAT_TARGET: 2,
    CUTSCENE: 3,
    MAIN_MENU: 4,
    QUICK_MENU: 5,
    SHORTCUT_MENU: 6,
    FREE_LOOK: 7,
    CAMERA_TRANSITION_A: 8,
    CAMERA_TRANSITION_B: 9,
    DRAW_SHEATHE: 10,
    PROMPT: 11,
    GAME_OVER: 12,
} as const;

export const VS_ACTOR = {
    SIZE: 0x50,
    SUB_TYPE: 0x1a,
    ROLE: 0x1c,
    WEAPON_DRAWN: 0x20,
    WEAPON_CATEGORY: 0x25,
    DEFEATED: 0x28,
    STATS_PTR: 0x3c,
    ENTITY_PTR: 0x44,
    ROLE_ASHLEY: 0x01,
    ROLE_NPC: 0x02,
    ROLE_ENEMY_MASK: 0x0c,
} as const;

export const VS_ENTITY = {
    SIZE: 0x6c,
    POS_X: 0x1c,
    POS_Y: 0x1e,
    POS_Z: 0x20,
    FACING: 0x26,
} as const;

export const VS_STATS = {
    HEADER_READ_BYTES: 0x200,
    NAME: 0x00,
    CURRENT_HP: 0x18,
    MAX_HP: 0x1a,
    CURRENT_MP: 0x1c,
    MAX_MP: 0x1e,
    RISK: 0x20,
    TOTAL_STR: 0x24,
    TOTAL_INT: 0x28,
    TOTAL_AGL: 0x2c,
    WEAPON_NAME: 0x3c,
    WEAPON_CUR_PP: 0x3c + 0x110,
    WEAPON_MAX_PP: 0x3c + 0x112,
    WEAPON_CUR_DP: 0x3c + 0x114,
    WEAPON_MAX_DP: 0x3c + 0x116,
} as const;

export const VS_ACTIONS = {
    COUNT: 256,
    STRIDE: 52,
    TYPE_BYTE: 0x02,
    UNLOCKED_BYTE: 0x0d,
    UNLOCKED_MASK: 0x80,
    TYPE_SPELL: 1,
    TYPE_BATTLE_ABILITY: 2,
    TYPE_BREAK_ART: 3,
} as const;

export const VS_HEAP_MIN = 0x80060000;
export const VS_HEAP_MAX = 0x801fe000;
