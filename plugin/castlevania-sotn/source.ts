import type { Bytes, EnemyActor, GameState } from '@gameslate/sdk';
import { seqlockSample, type GameMemory, type GamePlugin } from '@gameslate/sdk/plugin';
import {
    SOTN_ADDR_API_EQUIP_DEFS,
    SOTN_ADDR_API_ROOMS_PTR,
    SOTN_ADDR_CASTLE_FLAGS,
    SOTN_ADDR_CASTLE_BLUEPRINT,
    SOTN_ADDR_CASTLE_MAP,
    SOTN_CASTLE_BLUEPRINT_BYTES,
    SOTN_ADDR_CURRENT_ROOM_LOAD_PTR,
    SOTN_ADDR_CUTSCENE_CONTROL,
    SOTN_ADDR_DEMO_MODE,
    SOTN_ADDR_ENTITIES,
    SOTN_ADDR_GAME_ENGINE_STEP,
    SOTN_ADDR_GAME_STATE,
    SOTN_ADDR_GAME_STEP,
    SOTN_ADDR_IS_MOVIE_PLAYING,
    SOTN_ADDR_IS_USING_CD,
    SOTN_ADDR_MAP_OPEN,
    SOTN_ADDR_MENU_ACTIVE,
    SOTN_ADDR_PLAYABLE_CHARACTER,
    SOTN_ADDR_PLAYER_STATUS_BITS,
    SOTN_ADDR_PLAYER_X,
    SOTN_ADDR_PLAYER_Y,
    SOTN_ADDR_ROOM_COUNT,
    SOTN_ADDR_SERVANT,
    SOTN_ADDR_STAGE_ID,
    SOTN_ADDR_STATUS,
    SOTN_ADDR_TILEMAP,
    SOTN_ADDR_TIME_ATTACK,
    SOTN_ADDR_BOSSES_MET,
    SOTN_ADDR_GAME_CLEAR_FLAG,
    SOTN_ADDR_TIMER,
    SOTN_BODY_ITEM_COUNT,
    SOTN_CASTLE_FLAGS_BYTES,
    SOTN_CASTLE_MAP_BYTES,
    SOTN_ENEMY_LIST_FLAG_BYTES,
    SOTN_ENEMY_LIST_FLAGS_OFF,
    SOTN_RARE_DROP_FLAG_BYTES,
    SOTN_RARE_DROP_FLAGS_OFF,
    SOTN_DRA_ACCESSORY_DEFS_OFF,
    SOTN_DRA_ACCESSORY_STRIDE,
    SOTN_DRA_ENEMY_DEFS_OFF,
    SOTN_DRA_ENEMY_STRIDE,
    SOTN_ENEMY_DEF,
    SOTN_DRA_EXP_NEXT_OFF,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_EQUIP_STRIDE,
    SOTN_DRA_LOAD_ADDR,
    SOTN_ENGINE_CUTSCENE,
    SOTN_ENGINE_DEATH,
    SOTN_ENGINE_INIT,
    SOTN_ENGINE_MAP,
    SOTN_ENGINE_MENU,
    SOTN_ENGINE_RICHTER_PAUSE,
    SOTN_ENTITY,
    SOTN_ENTITY_FLAG_DEAD,
    SOTN_ENTITY_STRIDE,
    SOTN_FAMILIAR,
    SOTN_FAMILIAR_EXP_PER_LEVEL,
    SOTN_FAMILIAR_STRIDE,
    SOTN_GAME_ID,
    SOTN_HAND_ITEM_COUNT,
    SOTN_MAX_LEVEL,
    SOTN_PLAY_STEP_DEFAULT,
    SOTN_PLAYER_FORM_BAT,
    SOTN_PLAYER_FORM_MIST,
    SOTN_PLAYER_FORM_WOLF,
    SOTN_PLAYER_STATUS_CURSE,
    SOTN_PLAYER_STATUS_POISON,
    SOTN_PLAYER_STATUS_STONE,
    SOTN_RELIC_COUNT,
    SOTN_STAGE_ENTITY_COUNT,
    SOTN_STAGE_ENTITY_START,
    SOTN_STAGE_OVERLAY_ADDR,
    SOTN_STATE_BOOT,
    SOTN_STATE_ENDING,
    SOTN_STATE_GAME_OVER,
    SOTN_STATE_INIT,
    SOTN_STATE_MAIN_MENU,
    SOTN_STATE_NOW_LOADING,
    SOTN_STATE_PLAY,
    SOTN_STATE_PROLOGUE_END,
    SOTN_STATE_TITLE,
    SOTN_STATE_VIDEO,
    SOTN_STATUS,
    SOTN_STATUS_SIZE,
    SOTN_TILEMAP,
    SOTN_TILEMAP_SIZE,
    SOTN_RICHTER_ELIMINATED_EVENTS,
    SOTN_TIME_ATTACK_COUNT,
    SOTN_US_BUILD,
    SOTN_PICKUP_FLAG_BYTES,
    SOTN_PICKUP_FLAGS_OFF,
    SOTN_SWITCH_FLAGS_BYTES,
} from './addresses.js';
import {
    inSecondCastle,
    SOTN_KEY_GEAR,
    SOTN_MILESTONES,
    hasMetStep,
    metFlagId,
    SOTN_RELICS,
    SOTN_SPELLS,
    SOTN_SUBWEAPONS,
    familiarExpCounter,
    familiarLevelCounter,
    SOTN_FAMILIARS,
} from './items.js';
import { handsHolding, keyGearCountId, ownedCount, SOTN_BAG_ITEMS } from './equipment.js';
import {
    createEnemyRoles,
    enemyHealth,
    isBossUnshown,
    enemyNotesKey,
    isLiveEnemy,
    type SotnEnemyHealth,
    type SotnEnemyStart,
    type SotnLiveEntity,
} from './live-enemies.js';
import { sotnCastlePxToWorld } from './map.js';
import { countPickupsTaken, maxUpsIn, SOTN_PICKUP_SET } from './pickups.js';
import { shopLevel, SOTN_EQUIP_OWNED_SET, SOTN_SHOP_LEVEL_COUNTER } from './shop.js';
import { SOTN_SWITCH_SET } from './switches.js';
import { isZoneOnCastleMap, isZoneOwnStage, sotnIsInvertedStage, sotnZoneForStageId } from './places.js';
import { SOTN_CELL_PX } from './stage.js';
import { parseRoomHeaders, roomsExploredHere, SOTN_CASTLE_MAP_SET } from './castle-map.js';
import {
    castleFlagsToState,
    roomsToTenthsOfPercent,
    SOTN_MAP_COVERAGE_COUNTER,
    sealedCellsOf,
    SOTN_BOTH_CASTLES_ROOMS,
    SOTN_FIRST_CASTLE_ROOMS,
    SOTN_ENEMY_LIST_SET,
    SOTN_RARE_DROP_SET,
} from './story.js';

export { SOTN_GAME_ID } from './addresses.js';

/**
 * Richter's own game as `state.variant`, not in the pack's `variants` on purpose: the core then says the
 * walkthrough, which is Alucard's, doesn't know this game, in place of Next and its chapters (SOTN-119).
 * The prologue keeps 'richter': it is the start of Alucard's game, and its Next is his.
 */
export const SOTN_RICHTER_GAME_VARIANT = 'richter_game';

const EXPECTED_API_EQUIP_PTR = SOTN_DRA_LOAD_ADDR + SOTN_DRA_EQUIP_DEFS_OFF; // 0x800a4b04
const DRA_ENEMY_DEFS_ADDR = SOTN_DRA_LOAD_ADDR + SOTN_DRA_ENEMY_DEFS_OFF; // 0x800a8900
const DRA_RODATA_MIN = 0x800a0000;
/* a stage's room list read whole: 256 headers, past any stage's (the extractor's widest is NO3) */
const SOTN_ROOM_LIST_MAX_BYTES = 0x800;
const DRA_RODATA_MAX = 0x800f0000;

export interface SotnRawActor {
    readonly slot: number;
    readonly name: string;
    /** its own entry in the enemy notes, used where the file has one */
    readonly notes: string;
    readonly castlePxX: number;
    readonly castlePxY: number;
    /** what an enemy has left and started with, and whether it's a boss (SOTN-61) */
    readonly health: SotnEnemyHealth | null;
    readonly boss: boolean;
}

export interface SotnRaw {
    readonly apiEquipDefsPtr: number;
    readonly gameState: number;
    readonly gameStep: number;
    readonly engineStep: number;
    readonly demoMode: number;
    readonly playableCharacter: number;
    readonly stageId: number;
    readonly cutsceneControl: number;
    readonly isMoviePlaying: number;
    readonly isUsingCd: number;
    readonly menuActive: number;
    readonly mapOpen: number;
    readonly roomCount: number;
    readonly roomIndex: number | null;
    readonly tilemapLeft: number;
    readonly tilemapTop: number;
    readonly tilemapRight: number;
    readonly tilemapBottom: number;
    readonly tilemapHSize: number;
    readonly tilemapVSize: number;
    readonly playerRoomPxX: number;
    readonly playerRoomPxY: number;
    readonly playerFacingLeft: boolean;
    readonly playerStatusBits: number;
    readonly activeFamiliar: number;
    /** null when the servant id is past the familiar table: that one counter is left out */
    readonly activeFamiliarLevel: number | null;
    /** each US familiar's `statsFamiliars` row, in `SOTN_FAMILIARS`' order */
    readonly familiars: readonly { readonly level: number; readonly exp: number }[];
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    readonly hearts: number;
    readonly maxHearts: number;
    readonly str: number;
    readonly con: number;
    readonly int: number;
    readonly lck: number;
    readonly attRight: number;
    readonly attLeft: number;
    readonly def: number;
    readonly level: number;
    readonly exp: number;
    /** the Status screen's NEXT, 0 only at the last level; null while a level is due, and at one the
     * game's table doesn't have (an edited save) */
    readonly expToNext: number | null;
    /** the EXP this level takes from start to end, from the same table; null at the last level too */
    readonly expStep: number | null;
    readonly gold: number;
    readonly kills: number;
    readonly subWeapon: number;
    readonly playtimeMs: number;
    readonly leftHandId: number;
    readonly rightHandId: number;
    readonly wornIds: readonly number[];
    readonly rightHandName: string;
    readonly leftHandName: string;
    readonly armorName: string;
    readonly helmName: string;
    readonly cloakName: string;
    readonly relics: readonly number[];
    readonly spellsLearntMask: number;
    readonly ownedKeyGearIds: readonly string[];
    readonly timeAttack: readonly number[];
    /** `g_Settings.D_8003CB00`: bit `eventIndex` once that boss fight has begun */
    readonly bossesMet: number;
    /** `g_GameClearFlag`: non-zero once the game is beaten (the Librarian then stocks everything) */
    readonly gameClear: number;
    /** each hand item's owned count, then each worn piece's, one more where held or worn (SOTN-28) */
    readonly equipOwned: readonly number[];
    /** `g_CastleFlags[0x300]`: the story's progress, read whole */
    readonly castleFlags: Uint8Array;
    /** `g_CastleMap[0x800]`: two bits a cell, entered and shown by the bought map */
    readonly castleMap: readonly number[];
    /** the castle's own map as the game draws it from, `F_MAP.BIN` as it stands in this castle */
    readonly blueprint: Uint8Array;
    /** `g_api.o.rooms`, read while a stage is loaded; null before one is */
    readonly roomHeaders: Uint8Array | null;
    readonly actors: readonly SotnRawActor[];
}

const addr = (guest: number): bigint => BigInt(guest >>> 0);

/** Decodes `0xFF`-terminated 8x8 SotN menu font strings (`0x00` = `' '`, `byte + 0x20`). */
export function decodeSotnMenuString(bytes: Uint8Array): string {
    const chars: string[] = [];
    for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i] ?? 0xff;
        if (b === 0xff) break;
        if (b === 0x02 || b === 0x07) chars.push("'");
        else if (b <= 0x5e) chars.push(String.fromCharCode(b + 0x20));
    }
    return chars.join('').trim();
}

/** Decodes NUL-terminated ASCII enemy/relic names from `DRA.BIN` `.rodata`. */
export function decodeSotnAsciiString(bytes: Uint8Array): string {
    const chars: string[] = [];
    for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i] ?? 0;
        if (b === 0) break;
        if (b >= 0x20 && b <= 0x7e) chars.push(String.fromCharCode(b));
    }
    return chars.join('').trim();
}

function readMenuNameAtPtr(memory: GameMemory, strPtr: number): string {
    if (strPtr < DRA_RODATA_MIN || strPtr >= DRA_RODATA_MAX) return '';
    const buf = memory.read(addr(strPtr), 24);
    if (!buf) return '';
    const bytes = new Uint8Array(24);
    for (let i = 0; i < 24; i++) bytes[i] = buf.readUInt8(i);
    return decodeSotnMenuString(bytes);
}

function readHandEquipName(memory: GameMemory, itemId: number): string {
    if (itemId < 0 || itemId >= SOTN_HAND_ITEM_COUNT) return '';
    const defBuf = memory.read(
        addr(SOTN_DRA_LOAD_ADDR + SOTN_DRA_EQUIP_DEFS_OFF + itemId * SOTN_DRA_EQUIP_STRIDE),
        4,
    );
    if (!defBuf) return '';
    return readMenuNameAtPtr(memory, defBuf.readUInt32LE(0));
}

function readBodyEquipName(memory: GameMemory, itemId: number): string {
    if (itemId < 0 || itemId >= SOTN_BODY_ITEM_COUNT) return '';
    const defBuf = memory.read(
        addr(SOTN_DRA_LOAD_ADDR + SOTN_DRA_ACCESSORY_DEFS_OFF + itemId * SOTN_DRA_ACCESSORY_STRIDE),
        4,
    );
    if (!defBuf) return '';
    return readMenuNameAtPtr(memory, defBuf.readUInt32LE(0));
}

/**
 * An enemy's name and what it starts with (`InitializeEntity` copies its hit points and flags
 * from its `g_EnemyDefs` row), or null when the row can't be read.
 */
function readEnemyDef(memory: GameMemory, enemyId: number): { name: string; start: SotnEnemyStart } | null {
    const defBuf = memory.read(addr(DRA_ENEMY_DEFS_ADDR + enemyId * SOTN_DRA_ENEMY_STRIDE), SOTN_DRA_ENEMY_STRIDE);
    if (!defBuf) return null;
    return {
        name: readEnemyName(memory, enemyId, defBuf.readUInt32LE(SOTN_ENEMY_DEF.name)),
        start: { hitPoints: defBuf.readInt16LE(SOTN_ENEMY_DEF.hitPoints), flags: defBuf.readInt32LE(SOTN_ENEMY_DEF.flags) },
    };
}

function readEnemyName(memory: GameMemory, enemyId: number, strPtr: number): string {
    if (strPtr < DRA_RODATA_MIN || strPtr >= DRA_RODATA_MAX) return `Enemy #${enemyId}`;
    const strBuf = memory.read(addr(strPtr), 24);
    if (!strBuf) return `Enemy #${enemyId}`;
    const bytes = new Uint8Array(24);
    for (let i = 0; i < 24; i++) bytes[i] = strBuf.readUInt8(i);
    const decoded = decodeSotnMenuString(bytes);
    return decoded.length > 0 ? decoded : `Enemy #${enemyId}`;
}

export function sotnState(raw: SotnRaw, asOf: number): GameState | null {
    /*
     * Before `DRA.BIN` copies `g_ApiInit` into `g_api` (`dra/42398.c`), the BIOS shell's code sits
     * over this word, then the boot executable's cleared `.bss`, which reads 0 while it loads
     * `DRA.BIN` (`main/main.c`). Read as the title, not loading: an emulator reset after play
     * reaches it again with the game still running, and the core keeps a run's non-title states
     * once it has reached play (core #111)
     */
    if (raw.apiEquipDefsPtr !== EXPECTED_API_EQUIP_PTR) {
        return {
            phase: 'title',
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    /* Title-screen attract demos run inside `SOTN_STATE_PLAY` with `g_DemoMode != 0` */
    if (raw.demoMode !== 0) {
        return {
            phase: 'title',
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    if (raw.gameState === SOTN_STATE_NOW_LOADING) {
        return {
            phase: 'loading',
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    /* no writer leaves a negative word here (`SetGameState`'s states, `main/main.c`'s counts) */
    if (raw.gameState < SOTN_STATE_INIT) {
        return null;
    }

    /*
     * `g_api` is set before `MainGame` sets `Game_Init` (`dra/42398.c`, after the sound bank
     * loads), and until then `g_GameState` still holds the sector count `main/main.c` left in it,
     * `F_MAP.BIN`'s 16 (32 KB): no state of DRA's, which are 0..9 and the EU's 99 (`HandleTitle`). `Game_Init` follows only start-up and the ending (`HandleEnding` step 10),
     * both back to the title: `HandleTitle` loads `ST/SEL`, whose `InitSel` (`st/sel/logo.c`)
     * plays the intro movie (stream 0) before setting `Game_Title`. All of it is the title's, not
     * a load or a cutscene the core would keep after a reset
     */
    if (
        raw.gameState >= SOTN_STATE_BOOT ||
        raw.gameState === SOTN_STATE_INIT ||
        raw.gameState === SOTN_STATE_TITLE ||
        raw.gameState === SOTN_STATE_MAIN_MENU
    ) {
        return {
            phase: 'title',
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    if (raw.gameState === SOTN_STATE_GAME_OVER) {
        return {
            phase: 'cutscene',
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: { gameOver: true },
            counters: {},
        };
    }

    const zone = sotnZoneForStageId(raw.stageId);
    /* `PLAYER_RICHTER` (`include/game.h`): Richter's own game; the prologue (stage 0x1F) is Richter too */
    const richterGame = raw.playableCharacter === 1;
    const isRichter = richterGame || raw.stageId === 0x1f;
    const variant = richterGame ? SOTN_RICHTER_GAME_VARIANT : isRichter ? 'richter' : 'alucard';

    if (
        raw.gameState === SOTN_STATE_VIDEO ||
        raw.gameState === SOTN_STATE_PROLOGUE_END ||
        raw.gameState === SOTN_STATE_ENDING
    ) {
        return {
            phase: 'cutscene',
            variant,
            provenance: { source: 'ram', asOf },
            locationId: zone?.id ?? 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    const isStageLoading =
        raw.gameState !== SOTN_STATE_PLAY ||
        raw.gameStep !== SOTN_PLAY_STEP_DEFAULT ||
        raw.engineStep === SOTN_ENGINE_INIT ||
        (raw.isUsingCd !== 0 && raw.tilemapHSize === 0);

    if (!isStageLoading && zone === null) {
        return null;
    }

    let phase: GameState['phase'] = 'in_stage';
    let gameOver = false;
    if (isStageLoading) {
        phase = 'loading';
    } else if (raw.engineStep === SOTN_ENGINE_DEATH) {
        phase = 'cutscene';
        gameOver = true;
    } else if (
        raw.engineStep === SOTN_ENGINE_MENU ||
        raw.engineStep === SOTN_ENGINE_MAP ||
        raw.engineStep === SOTN_ENGINE_RICHTER_PAUSE ||
        raw.menuActive !== 0 ||
        raw.mapOpen !== 0
    ) {
        phase = 'paused';
    } else if (
        raw.engineStep === SOTN_ENGINE_CUTSCENE ||
        raw.cutsceneControl !== 0 ||
        raw.isMoviePlaying !== 0 ||
        raw.stageId === 0x17
    ) {
        phase = 'cutscene';
    }

    const locationId = zone?.id ?? 'menus';
    const hasValidTilemap =
        !isStageLoading &&
        raw.tilemapHSize > 0 &&
        raw.tilemapVSize > 0 &&
        raw.tilemapLeft >= 0 &&
        raw.tilemapLeft < 64 &&
        raw.tilemapTop >= 0 &&
        raw.tilemapTop < 64;

    const castlePxX = raw.tilemapLeft * SOTN_CELL_PX + raw.playerRoomPxX;
    const castlePxY = raw.tilemapTop * SOTN_CELL_PX + raw.playerRoomPxY;
    const [wx, wy, wz] = sotnCastlePxToWorld(castlePxX, castlePxY);
    const headingDeg = raw.playerFacingLeft ? 270 : 90;

    const position = hasValidTilemap
        ? {
              x: wx,
              y: wy,
              z: wz,
              headingDeg,
              ...(raw.roomIndex !== null ? { roomId: raw.roomIndex } : {}),
          }
        : null;

    const inventory: string[] = [];
    const flags: Record<string, boolean> = {
        isRichter,
        /* SOTN-41: Richter's own game, not the prologue, which is Alucard's game's start */
        richterGame,
        inInvertedCastle: sotnIsInvertedStage(raw.stageId),
        /* `D_800974A4` is set by Richter's pause as well as the map (sotn-decomp `5087C.c`), so
         * only the map's own engine step says the map is open */
        inMapScreen: raw.engineStep === SOTN_ENGINE_MAP,
        formBat: (raw.playerStatusBits & SOTN_PLAYER_FORM_BAT) !== 0,
        formWolf: (raw.playerStatusBits & SOTN_PLAYER_FORM_WOLF) !== 0,
        formMist: (raw.playerStatusBits & SOTN_PLAYER_FORM_MIST) !== 0,
        poisoned: (raw.playerStatusBits & SOTN_PLAYER_STATUS_POISON) !== 0,
        cursed: (raw.playerStatusBits & SOTN_PLAYER_STATUS_CURSE) !== 0,
        petrified: (raw.playerStatusBits & SOTN_PLAYER_STATUS_STONE) !== 0,
        ...(gameOver ? { gameOver: true } : {}),
        ...castleFlagsToState(raw.castleFlags),
    };
    const secondCastleOpen = flags.invertedCastleUnlocked === true;

    let relicsFound = 0;
    let secondCastleRelicsFound = 0;
    let vladRelicsFound = 0;
    for (const relic of SOTN_RELICS) {
        /* SOTN-121: the game marks every relic found whenever Richter is played, the prologue too
         * (`dra/5F60C.c`), so its bits say nothing of one found: none is told as held */
        const val = isRichter ? 0 : (raw.relics[relic.relicIndex] ?? 0);
        const owned = (val & 0x01) !== 0;
        const active = (val & 0x02) !== 0;
        flags[`owned_${relic.id}`] = owned;
        flags[`active_${relic.id}`] = owned && active;
        if (owned) {
            inventory.push(relic.id);
            if (relic.group === 'extra') continue;
            if (inSecondCastle(relic.locationId)) secondCastleRelicsFound++;
            else relicsFound++;
            if (relic.group === 'vlad') vladRelicsFound++;
        }
    }

    for (const sub of SOTN_SUBWEAPONS) {
        if (raw.subWeapon === sub.subWeaponId) {
            inventory.push(sub.id);
        }
    }

    for (const gearId of raw.ownedKeyGearIds) {
        inventory.push(gearId);
    }
    /* SOTN-47: how many of each piece he owns; a piece not owned has no counter and isn't in
     * the inventory, so its slot isn't drawn and its zero isn't sent to the AI */
    const ownedCounters: Record<string, number> = {};
    for (const gear of SOTN_KEY_GEAR) {
        const n = ownedCount(raw.equipOwned, SOTN_HAND_ITEM_COUNT, gear);
        if (n > 0) ownedCounters[keyGearCountId(gear.id)] = n;
    }
    for (const piece of SOTN_BAG_ITEMS) {
        const n = ownedCount(raw.equipOwned, SOTN_HAND_ITEM_COUNT, piece);
        if (n === 0) continue;
        ownedCounters[piece.countId] = n;
        inventory.push(piece.id);
    }

    let spellsKnown = 0;
    for (const sp of SOTN_SPELLS) {
        const known = ((raw.spellsLearntMask >>> sp.spellIndex) & 1) !== 0;
        flags[sp.flagId] = known;
        if (known) spellsKnown++;
    }

    let bossesDefeated = 0;
    /* the play clock at each first clear, for the clear-times list (SOTN-08) */
    const clearTimes: Record<string, number> = {};
    for (const ms of SOTN_MILESTONES) {
        const rec = timeAttackRecord(raw.timeAttack, ms.eventIndex);
        /* SOTN-41: in Richter's game these records mark what he can't play, not a clear */
        const eliminated = richterGame && SOTN_RICHTER_ELIMINATED_EVENTS.includes(ms.eventIndex);
        const done = rec > 0 && !eliminated;
        flags[ms.flagId] = done;
        /* SOTN-27: the fight begun, for the mission's step */
        if (hasMetStep(ms)) flags[metFlagId(ms)] = ((raw.bossesMet >>> ms.eventIndex) & 1) !== 0;
        if (done) clearTimes[`clear_${ms.flagId}`] = rec;
        if (done && ms.id.startsWith('boss_')) bossesDefeated++;
    }

    const enemies: EnemyActor[] = [];
    if (hasValidTilemap) {
        for (const actor of raw.actors) {
            const [ax, ay, az] = sotnCastlePxToWorld(actor.castlePxX, actor.castlePxY);
            enemies.push({
                id: `ent_${actor.slot}`,
                label: actor.name,
                notes: actor.notes,
                x: ax,
                y: ay,
                z: az,
                ...(raw.roomIndex !== null ? { roomId: raw.roomIndex } : {}),
                ...(actor.health ? { health: actor.health } : {}),
                ...(actor.boss ? { boss: true as const } : {}),
            });
        }
    }

    /* every count and stat as the game holds it, a hacked save's 1,960 rooms or stats past 999
     * included (fail-loud.md, "The game's own value", decided 2026-12-17; SOTN-06) */
    const counters: Record<string, number> = {
        hp: raw.hp,
        maxHp: raw.maxHp,
        hearts: raw.hearts,
        maxHearts: raw.maxHearts,
        roomsExplored: raw.roomCount,
        /* until the second castle opens, rooms count against the first's alone (SOTN-04) */
        roomsTotal: secondCastleOpen ? SOTN_BOTH_CASTLES_ROOMS : SOTN_FIRST_CASTLE_ROOMS,
        [SOTN_MAP_COVERAGE_COUNTER.id]: roomsToTenthsOfPercent(raw.roomCount),
        kills: raw.kills,
        bossesDefeated,
        ...pickupCounters(raw.castleFlags, secondCastleOpen),
        enemiesInRoom: enemies.length,
        playtimeMs: raw.playtimeMs,
        ...clearTimes,
        ...ownedCounters,
    };
    /* the prologue and the nightmare are off the castle's map: the game counts none of their rooms. A
     * boss's overlay lists its own room or two, not the area's, so there is no count while it is loaded: from
     * walking into the fight until walking out of its room, the win included. */
    const zoneHere = sotnZoneForStageId(raw.stageId);
    if (hasValidTilemap && !isStageLoading && raw.roomHeaders && zoneHere && isZoneOnCastleMap(zoneHere.id) && isZoneOwnStage(raw.stageId)) {
        const here = roomsExploredHere(raw, parseRoomHeaders(raw.roomHeaders), {
            inverted: sotnIsInvertedStage(raw.stageId),
            sealedCells: sealedCellsOf(zoneHere.id),
        });
        counters.roomsHere = here.explored;
        counters.roomsHereTotal = here.total;
    }

    if (!isRichter) {
        counters.mp = raw.mp;
        counters.maxMp = raw.maxMp;
        counters.level = raw.level;
        counters.exp = raw.exp;
        if (raw.expToNext !== null) counters.expToNext = raw.expToNext;
        if (raw.expStep !== null) counters.expStep = raw.expStep;
        counters.gold = raw.gold;
        counters.str = raw.str;
        counters.con = raw.con;
        counters.int = raw.int;
        counters.lck = raw.lck;
        counters.attRight = raw.attRight;
        counters.attLeft = raw.attLeft;
        counters.def = raw.def;
        counters.relicsFound = relicsFound;
        counters[SOTN_SHOP_LEVEL_COUNTER] = shopLevel({
            metMariaAfterHippogryph: flags.metMariaAfterHippogryph === true,
            richterSceneAfterMinotaurWerewolf: flags.richterSceneAfterMinotaurWerewolf === true,
            ownsSoulOfBat: flags.owned_relic_soul_of_bat === true,
            metMariaInCen: flags.metMariaInCen === true,
            invertedCastleUnlocked: flags.invertedCastleUnlocked === true,
            deathFightScene: flags.deathFightScene === true,
            galamothBeaten: timeAttackRecord(raw.timeAttack, GALAMOTH_EVENT) > 0,
            gameCleared: raw.gameClear !== 0,
        });
        /* the pack's revealWhen keeps these back until the second castle opens (SOTN-04) */
        counters.secondCastleRelics = secondCastleRelicsFound;
        counters.vladRelics = vladRelicsFound;
        counters.spellsKnown = spellsKnown;
        if (raw.activeFamiliarLevel !== null) {
            counters.familiarLevel = raw.activeFamiliarLevel;
        }
        Object.assign(counters, familiarCounters(raw.familiars, new Set(inventory)));
    }

    return {
        phase,
        variant,
        provenance: { source: 'ram', asOf },
        locationId,
        position,
        ...(!isStageLoading ? { enemies } : {}),
        inventory,
        objectives: {},
        flags,
        counters,
        flagSets: {
            [SOTN_CASTLE_MAP_SET]: [...raw.castleMap],
            /* the fixed pickups' bits, from the castle flags already read (SOTN-25) */
            [SOTN_PICKUP_SET]: [...pickupFlags(raw.castleFlags)],
            /* the castle's levers and broken walls, from the castle flags already read (SOTN-55) */
            [SOTN_SWITCH_SET]: [...raw.castleFlags.subarray(0, SOTN_SWITCH_FLAGS_BYTES)],
            /* what the player owns of each piece, for the shop's ticks (SOTN-28) */
            /* a byte each: the shop reads only whether one is owned, so past 255 it's 255 */
            [SOTN_EQUIP_OWNED_SET]: raw.equipOwned.map(n => Math.min(0xff, n)),
            /* the Enemy List's bits, from the castle flags already read (SOTN-23) */
            [SOTN_ENEMY_LIST_SET]: [
                ...raw.castleFlags.subarray(
                    SOTN_ENEMY_LIST_FLAGS_OFF,
                    SOTN_ENEMY_LIST_FLAGS_OFF + SOTN_ENEMY_LIST_FLAG_BYTES,
                ),
            ],
            /* each entry's rare drop had, from the castle flags already read (SOTN-37) */
            [SOTN_RARE_DROP_SET]: [
                ...raw.castleFlags.subarray(SOTN_RARE_DROP_FLAGS_OFF, SOTN_RARE_DROP_FLAGS_OFF + SOTN_RARE_DROP_FLAG_BYTES),
            ],
        },
    };
}

/*
 * each familiar's level and the EXP its menu shows, `exp % 100` (C's remainder, as JS's, keeps a
 * hacked negative's sign), only for a familiar whose card is held: the Familiars screen lists no
 * other (`dra/menu.c`), and a spoiler gate alone shows them all at level 3 (SOTN-26)
 */
function familiarCounters(familiars: SotnRaw['familiars'], held: ReadonlySet<string>): Record<string, number> {
    const counters: Record<string, number> = {};
    SOTN_FAMILIARS.forEach((f, i) => {
        const stats = familiars[i];
        if (!stats) throw new Error(`no statsFamiliars row read for the ${f.label} familiar`);
        if (!held.has(f.cardRelicId)) return;
        counters[familiarLevelCounter(f)] = stats.level;
        counters[familiarExpCounter(f)] = stats.exp % SOTN_FAMILIAR_EXP_PER_LEVEL;
    });
    return counters;
}

/* `TIMEATTACK_EVENT_GALAMOTH_DEFEAT`, one of the Librarian's stock rules: the milestone's own index */
const GALAMOTH_EVENT = (() => {
    const ms = SOTN_MILESTONES.find(m => m.id === 'boss_galamoth');
    if (!ms) throw new Error('the pack lists no boss_galamoth milestone');
    return ms.eventIndex;
})();

const pickupFlags = (castleFlags: Uint8Array): Uint8Array =>
    castleFlags.subarray(SOTN_PICKUP_FLAGS_OFF, SOTN_PICKUP_FLAGS_OFF + SOTN_PICKUP_FLAG_BYTES);

/*
 * The Max-Ups and room items taken, by the game's bit for each, against what the castles open so
 * far hold: until the second castle opens, the first's alone (SOTN-04, SOTN-25).
 */
function pickupCounters(castleFlags: Uint8Array, secondCastleOpen: boolean): Record<string, number> {
    const flags = pickupFlags(castleFlags);
    const first = maxUpsIn(false);
    const second = maxUpsIn(true);
    const total = (kind: 'life' | 'heart' | 'items'): number =>
        first[kind] + (secondCastleOpen ? second[kind] : 0);
    const life = countPickupsTaken(flags, 'life');
    const heart = countPickupsTaken(flags, 'heart');
    const items = countPickupsTaken(flags, 'item');
    return {
        /* once the second castle's are counted too the card says both (SOTN-155): another counter, as a label can't change */
        ...(secondCastleOpen
            ? { lifeMaxUpsBoth: life, heartMaxUpsBoth: heart, roomItemsBoth: items }
            : { lifeMaxUps: life, heartMaxUps: heart, roomItems: items }),
        lifeMaxUpsTotal: total('life'),
        heartMaxUpsTotal: total('heart'),
        roomItemsTotal: total('items'),
    };
}

/*
 * A stat as the status and equip screens show it: base plus gear. Not `statsTotal`, which the game
 * keeps for its damage formulas with CON's gear bonus times 8 and INT's times 4 (sotn-decomp
 * `UpdateEquipStatBonuses`): a save showing CON 18+4 (22) holds 50 there.
 */
function shownStat(statusBuf: Bytes, stat: number): number {
    return (
        statusBuf.readInt32LE(SOTN_STATUS.statsBase + stat * 4) +
        statusBuf.readInt32LE(SOTN_STATUS.statsEquip + stat * 4)
    );
}

export function readSotnRaw(memory: GameMemory): SotnRaw | null {
    const readFrame = (): number | null => {
        const b = memory.read(addr(SOTN_ADDR_TIMER), 4);
        return b ? b.readUInt32LE(0) : null;
    };
    const sampled = seqlockSample(readFrame, () => {
        const timerBuf = memory.read(addr(SOTN_ADDR_TIMER), 16);
        const stateBuf = memory.read(addr(SOTN_ADDR_CUTSCENE_CONTROL), 0x60);
        const apiEquipBuf = memory.read(addr(SOTN_ADDR_API_EQUIP_DEFS), 4);
        const apiRoomsBuf = memory.read(addr(SOTN_ADDR_API_ROOMS_PTR), 4);
        const curRoomLoadBuf = memory.read(addr(SOTN_ADDR_CURRENT_ROOM_LOAD_PTR), 4);
        const timeAttackBuf = memory.read(addr(SOTN_ADDR_TIME_ATTACK), SOTN_TIME_ATTACK_COUNT * 4);
        const bossesMetBuf = memory.read(addr(SOTN_ADDR_BOSSES_MET), 4);
        const gameClearBuf = memory.read(addr(SOTN_ADDR_GAME_CLEAR_FLAG), 4);
        const cdBuf = memory.read(addr(SOTN_ADDR_IS_USING_CD), 4);
        const servantBuf = memory.read(addr(SOTN_ADDR_SERVANT), 4);
        const playerStatusBuf = memory.read(addr(SOTN_ADDR_PLAYER_STATUS_BITS), 4);
        const gameStepBuf = memory.read(addr(SOTN_ADDR_GAME_STEP), 4);
        const tilemapBuf = memory.read(addr(SOTN_ADDR_TILEMAP), SOTN_TILEMAP_SIZE);
        const playerEntityBuf = memory.read(addr(SOTN_ADDR_ENTITIES), 0x20);
        const hudPosBuf = memory.read(addr(SOTN_ADDR_MENU_ACTIVE), 0xc0);
        const demoBuf = memory.read(addr(SOTN_ADDR_DEMO_MODE), 4);
        const statusBuf = memory.read(addr(SOTN_ADDR_STATUS), SOTN_STATUS_SIZE);
        const castleFlagsBuf = memory.read(addr(SOTN_ADDR_CASTLE_FLAGS), SOTN_CASTLE_FLAGS_BYTES);
        const castleMapBuf = memory.read(addr(SOTN_ADDR_CASTLE_MAP), SOTN_CASTLE_MAP_BYTES);
        const blueprintBuf = memory.read(addr(SOTN_ADDR_CASTLE_BLUEPRINT), SOTN_CASTLE_BLUEPRINT_BYTES);

        if (
            !timerBuf ||
            !stateBuf ||
            !apiEquipBuf ||
            !apiRoomsBuf ||
            !curRoomLoadBuf ||
            !timeAttackBuf ||
            !bossesMetBuf ||
            !gameClearBuf ||
            !cdBuf ||
            !servantBuf ||
            !playerStatusBuf ||
            !gameStepBuf ||
            !tilemapBuf ||
            !playerEntityBuf ||
            !hudPosBuf ||
            !demoBuf ||
            !statusBuf ||
            !castleFlagsBuf ||
            !castleMapBuf ||
            !blueprintBuf
        ) {
            return null;
        }

        const apiEquipDefsPtr = apiEquipBuf.readUInt32LE(0);
        const cutsceneControl = stateBuf.readInt32LE(0);
        const isMoviePlaying = stateBuf.readInt32LE(
            SOTN_ADDR_IS_MOVIE_PLAYING - SOTN_ADDR_CUTSCENE_CONTROL,
        );
        const gameState = stateBuf.readInt32LE(SOTN_ADDR_GAME_STATE - SOTN_ADDR_CUTSCENE_CONTROL);
        const roomCount = stateBuf.readUInt32LE(SOTN_ADDR_ROOM_COUNT - SOTN_ADDR_CUTSCENE_CONTROL);

        const playableCharacter = timerBuf.readInt32LE(
            SOTN_ADDR_PLAYABLE_CHARACTER - SOTN_ADDR_TIMER,
        );
        const engineStep = timerBuf.readUInt32LE(SOTN_ADDR_GAME_ENGINE_STEP - SOTN_ADDR_TIMER);
        const gameStep = gameStepBuf.readUInt32LE(0);
        const demoMode = demoBuf.readInt32LE(0);

        const menuActive = hudPosBuf.readInt32LE(0);
        const playerRoomPxX = hudPosBuf.readInt32LE(SOTN_ADDR_PLAYER_X - SOTN_ADDR_MENU_ACTIVE);
        const playerRoomPxY = hudPosBuf.readInt32LE(SOTN_ADDR_PLAYER_Y - SOTN_ADDR_MENU_ACTIVE);
        const stageId = hudPosBuf.readInt32LE(SOTN_ADDR_STAGE_ID - SOTN_ADDR_MENU_ACTIVE);
        const mapOpen = hudPosBuf.readInt32LE(SOTN_ADDR_MAP_OPEN - SOTN_ADDR_MENU_ACTIVE);

        const scrollXHi = tilemapBuf.readInt16LE(SOTN_TILEMAP.scrollXHi);
        const scrollYHi = tilemapBuf.readInt16LE(SOTN_TILEMAP.scrollYHi);
        const tilemapHSize = tilemapBuf.readUInt32LE(SOTN_TILEMAP.hSize);
        const tilemapVSize = tilemapBuf.readUInt32LE(SOTN_TILEMAP.vSize);
        const tilemapLeft = tilemapBuf.readInt32LE(SOTN_TILEMAP.left);
        const tilemapTop = tilemapBuf.readInt32LE(SOTN_TILEMAP.top);
        const tilemapRight = tilemapBuf.readInt32LE(SOTN_TILEMAP.right);
        const tilemapBottom = tilemapBuf.readInt32LE(SOTN_TILEMAP.bottom);

        /* Compute active room index within `g_api.o.rooms` */
        const roomsPtr = apiRoomsBuf.readUInt32LE(0);
        const roomLoadPtr = curRoomLoadBuf.readUInt32LE(0);
        let roomIndex: number | null = null;
        if (
            roomsPtr >= SOTN_STAGE_OVERLAY_ADDR &&
            roomLoadPtr >= roomsPtr + 4 &&
            ((roomLoadPtr - 4 - roomsPtr) & 7) === 0
        ) {
            const idx = (roomLoadPtr - 4 - roomsPtr) >>> 3;
            if (idx >= 0 && idx < 64) roomIndex = idx;
        }

        /* the stage's room list, for the rooms explored here (SOTN-12) */
        let roomHeaders: Uint8Array | null = null;
        if (roomsPtr >= SOTN_STAGE_OVERLAY_ADDR) {
            const headersBuf = memory.read(addr(roomsPtr), SOTN_ROOM_LIST_MAX_BYTES);
            if (!headersBuf) return null;
            roomHeaders = headersBuf.data.slice();
        }

        const level = statusBuf.readInt32LE(SOTN_STATUS.level);
        const exp = statusBuf.readUInt32LE(SOTN_STATUS.exp);
        let expToNext: number | null = null;
        let expStep: number | null = null;
        if (level === SOTN_MAX_LEVEL) {
            expToNext = 0;
        } else if (level >= 0 && level < SOTN_MAX_LEVEL) {
            /* the level's own entry and the next one's */
            const levelsBuf = memory.read(addr(SOTN_DRA_LOAD_ADDR + SOTN_DRA_EXP_NEXT_OFF + level * 4), 8);
            if (!levelsBuf) return null;
            /* the game gives a level up a moment after the EXP for it: 0 would say there's none left to gain */
            const left = levelsBuf.readInt32LE(4) - exp;
            if (left > 0) expToNext = left;
            expStep = levelsBuf.readInt32LE(4) - levelsBuf.readInt32LE(0);
        }

        const relics: number[] = [];
        for (let i = 0; i < SOTN_RELIC_COUNT; i++) {
            relics.push(statusBuf.readUInt8(SOTN_STATUS.relics + i));
        }

        const leftHandId = statusBuf.readUInt32LE(SOTN_STATUS.equipment);
        const rightHandId = statusBuf.readUInt32LE(SOTN_STATUS.equipment + 4);
        const wornIds: number[] = [];
        for (let i = 0; i < 5; i++) {
            wornIds.push(statusBuf.readUInt32LE(SOTN_STATUS.wornEquipment + i * 4));
        }

        /* a held or worn piece isn't in the bag's count: one more for each hand or slot holding
         * it, but a two-handed weapon fills both hands with one (`menu.c`'s equip code writes its
         * id into the other hand and takes one from the bag) */
        const equipOwned = [
            ...Array.from({ length: SOTN_HAND_ITEM_COUNT }, (_, i) =>
                statusBuf.readUInt8(SOTN_STATUS.equipHandCount + i) + handsHolding(i, leftHandId, rightHandId),
            ),
            ...Array.from({ length: SOTN_BODY_ITEM_COUNT }, (_, i) =>
                statusBuf.readUInt8(SOTN_STATUS.equipBodyCount + i) + wornIds.filter(w => w === i).length,
            ),
        ];

        /* the key gear held, from the same counts as the rest (SOTN-47) */
        const ownedKeyGearIds = SOTN_KEY_GEAR.filter(g => ownedCount(equipOwned, SOTN_HAND_ITEM_COUNT, g) > 0).map(g => g.id);

        const hours = statusBuf.readInt32LE(SOTN_STATUS.timerHours);
        const mins = statusBuf.readInt32LE(SOTN_STATUS.timerMinutes);
        const secs = statusBuf.readInt32LE(SOTN_STATUS.timerSeconds);
        const frames = statusBuf.readInt32LE(SOTN_STATUS.timerFrames);
        const playtimeMs =
            ((hours * 3600 + mins * 60 + secs) * 1000) + Math.round((frames * 1000) / 60);

        const activeFamiliar = servantBuf.readInt32LE(0);
        let activeFamiliarLevel: number | null = null;
        if (activeFamiliar >= 1 && activeFamiliar <= 7) {
            activeFamiliarLevel = statusBuf.readInt32LE(
                SOTN_STATUS.statsFamiliars + (activeFamiliar - 1) * SOTN_FAMILIAR_STRIDE,
            );
        }

        const familiars = SOTN_FAMILIARS.map(f => {
            const row = SOTN_STATUS.statsFamiliars + f.statsIndex * SOTN_FAMILIAR_STRIDE;
            return {
                level: statusBuf.readInt32LE(row + SOTN_FAMILIAR.level),
                exp: statusBuf.readInt32LE(row + SOTN_FAMILIAR.exp),
            };
        });

        const timeAttack: number[] = [];
        for (let i = 0; i < SOTN_TIME_ATTACK_COUNT; i++) {
            timeAttack.push(timeAttackBuf.readInt32LE(i * 4));
        }

        const rightHandName =
            apiEquipDefsPtr === EXPECTED_API_EQUIP_PTR ? readHandEquipName(memory, rightHandId) : '';
        const leftHandName =
            apiEquipDefsPtr === EXPECTED_API_EQUIP_PTR ? readHandEquipName(memory, leftHandId) : '';
        const helmName =
            apiEquipDefsPtr === EXPECTED_API_EQUIP_PTR
                ? readBodyEquipName(memory, wornIds[0] ?? -1)
                : '';
        const armorName =
            apiEquipDefsPtr === EXPECTED_API_EQUIP_PTR
                ? readBodyEquipName(memory, wornIds[1] ?? -1)
                : '';
        const cloakName =
            apiEquipDefsPtr === EXPECTED_API_EQUIP_PTR
                ? readBodyEquipName(memory, wornIds[2] ?? -1)
                : '';

        /* Scan active stage entities `g_Entities[64..255]` when in a valid stage */
        const actors: SotnRawActor[] = [];
        const enemyRoleOf = createEnemyRoles(stageId);
        const enemyDefs = new Map<number, NonNullable<ReturnType<typeof readEnemyDef>>>();
        if (
            apiEquipDefsPtr === EXPECTED_API_EQUIP_PTR &&
            gameState === SOTN_STATE_PLAY &&
            gameStep === SOTN_PLAY_STEP_DEFAULT &&
            demoMode === 0 &&
            tilemapHSize > 0
        ) {
            const stageEntsBuf = memory.read(
                addr(SOTN_ADDR_ENTITIES + SOTN_STAGE_ENTITY_START * SOTN_ENTITY_STRIDE),
                SOTN_STAGE_ENTITY_COUNT * SOTN_ENTITY_STRIDE,
            );
            if (!stageEntsBuf) return null;
            {
                const maxRoomW = tilemapHSize * SOTN_CELL_PX + 64;
                const maxRoomH = tilemapVSize * SOTN_CELL_PX + 64;
                for (let i = 0; i < SOTN_STAGE_ENTITY_COUNT; i++) {
                    const base = i * SOTN_ENTITY_STRIDE;
                    const entityId = stageEntsBuf.readUInt16LE(base + SOTN_ENTITY.entityId);
                    if (entityId === 0) continue;
                    const pfnUpdate = stageEntsBuf.readUInt32LE(base + SOTN_ENTITY.pfnUpdate);
                    if (pfnUpdate === 0) continue;
                    const entFlags = stageEntsBuf.readInt32LE(base + SOTN_ENTITY.flags);
                    const enemyId = stageEntsBuf.readUInt16LE(base + SOTN_ENTITY.enemyId);
                    const hitPoints = stageEntsBuf.readInt16LE(base + SOTN_ENTITY.hitPoints);
                    const isEnemyId = enemyId >= 6 && enemyId < 400;
                    const entity: SotnLiveEntity = {
                        entityId,
                        enemyId,
                        hitPoints,
                        hitboxState: stageEntsBuf.readUInt16LE(base + SOTN_ENTITY.hitboxState),
                        flags: entFlags,
                        parent: stageEntsBuf.readUInt32LE(base + SOTN_ENTITY.parent),
                        step: stageEntsBuf.readUInt16LE(base + SOTN_ENTITY.step),
                        lesserDemonHeld: stageEntsBuf.readUInt16LE(base + SOTN_ENTITY.lesserDemonHeld),
                    };
                    /* asked before anything is left out: a dying enemy still owns its pieces */
                    const role = isEnemyId ? enemyRoleOf(entity) : null;
                    if ((entFlags & SOTN_ENTITY_FLAG_DEAD) !== 0) continue;
                    const parallax = stageEntsBuf.readUInt16LE(base + SOTN_ENTITY.unk68);
                    if (parallax !== 0) continue;

                    const entRoomX = scrollXHi + stageEntsBuf.readInt16LE(base + SOTN_ENTITY.posXHi);
                    const entRoomY = scrollYHi + stageEntsBuf.readInt16LE(base + SOTN_ENTITY.posYHi);
                    if (
                        entRoomX < -64 ||
                        entRoomX > maxRoomW ||
                        entRoomY < -64 ||
                        entRoomY > maxRoomH
                    ) {
                        continue;
                    }
                    const castlePxX = tilemapLeft * SOTN_CELL_PX + entRoomX;
                    const castlePxY = tilemapTop * SOTN_CELL_PX + entRoomY;
                    const slot = SOTN_STAGE_ENTITY_START + i;

                    if (role !== null && hitPoints > 0) {
                        if (role === 'piece' || isBossUnshown(entity)) continue;
                        const def = enemyDefs.get(enemyId) ?? readEnemyDef(memory, enemyId);
                        if (!def) return null;
                        enemyDefs.set(enemyId, def);
                        if (role !== 'boss' && !isLiveEnemy(entity, def.start)) continue;
                        actors.push({
                            slot,
                            name: def.name,
                            notes: enemyNotesKey(enemyId, role === 'boss' || role === 'bossPart'),
                            castlePxX,
                            castlePxY,
                            /* a boss's other parts are drawn, but its health is given once */
                            health: role === 'bossPart' ? null : enemyHealth(entity, def.start),
                            boss: role === 'boss',
                        });
                    }
                }
            }
        }

        return {
            apiEquipDefsPtr,
            gameState,
            gameStep,
            engineStep,
            demoMode,
            playableCharacter,
            stageId,
            cutsceneControl,
            isMoviePlaying,
            isUsingCd: cdBuf.readInt32LE(0),
            menuActive,
            mapOpen,
            roomCount,
            roomIndex,
            tilemapLeft,
            tilemapTop,
            tilemapRight,
            tilemapBottom,
            tilemapHSize,
            tilemapVSize,
            playerRoomPxX,
            playerRoomPxY,
            playerFacingLeft: playerEntityBuf.readUInt16LE(SOTN_ENTITY.facingLeft) !== 0,
            playerStatusBits: playerStatusBuf.readUInt32LE(0),
            activeFamiliar,
            activeFamiliarLevel,
            familiars,
            hp: statusBuf.readInt32LE(SOTN_STATUS.hp),
            maxHp: statusBuf.readInt32LE(SOTN_STATUS.hpMax),
            mp: statusBuf.readInt32LE(SOTN_STATUS.mp),
            maxMp: statusBuf.readInt32LE(SOTN_STATUS.mpMax),
            hearts: statusBuf.readInt32LE(SOTN_STATUS.hearts),
            maxHearts: statusBuf.readInt32LE(SOTN_STATUS.heartsMax),
            str: shownStat(statusBuf, 0),
            con: shownStat(statusBuf, 1),
            int: shownStat(statusBuf, 2),
            lck: shownStat(statusBuf, 3),
            attRight: statusBuf.readUInt32LE(SOTN_STATUS.attackHands),
            attLeft: statusBuf.readUInt32LE(SOTN_STATUS.attackHands + 4),
            def: statusBuf.readInt32LE(SOTN_STATUS.defenseEquip),
            level,
            exp,
            expToNext,
            expStep,
            gold: statusBuf.readInt32LE(SOTN_STATUS.gold),
            kills: statusBuf.readInt32LE(SOTN_STATUS.killCount),
            subWeapon: statusBuf.readUInt32LE(SOTN_STATUS.subWeapon),
            playtimeMs,
            leftHandId,
            rightHandId,
            wornIds,
            rightHandName,
            leftHandName,
            armorName,
            helmName,
            cloakName,
            relics,
            spellsLearntMask: statusBuf.readUInt32LE(SOTN_STATUS.spellsLearnt),
            ownedKeyGearIds,
            timeAttack,
            bossesMet: bossesMetBuf.readUInt32LE(0),
            gameClear: gameClearBuf.readInt32LE(0),
            equipOwned,
            castleFlags: castleFlagsBuf.data.slice(),
            castleMap: [...castleMapBuf.data],
            blueprint: blueprintBuf.data.slice(),
            roomHeaders,
            actors,
        };
    });

    return sampled?.value ?? null;
}

export const sotnSource: GamePlugin = {
    gameId: SOTN_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([
        [SOTN_US_BUILD, { region: 'Castlevania: Symphony of the Night (US, SLUS-00067)' }],
    ]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readSotnRaw(memory);
            return raw ? sotnState(raw, Date.now()) : null;
        },
        close: () => undefined,
    }),
};

/** A time-attack record the read holds; an event past the read is a misread table, not "not done". */
function timeAttackRecord(records: readonly number[], event: number): number {
    const rec = records[event];
    if (rec === undefined) throw new RangeError(`time-attack event ${event} past the ${records.length} records read`);
    return rec;
}
