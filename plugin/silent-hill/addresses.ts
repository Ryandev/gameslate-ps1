import { CONSTANTS, OFFSETS, SIZES, SYMBOLS } from './decomp-addresses.js';

/*
 * Where the US release (version 1.1) keeps what the decoder reads. `decomp-addresses.ts` is generated
 * from shdecompilations/silent-hill-decomp's symbol list and a compiled probe of its headers (facts
 * only: that project is GPL-3.0, and none of its code or text is here). What the probe can't say is
 * below, each with the decomp's file beside it.
 */

export const SH_GAME_ID = 'silent-hill';

export interface ShBuild {
    /** `<SERIAL>.<boot program crc32>`, as `peekPsxBuildId` gives it. */
    readonly id: string;
    /** The data track of each good copy of the disc: the one read here first, then the published one (README). */
    readonly sha1s: readonly string[];
}

/**
 * The build whose memory is known to be laid out as here: `gameslate drive sha1` gave its id and first sha1. Its program is the
 * one the decompilation rebuilds. A review build and a beta carry the same serial, so the serial alone proves nothing.
 */
export const SH_BUILDS: readonly ShBuild[] = [
    { id: 'SLUS-00707.1c2b2258', sha1s: ['543b010e714ff2d2bbe4f099afd76fbff8f59cbd', '34278d31d9b9b12b3b5db5e45bcbe548991ecbc7'] },
];

const save = SYMBOLS.g_GameWork + OFFSETS['s_GameWork.savegame'];

export const SH_RAM = {
    gameWork: SYMBOLS.g_GameWork,
    sysWork: SYMBOLS.g_SysWork,
    /** The state before this one, then this one: two words. */
    prevGameState: SYMBOLS.g_GameWork + OFFSETS['s_GameWork.gameStatePrev'],
    gameState: SYMBOLS.g_GameWork + OFFSETS['s_GameWork.gameState'],
    /** The save block the game is playing, not the copy it restarts from. */
    save,
    /** Frames since the game's state last changed: moves every frame (`src/bodyprog/screen/vsync.c`). */
    frames: SYMBOLS.g_SysWork + OFFSETS['s_SysWork.gameStateCounter'],
    sysFlags: SYMBOLS.g_SysWork + OFFSETS['s_SysWork.sysFlags'],
} as const;

/** Offsets into the save block. */
export const SH_SAVE = {
    bytes: SIZES.s_Savegame,
    items: OFFSETS['s_Savegame.items'],
    itemSlots: CONSTANTS.INV_ITEM_COUNT_MAX,
    itemBytes: SIZES.s_InventoryItem,
    map: OFFSETS['s_Savegame.mapIdx'],
    /** A number the decomp gives no names for: used only to tell one room from another. */
    room: OFFSETS['s_Savegame.mapRoomIdx'],
    /** The item number of the weapon in hand; 0 for none. */
    weapon: OFFSETS['s_Savegame.equippedWeapon'],
    /** Which sheet of the paper maps the map screen opens on; 0 for none. The game sets it at doors and stairs. */
    sheet: OFFSETS['s_Savegame.paperMapIdx'],
    toggles: OFFSETS['s_Savegame.itemToggleFlags'],
    /** One bit for each sheet of the paper maps he has. */
    sheets: OFFSETS['s_Savegame.paperMapFlags'],
    eventFlags: OFFSETS['s_Savegame.eventFlags'],
    /** `u32 eventFlags[52]` (`include/bodyprog/savegame.h`). */
    eventFlagWords: 52,
    /** The save's copy of his health, written at a save or a change of map: never shown. */
    health: OFFSETS['s_Savegame.playerHealth'],
    timesFinished: OFFSETS['s_Savegame.clearGameCount'],
    /** Seconds played, a u32 with 12 bits of fraction. */
    time: OFFSETS['s_Savegame.gameplayTimer'],
    /** The top 4 bits of this word, signed (`savegame.h`): a bit field, which `offsetof` can't name. */
    difficulty: 0x260,
    difficultyShift: 28,
} as const;

/** Offsets into one slot of the inventory. */
export const SH_ITEM = {
    id: OFFSETS['s_InventoryItem.id'],
    count: OFFSETS['s_InventoryItem.count'],
    /** `InvItemId_Empty`, -1 in a byte. */
    empty: 0xff,
} as const;

/** Offsets into the game's working block. */
export const SH_WORK = {
    sysState: OFFSETS['s_SysWork.sysState'],
    combat: OFFSETS['s_SysWork.playerCombat'],
    player: OFFSETS['s_SysWork.playerWork'] + OFFSETS['s_PlayerWork.player'],
    /** Everyone else there: creatures and people, in the same kind of record. */
    others: OFFSETS['s_SysWork.npcs'],
    otherCount: CONSTANTS.NPC_COUNT_MAX,
    bytesRead: OFFSETS['s_SysWork.npcs'] + CONSTANTS.NPC_COUNT_MAX * SIZES.s_SubCharacter,
} as const;

/** Offsets into what the game keeps of the weapon in hand. */
export const SH_COMBAT = {
    /** Rounds in the gun. Its slot in the inventory is behind until the inventory opens. */
    rounds: OFFSETS['s_PlayerCombat.currentWeaponAmmo'],
} as const;

/** Offsets into the record of Harry, a creature or a person. */
export const SH_CHARACTER = {
    bytes: SIZES.s_SubCharacter,
    kind: OFFSETS['s_SubCharacter.model'] + OFFSETS['s_Model.charaId'],
    x: OFFSETS['s_SubCharacter.position'],
    /** Down is up: a higher place has a lower number. */
    y: OFFSETS['s_SubCharacter.position'] + 4,
    z: OFFSETS['s_SubCharacter.position'] + 8,
    /** The middle one of three turns, an i16; 0 faces +z and it grows clockwise from above. */
    facing: OFFSETS['s_SubCharacter.rotation'] + 2,
    turn: 4096,
    health: OFFSETS['s_SubCharacter.health'],
    /** One metre, or one point of health: the numbers have 12 bits of fraction. */
    one: 4096,
} as const;

export const SH_FULL_HEALTH = 100;

/** Which part of the game is running. */
export const SH_GAME_STATE = {
    title: CONSTANTS.GameState_MainMenu,
    loadMenu: CONSTANTS.GameState_LoadSavegameScreen,
    openingFilm: CONSTANTS.GameState_MovieOpening,
    loading: CONSTANTS.GameState_MainLoadScreen,
    play: CONSTANTS.GameState_InGame,
    event: CONSTANTS.GameState_MapEvent,
    film: CONSTANTS.GameState_ExitMovie,
    inventory: CONSTANTS.GameState_InventoryScreen,
    sheet: CONSTANTS.GameState_PaperMapScreen,
    save: CONSTANTS.GameState_SaveScreen,
    options: CONSTANTS.GameState_OptionScreen,
    loadInventory: CONSTANTS.GameState_LoadStatusScreen,
    loadSheet: CONSTANTS.GameState_LoadMapScreen,
    credits: CONSTANTS.GameState_Credits,
} as const;

/** What is happening while the game is played. */
export const SH_SYS_STATE = {
    play: CONSTANTS.SysState_Gameplay,
    options: CONSTANTS.SysState_OptionsMenu,
    inventory: CONSTANTS.SysState_StatusMenu,
    sheet: CONSTANTS.SysState_MapScreen,
    film: CONSTANTS.SysState_Fmv,
    loadMap: CONSTANTS.SysState_LoadOverlay,
    loadRoom: CONSTANTS.SysState_LoadRoom,
    message: CONSTANTS.SysState_ReadMessage,
    gameOver: CONSTANTS.SysState_GameOver,
    paused: CONSTANTS.SysState_GamePaused,
} as const;
