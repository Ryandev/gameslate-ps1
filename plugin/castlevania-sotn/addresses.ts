/*
 * Clean-room PS1 RAM addresses, struct offsets, and disc binary table constants for
 * Castlevania: Symphony of the Night (US retail `SLUS-00067.f9c90ea5`).
 *
 * Verified directly against the US retail executable (`SLUS_000.67`), engine overlay (`DRA.BIN`),
 * stage overlays (`ST/<STAGE>/<STAGE>.BIN`), and `tools/sotn-addresses.json` (`clang-18` MIPS32 LE
 * offsetof/sizeof checks).
 */

export const SOTN_GAME_ID = 'castlevania-sotn';
export const SOTN_US_BUILD = 'SLUS-00067.f9c90ea5';

/* Core engine globals (`SLUS_000.67` `.bss` + `DRA.BIN` `.bss`) */
export const SOTN_ADDR_GAME_CLEAR_FLAG = 0x8003bde0;
export const SOTN_ADDR_CASTLE_FLAGS = 0x8003bdec; // u8[0x300]
export const SOTN_CASTLE_FLAGS_BYTES = 0x300;
export const SOTN_ADDR_CUTSCENE_CONTROL = 0x8003c704;
export const SOTN_ADDR_IS_MOVIE_PLAYING = 0x8003c728;
export const SOTN_ADDR_GAME_STATE = 0x8003c734;
export const SOTN_ADDR_ROOM_COUNT = 0x8003c760;
export const SOTN_ADDR_API_OVERLAY = 0x8003c774;
export const SOTN_ADDR_API_ROOMS_PTR = 0x8003c784;
export const SOTN_ADDR_API_EQUIP_DEFS = 0x8003c830;
export const SOTN_ADDR_GAME_TIMER = 0x8003c8c4;
export const SOTN_ADDR_TIMER = 0x8003c998;
export const SOTN_ADDR_PLAYABLE_CHARACTER = 0x8003c9a0;
export const SOTN_ADDR_GAME_ENGINE_STEP = 0x8003c9a4;
export const SOTN_ADDR_SETTINGS = 0x8003c9f8;
export const SOTN_ADDR_TIME_ATTACK = 0x8003ca28; // s32[32] inside g_Settings (+0x30)
export const SOTN_TIME_ATTACK_COUNT = 32;
/*
 * The records a new Richter game sets as it starts in the Castle Entrance, to mark the events
 * Richter can't play ("Eliminate the time attacks that Richter can't do", `dra/5F60C.c`): each
 * holds his play clock at that moment, not a clear (set on every Richter frame of the 6684M TAS). By event:
 * Minotaur & Werewolf (4), Succubus (9), Death (12), Richter saved (14), Maria first met (26)
 * (SOTN-41)
 */
export const SOTN_RICHTER_ELIMINATED_EVENTS: readonly number[] = [4, 9, 12, 14, 26];
/*
 * What only happens to Alucard, though Richter's game sets no record of it (SOTN-161): the prologue (0), a stage his game
 * doesn't start in; Death's theft (23), whose scene goes away for him (`st/no3/cutscene.c`); and the Holy Glasses (24),
 * past a floor that opens for two worn rings (`st/no0/clock_room.c`), where he wears nothing.
 */
export const SOTN_ALUCARDS_EVENTS: readonly number[] = [0, 23, 24];
/*
 * `g_Settings.D_8003CB00` (+0x108): bit `eventId` set by `TimeAttackController(eventId,
 * TIMEATTACK_SET_VISITED)` as a boss fight begins (`dra/timeattack.c`; e.g. `nz0/bossfight.c`
 * once the doors close and the player walks in). Cleared on power-on and a new game; a loaded save
 * ORs its bits into those already there (`save_mgr.h`), so they outlast a game over (SOTN-27)
 */
export const SOTN_ADDR_BOSSES_MET = 0x8003cb00;
export const SOTN_ADDR_CASTLE_MAP = 0x8006bb74; // u8[0x800] (64x64 Normal + 64x64 Inverted, 2b/cell)
export const SOTN_CASTLE_MAP_BYTES = 0x800;
/** `CASTLE_MAP_PTR` (sotn-decomp `game.h`): `F_MAP.BIN` as loaded, with the second castle's squares painted on while there */
export const SOTN_ADDR_CASTLE_BLUEPRINT = 0x801e0000;
export const SOTN_CASTLE_BLUEPRINT_BYTES = 0x8000;
export const SOTN_ADDR_IS_USING_CD = 0x8006c3b0;
export const SOTN_ADDR_SERVANT = 0x8006cbc4; // active Familiar 0..7
export const SOTN_ADDR_PLAYER_STATE = 0x80072bd0; // g_Player (sizeof 0x3d0)
export const SOTN_ADDR_PLAYER_STATUS_BITS = 0x80072f2c; // g_Player.status (+0x35c)
export const SOTN_ADDR_GAME_STEP = 0x80073060;
export const SOTN_ADDR_TILEMAP = 0x80073084; // g_Tilemap (sizeof 0x54)
export const SOTN_ADDR_ENTITIES = 0x800733d8; // g_Entities[256] (stride 0xbc)
export const SOTN_ADDR_MENU_ACTIVE = 0x800973ec;
export const SOTN_ADDR_PLAYER_X = 0x800973f0; // room-local pixel X
export const SOTN_ADDR_PLAYER_Y = 0x800973f4; // room-local pixel Y
export const SOTN_ADDR_STAGE_ID = 0x800974a0;
export const SOTN_ADDR_MAP_OPEN = 0x800974a4;
export const SOTN_ADDR_ENDING_VARIANT = 0x800978b4;
export const SOTN_ADDR_MENU_STEP = 0x800978f8;
export const SOTN_ADDR_DEMO_MODE = 0x80097914;
export const SOTN_ADDR_STATUS = 0x80097964; // g_Status (sizeof 0x334)
export const SOTN_ADDR_CURRENT_ROOM_LOAD_PTR = 0x801375bc; // &g_api.o.rooms[idx].load

/*
 * `g_CastleFlags[]` bytes the story turns on (sotn-decomp `include/castle_flags.h`
 * `CastleFlagOffsets`). Each is a byte the game sets and tests for non-zero; the line after
 * each names the code that sets it.
 */
export const SOTN_CASTLE_FLAG = {
    /* `st/no0/clock_room.c`: both rings worn in the clock room open the floor */
    cenOpen: 0x00,
    /* `st/lib/e_shop.c`: the Librarian's first talk, and the castle map bought from him */
    metLibrarian: 0x72,
    boughtCastleMap: 0x73,
    /* `boss/bo6/e_cutscene_dialogue.c`: the throne room's fight won the right way */
    shaftOrbDefeated: 0x95,
    /* `st/top/cutscene.c`: set after that fight; `dra/game_handlers.c` sets it for Richter's game */
    invertedCastleUnlocked: 0x96,
    /* `st/cen/cutscene.c`: the Holy Glasses scene in Castle Center */
    metMariaInCen: 0xd8,
    /* `st/nz0/cutscene.c`: Maria's scene in the Alchemy Laboratory (`boss/bo5` sets it too) */
    metMariaInNz0: 0x85,
    /* `st/dai/e_cutscene_dialogue.c`: Maria's scene in the Royal Chapel */
    metMariaInDai: 0x63,
    /* `boss/bo5/e_cutscene_dialogue.c`: Maria's scene after the Hippogryph */
    metMariaAfterHippogryph: 0x62,
    /*
     * set where the decomp hasn't reached yet (`boss/bo2`, `boss/rbo2`); `st/lib/e_shop.c` counts
     * each toward the Librarian's stock (SOTN-28): Richter's scene after Minotaur & Werewolf, and
     * the scene in the fight with Death
     */
    richterSceneAfterMinotaurWerewolf: 0xb4,
    deathFightScene: 0xdc,
    /* `st/no4/cutscene.c`: the ferryman met on the lake's left side (params 1), and its right */
    metFerrymanLeft: 0xc9,
    metFerrymanRight: 0xc8,
    /* `st/wrp/warp.c`: a Warp Room of the first castle as it is entered, a bit each */
    warpRoomsEntered: 0xd0,
    /* `st/rno0/e_clock_room.c`: the five relics in the second clock room open its floor */
    rcenOpen: 0xe4,
} as const;
export type SotnCastleFlagName = keyof typeof SOTN_CASTLE_FLAG;

/*
 * The Master Librarian's Enemy List (sotn-decomp `st/lib/e_shop.c`): entry i is named once
 * `g_CastleFlags[ENEMY_LIST_190 + (i >> 3)] & (1 << (i & 7))` (`include/castle_flags.h`), which
 * every stage's `HitDetection` sets when the player's hit lands on an enemy of that entry
 * (`st/collision.h`). The list has 0x92 entries (the cursor's bound in `e_shop.c`), each an
 * enemy id from the u16 table `D_us_80180E90`, at 0xE90 in `ST/LIB/LIB.BIN`
 * (`config/splat.us.stlib.yaml`).
 */
export const SOTN_ENEMY_LIST_FLAGS_OFF = 0x190;
export const SOTN_ENEMY_LIST_ENTRIES = 0x92;
/** bytes of `g_CastleFlags` the list's bits take: ENEMY_LIST_190 to ENEMY_LIST_1A2 */
export const SOTN_ENEMY_LIST_FLAG_BYTES = 0x13;
export const SOTN_LIB_ENEMY_LIST_OFF = 0xe90;
/*
 * An entry's rare drop seen (SOTN-37): `g_CastleFlags[ENEMY_LIST_RAREDROP_1B0 + (i >> 3)] &
 * (1 << (i & 7))`, set the frame after the rare item an enemy of entry i dropped lands, picked
 * up or not (`st/e_collect.h`, `EntityEquipItemDrop` step 1; the pickup, step 5, records nothing
 * of it), keyed as the list's own bits (`st/collision.h`
 * stores `g_testCollEnemyLookup[enemyId]` with the drop). The Librarian names the rare drop on
 * the entry's page only once it's set (`st/lib/e_shop.c`).
 */
export const SOTN_RARE_DROP_FLAGS_OFF = 0x1b0;
/** bytes the rare-drop bits take: ENEMY_LIST_RAREDROP_1B0 to ENEMY_LIST_RAREDROP_1C2 */
export const SOTN_RARE_DROP_FLAG_BYTES = 0x13;
export const SOTN_LIB_PATH = 'ST/LIB/LIB.BIN';

/*
 * The castle's fixed pickups (`pickups.ts`): pickup `i` of a stage is bit
 * `HEART_DROP_CASTLE_FLAG + i` of `g_CastleFlags[CASTLE_COLLECTIBLES_100 ..]`, low bit first
 * (`st/e_collect.h`, `EntityPersistentItemDrop`); the highest stage base, RWRP's 0x2F8, ends in
 * byte 0x15F.
 */
/** the story's and the castle's own switches: every byte before the pickups' */
export const SOTN_SWITCH_FLAGS_BYTES = 0x100;
export const SOTN_PICKUP_FLAGS_OFF = 0x100;
export const SOTN_PICKUP_FLAG_BYTES = 0x60;

/*
 * The picture the Enemy List draws of entry i (SOTN-24): `LoadMonsterLibrarianPreview(i)`
 * (`dra/66590.c`) reads 11 sectors from `g_LbaBinMonster` (`dra/cd.c`: `OFF_BIN_MONSTER` 0x6BF6
 * in `include/lba_us.h`, at `g_LoadOvlIdx * 11`), and `CopyMonsterPreviewCallback` loads them as
 * a 0x60 x 0x70 page of 15-bit direct colour (`LoadTPage(g_Pix[0], 2, 0, 0x20, 0x100, 0x60,
 * 0x70)`), which `e_shop.c`'s `func_us_801B8234` draws whole (its SPRT at tpage 0x110, u 0x20,
 * 0x60 x 0x70).
 */
export const SOTN_MONSTER_PATH = 'BIN/MONSTER.BIN';
export const SOTN_MONSTER_LBA = 0x6bf6;
export const SOTN_MONSTER_ENTRY_BYTES = 11 * 2048;
export const SOTN_MONSTER_WIDTH = 0x60;
export const SOTN_MONSTER_HEIGHT = 0x70;

/*
 * The title screen's logo. `cd.c`'s `g_LbaBinTitle` (`OFF_BIN_FTITLE` 0x63D6, the disc's
 * `BIN/F_TITLE0.BIN`) loads as 32 strips of 0x20 x 0x80 halfwords, strip n at `D_800AC998[n]`,
 * y `(n << 6) & 0x80` (`func_801080DC`, `CdCallback_0`), the same layout as a stage's tiles.
 * `sel/title.c`'s `HandleTitleScreen` draws the logo as four SPRTs at tpages 0x8C..0x8F (8-bit
 * pages at x 0x300, 0x340, 0x380, 0x3C0), each 0x80 wide and, on the US disc, 0x88 tall from v 0;
 * their clut is 0, which `func_800EAD7C` makes the 256 colours at (0x200, 0xF0).
 */
export const SOTN_TITLE_PATH = 'BIN/F_TITLE0.BIN';
export const SOTN_TITLE_LBA = 0x63d6;
export const SOTN_TITLE_LOGO_X = 0x300;
export const SOTN_TITLE_LOGO_WIDTH = 4 * 0x80;
export const SOTN_TITLE_LOGO_HEIGHT = 0x88;
export const SOTN_TITLE_CLUT_X = 0x200;
export const SOTN_TITLE_CLUT_Y = 0xf0;

/*
 * The HUD's heart, beside the Hearts count (SOTN-39). `dra/5F60C.c`'s `DrawHud` draws the HUD as
 * 14 sprites from tpage 0x1F (4-bit, x 0x3C0, y 0x100: where the CD loader puts
 * `BIN/F_GAME.BIN`, `render.ts`); sprite 3, the HP and Hearts frame, is u 0x20, v 0, 72 x 24
 * (`g_HudSpriteU/V/W/H[3]`) in colour table 0x172 (`g_HudSpriteClut[3]`), which
 * `func_800EAD7C`'s `g_ClutIds` makes the 16 colours at (0x20, 0xF7). The heart is that frame's
 * one patch of colour 1 (the HUD's red), outlined in the frame's dark colour 9, left of the
 * digits `DrawHudSubweapon` writes at x 59.
 */
export const SOTN_HUD_TPAGE_X = 0x3c0;
export const SOTN_HUD_TPAGE_Y = 0x100;
export const SOTN_HUD_FRAME = { u: 0x20, v: 0, width: 72, height: 24, clutX: 0x20, clutY: 0xf7 } as const;
export const SOTN_HUD_HEART_COLOUR = 1;
export const SOTN_HUD_OUTLINE_COLOUR = 9;
/** Ref's picture of the game's display (`on-screen.ts`) */
export const SOTN_SCREEN_PICTURE_ID = 'sotn_screen';
/** the Hearts counter's icon, the heart `hud.ts` cuts */
export const SOTN_HEART_ICON_ID = 'sotn_hud_heart';

/*
 * The byte each first-castle zone sets the first time its name card shows
 * (`st/e_stage_name_us.h`: `g_CastleFlags[STAGE_FLAG] = true`, `STAGE_FLAG` per
 * `st/<stage>/e_stage_name.c`). Marble Gallery's is `NULL_STAGE_FLAG` (2), which Castle Center
 * and two second-castle zones share; Castle Center is reached only through Marble Gallery, so
 * before the second castle it still means Marble Gallery was entered. The Castle Entrance has a byte
 * too (0x36), but no room of either of its stages places the card, so nothing ever sets it.
 */
export const SOTN_NAME_CARD_FLAG: Readonly<Record<string, number>> = {
    'marble-gallery': 0x02,
    'outer-wall': 0x15,
    'olroxs-quarters': 0x22,
    catacombs: 0x43,
    'abandoned-mine': 0x54,
    'royal-chapel': 0x61,
    'long-library': 0x71,
    'alchemy-laboratory': 0x80,
    'castle-keep': 0x90,
    'clock-tower': 0xa0,
    colosseum: 0xb0,
    'underground-caverns': 0xc0,
    nightmare: 0xd5,
};

/* Top-level `g_GameState` values */
export const SOTN_STATE_INIT = 0;
export const SOTN_STATE_TITLE = 1;
export const SOTN_STATE_PLAY = 2;
export const SOTN_STATE_GAME_OVER = 3;
export const SOTN_STATE_NOW_LOADING = 4;
export const SOTN_STATE_VIDEO = 5;
export const SOTN_STATE_PROLOGUE_END = 7;
export const SOTN_STATE_MAIN_MENU = 8; // ST/SEL File Select
export const SOTN_STATE_ENDING = 9;
/*
 * `Game_Boot`: written only by `main/main.c`'s loop before `DRA.BIN` is up. DRA's states are 0..9
 * (6, `Game_Unk6`, runs nothing and nothing sets it) and `Game_99`, the EU's return to the title
 */
export const SOTN_STATE_BOOT = 10;

/* `g_GameStep` values inside `SOTN_STATE_PLAY` */
export const SOTN_PLAY_STEP_DEFAULT = 3;

/* `g_GameEngineStep` values inside `SOTN_PLAY_STEP_DEFAULT` */
export const SOTN_ENGINE_INIT = 0;
export const SOTN_ENGINE_NORMAL = 1;
export const SOTN_ENGINE_MENU = 2;
export const SOTN_ENGINE_ROOM_TRANSITION = 3;
export const SOTN_ENGINE_CUTSCENE = 5;
export const SOTN_ENGINE_DEATH = 10;
export const SOTN_ENGINE_MAP = 20;
export const SOTN_ENGINE_RICHTER_PAUSE = 0x70;

/* `PlayerStatus` (`g_Status` @ `0x80097964`, `sizeof = 0x334`) field offsets */
export const SOTN_STATUS_SIZE = 0x334;
export const SOTN_STATUS = {
    relics: 0x000, // u8[30] (0=uncollected, 1=owned/off, 3=owned/on)
    spells: 0x01e, // u8[8] (0x80=learned)
    equipHandCount: 0x026, // u8[169]
    equipBodyCount: 0x0cf, // u8[90]
    spellsLearnt: 0x238, // u32 bitmask
    hp: 0x23c, // s32
    hpMax: 0x240, // s32
    hearts: 0x244, // s32
    heartsMax: 0x248, // s32
    mp: 0x24c, // s32
    mpMax: 0x250, // s32
    statsBase: 0x254, // s32[4] [STR, CON, INT, LCK] before gear
    statsEquip: 0x264, // s32[4] gear, stones, Vlad relics and buffs, capped at 99
    level: 0x284, // s32
    exp: 0x288, // u32
    gold: 0x28c, // s32
    killCount: 0x290, // s32
    subWeapon: 0x298, // u32 (0..9)
    equipment: 0x29c, // u32[2] [leftHand, rightHand]
    wornEquipment: 0x2a4, // u32[5] [head, armor, cape, acc1, acc2]
    attackHands: 0x2b8, // u32[2] [rightAtt, leftAtt]
    defenseEquip: 0x2c0, // s32
    timerHours: 0x2cc, // s32
    timerMinutes: 0x2d0, // s32
    timerSeconds: 0x2d4, // s32
    timerFrames: 0x2d8, // s32
    statsFamiliars: 0x2e0, // 7 * { s32 level, s32 exp, s32 unk } (12 B each)
} as const;

export const SOTN_RELIC_COUNT = 30;
export const SOTN_SPELL_COUNT = 8;
export const SOTN_HAND_ITEM_COUNT = 169;
export const SOTN_BODY_ITEM_COUNT = 90;
export const SOTN_FAMILIAR_STRIDE = 12;
/* `FamiliarStats`: the menu draws `level` and `exp % 100` (`dra/menu.c`); exp stops at 9899 and level is exp / 100 + 1 (`dra/5D5BC.c`) */
export const SOTN_FAMILIAR = { level: 0x0, exp: 0x4 } as const;
export const SOTN_FAMILIAR_EXP_PER_LEVEL = 100;

/* `Tilemap` (`g_Tilemap` @ `0x80073084`, `sizeof = 0x54`) field offsets */
export const SOTN_TILEMAP_SIZE = 0x54;
export const SOTN_TILEMAP = {
    scrollXHi: 0x0a, // s16 camera scroll X (room px)
    scrollYHi: 0x0e, // s16 camera scroll Y (room px)
    hSize: 0x20, // u32 width in 256px cells
    vSize: 0x24, // u32 height in 256px cells
    left: 0x2c, // s32 64x64 castle grid X
    top: 0x30, // s32 64x64 castle grid Y
    right: 0x34, // s32 64x64 castle grid X
    bottom: 0x38, // s32 64x64 castle grid Y
} as const;

/* `Entity` (`g_Entities` @ `0x800733D8`, `256` slots, `sizeof = 0xbc`) field offsets */
export const SOTN_ENTITY_STRIDE = 0xbc;
export const SOTN_ENTITY_TOTAL_SLOTS = 256;
export const SOTN_STAGE_ENTITY_START = 64;
export const SOTN_STAGE_ENTITY_COUNT = 192; // slots 64..255
export const SOTN_ENTITY = {
    posXHi: 0x02, // s16 screen-relative X
    posYHi: 0x06, // s16 screen-relative Y
    facingLeft: 0x14, // u16 (0=Right, 1=Left for PLAYER)
    entityId: 0x26, // u16 (0=inactive)
    pfnUpdate: 0x28, // u32 callback ptr
    step: 0x2c, // u16 where its own routine is
    params: 0x30, // u16
    flags: 0x34, // s32 (0x100=DEAD, 0x01000000=NOT_AN_ENEMY)
    enemyId: 0x3a, // u16 (0=breakable, 1=pickup/relic, 5=NPC/door/save, 6..399=enemy/boss)
    hitboxState: 0x3c, // u16 (2=the player's attacks reach it)
    hitPoints: 0x3e, // s16
    parent: 0x5c, // u32 the entity that takes this one's hits, or 0
    lesserDemonHeld: 0x8c, // u16 `ext.lesserDemon.unk8C`, its hit points while it can't be hurt
    unk68: 0x68, // u16 parallax flag (0=1:1 world space)
} as const;

export const SOTN_ENTITY_FLAG_DEAD = 0x00000100;

/* `g_Player.status` transformation & ailment bits (`0x80072F2C`) */
export const SOTN_PLAYER_FORM_BAT = 0x00000001;
export const SOTN_PLAYER_FORM_MIST = 0x00000002;
export const SOTN_PLAYER_FORM_WOLF = 0x00000004;
export const SOTN_PLAYER_STATUS_STONE = 0x00000080;
export const SOTN_PLAYER_STATUS_POISON = 0x00004000;
export const SOTN_PLAYER_STATUS_CURSE = 0x00008000;
export const SOTN_PLAYER_FORM_AXE_ARMOR = 0x01000000;

/* `DRA.BIN` (loaded raw at `0x800A0000`) & stage overlay (`0x80180000`) binary offsets */
export const SOTN_DRA_LOAD_ADDR = 0x800a0000;
export const SOTN_STAGE_OVERLAY_ADDR = 0x80180000;
/*
 * `g_ExpNext`: s32[100], the EXP each level starts at (`dra/5D5BC.c`, `CheckAndDoLevelUp`; the
 * Status screen's NEXT, `dra/menu.c`). The decomp's US symbols don't name its place, so it was found
 * by the table's contents in the US `DRA.BIN` and holds as the only table the two functions' code
 * loads from (`addresses.test.ts`, SOTN-54).
 */
export const SOTN_DRA_EXP_NEXT_OFF = 0x0c780;
export const SOTN_MAX_LEVEL = 99;
/*
 * The stages whose overlay header leaves `objLayoutHorizontal` NULL (`.objLayoutHorizontal =
 * NULL` in their header .c): `InitRoomEntities` reads `entityLayoutHorizontal` straight, at the
 * stage's `e_laydef` data (`config/splat.us.st<stage>.yaml`). Where the header has the pointer,
 * it points at that same `e_laydef`.
 */
export const SOTN_STAGE_LAYOUT_TABLE_OFF: Readonly<Record<string, number>> = {
    CEN: 0x1ec,
    CHI: 0x3b4,
    DRE: 0x220,
    NZ1: 0x820,
    RCEN: 0x2b0,
    RNO4: 0x7b8,
    RNZ0: 0x6f0,
    RNZ1: 0x840,
    RTOP: 0x2fc,
    RWRP: 0x23c,
    WRP: 0x23c,
};
/*
 * The Alchemy Laboratory's breakable glass case (`EntityRelicContainer`, `st/nz0/
 * e_blue_flame_table.c`, `E_RELIC_CONTAINER` 0x37 in `nz0.h`): params 2 and up break into a
 * Relic Orb of relic `D_80180F9C[params]` (u16, 0xF9C in `ST/NZ0/NZ0.BIN`); 0 and 1 drop items.
 */
export const SOTN_RELIC_CONTAINER = {
    stageDir: 'NZ0',
    entityId: 0x37,
    relicTableOff: 0xf9c,
    entries: 4,
    firstRelicParams: 2,
} as const;
/*
 * The Castle Entrance's trap door (`EntityTrapDoor`, `st/e_trapdoor.h`), by its place in
 * `EntityUpdates[]` plus one (`st/np3/e_init.c`; `st/no3`'s is the same).
 */
export const SOTN_TRAP_DOOR = { zoneId: 'castle-entrance', stageDir: 'NP3', entityId: 0x23 } as const;
/* The Castle Entrance as Alucard first comes to it (`STAGE_NO3`, `dra/5087C.c`); every way back in loads `NP3`. */
export const SOTN_ARRIVAL_STAGE = 'NO3';
/*
 * The last fight's arena: the one room of its zone the castle's map leaves out, listed again by the
 * fight's own overlay (`BOSS/RBO6`). `begunFlag` is `TIMEATTACK_EVENT_FINALBOSS_DEFEAT`'s, marked visited as Dracula's talk
 * ends and the fight with him begins (`boss/rbo6/e_dracula.c`).
 */
export const SOTN_LAST_ARENA = { zoneId: 'reverse-center', begunFlag: 'ta_28_met' } as const;
export const SOTN_DRA_ROOM_TELEPORTS_OFF = 0x0245c; // 131 * 10 B
export const SOTN_DRA_BOSS_TELEPORTS_OFF = 0x0297c; // 28 * 20 B
export const SOTN_DRA_SECRET_WALLS_OFF = 0x02bc0; // 15 * 5 B
/**
 * `repaintMapTilesOnCastleBlueprint`'s second-castle half and the `paintMapTileOnCastleBlueprint` it
 * calls (sotn-decomp `dra/5087C.c`), as offsets into the US `DRA.BIN`
 */
export const SOTN_DRA_SECOND_CASTLE_PAINT = { codeOff: 0x51a98, paintOff: 0x51954 } as const;
export const SOTN_DRA_EQUIP_DEFS_OFF = 0x04b04; // 217 * 0x34 B
export const SOTN_DRA_EQUIP_STRIDE = 0x34;
export const SOTN_DRA_ACCESSORY_DEFS_OFF = 0x07718; // 90 * 0x20 B
export const SOTN_DRA_ACCESSORY_STRIDE = 0x20;
/** the fields of an `Equipment` (hand) and an `Accessory` (worn) def the bag reads (SOTN-47) */
export const SOTN_EQUIP_DEF = { itemCategory: 0x0e, icon: 0x2c, iconPalette: 0x2e } as const;
export const SOTN_ACCESSORY_DEF = { icon: 0x18, iconPalette: 0x1a, equipType: 0x1c } as const;
export const SOTN_DRA_RELIC_DEFS_OFF = 0x08720; // 30 * 0x10 B
export const SOTN_DRA_RELIC_STRIDE = 0x10;
export const SOTN_DRA_ENEMY_DEFS_OFF = 0x08900; // 400 * 0x28 B (`g_EnemyDefs` @ 0x800A8900)
export const SOTN_DRA_ENEMY_STRIDE = 0x28;
/* `EnemyDef` fields the live read takes (`enemies.ts` has the cards') */
export const SOTN_ENEMY_DEF = { name: 0x00, hitPoints: 0x04, flags: 0x24 } as const;
export const SOTN_DRA_SUBWPN_ICONS_OFF = 0x24cec; // 10 * 0x84 B (4 B hdr + 128 B 4bpp 16x16)
export const SOTN_DRA_SUBWPN_ICON_STRIDE = 0x84;
/* the magic bar's picture, `D_800C5214` (`dra/d_24CEC.c`): 4 B of size, then 8 x 56, 4-bit */
export const SOTN_DRA_MAGIC_BAR_OFF = 0x25214;
export const SOTN_DRA_EQUIP_ICON_GFX_OFF = 0x25324; // 320 * 0x80 B (16x16 4bpp)
export const SOTN_DRA_EQUIP_ICON_PAL_OFF = 0x388d4; // 320 * 0x20 B (16 * u16 RGB5551)
export const SOTN_FGAME_SUBWPN_CLUT_OFF = 0x40e60; // CLUT 0x0173 in BIN/F_GAME.BIN (32 B)
