import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { OVERLAY, SUBMODE } from '../plugin/chrono-cross/addresses.js';
import { ccSource, ccState, type CcRaw } from '../plugin/chrono-cross/source.js';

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
    field: null,
    battle: null,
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

    it('covers every locationId Chrono Cross can report across rooms 0..559 on Disc 1 and Disc 2', () => {
        const out = writeSpecs();
        try {
            const spec = readSpec(out, ccSource.gameId);
            expect([...spec.capabilities].sort()).toEqual([...ccSource.capabilities].sort());

            for (const discNumber of [1, 2] as const) {
                for (let room = 0; room <= 559; room++) {
                    const state = ccState(
                        {
                            ...BASE_CC_RAW,
                            discNumber,
                            loadedRoomId: room,
                            targetRoomId: room,
                        },
                        0,
                    );
                    expect(
                        spec.locations,
                        `disc ${discNumber} room ${room} -> ${state.locationId}`,
                    ).toHaveProperty(state.locationId);
                }
            }
        } finally {
            fs.rmSync(out, { recursive: true, force: true });
        }
    });
});
