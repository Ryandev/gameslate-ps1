import fs from 'node:fs';
import path from 'node:path';
import { goalPinProblems, guardNotNull, knownGoalPins, type InputFile } from '@mabelguide/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { openShDisc } from './assets.js';
import { shSheetFinder } from './map-sheets.js';
import { readShMaps } from './map-tables.js';
import { shPack } from './pack.js';
import { isShPlace, SH_PLACED_MAPS, shPlaceOf } from './places.js';
import { readShRaw } from './raw.js';
import { shLocation, shOwnSheet } from './sheet-maps.js';
import { SH_PLACE_SHEETS, shSheetsOf } from './sheet-numbers.js';
import { SH_STEP_SPOTS, shSpotsPlace, shStepPinId } from './step-spots.js';

/* Every step's mark, from the player's own disc (US, version 1.1). No place is written here. */
const file = process.env.SH_ROM;
/** The worlds are laid out for it: seconds, and a test's own 30 on a loaded machine. */
const SWEEP_MS = 600_000;
/** Shots of shared saves (`save-runs.test.ts`). */
const runs = process.env.SH_SAVE_RUNS;

function opened(path: string): InputFile {
    const handle = fs.openSync(path, 'r');
    const read = (offset: number, length: number): Uint8Array => {
        const bytes = new Uint8Array(length);
        return bytes.subarray(0, fs.readSync(handle, bytes, 0, length, offset));
    };
    return { name: 'disc', size: fs.fstatSync(handle).size, read };
}

describe.runIf(file)('the steps on a disc’s sheets', () => {
    let found: PsxDisc | null;
    let disc: ReturnType<typeof openShDisc>;
    beforeAll(() => {
        found = openPsxDisc(opened(file ?? ''));
        guardNotNull(found, 'SH_ROM is not a PlayStation disc');
        /* every event of every step settles, or this throws */
        disc = openShDisc(found);
    });

    it('SH1-23: puts every step that has a spot on a sheet of its own place, on the paper', () => {
        for (const [step, spots] of Object.entries(SH_STEP_SPOTS)) {
            const place = shSpotsPlace(spots);
            guardNotNull(place, `${step} is in a place`);
            const pins = shSheetsOf(place).flatMap(disc.pinsOn).filter(pin => pin.goal?.pinId === shStepPinId(step));
            expect(pins.map(p => p.id).sort(), step).toEqual(spots.map((_, i) => shStepPinId(step, i)).sort());
            /* and on a floor of that place, in its frame */
            const floors = disc.worldOf(place).floors;
            const drawnOn = shLocation(place, { ...disc, floors }).map?.layers.flatMap(l => l.landmarks.filter(pin => pin.goal?.pinId === shStepPinId(step)).map(pin => pin.id)) ?? [];
            expect(drawnOn.sort(), step).toEqual(pins.map(p => p.id).sort());
        }
    }, SWEEP_MS);

    it('SH1-24: the built places name no goal the walkthrough hasn’t got', () => {
        const guide = shPack.catalogue.walkthrough;
        guardNotNull(guide, 'a walkthrough');
        const places = Object.keys(SH_PLACE_SHEETS).filter(isShPlace).map(place => shLocation(place, { ...disc, floors: disc.worldOf(place).floors }));
        const pins = places.flatMap(p => p.map?.layers.flatMap(l => l.landmarks) ?? []);
        expect(pins.filter(p => p.goal).length).toBeGreaterThan(Object.keys(SH_STEP_SPOTS).length);
        expect(goalPinProblems(pins, knownGoalPins(guide))).toEqual([]);
    }, SWEEP_MS);

    it.runIf(runs)('SH1-22: has each room on the sheet the game itself has up there, in every shot of the saves', () => {
        guardNotNull(found, 'the disc is open');
        const sheetAt = shSheetFinder(readShMaps(found, SH_PLACED_MAPS));
        const agreed = new Set<number>();
        for (const shot of fs.globSync('*/*/ram.bin', { cwd: runs ?? '' })) {
            const psx = consolePsx('any');
            psx.ram.set(fs.readFileSync(path.join(runs ?? '', shot)));
            const raw = readShRaw(psx.memory);
            const place = raw && shPlaceOf(raw.map);
            const game = place && shOwnSheet(place, raw.sheet);
            if (!game) continue;
            const ours = sheetAt(raw.map, { x: raw.player.x, z: raw.player.z });
            /* it may not know, but it may not be wrong */
            if (ours !== undefined) expect([shot, ours]).toEqual([shot, game]);
            if (ours !== undefined && shSheetsOf(place).length > 1) agreed.add(raw.map);
        }
        expect(agreed.size).toBeGreaterThan(3);
    }, 300_000);
});
