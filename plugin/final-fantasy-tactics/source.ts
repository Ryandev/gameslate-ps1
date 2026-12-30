import type { EnemyActor, GameState, NpcActor } from '@mabelguide/sdk';
import { seqlockSample, type GameMemory, type GamePlugin } from '@mabelguide/sdk/plugin';
import {
    FFT_ADDR_BATTLE_COMPANION_STATE,
    FFT_ADDR_BATTLE_DEPLOY_FINISHED,
    FFT_ADDR_BATTLE_DEPLOY_SKIPPED,
    FFT_ADDR_BATTLE_INIT_STEP,
    FFT_ADDR_BATTLE_MAP_ID,
    FFT_ADDR_BATTLE_STATE,
    FFT_ADDR_BATTLE_STATUS_OPEN,
    FFT_ADDR_BATTLE_STATUS_SELECTED,
    FFT_ADDR_BATTLE_UNITS,
    FFT_ADDR_CASUALTIES_COUNT,
    FFT_ADDR_CD_DEST,
    FFT_ADDR_CD_STATE,
    FFT_ADDR_CURRENT_EVENT,
    FFT_ADDR_DAY,
    FFT_ADDR_DEPLOY_SQUAD_COUNT,
    FFT_ADDR_EXE_BASE,
    FFT_ADDR_FORMATION_MENU,
    FFT_ADDR_FORMATION_RUNNING,
    FFT_ADDR_FORMATION_UNITS_UP,
    FFT_ADDR_GIL,
    FFT_ADDR_INJURED_COUNT,
    FFT_ADDR_ITEM_LOCATION_FLAGS,
    FFT_ADDR_ITEM_QUANTITIES,
    FFT_ADDR_MONTH,
    FFT_ADDR_OPEN_DEPTH,
    FFT_ADDR_OPEN_HANDLERS,
    FFT_ADDR_OVERLAY_COMPANION,
    FFT_ADDR_OVERLAY_MAIN,
    FFT_ADDR_OVERLAY_WORLD,
    FFT_ADDR_PARTY_UNITS,
    FFT_ADDR_PLAYTIME_FRAMES,
    FFT_ADDR_SCENARIO_FINISH_OPS,
    FFT_ADDR_SCRIPT_MAP_ID,
    FFT_ADDR_STORY_PROGRESS,
    FFT_ADDR_TERRAIN_WIDTH,
    FFT_ADDR_TILES,
    FFT_ADDR_TREASURE_BITS,
    FFT_ADDR_UNEXPLORED_LANDS,
    FFT_ADDR_WLD_MENU_DEPTH,
    FFT_ADDR_WLD_MENU_TYPES,
    FFT_ADDR_WLD_SELECTED_LOC,
    FFT_ADDR_WLD_MARKER,
    FFT_WLD_MARKER,
    FFT_ADDR_WORLD_SHOP_MENU_RUNNING,
    FFT_ADDR_WORLD_LOCATION,
    FFT_ADDR_WORLD_MAP_FLAGS,
    FFT_ADDR_WORLD_PLACES,
    FFT_WORLD_PLACE_BYTES,
    FFT_WORLD_MAP_FLAG,
    FFT_ADDR_WORLD_SCREEN_REQ,
    FFT_ADDR_WORLD_SHOP_STEP,
    FFT_BATTLE_UNIT,
    FFT_BATTLE_UNIT_SLOTS,
    FFT_BATTLE_UNIT_STRIDE,
    FFT_COMPANION_ATTACK_MAGIC_4,
    FFT_COMPANION_OPTION_MAGIC,
    FFT_EXE_MAGIC_0,
    FFT_EXE_MAGIC_1,
    FFT_GAME_ID,
    FFT_ITEM_LOCATION_FLAG_BYTES,
    FFT_ITEM_TABLE_COUNT,
    FFT_OVERLAY_BATTLE_MAGIC,
    FFT_OVERLAY_OPEN_MAGIC,
    FFT_OVERLAY_WLDCORE_MAGIC,
    FFT_OVERLAY_WORLD_MAGIC,
    FFT_PARTY_REGULAR_SLOTS,
    FFT_PARTY_SLOTS,
    FFT_PARTY_STRIDE,
    FFT_PARTY_UNIT,
    FFT_TEAM_PLAYER_CONTROLLED,
    FFT_TILE_BYTES,
    FFT_TILES_A_LEVEL,
    FFT_US_BUILD,
} from './addresses.js';
import {
    FFT_JOB_NAMES,
    FFT_LEGENDARY_ARMS,
    FFT_SCRIPTURES_AND_NOVELS,
    FFT_ZODIAC_STONES,
} from './items.js';
import { fftFacingToHeadingDeg, fftGridTileToWorld, fftMarkerAngleToHeadingDeg, fftWorldCoordsToVec3 } from './map.js';
import {
    FFT_WORLD_MAP_LOCATION_ID,
    fftLocationForBattleMap,
    FFT_WORLD_PLACES_SET,
} from './places.js';
import { FFT_TRACKED, type FftEvidenceGroup } from './evidence.js';
import {
    FFT_BAR_TREASURES,
    FFT_LANDS_SET,
    FFT_RAMZA_JOBS,
    FFT_TREASURES_SET,
} from './checklists.js';
import { FFT_HIDDEN_ITEMS_SET } from './hidden-items.js';
import { decodeFftText, fftStepsUp } from './terrain.js';

export { FFT_GAME_ID } from './addresses.js';

const FFT_RAMZA_LAST_SPRITE_SET = 3;
/* The top of the menu stack while the map still shows (menu_stack_level_e): the map (0), a text
 * window (2), a message (3), a place's own menu (4), the change to an event (35), the focus on a
 * place (50), a road drawn (53), a place shown or hidden (54) */
const WLD_IN_STAGE_MENU_TYPES = new Set([0, 2, 3, 4, 35, 50, 53, 54]);

export interface FftRawBattleActor {
    readonly slot: number;
    readonly isPlayerLeader: boolean;
    readonly playerControlled: boolean;
    readonly allegiance: 'ally' | 'enemy' | 'crystal' | 'chest';
    readonly name: string;
    readonly jobName: string;
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    readonly ct: number;
    readonly level: number;
    readonly exp: number;
    readonly brave: number;
    readonly faith: number;
    readonly pa: number;
    readonly ma: number;
    readonly speed: number;
    readonly gridX: number;
    readonly gridY: number;
    /** The ground's height under the unit, in the game's steps (its "h"). */
    readonly steps: number;
    readonly facing: number;
    readonly hasTurn: boolean;
}

export interface FftRaw {
    readonly exeMagic0: number;
    readonly exeMagic1: number;
    readonly cdState: number;
    readonly cdDest: number;
    readonly mainOverlayMagic: number;
    readonly worldOverlayMagic: number;
    readonly companionMagic0: number;
    readonly companionMagic4: number;
    readonly openHandler: number;
    readonly worldMapFlags: number;
    readonly wldMenuDepth: number;
    /** The Formation screen is up, the World Map behind it or not. */
    readonly inFormation: boolean;
    readonly wldMenuType: number;
    readonly wldSelectedLoc: number;
    readonly worldMarker: { readonly x: number; readonly y: number; readonly angle: number } | null;
    readonly worldScreenReq: number;
    readonly inWorldShop: boolean;
    readonly battleInitStep: number;
    readonly battleState: number;
    readonly battleDeploySkipped: number;
    readonly battleDeployFinished: number;
    readonly battleCompanionState: number;
    readonly battleStatusSelected: number;
    readonly battleStatusOpen: number;
    readonly battleMapId: number;
    readonly terrainWidth: number;
    readonly terrainDepth: number;
    readonly scenarioFinishOp: number;
    readonly currentEvent: number;
    readonly deploySquadCount: number;
    readonly gil: number;
    readonly month: number;
    readonly day: number;
    readonly worldLocationId: number;
    readonly scriptMapId: number;
    readonly injuredCount: number;
    readonly casualtiesCount: number;
    readonly storyProgress: number;
    /** Null when a clock field is out of its range (memory not yet a running game). */
    readonly playtimeMs: number;
    readonly treasureBytes: readonly number[];
    readonly worldPlaceBytes: readonly number[];
    readonly unexploredLandsMask: number;
    readonly itemLocationFlags: readonly number[];
    /** False when no roster slot holds Ramza (before a game is loaded): his record is unknown. */
    readonly ramzaInRoster: boolean;
    readonly ramzaSpriteSet: number;
    readonly ramzaName: string;
    readonly ramzaJobId: number;
    readonly ramzaZodiac: number;
    readonly ramzaLevel: number;
    readonly ramzaExp: number;
    readonly ramzaBrave: number;
    readonly ramzaFaith: number;
    readonly ramzaUnlockedJobs24: number;
    readonly partyCount: number;
    readonly guestCount: number;
    readonly highestPartyLevel: number;
    readonly ownedItemIds: ReadonlySet<number>;
    readonly battleUnits: readonly FftRawBattleActor[];
}

const addr = (guest: number): bigint => BigInt(guest >>> 0);

export function fftChapterForProgress(
    storyProgress: number,
    ramzaSpriteSet: number,
): number {
    if (storyProgress <= 14) return 1;
    if (storyProgress <= 30) return 2;
    if (storyProgress <= 40 || (storyProgress === 41 && ramzaSpriteSet !== 3)) return 3;
    return 4;
}

export function fftHasTreasure(treasureBytes: readonly number[], treasureIndex: number): boolean {
    const byteOffset = (treasureIndex + 1) >>> 3;
    const bitMask = 1 << ((treasureIndex + 1) & 7);
    return ((treasureBytes[byteOffset] ?? 0) & bitMask) !== 0;
}

function popcount16(x: number): number {
    let v = x & 0xffff;
    let c = 0;
    while (v !== 0) {
        c += v & 1;
        v >>>= 1;
    }
    return c;
}

/* Every count, stat and clock is shown as the game holds it, a hacked save's included
 * (fail-loud.md, "The game's own value", decided 2026-12-17): no range check blanks the state. */

/** The campaign counters, flags and inventory: each group only once it is tracked. */
function fftCampaign(
    raw: FftRaw,
    tracked: ReadonlySet<FftEvidenceGroup>,
): {
    counters: Record<string, number>;
    flags: Record<string, boolean>;
    inventory: string[] | undefined;
    flagSets: Record<string, number[]>;
} {
    const counters: Record<string, number> = {};
    const flags: Record<string, boolean> = {};
    const inventory: string[] = [];
    const flagSets: Record<string, number[]> = {};

    if (tracked.has('campaign')) {
        counters['chapter'] = fftChapterForProgress(raw.storyProgress, raw.ramzaSpriteSet);
        counters['storyProgress'] = raw.storyProgress;
        counters['gil'] = raw.gil;
        counters['injured'] = raw.injuredCount;
        counters['casualties'] = raw.casualtiesCount;
        counters['playtimeMs'] = raw.playtimeMs;
    }

    if (tracked.has('treasures')) {
        let zodiacStonesHeld = 0;
        for (const stone of FFT_ZODIAC_STONES) {
            const held = fftHasTreasure(raw.treasureBytes, stone.treasureIndex);
            flags[`held_${stone.id}`] = held;
            if (held) {
                inventory.push(stone.id);
                zodiacStonesHeld++;
            }
        }
        let scripturesAndNovelsHeld = 0;
        for (const doc of FFT_SCRIPTURES_AND_NOVELS) {
            const held = fftHasTreasure(raw.treasureBytes, doc.treasureIndex);
            flags[`held_${doc.id}`] = held;
            if (held) {
                inventory.push(doc.id);
                scripturesAndNovelsHeld++;
            }
        }
        let rareTreasuresHeld = 0;
        for (const t of FFT_BAR_TREASURES) {
            if (fftHasTreasure(raw.treasureBytes, t)) rareTreasuresHeld++;
        }
        counters['zodiacStones'] = zodiacStonesHeld;
        counters['scripturesAndNovels'] = scripturesAndNovelsHeld;
        counters['rareTreasures'] = rareTreasuresHeld;
        counters['unexploredLands'] = popcount16(raw.unexploredLandsMask);
        flagSets[FFT_TREASURES_SET] = [...raw.treasureBytes];
        flagSets[FFT_LANDS_SET] = [raw.unexploredLandsMask & 0xff, raw.unexploredLandsMask >>> 8];
    }

    if (tracked.has('worldMap')) flagSets[FFT_WORLD_PLACES_SET] = [...raw.worldPlaceBytes];
    if (tracked.has('hiddenItems')) flagSets[FFT_HIDDEN_ITEMS_SET] = [...raw.itemLocationFlags];

    if (tracked.has('arms')) {
        for (const arm of FFT_LEGENDARY_ARMS) {
            if (raw.ownedItemIds.has(arm.itemId)) inventory.push(arm.id);
        }
    }

    if (tracked.has('roster')) {
        counters['partySize'] = raw.partyCount;
        counters['guestsInCompany'] = raw.guestCount;
        counters['highestLevel'] = raw.highestPartyLevel;
    }
    if (tracked.has('roster') && raw.ramzaInRoster) {
        let unlockedJobsCount = 0;
        for (const job of FFT_RAMZA_JOBS) {
            const unlocked =
                job.careerSlot <= 1 ||
                ((raw.ramzaUnlockedJobs24 >>> (23 - job.careerSlot)) & 1) !== 0;
            flags[`job_${job.careerSlot}`] = unlocked;
            if (unlocked) unlockedJobsCount++;
        }
        counters['unlockedJobs'] = unlockedJobsCount;
        setLevelCounters(counters, raw.ramzaLevel, raw.ramzaExp);
        counters['ramzaBrave'] = raw.ramzaBrave;
        counters['ramzaFaith'] = raw.ramzaFaith;
    }

    /* The inventory is one list: it ships only when all of it is tracked, because an item left
       off it reads as "not held" (unmet), not unknown. */
    const inventoryTracked = tracked.has('treasures') && tracked.has('arms');
    return { counters, flags, inventory: inventoryTracked ? inventory : undefined, flagSets };
}

function fftWorldMapPosition(raw: FftRaw): GameState['position'] {
    if (!raw.worldMarker) return null;
    const [x, y, z] = fftWorldCoordsToVec3(raw.worldMarker.x, raw.worldMarker.y);
    return { x, y, z, headingDeg: fftMarkerAngleToHeadingDeg(raw.worldMarker.angle) };
}

/* A level takes 100 EXP, whatever the level, and what's over is lost; the last one leads nowhere
 * (`battle_unit_try_level_up`) */
const FFT_LEVEL_EXP = 100;
const FFT_LEVEL_MAX = 99;

/**
 * Ramza's level and EXP, with what he still needs for the next one (FFT-17). In a battle his unit's
 * are set over his party record's, which may be a fight behind.
 */
function setLevelCounters(counters: Record<string, number>, level: number, exp: number): void {
    counters['ramzaLevel'] = level;
    counters['ramzaExp'] = exp;
    delete counters['expToNext'];
    delete counters['expStep'];
    if (level >= FFT_LEVEL_MAX) {
        counters['expToNext'] = 0;
    } else if (exp < FFT_LEVEL_EXP) {
        counters['expToNext'] = FFT_LEVEL_EXP - exp;
        counters['expStep'] = FFT_LEVEL_EXP;
    }
    /* else 100 or more is held (a hacked save): the level comes with his next act, none left to say */
}

export function fftState(
    raw: FftRaw,
    asOf: number,
    tracked: ReadonlySet<FftEvidenceGroup> = FFT_TRACKED,
): GameState | null {
    /* 1. BIOS / Boot Logos / Active CD Overlay Transfer */
    const loadingMainOverlay =
        raw.cdState !== 0 &&
        (raw.cdDest === FFT_ADDR_OVERLAY_MAIN || raw.cdDest === FFT_ADDR_OVERLAY_WORLD);
    const knownMainOverlay =
        raw.mainOverlayMagic === FFT_OVERLAY_OPEN_MAGIC ||
        raw.mainOverlayMagic === FFT_OVERLAY_WLDCORE_MAGIC ||
        raw.mainOverlayMagic === FFT_OVERLAY_BATTLE_MAGIC;

    if (
        raw.exeMagic0 !== FFT_EXE_MAGIC_0 ||
        raw.exeMagic1 !== FFT_EXE_MAGIC_1 ||
        loadingMainOverlay ||
        !knownMainOverlay
    ) {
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

    /* 2. `OPEN/OPEN.BIN`: Opening FMVs, Title Screen, Birthday/Name Setup, Ending Credits */
    if (raw.mainOverlayMagic === FFT_OVERLAY_OPEN_MAGIC) {
        const isEnding = raw.openHandler === 9 || raw.openHandler === 10;
        return {
            phase: isEnding ? 'cutscene' : 'title',
            provenance: { source: 'ram', asOf },
            locationId: 'menus',
            position: null,
            objectives: {},
            flags: {},
            counters: {},
        };
    }

    const { counters, flags, inventory, flagSets } = fftCampaign(raw, tracked);

    /* 3. `WORLD/WLDCORE.BIN`: Ivalice World Map, Formation, Towns, Shops, Brave Story */
    if (raw.mainOverlayMagic === FFT_OVERLAY_WLDCORE_MAGIC) {
        /* Where the World Map is and its play/submenu split rest on the decomp alone: untracked,
           the state says only that the game is between battles (README, "Untracked") */
        const fromTitle = (raw.worldMapFlags & FFT_WORLD_MAP_FLAG.titleTutorial) !== 0;
        if (!tracked.has('worldMap') || fromTitle) {
            return {
                phase: 'loading',
                provenance: { source: 'ram', asOf },
                locationId: 'menus',
                position: null,
                ...(inventory ? { inventory } : {}),
                objectives: {},
                flags,
                counters,
                flagSets,
            };
        }
        /* While the program sets up, the marker has no place yet: the menu stack is made after it */
        if ((raw.worldMapFlags & FFT_WORLD_MAP_FLAG.running) === 0 || raw.wldMenuDepth < 1) {
            return {
                /* FFT-29: between two battles the Formation screen opens with no map behind it */
                phase: raw.inFormation ? 'paused' : 'loading',
                provenance: { source: 'ram', asOf },
                locationId: FFT_WORLD_MAP_LOCATION_ID,
                position: null,
                ...(inventory ? { inventory } : {}),
                objectives: {},
                flags,
                counters,
                flagSets,
            };
        }

        const inWorldSubmenu =
            raw.worldScreenReq !== 0 ||
            raw.inWorldShop ||
            !WLD_IN_STAGE_MENU_TYPES.has(raw.wldMenuType);

        flags['onWorldMap'] = true;
        flags['inTacticalBattle'] = false;

        return {
            phase: inWorldSubmenu ? 'paused' : 'in_stage',
            provenance: { source: 'ram', asOf },
            locationId: FFT_WORLD_MAP_LOCATION_ID,
            position: fftWorldMapPosition(raw),
            ...(inventory ? { inventory } : {}),
            objectives: {},
            flags,
            counters,
            flagSets,
        };
    }

    /* 4. `BATTLE.BIN`: Deployment, Tactical Combat, Event Scenes, In-Battle Menus & Game Over */
    const effectiveMapId = raw.battleMapId > 0 ? raw.battleMapId : raw.scriptMapId;
    const locationId = fftLocationForBattleMap(effectiveMapId);

    if (raw.battleInitStep < 13) {
        /* Untracked, the deployment reads aren't made: before the battle starts is a load */
        const onDeploymentScreen =
            tracked.has('deployment') &&
            /* 0 on the black frames while the screen's program is still being read from the disc */
            raw.battleInitStep > 0 &&
            raw.battleDeploySkipped === 0 &&
            raw.battleDeployFinished === 0 &&
            raw.companionMagic4 === FFT_COMPANION_ATTACK_MAGIC_4;
        if (locationId === null) {
            if (!onDeploymentScreen) {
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
            return null;
        }
        if (tracked.has('deployment')) flags['onDeployment'] = onDeploymentScreen;
        return {
            phase: onDeploymentScreen ? 'paused' : 'loading',
            provenance: { source: 'ram', asOf },
            locationId,
            position: null,
            ...(inventory ? { inventory } : {}),
            objectives: {},
            flags,
            counters,
            flagSets,
        };
    }

    if (locationId === null) return null;

    const isGameOver =
        tracked.has('gameOver') &&
        raw.battleState === 52 &&
        raw.currentEvent !== 0x12c &&
        (raw.currentEvent === 0x190 ||
            raw.currentEvent === 0x194 ||
            (raw.scenarioFinishOp >>> 8) === 0x82);

    const isBattleMenu =
        (raw.battleCompanionState >= 2 && raw.battleCompanionState <= 5) ||
        raw.battleStatusSelected !== 0 ||
        raw.battleStatusOpen !== 0 ||
        (raw.companionMagic0 === FFT_COMPANION_OPTION_MAGIC &&
            (raw.battleState === 8 || raw.battleState === 10));

    let phase: GameState['phase'] = 'in_stage';
    if (isGameOver) {
        phase = 'cutscene';
        flags['gameOver'] = true;
    } else if (raw.battleState === 52) {
        phase = 'cutscene';
    } else if (isBattleMenu) {
        phase = 'paused';
    }

    const enemies: EnemyActor[] = [];
    const npcs: NpcActor[] = [];
    /* Only the player's own leader: with none on the field there is no marker and no vitals */
    const leader = raw.battleUnits.find(u => u.isPlayerLeader);
    /* The marker follows the turn: the player's own unit whose turn it is, else their leader */
    const marker = raw.battleUnits.find(u => u.hasTurn && u.playerControlled) ?? leader;
    let alliesDeployed = 0;

    for (const unit of raw.battleUnits) {
        const [ux, uy, uz] = fftGridTileToWorld(unit.gridX, unit.gridY, unit.steps);
        const headingDeg = fftFacingToHeadingDeg(unit.facing);
        if (unit.allegiance === 'enemy') {
            enemies.push({
                id: `bunit_${unit.slot}`,
                label: `${unit.name} (${unit.jobName} ${unit.hp}/${unit.maxHp})`,
                x: ux,
                y: uy,
                z: uz,
                headingDeg,
                roomId: effectiveMapId,
            });
        } else if (unit.allegiance === 'crystal' || unit.allegiance === 'chest') {
            npcs.push({
                id: `bdrop_${unit.slot}`,
                label: unit.allegiance === 'crystal' ? 'Unit Crystal' : 'Battle Treasure Chest',
                x: ux,
                y: uy,
                z: uz,
                roomId: effectiveMapId,
            });
        } else {
            alliesDeployed++;
            if (unit !== marker) {
                npcs.push({
                    id: `bally_${unit.slot}`,
                    label: `${unit.name} (${unit.jobName} ${unit.hp}/${unit.maxHp})`,
                    x: ux,
                    y: uy,
                    z: uz,
                    headingDeg,
                    roomId: effectiveMapId,
                });
            }
        }
    }

    let position: GameState['position'] = null;
    const fieldLoaded = raw.terrainWidth > 0 && raw.terrainDepth > 0;
    if (marker && fieldLoaded) {
        const [mx, my, mz] = fftGridTileToWorld(marker.gridX, marker.gridY, marker.steps);
        position = {
            x: mx,
            y: my,
            z: mz,
            headingDeg: fftFacingToHeadingDeg(marker.facing),
            roomId: effectiveMapId,
        };
    }
    if (leader && fieldLoaded) {
        counters['hp'] = leader.hp;
        counters['maxHp'] = leader.maxHp;
        counters['mp'] = leader.mp;
        counters['maxMp'] = leader.maxMp;
        /* The CT gauge shows 100 on the unit's turn, whatever the counter holds */
        counters['ct'] = leader.hasTurn ? 100 : leader.ct;
        counters['pa'] = leader.pa;
        counters['ma'] = leader.ma;
        counters['speed'] = leader.speed;
        counters['ramzaBrave'] = leader.brave;
        counters['ramzaFaith'] = leader.faith;
        setLevelCounters(counters, leader.level, leader.exp);
    }

    counters['alliesDeployed'] = alliesDeployed;
    counters['enemiesRemaining'] = enemies.length;
    if (tracked.has('worldMap')) flags['onWorldMap'] = false;
    flags['inTacticalBattle'] =
        phase === 'in_stage' && (enemies.length > 0 || raw.deploySquadCount > 0);

    return {
        phase,
        provenance: { source: 'ram', asOf },
        locationId,
        position,
        enemies,
        npcs,
        ...(inventory ? { inventory } : {}),
        objectives: {},
        flags,
        counters,
        flagSets,
    };
}

export function readFftRaw(memory: GameMemory): FftRaw | null {
    const readFrame = (): number | null => {
        const b = memory.read(addr(FFT_ADDR_PLAYTIME_FRAMES), 4);
        return b ? b.readInt32LE(0) : null;
    };

    const sampled = seqlockSample(readFrame, () => {
        const exeBuf = memory.read(addr(FFT_ADDR_EXE_BASE), 8);
        const playtimeBuf = memory.read(addr(FFT_ADDR_PLAYTIME_FRAMES), 16);
        const wldFlagsBuf = memory.read(addr(FFT_ADDR_WORLD_MAP_FLAGS), 4);
        const cdBuf = memory.read(addr(FFT_ADDR_CD_STATE), 0x20);
        const mainOvlBuf = memory.read(addr(FFT_ADDR_OVERLAY_MAIN), 4);
        const worldOvlBuf = memory.read(addr(FFT_ADDR_OVERLAY_WORLD), 4);
        const compOvlBuf = memory.read(addr(FFT_ADDR_OVERLAY_COMPANION), 8);
        const scriptBuf = memory.read(addr(FFT_ADDR_CURRENT_EVENT), 0x210);
        const partyBuf = memory.read(addr(FFT_ADDR_PARTY_UNITS), FFT_PARTY_SLOTS * FFT_PARTY_STRIDE);
        const itemsBuf = memory.read(addr(FFT_ADDR_ITEM_QUANTITIES), FFT_ITEM_TABLE_COUNT);
        const foundBuf = memory.read(
            addr(FFT_ADDR_ITEM_LOCATION_FLAGS),
            FFT_ITEM_LOCATION_FLAG_BYTES,
        );

        if (
            !exeBuf ||
            !playtimeBuf ||
            !wldFlagsBuf ||
            !cdBuf ||
            !mainOvlBuf ||
            !worldOvlBuf ||
            !compOvlBuf ||
            !scriptBuf ||
            !partyBuf ||
            !itemsBuf ||
            !foundBuf
        ) {
            return null;
        }

        const exeMagic0 = exeBuf.readUInt32LE(0);
        const exeMagic1 = exeBuf.readUInt32LE(4);
        const cdState = cdBuf.readInt32LE(0);
        const cdDest = cdBuf.readUInt32LE(FFT_ADDR_CD_DEST - FFT_ADDR_CD_STATE);
        const mainOverlayMagic = mainOvlBuf.readUInt32LE(0);
        const worldOverlayMagic = worldOvlBuf.readUInt32LE(0);
        const companionMagic0 = compOvlBuf.readUInt32LE(0);
        const companionMagic4 = compOvlBuf.readUInt32LE(4);

        const sOff = (target: number): number => target - FFT_ADDR_CURRENT_EVENT;
        const currentEvent = scriptBuf.readInt32LE(0);
        const gil = scriptBuf.readInt32LE(sOff(FFT_ADDR_GIL));
        const month = scriptBuf.readInt32LE(sOff(FFT_ADDR_MONTH));
        const day = scriptBuf.readInt32LE(sOff(FFT_ADDR_DAY));
        const worldLocationId = scriptBuf.readInt32LE(sOff(FFT_ADDR_WORLD_LOCATION));
        const scriptMapId = scriptBuf.readInt32LE(sOff(FFT_ADDR_SCRIPT_MAP_ID));
        const deploySquadCount = scriptBuf.readInt32LE(sOff(FFT_ADDR_DEPLOY_SQUAD_COUNT));
        const injuredCount = scriptBuf.readInt32LE(sOff(FFT_ADDR_INJURED_COUNT));
        const casualtiesCount = scriptBuf.readInt32LE(sOff(FFT_ADDR_CASUALTIES_COUNT));
        const storyProgress = scriptBuf.readInt32LE(sOff(FFT_ADDR_STORY_PROGRESS));

        const treasureBytes: number[] = [];
        for (let i = 0; i < 6; i++) {
            treasureBytes.push(scriptBuf.readUInt8(sOff(FFT_ADDR_TREASURE_BITS) + i));
        }
        const worldPlaceBytes = Array.from({ length: FFT_WORLD_PLACE_BYTES }, (_, i) =>
            scriptBuf.readUInt8(sOff(FFT_ADDR_WORLD_PLACES) + i),
        );
        const itemLocationFlags = Array.from({ length: FFT_ITEM_LOCATION_FLAG_BYTES }, (_, i) =>
            foundBuf.readUInt8(i),
        );
        const unexploredLandsMask = scriptBuf.readUInt16LE(sOff(FFT_ADDR_UNEXPLORED_LANDS));

        const frames = playtimeBuf.readInt32LE(0);
        const secs = playtimeBuf.readInt32LE(4);
        const mins = playtimeBuf.readInt32LE(8);
        const hours = playtimeBuf.readInt32LE(12);
        const playtimeMs =
            (hours * 3600 + mins * 60 + secs) * 1000 + Math.round((frames * 1000) / 60);

        /* Owned items across stock (`0x800596e0`) + equipped gear on all 20 party/guest slots */
        const ownedItemIds = new Set<number>();
        for (let id = 1; id < 254; id++) {
            if (itemsBuf.readUInt8(id) > 0) ownedItemIds.add(id);
        }

        let partyCount = 0;
        let guestCount = 0;
        let highestPartyLevel = 0;
        for (let slot = 0; slot < FFT_PARTY_SLOTS; slot++) {
            const base = slot * FFT_PARTY_STRIDE;
            const spriteSet = partyBuf.readUInt8(base + FFT_PARTY_UNIT.spriteSet);
            const partyId = partyBuf.readUInt8(base + FFT_PARTY_UNIT.partyId);
            if (spriteSet === 0 || partyId === 0xff) continue;
            const lv = partyBuf.readUInt8(base + FFT_PARTY_UNIT.level);
            if (slot < FFT_PARTY_REGULAR_SLOTS) {
                partyCount++;
                if (lv > highestPartyLevel) highestPartyLevel = lv;
            } else {
                guestCount++;
            }
            for (let eq = 0; eq < 7; eq++) {
                const eqId = partyBuf.readUInt8(base + FFT_PARTY_UNIT.equipment + eq);
                if (eqId > 0 && eqId < 254) ownedItemIds.add(eqId);
            }
        }

        /* Ramza is the unit whose sprite set is one of his three (Chapters 1, 2 and 3, 4) */
        const ramzaSlot = Array.from({ length: FFT_PARTY_REGULAR_SLOTS }, (_, slot) => slot).find(slot => {
            const base = slot * FFT_PARTY_STRIDE;
            const sprite = partyBuf.readUInt8(base + FFT_PARTY_UNIT.spriteSet);
            return (
                sprite >= 1 &&
                sprite <= FFT_RAMZA_LAST_SPRITE_SET &&
                partyBuf.readUInt8(base + FFT_PARTY_UNIT.partyId) !== 0xff
            );
        });
        const ramzaBase = (ramzaSlot ?? 0) * FFT_PARTY_STRIDE;
        const ramzaSpriteSet = partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.spriteSet);
        const ramzaJobId = partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.jobId);
        const ramzaZodiac = partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.zodiacByte) >>> 4;
        const ramzaExp = partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.exp);
        const ramzaLevel = partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.level);
        const ramzaBrave = partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.brave);
        const ramzaFaith = partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.faith);
        const ramzaUnlockedJobs24 =
            (partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.unlockedJobs) << 16) |
            (partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.unlockedJobs + 1) << 8) |
            partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.unlockedJobs + 2);
        const nameSlice = new Uint8Array(16);
        for (let i = 0; i < 16; i++) nameSlice[i] = partyBuf.readUInt8(ramzaBase + FFT_PARTY_UNIT.name + i);
        const ramzaName = decodeFftText(nameSlice) || 'Ramza';

        /* Mode-specific reads (abort sample on any failed read rather than keeping defaults) */
        let openHandler = 0;
        if (mainOverlayMagic === FFT_OVERLAY_OPEN_MAGIC) {
            const openBuf = memory.read(addr(FFT_ADDR_OPEN_HANDLERS), 0x18);
            if (!openBuf) return null;
            const depth = Math.max(
                1,
                Math.min(4, openBuf.readInt32LE(FFT_ADDR_OPEN_DEPTH - FFT_ADDR_OPEN_HANDLERS)),
            );
            openHandler = openBuf.readInt32LE((depth - 1) * 4);
        }

        let wldMenuDepth = 0;
        let wldMenuType = 0;
        let wldSelectedLoc = 0;
        let worldMarker: FftRaw['worldMarker'] = null;
        let worldScreenReq = 0;
        let inWorldShop = false;
        let inFormation = false;

        if (mainOverlayMagic === FFT_OVERLAY_WLDCORE_MAGIC) {
            const depthBuf = memory.read(addr(FFT_ADDR_WLD_MENU_DEPTH), 4);
            const typesBuf = memory.read(addr(FFT_ADDR_WLD_MENU_TYPES), 32);
            const selBuf = memory.read(addr(FFT_ADDR_WLD_SELECTED_LOC), 4);
            const markerBuf = memory.read(addr(FFT_ADDR_WLD_MARKER), FFT_WLD_MARKER.readSize);
            if (!depthBuf || !typesBuf || !selBuf || !markerBuf) return null;
            wldMenuDepth = depthBuf.readInt32LE(0);
            const d = Math.max(1, Math.min(8, wldMenuDepth));
            wldMenuType = typesBuf.readInt32LE((d - 1) * 4);
            wldSelectedLoc = selBuf.readInt32LE(0);
            worldMarker = {
                x: markerBuf.readInt16LE(FFT_WLD_MARKER.x),
                y: markerBuf.readInt16LE(FFT_WLD_MARKER.y),
                angle: markerBuf.readInt32LE(FFT_WLD_MARKER.angle),
            };
            if (worldOverlayMagic === FFT_OVERLAY_WORLD_MAGIC) {
                const reqBuf = memory.read(addr(FFT_ADDR_WORLD_SCREEN_REQ), 2);
                const shopMenuBuf = memory.read(addr(FFT_ADDR_WORLD_SHOP_MENU_RUNNING), 1);
                const shopBuf = memory.read(addr(FFT_ADDR_WORLD_SHOP_STEP), 2);
                if (!reqBuf || !shopMenuBuf || !shopBuf) return null;
                worldScreenReq = reqBuf.readInt16LE(0);
                const step = shopBuf.readInt16LE(0);
                const formationBuf = memory.read(
                    addr(FFT_ADDR_FORMATION_MENU),
                    FFT_ADDR_FORMATION_RUNNING + 1 - FFT_ADDR_FORMATION_MENU,
                );
                if (!formationBuf) return null;
                const formation = (at: number) => formationBuf.readUInt8(at - FFT_ADDR_FORMATION_MENU);
                /* running is 1 from the moment its program is read: the units or a menu show it is up */
                inFormation =
                    formation(FFT_ADDR_FORMATION_RUNNING) === 1 &&
                    (formation(FFT_ADDR_FORMATION_UNITS_UP) === 1 || formationBuf.readInt32LE(0) !== 0);
                inWorldShop = step > 0 || (step === 0 && shopMenuBuf.readUInt8(0) !== 0);
            }
        }

        let battleInitStep = 0;
        let battleState = 0;
        let battleDeploySkipped = 0;
        let battleDeployFinished = 0;
        let battleCompanionState = 0;
        let battleStatusSelected = 0;
        let battleStatusOpen = 0;
        let battleMapId = 0;
        let terrainWidth = 0;
        let terrainDepth = 0;
        let scenarioFinishOp = 0;
        const battleUnits: FftRawBattleActor[] = [];

        if (mainOverlayMagic === FFT_OVERLAY_BATTLE_MAGIC) {
            const bCtrlBuf = memory.read(addr(FFT_ADDR_BATTLE_STATE), 0x28);
            const tDimBuf = memory.read(addr(FFT_ADDR_TERRAIN_WIDTH), 8);
            const depFinBuf = memory.read(addr(FFT_ADDR_BATTLE_DEPLOY_FINISHED), 4);
            const compStBuf = memory.read(addr(FFT_ADDR_BATTLE_COMPANION_STATE), 4);
            const finishOpBuf = memory.read(
                addr(FFT_ADDR_SCENARIO_FINISH_OPS + (currentEvent & 0x1ff) * 2),
                2,
            );
            if (!bCtrlBuf || !tDimBuf || !depFinBuf || !compStBuf || !finishOpBuf) return null;

            battleState = bCtrlBuf.readInt32LE(0);
            battleStatusSelected = bCtrlBuf.readInt32LE(
                FFT_ADDR_BATTLE_STATUS_SELECTED - FFT_ADDR_BATTLE_STATE,
            );
            battleInitStep = bCtrlBuf.readInt32LE(
                FFT_ADDR_BATTLE_INIT_STEP - FFT_ADDR_BATTLE_STATE,
            );
            battleStatusOpen = bCtrlBuf.readInt32LE(
                FFT_ADDR_BATTLE_STATUS_OPEN - FFT_ADDR_BATTLE_STATE,
            );
            battleMapId = bCtrlBuf.readInt32LE(FFT_ADDR_BATTLE_MAP_ID - FFT_ADDR_BATTLE_STATE);
            battleDeploySkipped = bCtrlBuf.readInt32LE(
                FFT_ADDR_BATTLE_DEPLOY_SKIPPED - FFT_ADDR_BATTLE_STATE,
            );
            terrainWidth = tDimBuf.readUInt8(0);
            terrainDepth = tDimBuf.readUInt8(4);
            battleDeployFinished = depFinBuf.readInt32LE(0);
            battleCompanionState = compStBuf.readInt32LE(0);
            scenarioFinishOp = finishOpBuf.readUInt16LE(0);

            if (battleInitStep === 13) {
                const unitsBuf = memory.read(
                    addr(FFT_ADDR_BATTLE_UNITS),
                    FFT_BATTLE_UNIT_SLOTS * FFT_BATTLE_UNIT_STRIDE,
                );
                const tilesBuf = memory.read(addr(FFT_ADDR_TILES), 2 * FFT_TILES_A_LEVEL * FFT_TILE_BYTES);
                if (!unitsBuf || !tilesBuf) return null;
                for (let slot = 0; slot < FFT_BATTLE_UNIT_SLOTS; slot++) {
                        const base = slot * FFT_BATTLE_UNIT_STRIDE;
                        const existence = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.existence);
                        const activeId = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.activeId);
                        if (existence !== 1 || activeId === 0xff) continue;

                        const status0 = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.currentStatus);
                        const status1 = unitsBuf.readUInt8(
                            base + FFT_BATTLE_UNIT.currentStatus + 1,
                        );
                        const isCrystal = (status0 & 0x40) !== 0;
                        const isChest = (status1 & 0x01) !== 0;
                        const isDead = (status0 & 0x20) !== 0;

                        const identity = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.identity);
                        const teamFlags = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.teamFlags);
                        const teamBits = teamFlags & 0x30;
                        const isAllyTeam = teamBits === 0x00 || teamBits === 0x30;

                        /* Skip dead enemies that haven't crystallized/dropped chest yet */
                        if (!isCrystal && !isChest && isDead && !isAllyTeam) continue;

                        const uNameBytes = new Uint8Array(16);
                        const jNameBytes = new Uint8Array(16);
                        for (let k = 0; k < 16; k++) {
                            uNameBytes[k] = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.name + k);
                            jNameBytes[k] = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.jobName + k);
                        }
                        const jobId = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.jobId);
                        const decodedJob =
                            decodeFftText(jNameBytes) || FFT_JOB_NAMES[jobId] || `Job #${jobId}`;
                        const decodedName = decodeFftText(uNameBytes) || decodedJob;

                        for (let eq = 0; eq < 7; eq++) {
                            const eqId = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.equipment + eq);
                            if (eqId > 0 && eqId < 254 && isAllyTeam) ownedItemIds.add(eqId);
                        }

                        const gridX = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.gridX);
                        const gridY = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.gridY);
                        const posFlags = unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.posFlags);
                        const tile = FFT_TILE_BYTES * ((posFlags >>> 7) * FFT_TILES_A_LEVEL + gridY * terrainWidth + gridX);
                        /* a unit waiting to be placed is on no tile, so on no height */
                        const placed = gridX < terrainWidth && gridY < terrainDepth;
                        const steps = placed ? fftStepsUp(tilesBuf.readUInt8(tile + 2), tilesBuf.readUInt8(tile + 3)) : 0;
                        battleUnits.push({
                            slot,
                            isPlayerLeader:
                                !isCrystal &&
                                !isChest &&
                                isAllyTeam &&
                                (identity >= 1 && identity <= 3),
                            playerControlled:
                                !isCrystal &&
                                !isChest &&
                                isAllyTeam &&
                                (teamFlags & FFT_TEAM_PLAYER_CONTROLLED) !== 0,
                            allegiance: isCrystal
                                ? 'crystal'
                                : isChest
                                  ? 'chest'
                                  : isAllyTeam
                                    ? 'ally'
                                    : 'enemy',
                            name: decodedName,
                            jobName: decodedJob,
                            hp: unitsBuf.readUInt16LE(base + FFT_BATTLE_UNIT.hp),
                            maxHp: unitsBuf.readUInt16LE(base + FFT_BATTLE_UNIT.maxHp),
                            mp: unitsBuf.readUInt16LE(base + FFT_BATTLE_UNIT.mp),
                            maxMp: unitsBuf.readUInt16LE(base + FFT_BATTLE_UNIT.maxMp),
                            ct: unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.ct),
                            level: unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.level),
                            exp: unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.exp),
                            brave: unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.brave),
                            faith: unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.faith),
                            pa: unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.pa),
                            ma: unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.ma),
                            speed: unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.speed),
                            gridX,
                            gridY,
                            steps,
                            facing: posFlags & 0x0f,
                            hasTurn: unitsBuf.readUInt8(base + FFT_BATTLE_UNIT.hasTurn) !== 0,
                        });
                    }
            }
        }

        return {
            exeMagic0,
            exeMagic1,
            cdState,
            cdDest,
            mainOverlayMagic,
            worldOverlayMagic,
            companionMagic0,
            companionMagic4,
            openHandler,
            worldMapFlags: wldFlagsBuf.readUInt32LE(0),
            wldMenuDepth,
            inFormation,
            wldMenuType,
            wldSelectedLoc,
            worldMarker,
            worldScreenReq,
            inWorldShop,
            battleInitStep,
            battleState,
            battleDeploySkipped,
            battleDeployFinished,
            battleCompanionState,
            battleStatusSelected,
            battleStatusOpen,
            battleMapId,
            terrainWidth,
            terrainDepth,
            scenarioFinishOp,
            currentEvent,
            deploySquadCount,
            gil,
            month,
            day,
            worldLocationId,
            scriptMapId,
            injuredCount,
            casualtiesCount,
            storyProgress,
            playtimeMs,
            treasureBytes,
            worldPlaceBytes,
            unexploredLandsMask,
            itemLocationFlags,
            ramzaInRoster: ramzaSlot !== undefined,
            ramzaSpriteSet,
            ramzaName,
            ramzaJobId,
            ramzaZodiac,
            ramzaLevel,
            ramzaExp,
            ramzaBrave,
            ramzaFaith,
            ramzaUnlockedJobs24,
            partyCount,
            guestCount,
            highestPartyLevel,
            ownedItemIds,
            battleUnits,
        };
    });

    return sampled?.value ?? null;
}

export const fftSource: GamePlugin = {
    gameId: FFT_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([
        [FFT_US_BUILD, { region: 'Final Fantasy Tactics (US, SCUS-94221)' }],
    ]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readFftRaw(memory);
            return raw ? fftState(raw, Date.now()) : null;
        },
        close: () => undefined,
    }),
};
