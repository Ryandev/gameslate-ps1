/*
 * Clean-room PS1 RAM addresses, overlay magic signatures, struct offsets, and disc binary offsets
 * for Final Fantasy Tactics (US retail `SCUS-94221.62bf6c0a`).
 *
 * Verified directly against `SCUS_942.21`, `OPEN/OPEN.BIN`, `BATTLE.BIN`, `WORLD/WLDCORE.BIN`,
 * `WORLD/WORLD.BIN`, `WORLD/WLDPIC.BIN`, `EVENT/WORLD.LZW`, `EVENT/ITEM.BIN`, and `MAP/MAP*.GNS`.
 */

export const FFT_GAME_ID = 'final-fantasy-tactics';
export const FFT_US_BUILD = 'SCUS-94221.62bf6c0a';

/* Main executable & overlay base addresses + immutable first `u32 LE` signatures */
export const FFT_ADDR_EXE_BASE = 0x80010000;
export const FFT_EXE_MAGIC_0 = 0x80067000;
export const FFT_EXE_MAGIC_1 = 0x800e0000;

export const FFT_ADDR_OVERLAY_MAIN = 0x80067000;
export const FFT_OVERLAY_OPEN_MAGIC = 0x8006f278; // OPEN/OPEN.BIN
export const FFT_OVERLAY_BATTLE_MAGIC = 0x80068888; // BATTLE.BIN
export const FFT_OVERLAY_WLDCORE_MAGIC = 0x80068a44; // WORLD/WLDCORE.BIN

export const FFT_ADDR_OVERLAY_WORLD = 0x800e0000;
export const FFT_OVERLAY_WORLD_MAGIC = 0x735f7370; // WORLD/WORLD.BIN

export const FFT_ADDR_OVERLAY_COMPANION = 0x801bf000;
export const FFT_COMPANION_OPTION_MAGIC = 0x27bdffb8; // EVENT/OPTION.OUT
export const FFT_COMPANION_ATTACK_MAGIC_4 = 0x3c028016; // u32[0x801bf004] for EVENT/ATTACK.OUT

/* Resident CD loader & phase control globals (`SCUS_942.21`) */
export const FFT_ADDR_PLAYTIME_FRAMES = 0x800459b8; // s32[4]: frames, secs, mins, hours
export const FFT_ADDR_ENCOUNTER_ID = 0x80047600; // s32
export const FFT_ADDR_WORLD_MAP_FLAGS = 0x8004d950; // u32
export const FFT_WORLD_MAP_FLAG = {
    running: 0x1,
    /* The title screen's Tutorial: the same program, with no game loaded and no map shown */
    titleTutorial: 0x80000,
} as const;
export const FFT_ADDR_SCENARIO_FINISH_OPS = 0x8004e5d0; // u16[512] (high byte 0x82 = Game Over / Reset)
export const FFT_ADDR_CD_STATE = 0x8004eaf8; // s32 (0 = idle)
export const FFT_ADDR_CD_DEST = 0x8004eb14; // u32

/* `OPEN.BIN` title / movie / credits controller stack */
export const FFT_ADDR_OPEN_HANDLERS = 0x8008fbf0; // s32[4]
export const FFT_ADDR_OPEN_DEPTH = 0x8008fc04; // s32 (1..4)

/* `WLDCORE.BIN` & `WORLD.BIN` world map, cursor, travel, and menu globals */
/* The player's marker as the World Map draws it, walking a road or standing (g_world_map_marker_state) */
export const FFT_ADDR_WLD_MARKER = 0x8009f24c;
export const FFT_WLD_MARKER = {
    angle: 0x04, // s32, 4096 to a turn: 0 faces down the map, 0x400 left, 0x800 up
    x: 0x10, // s16
    y: 0x12, // s16, down the map
    readSize: 0x14,
} as const;
export const FFT_ADDR_WLD_MENU_DEPTH = 0x800bb4f0; // s32 (1..8)
export const FFT_ADDR_WLD_SELECTED_LOC = 0x800d0bb4; // s32 (locationId + 1, or 0)
export const FFT_ADDR_WLD_MENU_TYPES = 0x800d4584; // s32[8]
export const FFT_ADDR_WORLD_SCREEN_REQ = 0x8016e458; // s16
/* 0 is the shop's first menu, but also what it holds until a shop is first entered */
export const FFT_ADDR_WORLD_SHOP_STEP = 0x801cd784; // s16 (-1 once left)
export const FFT_ADDR_WORLD_SHOP_MENU_RUNNING = 0x801952d4; // u8, that first menu is up

/* `WORLD.BIN`'s Formation screen, which also opens with no World Map behind it, between two battles */
export const FFT_ADDR_FORMATION_MENU = 0x8018ba1c; // s32 (0 = the units, else a menu within)
export const FFT_ADDR_FORMATION_UNITS_UP = 0x8018bad4; // s8, the units are drawn
export const FFT_ADDR_FORMATION_RUNNING = 0x8018baea; // u8 (1 from load, 0 once left)

/* `BATTLE.BIN` state machine, terrain dimensions, and battle unit array */
export const FFT_ADDR_BATTLE_STATE = 0x800960e4; // s32 (52 = event scene)
export const FFT_ADDR_BATTLE_STATUS_SELECTED = 0x800960f0; // s32 (g_menu_status_screen_selected)
export const FFT_ADDR_BATTLE_INIT_STEP = 0x800960f4; // s32 (13 = live battlefield ready)
export const FFT_ADDR_BATTLE_STATUS_OPEN = 0x800960fc; // s32
export const FFT_ADDR_BATTLE_MAP_ID = 0x80096104; // s32 (1..119)
export const FFT_ADDR_BATTLE_DEPLOY_SKIPPED = 0x80096108; // s32
export const FFT_ADDR_TERRAIN_WIDTH = 0x800e4e9c; // u8
export const FFT_ADDR_TERRAIN_DEPTH = 0x800e4ea0; // u8
/* the battlefield's tiles as they are now, 8 bytes each: 256 of its ground, then 256 of what is over it */
export const FFT_ADDR_TILES = 0x8018f8cc; // map_tile_t[512]
export const FFT_TILE_BYTES = 8;
export const FFT_TILES_A_LEVEL = 256;
export const FFT_ADDR_BATTLE_DEPLOY_FINISHED = 0x800e6aa4; // s32
export const FFT_ADDR_BATTLE_COMPANION_STATE = 0x8016600c; // s32 (2=BUNIT, 3=JOBSTTS, 4=EQUIP, 5=CARD)
export const FFT_ADDR_BATTLE_UNITS = 0x801908cc; // 21 * 0x1c0 B

/* Persistent script variables & Brave Story treasure / unexplored-land bitfields (`SCUS_942.21`) */
export const FFT_ADDR_SCRIPT_VARS = 0x8005771c;
export const FFT_ADDR_CURRENT_EVENT = 0x800577b8; // s32 (var 0x27)
export const FFT_ADDR_GIL = 0x800577cc; // s32 (var 0x2c)
export const FFT_ADDR_MONTH = 0x800577d4; // s32 (var 0x2e, 1..12)
export const FFT_ADDR_DAY = 0x800577d8; // s32 (var 0x2f, 1..31)
export const FFT_ADDR_WORLD_LOCATION = 0x800577e0; // s32 (var 0x31, 0..42)
export const FFT_ADDR_SCRIPT_MAP_ID = 0x800577e8; // s32 (var 0x33, 1..119)
export const FFT_ADDR_DEPLOY_SQUAD_COUNT = 0x800577ec; // s32
export const FFT_ADDR_INJURED_COUNT = 0x800578a0; // s32
export const FFT_ADDR_CASUALTIES_COUNT = 0x800578a4; // s32
export const FFT_ADDR_STORY_PROGRESS = 0x800578d4; // s32 (var 0x6e, 0..53, 99=Ending)
/* 43 bits, one a World Map place by its node id: set once it is on the map and in the Move list */
export const FFT_ADDR_WORLD_PLACES = 0x8005794c; // var 0x200
export const FFT_WORLD_PLACE_BYTES = 6;
export const FFT_ADDR_TREASURE_BITS = 0x80057970; // 6 bytes covering treasures t=0..46
export const FFT_ADDR_UNEXPLORED_LANDS = 0x80057976; // u16 LE (16 bits)

/* Persistent Party Roster (`g_party_units` @ `0x80057f74`, 20 slots * `0x100` B) */
export const FFT_ADDR_PARTY_UNITS = 0x80057f74;
export const FFT_PARTY_SLOTS = 20;
export const FFT_PARTY_REGULAR_SLOTS = 16;
export const FFT_PARTY_STRIDE = 0x100;
export const FFT_PARTY_UNIT = {
    spriteSet: 0x00, // u8 (0=empty, 1..3=Ramza Ch1/Ch2-3/Ch4)
    partyId: 0x01, // u8 (0xff=empty)
    jobId: 0x02, // u8
    genderFlags: 0x04, // u8 (0x04=Egg, 0x20=Monster)
    zodiacByte: 0x06, // u8 (>> 4 = sign 0..12)
    equipment: 0x0e, // u8[7]
    exp: 0x15, // u8 (0..99)
    level: 0x16, // u8 (1..99)
    brave: 0x17, // u8
    faith: 0x18, // u8
    unlockedJobs: 0x28, // u8[3] (top 20 MSB-first bits of 24-bit BE int)
    jobLevels: 0x64, // u8[10] (20 nibbles: high=even, low=odd)
    currentJp: 0x6e, // u16[20] LE
    totalJp: 0x96, // u16[20] LE
    name: 0xbe, // u8[16] (0xfe-terminated FFT encoding)
} as const;

/* Persistent 256-item inventory stock (`0x800596e0`, `u8[256]`) */
export const FFT_ADDR_ITEM_QUANTITIES = 0x800596e0;
export const FFT_ITEM_TABLE_COUNT = 256;

/* Found bits of the battlefields' Move-Find tiles (`g_item_location_flags`; the 0x40 bytes after
 * these are saved with them, their meaning unknown) */
export const FFT_ADDR_ITEM_LOCATION_FLAGS = 0x80059414;
export const FFT_ITEM_LOCATION_FLAG_BYTES = 0x40;

/* Active Battle Unit (`g_battle_units` @ `0x801908cc`, 21 slots * `0x1c0` B) */
export const FFT_BATTLE_UNIT_SLOTS = 21;
export const FFT_BATTLE_UNIT_STRIDE = 0x1c0;
export const FFT_BATTLE_UNIT = {
    identity: 0x000, // u8 (1..3 = Ramza)
    activeId: 0x001, // u8 (0xff = absent)
    formationIndex: 0x002, // u8
    jobId: 0x003, // u8
    teamFlags: 0x005, // u8 (&0x30: 0=Blue, 0x10=Red, 0x20=Green, 0x30=LightBlue)
    equipment: 0x01a, // u8[7]
    exp: 0x021, // u8
    level: 0x022, // u8
    brave: 0x024, // u8
    faith: 0x026, // u8
    hp: 0x028, // u16 LE
    maxHp: 0x02a, // u16 LE
    mp: 0x02c, // u16 LE
    maxMp: 0x02e, // u16 LE
    pa: 0x036, // u8
    ma: 0x037, // u8
    speed: 0x038, // u8
    ct: 0x039, // u8
    move: 0x03a, // u8
    jump: 0x03b, // u8
    gridX: 0x047, // u8
    gridY: 0x048, // u8
    posFlags: 0x049, // u8 (&0x0f = facing 0:S,1:W,2:N,3:E; >>7 = layer)
    currentStatus: 0x058, // u8[5] (byte0 & 0x40=Crystal, &0x20=Dead; byte1 & 0x01=Chest)
    name: 0x12c, // u8[16]
    jobName: 0x13c, // u8[16]
    existence: 0x183, // u8 (1 = active on battlefield)
    hasTurn: 0x186, // u8 (1 = its turn, the unit under the game's AT mark)
} as const;
export const FFT_TEAM_PLAYER_CONTROLLED = 0x08; // battle_unit_t.team_flags

/* On-disc offsets (`SCUS_942.21` PS-EXE includes 0x800 header -> `disc.exe.bytes` offset `0x536b8`) */
export const FFT_EXE_ITEM_PRIMARY_DATA_OFF = 0x536b8; // 256 * 12 B (`byte0 = pal`, `byte1 = sprite`)
export const FFT_EXE_ITEM_PRIMARY_STRIDE = 12;
export const FFT_EXE_JOB_REQUIREMENTS_OFF = 0x568c4; // `g_job_unlock_requirements`, 19 * 10 B
export const FFT_BATTLE_LOAD_ADDR = 0x80067000;
export const FFT_BATTLE_MOVE_FIND_OFF = 0x8ee74; // `g_move_find_map_data`, 128 maps * 4 * 4 B
export const FFT_MOVE_FIND_ENTRY_COUNT = 4;
export const FFT_MOVE_FIND_ENTRY_STRIDE = 4;
export const FFT_WLDCORE_LOAD_ADDR = 0x80067000;
export const FFT_WLDCORE_BAR_JOBS_OFF = 0x36380; // the rows behind `g_proposition_data`, 96 * 23 B
export const FFT_ADDR_WORLD_TILES = 0x80096a5c; // where the World Map's painted tiles are listed
export const FFT_WLDCORE_LOC_DOTS_OFF = 0x2ddfc; // 43 * 8 B (`s16 x, u16 kind, s16 y, u16 pad`)
export const FFT_WLDCORE_ROUTE_PTRS_OFF = 0x2e008; // 48 * u32 LE (`vaddr - 0x80067000`)
