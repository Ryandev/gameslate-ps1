/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
/*
 * Verified PlayStation 1 RAM addresses for Legend of Mana (North America, SLUS-01013.f8c50409).
 * Derived from `celophi/lom-decomp` (MIT License, credited in THIRD_PARTY_NOTICES.md).
 */

export const LOM_US_BUILD = 'SLUS-01013.f8c50409';

/* Resident SLUS_010.13 globals */
export const LOM_ADDR_GAME_STATE = 0x8003522c; // s32 g_game_state
export const LOM_ADDR_BOOT_SENTINEL_A = 0x8003ec8c; // u32 g_startup_unused_a == 11
export const LOM_ADDR_FIELD_ENTRY_SCENE = 0x8003ec90; // u32 g_field_entry_scene (& 0x7FFF)
export const LOM_ADDR_SAVE_COMPAT_TAG = 0x8003ec9c; // u8 g_save_compatibility_tag (7 at startup)
export const LOM_ADDR_BOOT_SENTINEL_B = 0x80042fd0; // u32 g_startup_unused_b == 19
export const LOM_ADDR_CURRENT_LAND = 0x80046fde; // u16 g_current_land (0..33, or 56..62)

/* Overlay load slots (first u32 word is always the active overlay_id 4..20) */
export const LOM_ADDR_PRIMARY_OVERLAY = 0x8004fc70;
export const LOM_ADDR_SECONDARY_OVERLAY = 0x80140000;

export const LOM_OVERLAY_FIELD = 4;
export const LOM_OVERLAY_GNAME = 5;
export const LOM_OVERLAY_MENU = 6;
export const LOM_OVERLAY_SHOP = 7;
export const LOM_OVERLAY_ZUKAN = 8;
export const LOM_OVERLAY_GOLEM = 9;
export const LOM_OVERLAY_GOVER = 10;
export const LOM_OVERLAY_GOSUB = 11;
export const LOM_OVERLAY_CARDA = 12;
export const LOM_OVERLAY_WSEL = 13;
export const LOM_OVERLAY_MOVIE = 14;
export const LOM_OVERLAY_WMAP = 15;
export const LOM_OVERLAY_TITLE = 16;
export const LOM_OVERLAY_CHECKPS = 17;
export const LOM_OVERLAY_CLOAD = 18;
export const LOM_OVERLAY_NIKI = 19;
export const LOM_OVERLAY_ADDHERO = 20;

/* Resident g_saved_game (0x80042FD8) */
export const LOM_ADDR_SAVED_GAME = 0x80042fd8;
export const LOM_ADDR_SAVED_LOCATION = 0x80042ff8; // u32: bits 0..17 current_land
export const LOM_ADDR_SAVED_SCENE_ID = 0x80042ffc; // u16: last entered scene_id
export const LOM_ADDR_SAVED_OPTIONS = 0x80043000; // u32: bit 2 GAME_CLEARED (NG+)
export const LOM_ADDR_LUCRE = 0x80043004; // u32 money (0..10,000,000)
export const LOM_ADDR_PLAY_TIME = 0x80043008; // s32 play_time in 1/60s frames
export const LOM_ADDR_TECHNIQUE_BITS = 0x8004300c; // u32[11] learned weapon techniques
export const LOM_ADDR_ABILITY_BITS = 0x80043038; // u32[3] learned abilities (88 bits)
export const LOM_ADDR_EVENT_WORDS = 0x800430dc; // u32[16] words[8..23]: 128 4-bit event stages
export const LOM_ADDR_ARTIFACT_COUNT = 0x800432bc; // u8 artifact_count
export const LOM_ADDR_PLACED_LAND_COUNT = 0x800432bd; // u8 placed_land_count
export const LOM_ADDR_WEEKDAY = 0x800432be; // u16 weekday & 0x7F (0..5 Mana Day)
export const LOM_ADDR_LANDS = 0x800432c8; // FieldLandRecord[64], 12 bytes each
export const LOM_LAND_STRIDE = 12;

/* Party FieldCharacterRecord[3] (0x250 = 592 bytes each) */
export const LOM_ADDR_HERO_RECORD = 0x800435c8;
export const LOM_ADDR_PARTY_STRIDE = 0x250;
export const LOM_PARTY_SLOTS = 3;

/* Companions & battle totals inside g_saved_game */
export const LOM_ADDR_GOLEM_COUNT = 0x800459ac; // u8 low nibble = owned golems (0..3)
export const LOM_ADDR_JOINED_GOLEM = 0x800459af; // s8 active golem slot (0..2, 3 = none)
export const LOM_ADDR_JOINED_PET = 0x80045ec8; // s32 active pet slot (0..4, 5 = none)
export const LOM_ADDR_PETS = 0x80045ecc; // PetRecord[5], 0x60 bytes each
export const LOM_PET_STRIDE = 0x60;
export const LOM_ADDR_ENCYCLOPEDIA_BITS = 0x800460ac; // u32[32] (bits 200..277 = Cactus Diaries)
export const LOM_ADDR_ENEMIES_DEFEATED = 0x80046130; // s32 enemies_defeated

/* WMAP.BIN live cursor globals (valid when primaryOverlay === 15) */
export const LOM_ADDR_WMAP_CURSOR_COL = 0x800dceec; // s32 0..5
export const LOM_ADDR_WMAP_CURSOR_ROW = 0x800dcef0; // s32 0..5

/* FIELD.BIN live globals & actor arrays (valid when primaryOverlay === 4) */
export const LOM_ADDR_FIELD_TITLE_PROMPT = 0x800f22b4; // s32 g_field_return_to_title_prompt_state
export const LOM_ADDR_FIELD_GOVER_COUNTDOWN = 0x800f22c0; // s32 g_field_gover_load_countdown
export const LOM_ADDR_FIELD_ACTORS = 0x800fdf58; // 13 * 0x54 bytes
export const LOM_FIELD_ACTOR_STRIDE = 0x54;
export const LOM_FIELD_ACTOR_SLOTS = 13;
export const LOM_ADDR_FIELD_ACTIVE_GROUP = 0x800fe754; // s32 g_field_active_group
export const LOM_ADDR_FIELD_OBJECT_STATES = 0x80105ae0; // 13 * 0x23C bytes
export const LOM_FIELD_STATE_STRIDE = 0x23c;
export const LOM_ADDR_FIELD_SCENE_PENDING = 0x801158a4; // s32 g_field_scene_request_pending
export const LOM_ADDR_FIELD_MODAL_STATE = 0x8012269c; // s32 g_field_modal_state (1..5 = modal open)
export const LOM_ADDR_FIELD_TEXT_SESSION = 0x801227c8; // s32 g_field_text_session_active
export const LOM_ADDR_FIELD_RUNTIME_FLAGS = 0x80123000; // u32 bit 16 = FIELD_STATE_BATTLE_ACTIVE
export const LOM_ADDR_FIELD_TRANSITION = 0x80123014; // u32 bits 30..31 = transition pending
export const LOM_ADDR_FIELD_BATTLE_PTR = 0x80123fb0; // u32 g_field_battle pointer

/* Fixed resident shared page (0x801ED400..0x801ED5FF) */
export const LOM_ADDR_SCENE_MAP_ID = 0x801ed480; // u16 map_id
export const LOM_ADDR_SCENE_OBJECT_IDX = 0x801ed482; // u16 object_index
export const LOM_ADDR_MOVIE_END_STATE = 0x801ed59f; // u8 0=running, 1=near_end, 2=done
