/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
/*
 * Verified US PlayStation RAM addresses and struct offsets for Vagrant Story (`SLUS-01040.130240e8`),
 * derived from `ser-pounce/rood-reverse` (CC0-1.0, `tools/vs-addresses.json` probed by `clang-18`)
 * and verified against `SLUS_010.40`, `BATTLE/BATTLE.PRG`, and `MENU/MENU9.PRG`.
 */

export const VS_US_BUILD = 'SLUS-01040.130240e8';

/** Base `.bss` address of `vs_Scoredata vs_main_scoredata` (`SLUS_010.40` / `MENU9.PRG` `0x8006C028`). */
export const VS_SCOREDATA_BASE = 0x8005fea0;
/** Base `.bss` address of `vs_Flags vs_main_stateFlags` (`BATTLE.PRG` `0x8008AAA8`). */
export const VS_STATE_FLAGS_BASE = 0x80061598;

export const VS_ADDR = {
    /** `vs_Action vs_main_actions[256]` (`256 * 0x34` B, `SLUS_010.40` `0x80042D18`) */
    MAIN_ACTIONS: 0x8004b9dc,
    /** `u_char vs_main_locationZoneMapIds[1024]` (512 `(zndId, mapId)` pairs, `BATTLE.PRG` `0x8007C6B0`) */
    LOCATION_ZONE_MAP_IDS: 0x8004f0cc,
    /** `int vs_main_startState`: 0=New Game, 1=Continue init, 3=Demo 1, 4=Demo 2, 5=Active (`0x800424BC`) */
    START_STATE: 0x80050470,
    /** `int inGame`: 1 while `BATTLE.PRG` is active, 0 in boot / `TITLE.PRG` / `ENDING.PRG` (`0x800424EC`) */
    IN_GAME: 0x8005e240,
    /** `u_short vs_main_scoredata.maxChain` (`vs_Scoredata + 0x88`, `MENU9.PRG` `+0x55B4`) */
    MAX_CHAIN: 0x8005ff28,
    /** `u_int vs_main_scoredata.openedChestCount` (`vs_Scoredata + 0x98`, `MENU9.PRG` `+0xAE8`): the
     * best of every game played, so it isn't shown; the count of this one is `chestsOpened`'s */
    OPENED_CHEST_COUNT: 0x8005ff38,
    /** `int vs_main_scoredata.enemyKillFlags[26]` (`vs_Scoredata + 0x9C`, 832-bit `subType` mask) */
    ENEMY_KILL_FLAGS: 0x8005ff3c,
    /** `vs_MapStatus vs_main_mapStatus`: `int roomFlags[16]` (bit = `mpdId`), `int areaFlags[2]` (bit = `sceneId`) (`MENU9.PRG` `+0x9C8`) */
    MAP_STATUS: 0x8005ffd8,
    /** `vs_ArtsStatus vs_main_artsStatus` (`MENU1.PRG` `+0x15C`) */
    ARTS_STATUS: 0x80060040,
    /** `vs_Gametime vs_main_gametime` (`u8[4]`: `+0`=frames, `+1`=s, `+2`=m, `+3`=h, `0x80042654`) */
    GAMETIME: 0x80061074,
    /** `char vs_main_stateFlags.unk80[..]` (`vs_Flags + 0x80`): how far the story is, and the fights
     * won this game (`VS_STORY`) */
    STORY_FLAGS: 0x80061618,
    /** `char vs_main_stateFlags.gameOver` (`vs_Flags + 0xA4`) */
    GAME_OVER_FLAG: 0x8006163c,
    /** `char vs_main_stateFlags.bronzeKeyObtained..chestKeyObtained` (`vs_Flags + 0x380`, `u8[8]`) */
    KEYS_OBTAINED: 0x80061918,
    /** `char vs_main_stateFlags.chamomileSigilUsed..mandrakeSigilUsed` (`vs_Flags + 0x388`, `u8[24]`) */
    SIGILS_OBTAINED: 0x80061920,
    /** `char vs_main_stateFlags.chestsOpened[64]` (`vs_Flags + 0x3C0`, `u8[64]`) */
    CHESTS_OPENED: 0x80061958,
    /** `u32` Overlay Slot 0 first word (`0x8006C684`=BATTLE, `0x30307562`=TITLE, `0x80069794`=ENDING) */
    SLOT0_SIGNATURE: 0x80068800,
    /** `int zoneContext.zndId` (`ZoneContext + 0x00` in `BATTLE.PRG`) */
    ZONE_ZND_ID: 0x800f1880,
    /** `int zoneContext.mapId` (`ZoneContext + 0x34` in `BATTLE.PRG`) */
    ZONE_MAP_ID: 0x800f18b4,
    /** `D_800F18E8_t D_800F18E8` (`u16` bits `0..9` `unk0_0` = Lea Monde `sceneId` `0..30`, `0x80042D8C`) */
    ZONE_SCENE_ID: 0x800f18e8,
    /** `Actor* vs_battle_actors[16]` (slot 0 = Ashley, 1..15 = room actors, `BATTLE.PRG`) */
    BATTLE_ACTORS: 0x800f1928,
    /** `u32` `BATTLE.PRG` gameplay mode (`1`=free-roam, `2`=combat sphere, `3`=cutscene, `5`=menu, `0x8006E170`) */
    BATTLE_MODE: 0x800f196c,
    /** `Actor* vs_battle_characterState` (pointer to Ashley Riot, `SLUS_010.40` `0x80042E08`) */
    ASHLEY_ACTOR_PTR: 0x800f19fc,
    /** `u8 vs_battle_roomData` (`1` when current `.MPD` room is allocated in RAM, `BATTLE.PRG` `0x8008A9E0`) */
    ROOM_LOADED: 0x800f1bf8,
    /** `D_800F4538_t* D_800F4538[17]` (`EntityBase` character pointer array, `BATTLE.PRG` `0x8009AC2C`) */
    ENTITY_PTRS: 0x800f4538,
} as const;

export const VS_EXE_ZONE_MAP_FILE_OFFSET = 0x3f8cc;
/** `vs_main_actions` in `SLUS_010.40` (its names are the spells', arts' and abilities') */
export const VS_EXE_ACTIONS_FILE_OFFSET = 0x3c1dc;
/** `u_short vs_main_artsPointsRequirements[10][4]` in `SLUS_010.40` */
export const VS_EXE_ARTS_POINTS_FILE_OFFSET = 0x405e4;
/** `u_char vs_mainMenu_miscItemToActionMap[]` in `MENU/MAINMENU.PRG`, by item id less 323 */
export const VS_MAINMENU_ITEM_ACTIONS_OFFSET = 0x8a14;
/** `int vs_battle_mapCompletionFlags[16]` in `BATTLE/BATTLE.PRG` */
export const VS_BATTLE_COMPLETION_FLAGS_OFFSET = 0x7fd08;

/** `vs_MapStatus` (`gameState.h`). */
export const VS_MAP_STATUS = {
    SIZE: 0x48,
    ROOM_BYTES: 0x40, // vs_MapStatus.roomFlags
    AREA_FLAGS: 0x40, // vs_MapStatus.areaFlags
} as const;

/** `vs_ArtsStatus` (`gameState.h`). */
export const VS_ARTS_STATUS = {
    SIZE: 0x24,
    KILLS: 0x0c, // vs_ArtsStatus.kills.weaponCategories
    CATEGORIES: 10,
} as const;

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

/**
 * The bytes of `vs_Flags` the disc's own scripts keep the story in, as offsets in `vs_Flags`. The
 * decomp leaves them unnamed; every script on the disc that sets or tests them was read
 * (2026-12-28). All start a new game at 0, New Game+ too.
 */
export const VS_STORY = {
    FIRST: 0x80,
    BYTES: 0xb0,
    /** 1 in the first room to 83 in the last fight */
    PROGRESS: 0x82,
    /** 1 after the Wine Cellar's lever to 38 inside the cathedral: the story's fights and roads */
    ROUTE: 0xbb,
} as const;

/** 1, 5 and 7 were read beside the screen on three shared saves (2026-12-28). */
export const VS_BATTLE_MODE = {
    INIT: 0,
    FREE_ROAM: 1,
    COMBAT_TARGET: 2,
    CUTSCENE: 3,
    /** set by an action's effect */
    ACTION_EFFECT: 4,
    /** the Triangle menu and every page under it */
    MENU: 5,
    SHORTCUT_MENU: 6,
    FREE_LOOK: 7,
    CAMERA_TRANSITION_A: 8,
    CAMERA_TRANSITION_B: 9,
    DRAW_SHEATHE: 10,
    PROMPT: 11,
    GAME_OVER: 12,
} as const;

/** `struct Actor` (`src/BATTLE/BATTLE.PRG/actor.h`, `sizeof(Actor) == 0x50`). */
export const VS_ACTOR = {
    SIZE: 0x50,
    SUB_TYPE: 0x1a, // Actor.subType
    ROLE: 0x1c, // Actor.role
    WEAPON_DRAWN: 0x20, // Actor.weaponDrawn
    WEAPON_CATEGORY: 0x25, // Actor.equippedWeaponCategory
    DEFEATED: 0x28, // Actor.defeated
    STATS_PTR: 0x3c, // Actor.stats
    ENTITY_PTR: 0x44, // Actor.unk44
    ROLE_ASHLEY: 0x01, // actorRoleAshley
    ROLE_NPC: 0x02, // actorRoleFriendly
    ROLE_ENGAGED: 0x04, // actorRoleEngagedEnemy
    ROLE_ENEMY_MASK: 0x0c, // actorRoleEngagedEnemy | actorRoleDisengagedEnemy
} as const;

/** `EntityBase` (`src/BATTLE/BATTLE.PRG/entity.h`, `sizeof(EntityBase) == 0x6C`). */
export const VS_ENTITY = {
    SIZE: 0x6c,
    POS_X: 0x1c, // EntityBase.position.vx
    POS_Y: 0x1e, // EntityBase.position.vy
    POS_Z: 0x20, // EntityBase.position.vz
    FACING: 0x26, // EntityBase.facing
} as const;

/** `vs_ActorStats` (`actor.h`) + embedded `vs_UiWeapon weapon` (`uiEquipment.h`) at `+0x3C`. */
export const VS_STATS = {
    HEADER_READ_BYTES: 0x200,
    NAME: 0x00, // vs_ActorStats.name
    CURRENT_HP: 0x18, // vs_ActorStats.currentHP
    MAX_HP: 0x1a, // vs_ActorStats.maxHP
    CURRENT_MP: 0x1c, // vs_ActorStats.currentMP
    MAX_MP: 0x1e, // vs_ActorStats.maxMP
    RISK: 0x20, // vs_ActorStats.risk
    TOTAL_STR: 0x24, // vs_ActorStats.totalStrength
    TOTAL_INT: 0x28, // vs_ActorStats.totalIntelligence
    TOTAL_AGL: 0x2c, // vs_ActorStats.totalAgility
    WEAPON_NAME: 0x3c, // vs_ActorStats.weapon.name
    WEAPON_CUR_PP: 0x3c + 0x110, // vs_ActorStats.weapon + vs_UiWeapon.currentPp
    WEAPON_MAX_PP: 0x3c + 0x112, // vs_ActorStats.weapon + vs_UiWeapon.maxPp
    WEAPON_CUR_DP: 0x3c + 0x114, // vs_ActorStats.weapon + vs_UiWeapon.currentDp
    WEAPON_MAX_DP: 0x3c + 0x116, // vs_ActorStats.weapon + vs_UiWeapon.maxDp
} as const;

/** `vs_Action` (`src/SLUS_010.40/actions.h`, `sizeof(vs_Action) == 52` = `0x34`). */
export const VS_ACTIONS = {
    COUNT: 256,
    STRIDE: 52,
    NAME: 0x1c, // vs_Action.name
    NAME_BYTES: 24,
    UNLOCKED_BYTE: 0x0d, // byte before vs_Action.flagsE (+0x0E): bit 7 = vs_Action.unlocked
    UNLOCKED_MASK: 0x80,
} as const;

export const VS_HEAP_MIN = 0x80060000;
export const VS_HEAP_MAX = 0x801fe000;
