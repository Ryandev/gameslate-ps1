/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
/*
 * Verified PlayStation 1 RAM addresses and struct layouts for Legend of Mana (`SLUS-01013.f8c50409`),
 * derived from `celophi/lom-decomp` (MIT License, credited in THIRD_PARTY_NOTICES.md) and machine-
 * checked via `tools/lom-addresses.json` (`gameslate-plugin addresses` + `clang-18`).
 */

export const LOM_US_BUILD = 'SLUS-01013.f8c50409';

/* Resident SLUS_010.13 globals (`config/us/symbols/shared_symbol_addrs.txt`) */
export const LOM_ADDR_GAME_STATE = 0x8003522c; // s32 g_game_state
export const LOM_ADDR_BOOT_SENTINEL_A = 0x8003ec8c; // u32 g_startup_unused_a == 11
export const LOM_ADDR_FIELD_ENTRY_SCENE = 0x8003ec90; // u32 g_field_entry_scene (& 0x7FFF)
export const LOM_ADDR_SAVE_COMPAT_TAG = 0x8003ec9c; // u8 g_save_compatibility_tag (SAVE_TAG_STARTUP = 7)
export const LOM_ADDR_BOOT_SENTINEL_B = 0x80042fd0; // u32 g_startup_unused_b == 19
export const LOM_ADDR_CURRENT_LAND = 0x80046fde; // u16 g_current_land (0..33, or 56..62)

/* Overlay load slots (`g_overlay_load_base`, `SECONDARY_OVERLAY_ADDRESS`) */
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

/* Resident `SavedGame g_saved_game` (`0x80042FD8`, `include/common/saved_game.h`) */
export const LOM_ADDR_SAVED_GAME = 0x80042fd8;
export const LOM_ADDR_SAVED_LOCATION = 0x80042ff8; // SavedGameLayout.location (+0x20)
export const LOM_ADDR_SAVED_SCENE_ID = 0x80042ffc; // SavedGameLayout.scene_id (+0x24)
export const LOM_ADDR_SAVED_OPTIONS = 0x80043000; // SavedGameLayout.options (+0x28, bit 2 GAME_CLEARED)
export const LOM_ADDR_LUCRE = 0x80043004; // SavedGameLayout.money (+0x2C, 0..SAVED_MONEY_MAX)
export const LOM_ADDR_PLAY_TIME = 0x80043008; // SavedGameLayout.play_time (+0x30, 1/60s frames)
export const LOM_ADDR_TECHNIQUE_BITS = 0x8004300c; // SavedGameLayout.technique_bits (+0x34, u32[11])
export const LOM_ADDR_ABILITY_BITS = 0x80043038; // SavedGameLayout.ability_bits (+0x60, u32[3])
export const LOM_ADDR_EVENT_WORDS = 0x800430dc; // SavedGameLayout.words[8..23] (+0xE4 + 8*4)
export const LOM_ADDR_ARTIFACT_COUNT = 0x800432bc; // SavedGameLayout.control.fields.artifact_count (+0x2E4)
export const LOM_ADDR_PLACED_LAND_COUNT = 0x800432bd; // SavedGameLayout.control.fields.placed_land_count (+0x2E5)
export const LOM_ADDR_WEEKDAY = 0x800432be; // SavedGameLayout.control.fields.weekday (+0x2E6)
export const LOM_ADDR_LANDS = 0x800432c8; // SavedGameLayout.lands (+0x2F0, FieldLandRecord[64])
export const LOM_LAND_STRIDE = 12; // sizeof(FieldLandRecord)

/* The script variables (`SavedGameLayout.words`), and in them the bytes (`end` excluded) that hold the
 * treasure chests' opened bits: on the disc every chest's flag is 0xb00 to 0xbe0, and no other script
 * writes one. Leaving for the World Map clears the first 32 bytes only (`FIELD_CONTROL_RESET_WORDS`). */
export const LOM_ADDR_SCRIPT_WORDS = 0x800430bc; // SavedGameLayout.words (+0xE4)
export const LOM_CHESTS_SET = 'chestFlags';
export const LOM_CHEST_FLAGS = { start: 0xb00 >> 3, end: 0xc00 >> 3 } as const;

/* Party `SavedGameLayout.characters` (`FieldCharacterRecord[3]`, `sizeof == 0x250`) */
export const LOM_ADDR_HERO_RECORD = 0x800435c8; // g_saved_game + SavedGameLayout.characters (+0x5F0)
export const LOM_ADDR_PARTY_STRIDE = 0x250; // sizeof(FieldCharacterRecord)
export const LOM_PARTY_SLOTS = 3; // FIELD_PARTY_SIZE

export const LOM_CHARACTER = {
    NAME: 0x00, // FieldCharacterRecord.name
    INFO: 0x18, // FieldCharacterRecord.info
    PROGRESS: 0x20, // FieldCharacterRecord.progress (low u8 level, high 24b experience)
    HP: 0x24, // FieldCharacterRecord.hp
    STATS: 0x30, // FieldCharacterRecord.stats[8]
    EQUIPMENT: 0x50, // FieldCharacterRecord.equipment[0] (weapon FieldItemRecord)
    /* the weapon's own `derived.weapon.power`, which the Equipment page and battles use:
     * `FieldCharacterRecord.power` is a copy a save can hold out of date */
    WEAPON_POWER: 0x74,
} as const;

/* Companions & battle totals inside `SavedGameLayout` */
export const LOM_ADDR_GOLEM_COUNT = 0x800459ac; // SavedGameLayout.golem_count (+0x29D4)
export const LOM_ADDR_JOINED_GOLEM = 0x800459af; // SavedGameLayout.joined_golem (+0x29D7)
export const LOM_ADDR_JOINED_PET = 0x80045ec8; // SavedGameLayout.joined_pet (+0x2EF0)
export const LOM_ADDR_PETS = 0x80045ecc; // SavedGameLayout.pets (+0x2EF4, PetRecord[5])
export const LOM_PET_STRIDE = 0x60; // sizeof(PetRecord)
export const LOM_ADDR_ENCYCLOPEDIA_BITS = 0x800460ac; // SavedGameLayout.encyclopedia_bits (+0x30D4, u32[32])
export const LOM_ADDR_ENEMIES_DEFEATED = 0x80046130; // SavedGameLayout.enemies_defeated (+0x3158)

/* `WMAP.BIN` live cursor & viewport globals (`config/us/symbols/wmap_symbol_addrs.txt`, valid when primaryOverlay === 15) */
export const LOM_ADDR_WMAP_CURSOR_COL = 0x800dceec; // s32 g_wmap_cursor_column (0..2 viewport offset)
export const LOM_ADDR_WMAP_CURSOR_ROW = 0x800dcef0; // s32 g_wmap_cursor_row (0..2 viewport offset)
/* which of the world's 19 x 19 parts the player picked as the game began (`WSEL_CELL_INDEX`, column first) */
export const LOM_ADDR_WORLD_PICK = 0x800430b8; // SavedGameLayout.world_map_cell, g_wmap_layout_selection
/* what moves the paper under the player's pointer: the spirits' view, a scroll a scene makes, a scene */
export const LOM_ADDR_WMAP_VIEW_MODE = 0x8013986c; // g_wmap_view_mode, WMAP_VIEW_MODE_MAP
export const LOM_ADDR_WMAP_SCROLL_MODE = 0x801398d0; // g_wmap_view_scroll_mode
export const LOM_ADDR_WMAP_SEQUENCES = 0x8011cf44; // g_wmap_sequence_count
export const LOM_WMAP_VIEW_MODE_MAP = 0;
export const LOM_WMAP_SCROLL_SCRIPTED = 2;
/* the size of the room on screen: s16 width, u16 depth */
export const LOM_ADDR_MAP_BOUNDS = 0x801ed400; // FIELD_MAP_BOUNDS
export const LOM_ADDR_WMAP_VIEW = 0x80139950; // WmapView g_wmap_view (.x +0x00, .y +0x04)
export const LOM_WMAP_CELL_SPACING = 48; // WMAP_CELL_SPACING (map_x = view.x / 48 + cursor_col)

/* `FIELD.BIN` live globals & actor arrays (`config/us/symbols/field_symbol_addrs.txt`, valid when primaryOverlay === 4) */
export const LOM_ADDR_FIELD_TITLE_PROMPT = 0x800f22b4; // s32 g_field_return_to_title_prompt_state
export const LOM_ADDR_FIELD_GOVER_COUNTDOWN = 0x800f22c0; // s32 g_field_gover_load_countdown
export const LOM_ADDR_FIELD_ACTORS = 0x800fdf58; // FieldActor g_field_actors[13]
export const LOM_FIELD_ACTOR_STRIDE = 0x54; // sizeof(FieldActor)
export const LOM_FIELD_ACTOR_SLOTS = 13; // FIELD_ACTOR_COUNT
export const LOM_ADDR_FIELD_ACTIVE_GROUP = 0x800fe754; // s32 g_field_active_group
export const LOM_ADDR_FIELD_BATTLE_ENTRY = 0x80122b20; // s32 g_field_battle_entry_state, 0 once the monsters are set up
export const LOM_ADDR_FIELD_OBJECT_STATES = 0x80105ae0; // FieldObjectState g_field_object_states[13]
export const LOM_FIELD_STATE_STRIDE = 0x23c; // sizeof(FieldObjectState)
export const LOM_ADDR_FIELD_SCENE_PENDING = 0x801158a4; // s32 g_field_scene_request_pending
export const LOM_ADDR_FIELD_MODAL_STATE = 0x8012269c; // s32 g_field_modal_state (1..5 = modal open)
export const LOM_ADDR_FIELD_TEXT_SESSION = 0x801227c8; // s32 g_field_text_session_active
export const LOM_ADDR_FIELD_RUNTIME_CTX = 0x80122c00; // FieldRuntimeContext (g_field_script_locals)
export const LOM_ADDR_FIELD_TRANSITION = 0x80123018; // FieldRuntimeContext.transition (+0x418, bits 30..31 = transition pending)
export const LOM_ADDR_FIELD_BRIGHTNESS = 0x800f2290; // s16[3] g_field_fade_current: red, green, blue, 0x100 each once a scene is lit, 0 on a black screen
export const LOM_ADDR_FIELD_ACTOR_HEAP = 0x80158000; // FIELD_ACTOR_HEAP_AREA (SECONDARY_OVERLAY_AT(0x18000))
/** First block header written by `field_reset_actor_resources()` (`used=1, tag=0x04, size=0x1800`). */
export const LOM_FIELD_ACTOR_HEAP_ACTIVE = 0x80401800;

/** `struct FieldActor` (`src/overlays/field/internal/field_actor.h`, `sizeof == 0x54`). */
export const LOM_FIELD_ACTOR = {
    X: 0x00, // FieldActor.x (24.8 fixed-point)
    Y: 0x04, // FieldActor.y (24.8 fixed-point, negative up)
    Z: 0x08, // FieldActor.z (24.8 fixed-point)
    DIRECTION: 0x1b, // FieldActor.direction (256 steps per turn)
    PRESENCE: 0x25, // FieldActor.presence (0 = visible, 0xFE = hidden, 0xFF = unused)
    RESOURCE_INDEX: 0x3b, // FieldActor.resource_index
} as const;

/** `struct FieldObjectState` (`include/overlays/field/field_actor_records.h`, `sizeof == 0x23C`). */
export const LOM_FIELD_STATE = {
    MAXIMUM_HP: 0x00, // FieldObjectState.maximum_hp
    CURRENT_HP: 0x04, // FieldObjectState.current_hp (low 24 bits)
    HP_DISPLAY: 0x08, // FieldObjectState.hp_display (bit 31 = boss HUD panel)
    FLAGS: 0x0c, // FieldObjectState.flags
    GROUP: 0x10, // FieldObjectState.group (& FIELD_OBJECT_GROUP_MASK 0x0F: the monster group it fights in, 0 = none)
    KEY: 0x14, // FieldObjectState.key
    ENABLED_EVENTS: 0x18, // FieldObjectState.enabled_events
    TECHNIQUE_GAUGE: 0x48, // FieldObjectState.technique_gauge (0..0xFF)
    LABEL: 0x64, // FieldObjectState.label.name (u8* encoded monster name)
    CONTACT: 0x178, // FieldObjectState.contact
} as const;

export const LOM_ACTOR_HIDDEN = 0xfe; // FIELD_ACTOR_HIDDEN
export const LOM_OBJECT_FROZEN = 0x0100; // FIELD_OBJECT_FLAG_FROZEN
export const LOM_OBJECT_KNOCKED_OUT = 0x0200; // FIELD_OBJECT_FLAG_KNOCKED_OUT
export const LOM_CONTACT_ANIMATION_HIDDEN = 0x01; // FIELD_CONTACT_ANIMATION_HIDDEN

/* Fixed resident shared page (`SCENE_STATE_ADDRESS = 0x801ED480`, `MOVIE_STATE_ADDRESS = 0x801ED500`) */
export const LOM_ADDR_SCENE_MAP_ID = 0x801ed480; // SceneState.map_id (+0x00)
export const LOM_ADDR_SCENE_OBJECT_IDX = 0x801ed482; // SceneState.object_index (+0x02)
export const LOM_ADDR_SCENE_CAMERA = 0x801ed484; // SceneState.camera_x, camera_y, camera_z (+0x04, 24.8 fixed-point)
export const LOM_ADDR_MOVIE_END_STATE = 0x801ed59f; // MovieState.end_state (+0x9F)
