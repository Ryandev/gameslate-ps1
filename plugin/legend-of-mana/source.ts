/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import type { EnemyActor, GameState, NpcActor, PlacedActor } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory, type GamePlugin } from '@mabelguide/sdk/plugin';
import {
    LOM_ADDR_ABILITY_BITS,
    LOM_ADDR_BOOT_SENTINEL_A,
    LOM_ADDR_BOOT_SENTINEL_B,
    LOM_ADDR_CURRENT_LAND,
    LOM_ADDR_ENCYCLOPEDIA_BITS,
    LOM_ADDR_ENEMIES_DEFEATED,
    LOM_ADDR_EVENT_WORDS,
    LOM_ACTOR_HIDDEN,
    LOM_CONTACT_ANIMATION_HIDDEN,
    LOM_OBJECT_FROZEN,
    LOM_OBJECT_KNOCKED_OUT,
    LOM_ADDR_FIELD_ACTIVE_GROUP,
    LOM_ADDR_FIELD_BATTLE_ENTRY,
    LOM_ADDR_FIELD_ACTORS,
    LOM_ADDR_FIELD_ACTOR_HEAP,
    LOM_ADDR_FIELD_ENTRY_SCENE,
    LOM_ADDR_FIELD_GOVER_COUNTDOWN,
    LOM_ADDR_FIELD_MODAL_STATE,
    LOM_ADDR_FIELD_OBJECT_STATES,
    LOM_ADDR_FIELD_BRIGHTNESS,
    LOM_ADDR_FIELD_SCENE_PENDING,
    LOM_ADDR_FIELD_TEXT_SESSION,
    LOM_ADDR_FIELD_TITLE_PROMPT,
    LOM_ADDR_FIELD_TRANSITION,
    LOM_ADDR_GAME_STATE,
    LOM_ADDR_GOLEM_COUNT,
    LOM_ADDR_HERO_RECORD,
    LOM_ADDR_LANDS,
    LOM_ADDR_LUCRE,
    LOM_ADDR_MOVIE_END_STATE,
    LOM_ADDR_PARTY_STRIDE,
    LOM_ADDR_PETS,
    LOM_ADDR_PLAY_TIME,
    LOM_ADDR_PRIMARY_OVERLAY,
    LOM_ADDR_SAVED_OPTIONS,
    LOM_ADDR_SAVE_COMPAT_TAG,
    LOM_ADDR_SCRIPT_WORDS,
    LOM_ADDR_SECONDARY_OVERLAY,
    LOM_ADDR_TECHNIQUE_BITS,
    LOM_ADDR_WMAP_CURSOR_COL,
    LOM_ADDR_WMAP_CURSOR_ROW,
    LOM_ADDR_WMAP_VIEW,
    LOM_ADDR_WORLD_PICK,
    LOM_ADDR_MAP_BOUNDS,
    LOM_ADDR_WMAP_SCROLL_MODE,
    LOM_ADDR_WMAP_SEQUENCES,
    LOM_ADDR_WMAP_VIEW_MODE,
    LOM_WMAP_SCROLL_SCRIPTED,
    LOM_WMAP_VIEW_MODE_MAP,
    LOM_CHARACTER,
    LOM_CHESTS_SET,
    LOM_CHEST_FLAGS,
    LOM_FIELD_ACTOR,
    LOM_FIELD_ACTOR_HEAP_ACTIVE,
    LOM_FIELD_ACTOR_SLOTS,
    LOM_FIELD_ACTOR_STRIDE,
    LOM_FIELD_STATE,
    LOM_FIELD_STATE_STRIDE,
    LOM_LAND_STRIDE,
    LOM_OVERLAY_CHECKPS,
    LOM_OVERLAY_FIELD,
    LOM_OVERLAY_GOLEM,
    LOM_OVERLAY_GOVER,
    LOM_OVERLAY_MENU,
    LOM_OVERLAY_MOVIE,
    LOM_OVERLAY_TITLE,
    LOM_OVERLAY_WMAP,
    LOM_OVERLAY_WSEL,
    LOM_OVERLAY_ZUKAN,
    LOM_PARTY_SLOTS,
    LOM_PET_STRIDE,
    LOM_US_BUILD,
    LOM_WMAP_CELL_SPACING,
} from './addresses.js';
import { decodeLomText } from './decompress.js';
import { LOM_TRACKED, type LomEvidenceGroup } from './evidence.js';
import { LOM_ARTIFACTS, LOM_DIARY_IDS, LOM_EVENTS, LOM_MANA_SPIRITS, lomSpiritItemId } from './items.js';
import { lomDirectionToHeadingDeg, lomPaintedZ } from './map.js';
import { lomResolveFieldLocation } from './places.js';
import { LOM_DEPTH_PER_PX } from './scene-picture.js';
import { isLomWorldPick, LOM_WORLD_PART_CELLS, lomWorldMapCellToWorld } from './world-map.js';

export const LOM_GAME_ID = 'legend-of-mana';

const BOOT_SENTINEL_A_READY = 11;
const BOOT_SENTINEL_B_READY = 19;
const SAVED_OPTION_GAME_CLEARED = 0x04;
const LAND_SLOT_COUNT = 34;
const EVENT_SLOT_COUNT = 78;
const EVENT_STAGE = { LISTED: 2, DONE: 8, FAILED: 15 } as const;
const PSX_RAM_MIN = 0x80010000;
const PSX_RAM_MAX = 0x801f0000;

export interface LomRawPartyMember {
    readonly name: string;
    readonly kind: number; // 0=Male Hero, 1=Female Hero, 2=Guest, 3=Pet, 4=Golem
    readonly level: number;
    readonly exp: number;
    /** Live Current HP when `FIELD.BIN` is active; `null` off the field (`g_saved_game` holds Max HP only). */
    readonly hp: number | null;
    readonly maxHp: number;
    /** Live ST Gauge (`0..100%`) when `FIELD.BIN` is active; `null` off the field. */
    readonly stGauge: number | null;
    readonly weaponPower: number;
    readonly weaponName: string;
    readonly power: number;
    readonly skill: number;
    readonly defense: number;
    readonly magic: number;
    readonly con: number;
    readonly spirit: number;
    readonly charm: number;
    readonly luck: number;
}

export interface LomRawFieldActor {
    readonly slot: number;
    readonly presence: number; // 0x00=visible, 0xFE=hidden, 0xFF=unused
    readonly resourceIndex: number; // 8 = common chest / fixed prop
    readonly x: number; // 24.8 fixed-point world X
    readonly y: number; // 24.8 fixed-point vertical height (-y = elevation up)
    readonly z: number; // 24.8 fixed-point world Z (+Z = North)
    readonly direction: number; // 0..255 clockwise (0=E, 64=S, 128=W, 192=N)
    readonly hp: number;
    readonly maxHp: number;
    /** the bit that gives it the game's own boss panel */
    readonly isBoss: boolean;
    /** the monster group it fights in, 0 for none */
    readonly group: number;
    readonly stateFlags: number; // bit 9 (0x200) = KO
    readonly key: number;
    readonly enabledEvents: number;
    readonly contact: number; // bit 5 (0x20) = no_hit_test
    readonly label: string;
}

export interface LomRawLandSlot {
    readonly flags: number; // bit 0=obtained, bit 1=placed, bit 2=cleared
    readonly cell: number; // col = cell & 0xF, row = cell >>> 4 (0xFF = unplaced)
}

export interface LomRaw {
    readonly bootSentinelA: number;
    readonly bootSentinelB: number;
    readonly gameState: number;
    readonly primaryOverlay: number;
    readonly secondaryOverlay: number;
    readonly saveTag: number;
    readonly movieEndState: number;
    readonly currentLand: number;
    readonly sceneId: number;
    readonly savedOptions: number;
    readonly lucre: number;
    readonly playtimeMs: number;
    readonly techniquesLearned: number;
    readonly abilitiesLearned: number;
    readonly corralPets: number;
    readonly ownedGolems: number;
    readonly cactusDiaries: number;
    readonly enemiesDefeated: number;
    readonly hero: LomRawPartyMember | null;
    readonly guest: LomRawPartyMember | null;
    readonly companion: LomRawPartyMember | null;
    readonly lands: readonly LomRawLandSlot[];
    readonly eventStages: readonly number[];
    /** `LOM_CHEST_FLAGS`' bytes: the treasure chests' opened bits */
    readonly chestFlags: readonly number[];
    /** the size of the room on screen, or null before the first */
    readonly room: RoomSize | null;
    readonly worldPick: number;
    /** the cell under the pointer, or null while the game moves the paper for a scene or shows the spirits */
    readonly wmapCell: { readonly col: number; readonly row: number } | null;
    readonly fieldGoverCountdown: number;
    readonly fieldModalState: number;
    readonly fieldTitlePrompt: number;
    readonly fieldTextSession: number;
    readonly fieldScenePending: number;
    readonly fieldTransition: number;
    /** The game has faded the whole field to black, as it does until a room is loaded. */
    readonly fieldIsBlack: boolean;
    readonly fieldActiveGroup: number;
    readonly fieldBattleEntry: number;
    readonly fieldActorHeapWord: number;
    readonly fieldActors: readonly LomRawFieldActor[];
}

interface RoomSize {
    readonly width: number;
    readonly depth: number;
}

/** how far outside a room's painting, in its pixels, someone may walk on or off */
const OFFSTAGE_PX = 64;

/* the props every room shares, its chests the first of them */
const SHARED_PROPS = 8;
const FIRST_OTHER_PROP = 0x14;
/** LOM-26: a chest stands in the room as people do, but its mark is the Map's own pin. */
export const isLomChest = ({ resourceIndex, key }: Pick<LomRawFieldActor, 'resourceIndex' | 'key'>): boolean => resourceIndex === SHARED_PROPS && key < FIRST_OTHER_PROP;

/** Not one of those the game parks far outside the room (LOM-19). With no room yet, nobody is hidden. */
function isNearRoom({ x, z }: Pick<PlacedActor, 'x' | 'z'>, room: RoomSize | null): boolean {
    if (!room) return true;
    const offstageDepth = OFFSTAGE_PX * LOM_DEPTH_PER_PX;
    return x >= -OFFSTAGE_PX && x <= room.width + OFFSTAGE_PX && z >= -offstageDepth && z <= room.depth + offstageDepth;
}

/** The size of the room the game has on screen; null until its first one. */
function readRoomSize(memory: GameMemory): RoomSize | null | 'failed' {
    const bounds = memory.read(addr(LOM_ADDR_MAP_BOUNDS), 4);
    if (!bounds) return 'failed';
    const [width, depth] = [bounds.readInt16LE(0), bounds.readUInt16LE(2)];
    return width > 0 && depth > 0 ? { width, depth } : null;
}

function emptyMenuState(phase: 'loading' | 'title', asOf: number): GameState {
    return {
        phase,
        provenance: { source: 'ram', asOf },
        locationId: 'menus',
        position: null,
        objectives: {},
        flags: {},
        counters: {},
    };
}

function combinedLandFlags(lands: readonly LomRawLandSlot[], landId: number): number {
    const base = lands[landId]?.flags ?? 0;
    if (landId === 24) {
        return base | (lands[33]?.flags ?? 0);
    }
    if (landId === 16) {
        return base | (lands[23]?.flags ?? 0);
    }
    return base;
}

/* The Mana Spirits have pictures but no read: listed so their Ref rows read unknown, never not held */
const SPIRITS_UNREAD = LOM_MANA_SPIRITS.map(lomSpiritItemId);

export function lomState(
    raw: LomRaw,
    asOf: number,
    tracked: ReadonlySet<LomEvidenceGroup> = LOM_TRACKED,
): GameState | null {
    /* 1. BIOS / Kernel / CHECKPS piracy splash */
    if (
        raw.bootSentinelA !== BOOT_SENTINEL_A_READY ||
        raw.bootSentinelB !== BOOT_SENTINEL_B_READY ||
        raw.primaryOverlay === LOM_OVERLAY_CHECKPS
    ) {
        return emptyMenuState('loading', asOf);
    }

    /*
     * 2. Intro/Title-Idle FMV (`gameState === 8`, `OPEN.STR`), Title Screen (`TITLE.BIN`),
     *    `CLOAD.BIN` before `FIELD.BIN` loads, and pre-game New Game naming / World Select.
     *    CRITICAL: Never gate `gameState === 9` (Home opening gameplay after `POST.STR`),
     *    `gameState === 7` once `primaryOverlay === 4` (`FIELD.BIN` after Continue load),
     *    or `gameState === 10` (Game Clear field session).
     */
    if (
        raw.gameState === 8 ||
        raw.gameState === 2 ||
        raw.gameState === 4 ||
        raw.primaryOverlay === LOM_OVERLAY_TITLE ||
        (raw.gameState === 7 && raw.primaryOverlay !== LOM_OVERLAY_FIELD) ||
        raw.gameState === 3 ||
        (raw.primaryOverlay === LOM_OVERLAY_WSEL &&
            raw.gameState === 5 &&
            ((raw.savedOptions & SAVED_OPTION_GAME_CLEARED) === 0 || raw.hero === null)) ||
        raw.hero === null
    ) {
        return emptyMenuState('title', asOf);
    }

    /* Lucre, levels and HP as the game holds them, a hacked save's included (fail-loud.md, "The
     * game's own value", decided 2026-12-17) */
    /* Assemble persistent Artifacts, Events, & Party counters from `g_saved_game` */
    const inventory: string[] = [];
    let artifactsObtained = 0;
    let artifactsInBag = 0;
    let landsPlaced = 0;
    const artifactFlags: Record<string, boolean> = {};

    for (const art of LOM_ARTIFACTS) {
        const flags = combinedLandFlags(raw.lands, art.landId);
        const obtained = (flags & 0x01) !== 0;
        const placed = (flags & 0x02) !== 0;
        if (obtained || placed) {
            inventory.push(art.id);
            artifactsObtained += 1;
        }
        if (obtained && !placed) {
            artifactsInBag += 1;
        }
        if (placed) {
            landsPlaced += 1;
        }
        artifactFlags[`placed_${art.id}`] = placed;
    }

    let eventsCompleted = 0;
    let eventsActive = 0;
    let eventsFailed = 0;
    const eventFlags: Record<string, boolean> = {};

    for (const ev of LOM_EVENTS) {
        const stage = raw.eventStages[ev.eventId] ?? 0;
        /* as the game's own Event List marks them: listed from 2, a circle from 8, a cross at 15 */
        const isActive = stage >= EVENT_STAGE.LISTED && stage < EVENT_STAGE.DONE;
        const isDone = stage >= EVENT_STAGE.DONE && stage < EVENT_STAGE.FAILED;
        const isFailed = stage === EVENT_STAGE.FAILED;
        if (isDone) eventsCompleted += 1;
        if (isActive) eventsActive += 1;
        if (isFailed) eventsFailed += 1;
        if (tracked.has('events')) {
            eventFlags[ev.doneFlagId] = isDone;
            eventFlags[ev.activeFlagId] = isActive;
            eventFlags[ev.failedFlagId] = isFailed;
        }
    }

    const counters: Record<string, number> = {
        maxHp: raw.hero.maxHp,
        level: raw.hero.level,
        exp: raw.hero.exp,
        ...lomLevelCounters(raw.hero.level, raw.hero.exp),
        weaponPower: raw.hero.weaponPower,
        power: raw.hero.power,
        skill: raw.hero.skill,
        defense: raw.hero.defense,
        magic: raw.hero.magic,
        con: raw.hero.con,
        spirit: raw.hero.spirit,
        charm: raw.hero.charm,
        luck: raw.hero.luck,
        lucre: raw.lucre,
        playtimeMs: raw.playtimeMs,
        artifactsObtained,
        artifactsInBag,
        landsPlaced,
        ...(tracked.has('events') ? { eventsCompleted, eventsActive, eventsFailed } : {}),
        ...(tracked.has('diaries') ? { cactusDiaries: raw.cactusDiaries } : {}),
        techniquesLearned: raw.techniquesLearned,
        abilitiesLearned: raw.abilitiesLearned,
        corralPets: raw.corralPets,
        ownedGolems: raw.ownedGolems,
        enemiesDefeated: raw.enemiesDefeated,
    };
    if (raw.hero.hp !== null) {
        counters.hp = raw.hero.hp;
    }
    if (raw.hero.stGauge !== null) {
        counters.stGauge = raw.hero.stGauge;
    }

    if (raw.guest && tracked.has('companions')) {
        if (raw.guest.hp !== null) counters.guestHp = raw.guest.hp;
        counters.guestMaxHp = raw.guest.maxHp;
        counters.guestLevel = raw.guest.level;
    }
    if (raw.companion && tracked.has('companions')) {
        if (raw.companion.hp !== null) counters.companionHp = raw.companion.hp;
        counters.companionMaxHp = raw.companion.maxHp;
        counters.companionLevel = raw.companion.level;
    }

    const baseFlags: Record<string, boolean> = {
        newGamePlus: (raw.savedOptions & 0x04) !== 0,
        ...(tracked.has('companions')
            ? { hasGuest: raw.guest !== null, hasCompanion: raw.companion !== null }
            : {}),
        ...(tracked.has('combat') ? { inBattle: false } : {}),
        gameOver: false,
        ...artifactFlags,
        ...eventFlags,
    };

    const flagSets: Record<string, number[]> = tracked.has('chests') ? { [LOM_CHESTS_SET]: [...raw.chestFlags] } : {};

    /* 3. Story FMV (`POST.STR` / `END1..FIN.STR`) before `run_field_scene()` populates field actors */
    if (
        (raw.gameState === 9 || raw.gameState === 10) &&
        raw.primaryOverlay !== LOM_OVERLAY_WMAP &&
        (raw.primaryOverlay !== LOM_OVERLAY_FIELD ||
            (raw.secondaryOverlay === LOM_OVERLAY_MOVIE &&
                (raw.fieldActors[0]?.maxHp ?? 0) === 0))
    ) {
        return {
            phase: 'cutscene',
            provenance: { source: 'ram', asOf },
            locationId: 'cutscene',
            position: null,
            inventory,
            inventoryUnread: SPIRITS_UNREAD,
            objectives: {},
            flags: baseFlags,
            flagSets,
            counters,
        };
    }

    /* 4. Fa'Diel World Map / Land Make (`WMAP.BIN` or NG+ `WSEL.BIN`) */
    if (
        raw.primaryOverlay === LOM_OVERLAY_WMAP ||
        raw.primaryOverlay === LOM_OVERLAY_WSEL
    ) {
        /* on World Select the player is still picking a part of the world, so stands in none */
        const cell = raw.primaryOverlay === LOM_OVERLAY_WMAP ? raw.wmapCell : null;
        const [x, y, z] = cell ? lomWorldMapCellToWorld(raw.worldPick, cell.col, cell.row) : [0, 0, 0];
        if (cell) {
            counters.wmapCol = cell.col;
            counters.wmapRow = cell.row;
        }
        return {
            phase: 'in_stage',
            provenance: { source: 'ram', asOf },
            locationId: 'world-map',
            position: cell ? { x, y, z, headingDeg: 0 } : null,
            inventory,
            inventoryUnread: SPIRITS_UNREAD,
            objectives: {},
            flags: { ...baseFlags, onWorldMap: true },
            flagSets,
            counters,
        };
    }

    /* 5. Streaming transition between known overlays (`0` or `4..20`) */
    if (raw.primaryOverlay !== LOM_OVERLAY_FIELD) {
        if (raw.primaryOverlay !== 0 && (raw.primaryOverlay < 4 || raw.primaryOverlay > 20)) {
            return null;
        }
        const pendingLoc = lomResolveFieldLocation(raw.currentLand, raw.sceneId);
        if (pendingLoc === null) return null;
        return {
            phase: 'loading',
            provenance: { source: 'ram', asOf },
            locationId: pendingLoc,
            position: null,
            inventory,
            inventoryUnread: SPIRITS_UNREAD,
            objectives: {},
            flags: baseFlags,
            flagSets,
            counters,
        };
    }

    /* 6. Active `FIELD.BIN` exploration, sub-menus, or real-time battle */
    const locationId = lomResolveFieldLocation(raw.currentLand, raw.sceneId);
    if (locationId === null) return null;
    /*
     * `FIELD.BIN` reuses `0x80140000` (`FIELD_CD_BUFFER_AREA`) for actor CD streams while
     * `g_field_actor_heap` (`0x80158000`) holds `0x80401800` (`field_reset_actor_resources`).
     * Synchronous secondary overlays (`MENU.BIN` 6, `ZUKAN.BIN` 8, `GOLEM.BIN` 9) overwrite
     * `0x80158000` while open and restore `0x80401800` immediately on exit.
     */
    const secondaryOverlayActive = raw.fieldActorHeapWord !== LOM_FIELD_ACTOR_HEAP_ACTIVE;
    const isGameOver =
        raw.fieldGoverCountdown > 0 ||
        (secondaryOverlayActive && raw.secondaryOverlay === LOM_OVERLAY_GOVER);
    const isMenuOpen =
        secondaryOverlayActive &&
        (raw.secondaryOverlay === LOM_OVERLAY_MENU ||
            raw.secondaryOverlay === LOM_OVERLAY_ZUKAN ||
            raw.secondaryOverlay === LOM_OVERLAY_GOLEM);
    /* LOM-29: a menu and Game Over draw over a field that may stay black */
    const isBlack = raw.fieldIsBlack && !isMenuOpen && !isGameOver;
    const isLoading =
        isBlack || raw.fieldScenePending !== 0 || (raw.fieldTransition & 0xc0000000) !== 0;
    const isPaused =
        (raw.fieldModalState >= 1 && raw.fieldModalState <= 5) ||
        isMenuOpen ||
        raw.fieldTitlePrompt !== 0 ||
        raw.fieldTextSession !== 0;
    /* the group of monsters being fought, which the game's own HUD goes by */
    const inBattle = raw.fieldActiveGroup !== 0;

    const phase: GameState['phase'] = isLoading
        ? 'loading'
        : isGameOver
          ? 'cutscene'
          : isPaused
            ? 'paused'
            : 'in_stage';

    const heroActor = raw.fieldActors[0];
    const position: GameState['position'] =
        !isLoading && heroActor && heroActor.presence === 0x00
            ? {
                  x: heroActor.x / 256,
                  y: -heroActor.y / 256 || 0,
                  z: lomPaintedZ(heroActor.z / 256, -heroActor.y / 256),
                  headingDeg: lomDirectionToHeadingDeg(heroActor.direction),
                  roomId: raw.sceneId,
              }
            : null;

    const enemies: EnemyActor[] = [];
    const npcs: NpcActor[] = [];

    if (!isLoading) {
        for (const actor of raw.fieldActors) {
            /* hidden but still in the fight: an animation stands in for it as it attacks, is hit or
             * is frozen, or its script hides it, when the game keeps a boss's panel up */
            const isStoodIn =
                inBattle &&
                actor.presence === LOM_ACTOR_HIDDEN &&
                (actor.isBoss ||
                    (actor.contact & LOM_CONTACT_ANIMATION_HIDDEN) !== 0 ||
                    (actor.stateFlags & LOM_OBJECT_FROZEN) !== 0);
            if (actor.slot < 3 || (actor.presence !== 0x00 && !isStoodIn)) continue;
            const entry: PlacedActor = {
                id: `actor-${actor.slot}`,
                label: actor.label || (inBattle ? 'Monster' : 'Person or object'),
                x: actor.x / 256,
                y: -actor.y / 256 || 0,
                z: lomPaintedZ(actor.z / 256, -actor.y / 256),
                headingDeg: lomDirectionToHeadingDeg(actor.direction),
                roomId: raw.sceneId,
            };

            /* LOM-12: the monsters of the group being fought, until they fall. Until the battle is
             * set up, a slot still holds the health and boss bit of the last monster in it */
            const isFighting =
                inBattle &&
                raw.fieldBattleEntry === 0 &&
                actor.group === raw.fieldActiveGroup &&
                actor.hp > 0 &&
                actor.maxHp > 0 &&
                (actor.stateFlags & LOM_OBJECT_KNOCKED_OUT) === 0;

            if (isFighting) {
                enemies.push({
                    ...entry,
                    health: { left: actor.hp, full: actor.maxHp },
                    ...(actor.isBoss ? { boss: true as const } : {}),
                });
            } else if (!inBattle && !isLomChest(actor) && isNearRoom(entry, raw.room) && ((actor.enabledEvents & 0x03) !== 0 || actor.resourceIndex === SHARED_PROPS)) {
                npcs.push(entry);
            }
        }
    }

    const combat = tracked.has('combat');
    if (combat && !isLoading) counters.enemiesInRoom = enemies.length;

    return {
        phase,
        provenance: { source: 'ram', asOf },
        locationId,
        position,
        ...(!isLoading ? { ...(combat ? { enemies } : {}), npcs } : {}),
        inventory,
        inventoryUnread: SPIRITS_UNREAD,
        objectives: {},
        flags: {
            ...baseFlags,
            ...(tracked.has('combat') ? { inBattle } : {}),
            gameOver: isGameOver,
        },
        flagSets,
        counters,
    };
}

const addr = (guest: number): bigint => BigInt(guest >>> 0);

function popcount32(word: number): number {
    let v = word >>> 0;
    let c = 0;
    while (v !== 0) {
        v &= v - 1;
        c += 1;
    }
    return c;
}

const LOM_LEVEL_MAX = 99;

/* The EXP in all at which a level ends. The game keeps no table of it: this is its own sum
 * (`field_level_threshold`, lom-decomp, MIT) */
const lomLevelEnd = (level: number): number => 20 * level * level - 10 * level;

/** The Status screen's EXP left to the next level, and what the level takes in all (LOM-11). */
function lomLevelCounters(level: number, exp: number): Record<string, number> {
    if (level >= LOM_LEVEL_MAX) return { expToNext: 0 };
    /* no such level, or all the EXP it holds or more (the next is due): 0 would say there's none left to gain */
    if (level < 1 || exp >= lomLevelEnd(level)) return {};
    return {
        expToNext: lomLevelEnd(level) - exp,
        expStep: lomLevelEnd(level) - lomLevelEnd(level - 1),
    };
}

function readPartyMember(
    partyBuf: Uint8Array,
    partyView: DataView,
    slot: number,
    liveActor: LomRawFieldActor | undefined,
    inField: boolean,
): LomRawPartyMember | null {
    const base = slot * LOM_ADDR_PARTY_STRIDE;
    if (base + LOM_ADDR_PARTY_STRIDE > partyBuf.byteLength) return null;
    if ((partyBuf[base] ?? 0) === 0) return null;

    const name = decodeLomText(partyBuf, base + LOM_CHARACTER.NAME, 24);
    if (name.length === 0) return null;

    const kind = (partyBuf[base + LOM_CHARACTER.INFO] ?? 0) & 0x7f;
    const progress = partyView.getUint32(base + LOM_CHARACTER.PROGRESS, true);
    const level = progress & 0xff;
    const exp = progress >>> 8;
    const savedMaxHp = partyView.getUint16(base + LOM_CHARACTER.HP, true);
    const weaponPower = partyView.getUint16(base + LOM_CHARACTER.WEAPON_POWER, true);
    const weaponName = decodeLomText(partyBuf, base + LOM_CHARACTER.EQUIPMENT, 20);

    let hp: number | null = null;
    let maxHp = savedMaxHp;
    const stGauge: number | null = null;
    if (inField && liveActor && liveActor.presence !== 0xff && liveActor.maxHp > 0) {
        maxHp = liveActor.maxHp;
        hp = liveActor.hp;
    }

    return {
        name,
        kind,
        level,
        exp,
        hp,
        maxHp,
        stGauge,
        weaponPower,
        weaponName,
        power: partyView.getUint16(base + LOM_CHARACTER.STATS + 0, true) >>> 9,
        skill: partyView.getUint16(base + LOM_CHARACTER.STATS + 2, true) >>> 9,
        defense: partyView.getUint16(base + LOM_CHARACTER.STATS + 4, true) >>> 9,
        magic: partyView.getUint16(base + LOM_CHARACTER.STATS + 6, true) >>> 9,
        con: partyView.getUint16(base + LOM_CHARACTER.STATS + 8, true) >>> 9,
        spirit: partyView.getUint16(base + LOM_CHARACTER.STATS + 10, true) >>> 9,
        charm: partyView.getUint16(base + LOM_CHARACTER.STATS + 12, true) >>> 9,
        luck: partyView.getUint16(base + LOM_CHARACTER.STATS + 14, true) >>> 9,
    };
}

export function readLomRaw(memory: GameMemory): LomRaw | null {
    const readStamp = () => memory.read(addr(LOM_ADDR_PLAY_TIME), 4)?.readUInt32LE(0) ?? null;

    const sampled = seqlockSample(readStamp, () => {
        const bootSentinelA = memory.read(addr(LOM_ADDR_BOOT_SENTINEL_A), 4)?.readUInt32LE(0);
        const bootSentinelB = memory.read(addr(LOM_ADDR_BOOT_SENTINEL_B), 4)?.readUInt32LE(0);
        const gameState = memory.read(addr(LOM_ADDR_GAME_STATE), 4)?.readInt32LE(0);
        const primaryOverlay = memory.read(addr(LOM_ADDR_PRIMARY_OVERLAY), 4)?.readUInt32LE(0);
        const secondaryOverlay = memory.read(addr(LOM_ADDR_SECONDARY_OVERLAY), 4)?.readUInt32LE(0);
        const saveTag = memory.read(addr(LOM_ADDR_SAVE_COMPAT_TAG), 1)?.readUInt8(0);
        const movieEndState = memory.read(addr(LOM_ADDR_MOVIE_END_STATE), 1)?.readUInt8(0);
        const currentLand = memory.read(addr(LOM_ADDR_CURRENT_LAND), 2)?.readUInt16LE(0);
        const entrySceneWord = memory.read(addr(LOM_ADDR_FIELD_ENTRY_SCENE), 4)?.readUInt32LE(0);
        const savedOptions = memory.read(addr(LOM_ADDR_SAVED_OPTIONS), 4)?.readUInt32LE(0);
        const lucre = memory.read(addr(LOM_ADDR_LUCRE), 4)?.readUInt32LE(0);
        const playFrames = memory.read(addr(LOM_ADDR_PLAY_TIME), 4)?.readInt32LE(0);
        const techBuf = memory.read(addr(LOM_ADDR_TECHNIQUE_BITS), 11 * 4);
        const abilBuf = memory.read(addr(LOM_ADDR_ABILITY_BITS), 3 * 4);
        const petsBuf = memory.read(addr(LOM_ADDR_PETS), 5 * LOM_PET_STRIDE);
        const golemByte = memory.read(addr(LOM_ADDR_GOLEM_COUNT), 1)?.readUInt8(0);
        const encycBuf = memory.read(addr(LOM_ADDR_ENCYCLOPEDIA_BITS), 32 * 4);
        const rawEnemiesDefeated = memory.read(addr(LOM_ADDR_ENEMIES_DEFEATED), 4)?.readInt32LE(0);
        const landsBuf = memory.read(addr(LOM_ADDR_LANDS), LAND_SLOT_COUNT * LOM_LAND_STRIDE);
        const eventBuf = memory.read(addr(LOM_ADDR_EVENT_WORDS), 16 * 4);
        const chestBuf = memory.read(
            addr(LOM_ADDR_SCRIPT_WORDS + LOM_CHEST_FLAGS.start),
            LOM_CHEST_FLAGS.end - LOM_CHEST_FLAGS.start,
        );
        const partyMem = memory.read(
            addr(LOM_ADDR_HERO_RECORD),
            LOM_PARTY_SLOTS * LOM_ADDR_PARTY_STRIDE,
        );

        if (
            bootSentinelA === undefined ||
            bootSentinelB === undefined ||
            gameState === undefined ||
            primaryOverlay === undefined ||
            secondaryOverlay === undefined ||
            saveTag === undefined ||
            movieEndState === undefined ||
            currentLand === undefined ||
            entrySceneWord === undefined ||
            savedOptions === undefined ||
            lucre === undefined ||
            playFrames === undefined ||
            !techBuf ||
            !abilBuf ||
            !petsBuf ||
            golemByte === undefined ||
            !encycBuf ||
            rawEnemiesDefeated === undefined ||
            !landsBuf ||
            !eventBuf ||
            !chestBuf ||
            !partyMem
        ) {
            return null;
        }

        const playtimeMs = Math.round((playFrames * 1000) / 60);

        let techniquesLearned = 0;
        for (let i = 0; i < 11; i++) {
            techniquesLearned += popcount32(techBuf.readUInt32LE(i * 4) & 0x00ffffff);
        }

        let abilitiesLearned = 0;
        for (let i = 0; i < 3; i++) {
            const mask = i === 2 ? 0x00ffffff : 0xffffffff;
            abilitiesLearned += popcount32(abilBuf.readUInt32LE(i * 4) & mask);
        }

        let corralPets = 0;
        for (let i = 0; i < 5; i++) {
            if (petsBuf.readUInt8(i * LOM_PET_STRIDE) !== 0) corralPets += 1;
        }
        const ownedGolems = golemByte & 0x0f;

        let cactusDiaries = 0;
        for (const diaryId of LOM_DIARY_IDS) {
            const bit = 200 + diaryId;
            const word = encycBuf.readUInt32LE((bit >>> 5) * 4);
            if (((word >>> (bit & 31)) & 1) !== 0) cactusDiaries += 1;
        }

        const enemiesDefeated = rawEnemiesDefeated;

        const lands: LomRawLandSlot[] = [];
        for (let i = 0; i < LAND_SLOT_COUNT; i++) {
            const off = i * LOM_LAND_STRIDE;
            lands.push({
                flags: landsBuf.readUInt8(off),
                cell: landsBuf.readUInt8(off + 1),
            });
        }

        const eventStages: number[] = [];
        for (let evId = 0; evId < EVENT_SLOT_COUNT; evId++) {
            const word = eventBuf.readUInt32LE((evId >>> 3) * 4);
            eventStages.push((word >>> ((evId & 7) * 4)) & 0x0f);
        }

        let worldPick = 0;
        let wmapCell: LomRaw['wmapCell'] = null;
        if (primaryOverlay === LOM_OVERLAY_WMAP) {
            const word = (address: number): number | undefined => memory.read(addr(address), 4)?.readInt32LE(0);
            const cursorCol = word(LOM_ADDR_WMAP_CURSOR_COL);
            const cursorRow = word(LOM_ADDR_WMAP_CURSOR_ROW);
            const viewMode = word(LOM_ADDR_WMAP_VIEW_MODE);
            const scrollMode = word(LOM_ADDR_WMAP_SCROLL_MODE);
            const sequences = word(LOM_ADDR_WMAP_SEQUENCES);
            const view = memory.read(addr(LOM_ADDR_WMAP_VIEW), 8);
            const pick = word(LOM_ADDR_WORLD_PICK);
            if (cursorCol === undefined || cursorRow === undefined || !view) return null;
            if (viewMode === undefined || scrollMode === undefined || sequences === undefined) return null;
            if (pick === undefined || !isLomWorldPick(pick)) return null;
            worldPick = pick;
            const col = Math.trunc(view.readInt32LE(0) / LOM_WMAP_CELL_SPACING) + cursorCol;
            const row = Math.trunc(view.readInt32LE(4) / LOM_WMAP_CELL_SPACING) + cursorRow;
            const isPlayersView = viewMode === LOM_WMAP_VIEW_MODE_MAP && scrollMode !== LOM_WMAP_SCROLL_SCRIPTED && sequences === 0;
            /* off the paper: the World Map is still loading, and the pointer isn't set */
            const isOnPaper = [col, row].every(at => at >= 0 && at < LOM_WORLD_PART_CELLS);
            if (isPlayersView && isOnPaper) wmapCell = { col, row };
        }

        const inField = primaryOverlay === LOM_OVERLAY_FIELD;
        let fieldGoverCountdown = 0;
        let fieldModalState = 0;
        let fieldTitlePrompt = 0;
        let fieldTextSession = 0;
        let fieldScenePending = 0;
        let fieldTransition = 0;
        let fieldIsBlack = false;
        let fieldActiveGroup = 0;
        let fieldBattleEntry = 0;
        let fieldActorHeapWord = 0;
        const fieldActors: LomRawFieldActor[] = [];
        let room: RoomSize | null = null;
        let heroStGauge: number | null = null;

        if (inField) {
            const roomRead = readRoomSize(memory);
            if (roomRead === 'failed') return null;
            room = roomRead;
            const rawGover = memory.read(addr(LOM_ADDR_FIELD_GOVER_COUNTDOWN), 4)?.readInt32LE(0);
            const rawModal = memory.read(addr(LOM_ADDR_FIELD_MODAL_STATE), 4)?.readInt32LE(0);
            const rawPrompt = memory.read(addr(LOM_ADDR_FIELD_TITLE_PROMPT), 4)?.readInt32LE(0);
            const rawText = memory.read(addr(LOM_ADDR_FIELD_TEXT_SESSION), 4)?.readInt32LE(0);
            const rawPending = memory.read(addr(LOM_ADDR_FIELD_SCENE_PENDING), 4)?.readInt32LE(0);
            const rawTrans = memory.read(addr(LOM_ADDR_FIELD_TRANSITION), 4)?.readUInt32LE(0);
            const brightness = memory.read(addr(LOM_ADDR_FIELD_BRIGHTNESS), 6);
            const rawGroup = memory.read(addr(LOM_ADDR_FIELD_ACTIVE_GROUP), 4)?.readInt32LE(0);
            const rawEntry = memory.read(addr(LOM_ADDR_FIELD_BATTLE_ENTRY), 4)?.readInt32LE(0);
            const rawHeapWord = memory.read(addr(LOM_ADDR_FIELD_ACTOR_HEAP), 4)?.readUInt32LE(0);
            const actorsBuf = memory.read(
                addr(LOM_ADDR_FIELD_ACTORS),
                LOM_FIELD_ACTOR_SLOTS * LOM_FIELD_ACTOR_STRIDE,
            );
            const statesBuf = memory.read(
                addr(LOM_ADDR_FIELD_OBJECT_STATES),
                LOM_FIELD_ACTOR_SLOTS * LOM_FIELD_STATE_STRIDE,
            );
            if (
                rawGover === undefined ||
                rawModal === undefined ||
                rawPrompt === undefined ||
                rawText === undefined ||
                rawPending === undefined ||
                rawTrans === undefined ||
                !brightness ||
                rawGroup === undefined ||
                rawEntry === undefined ||
                rawHeapWord === undefined ||
                !actorsBuf ||
                !statesBuf
            ) {
                return null;
            }
            fieldGoverCountdown = rawGover;
            fieldModalState = rawModal;
            fieldTitlePrompt = rawPrompt;
            fieldTextSession = rawText;
            fieldScenePending = rawPending;
            fieldTransition = rawTrans;
            fieldIsBlack = [0, 2, 4].every(at => brightness.readUInt16LE(at) === 0);
            fieldActiveGroup = rawGroup;
            fieldBattleEntry = rawEntry;
            fieldActorHeapWord = rawHeapWord;

            heroStGauge = Math.round(
                (statesBuf.readUInt16LE(LOM_FIELD_STATE.TECHNIQUE_GAUGE) * 100) / 255,
            );
            for (let slot = 0; slot < LOM_FIELD_ACTOR_SLOTS; slot++) {
                const aOff = slot * LOM_FIELD_ACTOR_STRIDE;
                const sOff = slot * LOM_FIELD_STATE_STRIDE;
                const presence = actorsBuf.readUInt8(aOff + LOM_FIELD_ACTOR.PRESENCE);
                const labelPtr = statesBuf.readUInt32LE(sOff + LOM_FIELD_STATE.LABEL);
                let label = '';
                if (
                    slot >= 3 &&
                    (presence === 0x00 || presence === LOM_ACTOR_HIDDEN) &&
                    labelPtr >= PSX_RAM_MIN &&
                    labelPtr + 24 <= PSX_RAM_MAX
                ) {
                    const strBuf = memory.read(addr(labelPtr), 24);
                    if (!strBuf) return null;
                    label = decodeLomText(strBuf.data, 0, 24);
                }
                fieldActors.push({
                    slot,
                    presence,
                    resourceIndex: actorsBuf.readUInt8(aOff + LOM_FIELD_ACTOR.RESOURCE_INDEX),
                    x: actorsBuf.readInt32LE(aOff + LOM_FIELD_ACTOR.X),
                    y: actorsBuf.readInt32LE(aOff + LOM_FIELD_ACTOR.Y),
                    z: actorsBuf.readInt32LE(aOff + LOM_FIELD_ACTOR.Z),
                    direction: actorsBuf.readUInt8(aOff + LOM_FIELD_ACTOR.DIRECTION),
                    maxHp: statesBuf.readUInt32LE(sOff + LOM_FIELD_STATE.MAXIMUM_HP),
                    hp: statesBuf.readUInt32LE(sOff + LOM_FIELD_STATE.CURRENT_HP) & 0x00ffffff,
                    isBoss: (statesBuf.readUInt32LE(sOff + LOM_FIELD_STATE.HP_DISPLAY) >>> 31) === 1,
                    group: statesBuf.readUInt8(sOff + LOM_FIELD_STATE.GROUP) & 0x0f,
                    stateFlags: statesBuf.readUInt32LE(sOff + LOM_FIELD_STATE.FLAGS),
                    key: statesBuf.readInt32LE(sOff + LOM_FIELD_STATE.KEY),
                    enabledEvents: statesBuf.readUInt16LE(sOff + LOM_FIELD_STATE.ENABLED_EVENTS),
                    contact: statesBuf.readUInt32LE(sOff + LOM_FIELD_STATE.CONTACT),
                    label,
                });
            }
        }

        const pBytes = partyMem.data;
        const pView = new DataView(pBytes.buffer, pBytes.byteOffset, pBytes.byteLength);
        const h = readPartyMember(pBytes, pView, 0, fieldActors[0], inField);
        const hero = h ? { ...h, stGauge: heroStGauge } : null;
        const guest = readPartyMember(pBytes, pView, 1, fieldActors[1], inField);
        const companion = readPartyMember(pBytes, pView, 2, fieldActors[2], inField);

        return {
            bootSentinelA,
            bootSentinelB,
            gameState,
            primaryOverlay,
            secondaryOverlay,
            saveTag,
            movieEndState,
            currentLand,
            sceneId: entrySceneWord & 0x7fff,
            savedOptions,
            lucre,
            playtimeMs,
            techniquesLearned,
            abilitiesLearned,
            corralPets,
            ownedGolems,
            cactusDiaries,
            enemiesDefeated,
            hero,
            guest,
            companion,
            lands,
            eventStages,
            chestFlags: [...chestBuf.data],
            room,
            worldPick,
            wmapCell,
            fieldGoverCountdown,
            fieldModalState,
            fieldTitlePrompt,
            fieldTextSession,
            fieldScenePending,
            fieldTransition,
            fieldIsBlack,
            fieldActiveGroup,
            fieldBattleEntry,
            fieldActorHeapWord,
            fieldActors,
        };
    });

    return sampled?.value ?? null;
}

/** A session decoding `tracked` groups: the shipped set, or every group for tests and evidence runs. */
export function lomSession(memory: GameMemory, tracked: ReadonlySet<LomEvidenceGroup>) {
    return {
        poll: () => {
            const raw = readLomRaw(memory);
            return raw ? lomState(raw, Date.now(), tracked) : null;
        },
        close: () => undefined,
    };
}

export const lomSource: GamePlugin = {
    gameId: LOM_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([
        [LOM_US_BUILD, { region: 'Legend of Mana (US, SLUS-01013, lom-decomp matching)' }],
    ]),
    executableHints: [],
    createSession: memory => lomSession(memory, LOM_TRACKED),
};
