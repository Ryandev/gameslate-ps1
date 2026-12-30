import fs from 'node:fs';
import path from 'node:path';
import { evaluate, GameStateSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { SH_BUILDS, SH_GAME_STATE } from './addresses.js';
import { SH_GUIDE } from './guide.js';
import { shPlaceOf, SH_MENUS_ID } from './places.js';
import { readShRaw } from './raw.js';
import { shOwnSheet } from './sheet-maps.js';
import { shSheetsOf } from './sheet-numbers.js';
import { shSource } from './source.js';
import { shSquareOf } from './world/placing.js';
import { shRoomId } from './world/world-map.js';
import { shWorldOf } from './world/worlds.js';

/*
 * Shared memory-card saves, loaded by a recipe written before the run (verify/silent-hill-load-save.steps).
 * `SH_SAVE_RUNS` holds a folder per run, with a folder per shot in it: `ram.bin`, and the screen beside it.
 * What is expected comes from the same memory: the game's own number for the sheet it would open.
 */
const RUNS = process.env['SH_SAVE_RUNS'] ?? '';

const STEPS = (SH_GUIDE.walkthrough?.chapters ?? []).flatMap(c => c.steps);

const shotsOf = (runs: string): string[] =>
    fs.globSync('*/*/ram.bin', { cwd: runs }).map(file => path.join(runs, file)).sort();

describe('Silent Hill shared saves', () => {
    it.runIf(RUNS !== '')('SH1-03, SH1-13, SH1-17, SH1-20: every shot reads whole, on the sheet the game would open, with no step done past the next', () => {
        const [build] = SH_BUILDS;
        if (!build) throw new Error('a build is pinned');
        let played = 0;
        let drawn = 0;
        let throughDoors = 0;
        for (const file of shotsOf(RUNS)) {
            const psx = consolePsx(build.id);
            psx.ram.set(fs.readFileSync(file));
            const state = shSource.createSession(psx.memory)?.poll();
            const raw = readShRaw(psx.memory);
            if (!state || !raw) throw new Error(`no state at ${file}`);
            expect(GameStateSchema.safeParse(state).success, file).toBe(true);
            if (state.locationId === SH_MENUS_ID) continue;
            played++;
            const place = shPlaceOf(raw.map);
            if (place === undefined) throw new Error(`no place at ${file}`);
            const [only, ...others] = shSheetsOf(place);
            const own = shOwnSheet(place, raw.sheet) ?? (shWorldOf(place) && others.length === 0 ? only : undefined);
            /* a door changes the map a moment before the sheet */
            if (raw.sheet !== 0 && state.phase !== 'loading') expect(own, file).toBeDefined();
            if (state.position) {
                drawn++;
                const world = shWorldOf(place);
                if (!world) throw new Error(`no world at ${file}`);
                expect(state.position.roomId, file).toBe(shRoomId(world, own ?? 0, shSquareOf(raw.player)));
            }
            /* a door: the same main state as a save's loading, but nothing he has or did goes */
            if (raw.gameState === SH_GAME_STATE.loading) {
                throughDoors++;
                expect([state.phase, state.position, state.flags.bagRead], file).toEqual(['loading', null, true]);
                expect(state.inventory?.length, file).toBeGreaterThan(0);
            }
            const met = STEPS.map(step => step.done !== undefined && evaluate(step.done, state) === 'met');
            expect(met.slice(met.indexOf(false)).filter(Boolean), file).toEqual([]);
        }
        expect(played).toBeGreaterThan(0);
        expect(drawn).toBeGreaterThan(0);
        expect(throughDoors).toBeGreaterThan(0);
    }, 300_000);
});
