import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
    SOTN_ENGINE_NORMAL,
    SOTN_PLAY_STEP_DEFAULT,
    SOTN_STATE_PLAY,
} from '../plugin/castlevania-sotn/addresses.js';
import { sotnSource, sotnState, type SotnRaw } from '../plugin/castlevania-sotn/source.js';
import { OVERLAY, SUBMODE } from '../plugin/chrono-cross/addresses.js';
import { CT_OVERLAY } from '../plugin/chrono-trigger/addresses.js';
import { ctSource, ctState, type CtRaw } from '../plugin/chrono-trigger/source.js';
import {
    FFT_EXE_MAGIC_0,
    FFT_EXE_MAGIC_1,
    FFT_OVERLAY_BATTLE_MAGIC,
    FFT_OVERLAY_WLDCORE_MAGIC,
} from '../plugin/final-fantasy-tactics/addresses.js';
import { fftSource, fftState, type FftRaw } from '../plugin/final-fantasy-tactics/source.js';
import { CC_ALL_GROUPS } from '../plugin/chrono-cross/evidence.js';
import { ccSource, ccState, type CcRaw } from '../plugin/chrono-cross/source.js';
import {
    LOM_OVERLAY_FIELD,
    LOM_OVERLAY_TITLE,
    LOM_OVERLAY_WMAP,
} from '../plugin/legend-of-mana/addresses.js';
import { lomSource, lomState, type LomRaw } from '../plugin/legend-of-mana/source.js';
import { VS_BATTLE_MODE, VS_SLOT0, VS_START_STATE } from '../plugin/vagrant-story/addresses.js';
import { vsSource, vsState, type VsRaw } from '../plugin/vagrant-story/source.js';
import { FF7_MENUS_ID, FF7_SEABED_ID, FF7_SNOWFIELD_ID, FF7_WORLD_ID } from '../plugin/final-fantasy-vii/places.js';
import { ff7Source } from '../plugin/final-fantasy-vii/source.js';
import { XG_OVERLAY } from '../plugin/xenogears/addresses.js';
import { xenogearsSource, xgState, type XgRaw } from '../plugin/xenogears/source.js';

const SpecSchema = z.object({
    capabilities: z.array(z.string()),
    locations: z.record(z.object({ name: z.string() })),
});

const ManifestGamesSchema = z.object({
    games: z.array(z.object({ id: z.string() })),
});

type Spec = z.infer<typeof SpecSchema>;

function writeSpecs(): string {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ps1-specs-'));
    execFileSync(process.execPath, ['tools/registry-specs.ts', out], { stdio: 'pipe' });
    return out;
}

function readSpec(out: string, id: string): Spec {
    return SpecSchema.parse(
        JSON.parse(fs.readFileSync(path.join(out, 'games', id, 'manifest.json'), 'utf8')),
    );
}

const BASE_CC_RAW: CcRaw = {
    masterMode: 0xa0,
    overlayTag: OVERLAY.FIELD,
    screenSubmode: SUBMODE.FIELD,
    menuOverlayTag: 0,
    discNumber: 1,
    playtimeFrames: 60,
    loadedRoomId: 22,
    targetRoomId: 22,
    roomFilesReady: 1,
    fieldExitCode: 0,
    fieldGflags: 0,
    dialogOpen: false,
    scenario: 0,
    newGamePlusMode: 0,
    gold: 0,
    starsTotal: 1,
    starsAvailable: 1,
    activeParty: [0, 0xff, 0xff],
    recruitedLo: 1,
    recruitedHi: 0,
    keyItemsLo: 0,
    keyItemsHi: 0,
    chars: [],
    itemQuantities: {},
    elemStockQuantities: {},
    scriptVars: new Array<number>(0x400).fill(0),
    chestFlagBytes: [],
    field: null,
    battle: null,
};

const BASE_VS_RAW: VsRaw = {
    slot0Sig: VS_SLOT0.BATTLE_PRG,
    inGame: 1,
    startState: VS_START_STATE.NEW_GAME,
    gameOverFlag: 0,
    battleMode: VS_BATTLE_MODE.FREE_ROAM,
    roomLoaded: 1,
    zndId: 9,
    mapId: 15,
    sceneId: 1,
    mpdId: 25,
    playtimeMs: 1000,
    maxChain: 0,
    visitedRooms: new Array<number>(64).fill(0),
    visitedAreas: new Array<number>(8).fill(0),
    actionsLearned: new Array<number>(32).fill(0),
    artKills: new Array<number>(10).fill(0),
    keysHeld: [0, 0, 0, 0, 0, 0, 0, 0],
    sigilsHeld: Array.from({ length: 24 }, () => 0),
    storyFlags: Array.from({ length: 0xb0 }, () => 0),
    chestsOpened: Array.from({ length: 64 }, () => 0),
    killFlags: Array.from({ length: 9 }, () => 0),
    ashley: null,
    actors: [],
};

const BASE_LOM_RAW: LomRaw = {
    room: null,
    worldPick: 0,
    bootSentinelA: 11,
    bootSentinelB: 19,
    gameState: 0,
    primaryOverlay: LOM_OVERLAY_FIELD,
    secondaryOverlay: 0,
    saveTag: 0xff,
    movieEndState: 2,
    currentLand: 0,
    sceneId: 18,
    savedOptions: 0,
    lucre: 100,
    playtimeMs: 1000,
    techniquesLearned: 1,
    abilitiesLearned: 2,
    corralPets: 0,
    ownedGolems: 0,
    cactusDiaries: 0,
    enemiesDefeated: 0,
    hero: {
        name: 'Shiloh',
        kind: 0,
        level: 1,
        exp: 0,
        hp: 55,
        maxHp: 55,
        stGauge: 0,
        weaponPower: 12,
        weaponName: 'MenosSword',
        power: 5,
        skill: 5,
        defense: 5,
        magic: 5,
        con: 5,
        spirit: 5,
        charm: 5,
        luck: 5,
    },
    guest: null,
    companion: null,
    lands: Array.from({ length: 34 }, () => ({ flags: 0, cell: 0xff })),
    eventStages: Array.from({ length: 78 }, () => 0),
    chestFlags: [],
    wmapCell: null,
    fieldGoverCountdown: 0,
    fieldModalState: 0,
    fieldTitlePrompt: 0,
    fieldTextSession: 0,
    fieldScenePending: 0,
    fieldTransition: 0,
    fieldActiveGroup: 0,
    fieldBattleEntry: 0,
    fieldIsBlack: false,
    fieldActorHeapWord: 0,
    fieldActors: [],
};

const BASE_SOTN_RAW: SotnRaw = {
    apiEquipDefsPtr: 0x800a4b04,
    gameState: SOTN_STATE_PLAY,
    gameStep: SOTN_PLAY_STEP_DEFAULT,
    engineStep: SOTN_ENGINE_NORMAL,
    demoMode: 0,
    playableCharacter: 0,
    stageId: 0x07,
    cutsceneControl: 0,
    isMoviePlaying: 0,
    isUsingCd: 0,
    menuActive: 0,
    mapOpen: 0,
    roomCount: 10,
    roomIndex: 0,
    tilemapLeft: 2,
    tilemapTop: 38,
    tilemapRight: 5,
    tilemapBottom: 38,
    tilemapHSize: 4,
    tilemapVSize: 1,
    playerRoomPxX: 128,
    playerRoomPxY: 160,
    playerFacingLeft: false,
    playerStatusBits: 0,
    activeFamiliar: 0,
    activeFamiliarLevel: 1,
    bossesMet: 0,
    gameClear: 0,
    equipOwned: new Array<number>(169 + 90).fill(0),
    familiars: [1, 2, 3, 4, 5].map(level => ({ level, exp: (level - 1) * 100 })),
    hp: 100,
    maxHp: 100,
    mp: 30,
    maxMp: 30,
    hearts: 50,
    maxHearts: 50,
    str: 10,
    con: 10,
    int: 10,
    lck: 10,
    attRight: 15,
    attLeft: 0,
    def: 5,
    level: 1,
    exp: 0,
    expToNext: 100,
    expStep: 100,
    gold: 0,
    kills: 0,
    subWeapon: 0,
    playtimeMs: 1000,
    leftHandId: 0,
    rightHandId: 0,
    wornIds: [0, 0, 0, 0, 0],
    rightHandName: '',
    leftHandName: '',
    armorName: '',
    helmName: '',
    cloakName: '',
    relics: Array.from({ length: 30 }, () => 0),
    spellsLearntMask: 0,
    ownedKeyGearIds: [],
    timeAttack: Array.from({ length: 32 }, () => 0),
    castleFlags: new Uint8Array(0x300),
    castleMap: Array.from({ length: 0x800 }, () => 0),
    blueprint: new Uint8Array(0x8000),
    roomHeaders: null,
    actors: [],
};

const BASE_FFT_RAW: FftRaw = {
    exeMagic0: FFT_EXE_MAGIC_0,
    exeMagic1: FFT_EXE_MAGIC_1,
    cdState: 0,
    cdDest: 0,
    mainOverlayMagic: FFT_OVERLAY_BATTLE_MAGIC,
    worldOverlayMagic: 0,
    companionMagic0: 0,
    companionMagic4: 0,
    openHandler: 0,
    worldMapFlags: 1,
    wldMenuDepth: 0,
    inFormation: false,
    wldMenuType: 0,
    wldSelectedLoc: 0,
    worldMarker: null,
    worldScreenReq: 0,
    inWorldShop: false,
    battleInitStep: 13,
    battleState: 1,
    battleDeploySkipped: 1,
    battleDeployFinished: 1,
    battleCompanionState: 0,
    battleStatusSelected: 0,
    battleStatusOpen: 0,
    battleMapId: 56,
    terrainWidth: 10,
    terrainDepth: 14,
    scenarioFinishOp: 0,
    currentEvent: 1,
    deploySquadCount: 5,
    gil: 1000,
    month: 1,
    day: 1,
    worldLocationId: 18,
    scriptMapId: 56,
    injuredCount: 0,
    casualtiesCount: 0,
    storyProgress: 1,
    playtimeMs: 1000,
    treasureBytes: [0, 0, 0, 0, 0, 0],
    worldPlaceBytes: [],
    unexploredLandsMask: 0,
    itemLocationFlags: [],
    ramzaInRoster: true,
    ramzaSpriteSet: 1,
    ramzaName: 'Ramza',
    ramzaJobId: 1,
    ramzaZodiac: 9,
    ramzaLevel: 1,
    ramzaExp: 0,
    ramzaBrave: 70,
    ramzaFaith: 70,
    ramzaUnlockedJobs24: 0xc00000,
    partyCount: 6,
    guestCount: 1,
    highestPartyLevel: 1,
    ownedItemIds: new Set<number>(),
    battleUnits: [],
};

const BASE_CT_RAW: CtRaw = {
    residentValid: true,
    overlayId: CT_OVERLAY.FIELD_KOK,
    masterMode: 1,
    mode7SubMode: 0,
    battleActive: 0,
    mapId: 0x002,
    prevFieldMapId: 0x002,
    spawnTileX: 20,
    spawnTileY: 8,
    spawnFacing: 1,
    leadPcSlotOffset: 0,
    pc2SlotOffset: 2,
    pc3SlotOffset: 4,
    overworldPixelX: 0,
    overworldPixelY: 0,
    epochUnlocked: false,
    epochFlying: false,
    epochMapId: 0x1f0,
    epochPixelX: 0,
    epochPixelY: 0,
    epochName: 'Epoch',
    storyline: 1,
    overworldFacing: null,
    techBytes: [],
    silverPoints: 0,
    gold: 200,
    playtimeMs: 1000,
    chestBytes: new Array<number>(32).fill(0),
    chestsOpenedCount: 0,
    questFlags: {},
    partySlots: [0, 0x80, 0x80],
    chars: [],
    levelExp: null,
    totalTechsLearned: 0,
    ownedRawItemCounts: new Map(),
    fighters: [],
    fieldEntities: [],
    scriptFlagBytes: new Array<number>(0x200).fill(0),
    pinnedSlots: [],
};

const BASE_XG_RAW: XgRaw = {
    residentValid: true,
    discNumber: 1,
    activeOverlay: XG_OVERLAY.field,
    fieldMapNumber: 14,
    savedFieldId: 14,
    isWorldMapLoaded: false,
    inMenu: false,
    menuToEnter: 0,
    fieldTransitionDone: 1,
    fieldMenuDisabled: 0,
    fieldCompassDisabled: 0,
    battlePartyWipeFlag: 0,
    playtimeMs: 1000,
    sinceBootMs: 1000,
    sinceBootInRange: true,
    gold: 100,
    storyProgress: 6,
    partyMemberBits: 1,
    partyFrameMask: 0,
    currentParty: [0, 0xff, 0xff],
    isOnGear: [0, 0, 0],
    characters: [],
    gears: [],
    itemCounts: new Map(),
    charAccCounts: new Map(),
    gearPartCounts: new Map(),
    chestFlagBytes: [],
    fieldPlayerActorIdx: 1,
    fieldActors: [],
    fieldTalks: new Map(),
    worldmapGearMode: 1,
    worldmapWx: 29800,
    worldmapWz: 10600,
    worldmapYaw: 1024,
};

describe('tools/registry-specs.ts', () => {
    it('writes a spec for every game in plugin/manifest.json and matches committed files', () => {
        const out = writeSpecs();
        try {
            const manifest = ManifestGamesSchema.parse(
                JSON.parse(fs.readFileSync('plugin/manifest.json', 'utf8')),
            );
            const expectedIds = manifest.games.map(g => g.id).sort();
            const writtenIds = fs.readdirSync(path.join(out, 'games')).sort();
            expect(writtenIds).toEqual(expectedIds);
            expect(fs.readdirSync('plugin/registry/games').sort()).toEqual(expectedIds);

            for (const id of writtenIds) {
                const committed = path.join('plugin/registry/games', id);
                expect(fs.readFileSync(path.join(committed, 'manifest.json'), 'utf8'), id).toBe(
                    fs.readFileSync(path.join(out, 'games', id, 'manifest.json'), 'utf8'),
                );
                expect(fs.existsSync(path.join(committed, 'hints.json')), id).toBe(true);
            }
        } finally {
            fs.rmSync(out, { recursive: true, force: true });
        }
    });

    it('covers every locationId Chrono Cross, Vagrant Story, and Legend of Mana can report', () => {
        const out = writeSpecs();
        try {
            const ccSpec = readSpec(out, ccSource.gameId);
            expect([...ccSpec.capabilities].sort()).toEqual([...ccSource.capabilities].sort());
            for (let room = 0; room <= 559; room++) {
                const s1 = ccState(
                    { ...BASE_CC_RAW, discNumber: 1, loadedRoomId: room, targetRoomId: room },
                    0,
                    /* every place a lifted group could report, Disc 2's own rooms included */
                    CC_ALL_GROUPS,
                );
                const s2 = ccState(
                    { ...BASE_CC_RAW, discNumber: 2, loadedRoomId: room, targetRoomId: room },
                    0,
                    /* every place a lifted group could report, Disc 2's own rooms included */
                    CC_ALL_GROUPS,
                );
                if (room < 8 || room > 544) {
                    expect(s1).toBeNull();
                    expect(s2).toBeNull();
                } else {
                    expect(s1 !== null || s2 !== null, `room ${room}`).toBe(true);
                    if (s1 !== null) expect(ccSpec.locations).toHaveProperty(s1.locationId);
                    if (s2 !== null) expect(ccSpec.locations).toHaveProperty(s2.locationId);
                }
            }

            const vsSpec = readSpec(out, vsSource.gameId);
            expect([...vsSpec.capabilities].sort()).toEqual([...vsSource.capabilities].sort());
            for (let sceneId = 0; sceneId <= 32; sceneId++) {
                const state = vsState({ ...BASE_VS_RAW, sceneId }, 0);
                if (sceneId === 18 || sceneId > 30) {
                    expect(state).toBeNull();
                } else {
                    if (!state) throw new Error(`expected state for scene ${sceneId}`);
                    expect(vsSpec.locations).toHaveProperty(state.locationId);
                }
            }
            const vsEnding = vsState({ ...BASE_VS_RAW, slot0Sig: VS_SLOT0.ENDING_PRG }, 0);
            const vsTitle = vsState({ ...BASE_VS_RAW, slot0Sig: VS_SLOT0.TITLE_PRG, inGame: 0 }, 0);
            if (!vsEnding || !vsTitle) throw new Error('expected VS ending/title states');
            expect(vsSpec.locations).toHaveProperty(vsEnding.locationId);
            expect(vsSpec.locations).toHaveProperty(vsTitle.locationId);

            const lomSpec = readSpec(out, lomSource.gameId);
            expect([...lomSpec.capabilities].sort()).toEqual([...lomSource.capabilities].sort());
            for (let currentLand = 0; currentLand <= 64; currentLand++) {
                const state = lomState({ ...BASE_LOM_RAW, currentLand }, 0);
                if (state !== null) {
                    expect(lomSpec.locations).toHaveProperty(state.locationId);
                }
            }
            for (const orchardScene of [22, 707, 776]) {
                const state = lomState({ ...BASE_LOM_RAW, currentLand: 0, sceneId: orchardScene }, 0);
                if (!state) throw new Error(`expected orchard state for scene ${orchardScene}`);
                expect(lomSpec.locations).toHaveProperty(state.locationId);
            }
            const lomWmap = lomState({ ...BASE_LOM_RAW, primaryOverlay: LOM_OVERLAY_WMAP }, 0);
            const lomTitle = lomState({ ...BASE_LOM_RAW, primaryOverlay: LOM_OVERLAY_TITLE }, 0);
            const lomCut = lomState({ ...BASE_LOM_RAW, gameState: 9, primaryOverlay: 0 }, 0);
            if (!lomWmap || !lomTitle || !lomCut) throw new Error('expected LoM states');
            expect(lomSpec.locations).toHaveProperty(lomWmap.locationId);
            expect(lomSpec.locations).toHaveProperty(lomTitle.locationId);
            expect(lomSpec.locations).toHaveProperty(lomCut.locationId);

            const sotnSpec = readSpec(out, sotnSource.gameId);
            expect([...sotnSpec.capabilities].sort()).toEqual([...sotnSource.capabilities].sort());
            for (let stageId = 0; stageId <= 0x50; stageId++) {
                const state = sotnState({ ...BASE_SOTN_RAW, stageId }, 0);
                if (state !== null) {
                    expect(sotnSpec.locations).toHaveProperty(state.locationId);
                }
            }
            expect(sotnState({ ...BASE_SOTN_RAW, stageId: 0x50 }, 0)).toBeNull();

            const fftSpec = readSpec(out, fftSource.gameId);
            expect([...fftSpec.capabilities].sort()).toEqual([...fftSource.capabilities].sort());
            for (let mapId = 1; mapId <= 125; mapId++) {
                const state = fftState({ ...BASE_FFT_RAW, battleMapId: mapId }, 0);
                if (mapId > 119) {
                    expect(state).toBeNull();
                } else {
                    expect(state).not.toBeNull();
                    if (state) expect(fftSpec.locations).toHaveProperty(state.locationId);
                }
            }
            const fftWorld = fftState(
                { ...BASE_FFT_RAW, mainOverlayMagic: FFT_OVERLAY_WLDCORE_MAGIC },
                0,
            );
            expect(fftWorld).not.toBeNull();
            if (fftWorld) expect(fftSpec.locations).toHaveProperty(fftWorld.locationId);

            const ctSpec = readSpec(out, ctSource.gameId);
            expect([...ctSpec.capabilities].sort()).toEqual([...ctSource.capabilities].sort());
            for (let mapId = 0; mapId <= 0x1ff; mapId++) {
                const state = ctState({ ...BASE_CT_RAW, mapId }, 0);
                expect(ctSpec.locations).toHaveProperty(state.locationId);
            }
            expect(ctSpec.locations).toHaveProperty(
                ctState({ ...BASE_CT_RAW, overlayId: CT_OVERLAY.MINIGAME_MODE7, mode7SubMode: 2 }, 0)
                    .locationId,
            );

            const xgSpec = readSpec(out, xenogearsSource.gameId);
            expect([...xgSpec.capabilities].sort()).toEqual([...xenogearsSource.capabilities].sort());
            for (let fieldId = 0; fieldId < 730; fieldId++) {
                const state = xgState({ ...BASE_XG_RAW, fieldMapNumber: fieldId }, 0);
                if (!state) throw new Error(`expected Xenogears state for field ${fieldId}`);
                expect(xgSpec.locations).toHaveProperty(state.locationId);
            }
            const xgWmap = xgState({ ...BASE_XG_RAW, activeOverlay: XG_OVERLAY.worldmap }, 0);
            if (!xgWmap) throw new Error('expected Xenogears worldmap state');
            expect(xgSpec.locations).toHaveProperty(xgWmap.locationId);

            /* Final Fantasy VII's fields are named off the player's disc, never here */
            const ff7Spec = readSpec(out, ff7Source.gameId);
            expect([...ff7Spec.capabilities].sort()).toEqual([...ff7Source.capabilities].sort());
            expect(Object.keys(ff7Spec.locations).sort()).toEqual(
                [FF7_MENUS_ID, FF7_SEABED_ID, FF7_SNOWFIELD_ID, FF7_WORLD_ID, 'world-from-427', 'world-from-523', 'world-from-677'].sort(),
            );
        } finally {
            fs.rmSync(out, { recursive: true, force: true });
        }
    });
});
