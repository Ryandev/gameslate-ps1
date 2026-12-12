import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { OVERLAY, SUBMODE } from '../plugin/chrono-cross/addresses.js';
import { ccSource, ccState, type CcRaw } from '../plugin/chrono-cross/source.js';
import { VS_BATTLE_MODE, VS_SLOT0, VS_START_STATE } from '../plugin/vagrant-story/addresses.js';
import { vsSource, vsState, type VsRaw } from '../plugin/vagrant-story/source.js';

interface Spec {
    capabilities: string[];
    locations: Record<string, { name: string }>;
}

function writeSpecs(): string {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'psx-specs-'));
    execFileSync(process.execPath, ['tools/registry-specs.ts', out], { stdio: 'pipe' });
    return out;
}

function readSpec(out: string, id: string): Spec {
    return JSON.parse(fs.readFileSync(path.join(out, 'games', id, 'manifest.json'), 'utf8'));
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
    roomsVisited: 1,
    chestsOpenedCount: 0,
    spellsLearned: 0,
    breakArtsLearned: 0,
    battleAbilitiesLearned: 0,
    keysHeld: [0, 0, 0, 0, 0, 0, 0, 0],
    sigilsHeld: Array.from({ length: 24 }, () => 0),
    chestsOpened: Array.from({ length: 64 }, () => 0),
    killFlags: Array.from({ length: 9 }, () => 0),
    ashley: null,
    actors: [],
};

describe('tools/registry-specs.ts', () => {
    it('writes a spec for every game in plugin/manifest.json and matches committed files', () => {
        const out = writeSpecs();
        try {
            const manifest: { games: { id: string }[] } = JSON.parse(
                fs.readFileSync('plugin/manifest.json', 'utf8'),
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

    it('covers every locationId Chrono Cross and Vagrant Story can report', () => {
        const out = writeSpecs();
        try {
            const ccSpec = readSpec(out, ccSource.gameId);
            expect([...ccSpec.capabilities].sort()).toEqual([...ccSource.capabilities].sort());
            for (const discNumber of [1, 2] as const) {
                for (let room = 0; room <= 559; room++) {
                    const state = ccState(
                        { ...BASE_CC_RAW, discNumber, loadedRoomId: room, targetRoomId: room },
                        0,
                    );
                    expect(ccSpec.locations).toHaveProperty(state.locationId);
                }
            }

            const vsSpec = readSpec(out, vsSource.gameId);
            expect([...vsSpec.capabilities].sort()).toEqual([...vsSource.capabilities].sort());
            for (let sceneId = 0; sceneId <= 32; sceneId++) {
                const state = vsState({ ...BASE_VS_RAW, sceneId }, 0);
                expect(vsSpec.locations).toHaveProperty(state.locationId);
            }
            expect(vsSpec.locations).toHaveProperty(
                vsState({ ...BASE_VS_RAW, slot0Sig: VS_SLOT0.ENDING_PRG }, 0).locationId,
            );
            expect(vsSpec.locations).toHaveProperty(
                vsState({ ...BASE_VS_RAW, slot0Sig: VS_SLOT0.TITLE_PRG, inGame: 0 }, 0).locationId,
            );
        } finally {
            fs.rmSync(out, { recursive: true, force: true });
        }
    });
});
