import fs from 'node:fs';
import path from 'node:path';
import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { heightAt, type GroundTriangle } from '../height-shading.js';
import { SR_BUILD } from './addresses.js';
import { SrArchive } from './bigfile.js';
import { DISC, openDisc, wholeDisc } from './disc.fixtures.js';
import { readSrLevel, type SrLevel } from './level.js';
import { SR_PLACES, srLevelNumber } from './places.js';
import { srSource } from './source.js';
import { srSpot } from './spots.js';

/* Moments of a real run, against the disc's own ground: SR_RUNS is a folder of them, each with its ram.bin */
const RUNS = process.env.SR_RUNS ?? '';
/** A corner is a whole number of units, so a slope is a unit or so off. */
const NEAR_M = 0.01;

describe('Soul Reaver beside a real run', () => {
    it.runIf(Boolean(DISC && RUNS))('SR-02: he stands on the ground of the level he is said to be in, wherever the game has moved it', () => {
        const archive = new SrArchive(openDisc());
        const names = new Map(SR_PLACES.flatMap(place => place.levels).map(name => [srLevelNumber(name), name]));
        const known = new Map<number, SrLevel>();
        const levelOf = (id: number): SrLevel => {
            const name = names.get(id);
            guardNotNull(name, () => `no place has level ${id}`);
            const level = known.get(id) ?? readSrLevel(archive.level(name));
            known.set(id, level);
            return level;
        };
        const files = fs.readdirSync(RUNS).map(moment => path.join(RUNS, moment, 'ram.bin')).filter(file => fs.existsSync(file));
        const offs = files.flatMap(file => {
            const psx = consolePsx(SR_BUILD);
            psx.ram.set(fs.readFileSync(file));
            const state = srSource.createSession(psx.memory)?.poll();
            if (!state || state.phase === 'title') return [];
            const { position, counters, flags } = state;
            guardNotNull(position, 'a spot');
            const ground = levelOf(Number(counters?.level)).faces(flags?.spectral ? 'spectral' : 'material').map(({ corners: [a, b, c] }): GroundTriangle => [srSpot(a, [0, 0, 0]), srSpot(b, [0, 0, 0]), srSpot(c, [0, 0, 0])]);
            return [Math.min(...ground.flatMap(t => { const height = heightAt(t, position.x, position.z); return height === null ? [] : [Math.abs(height - position.y)]; }))];
        });
        expect(offs.length).toBeGreaterThan(0);
        expect(offs.filter(off => off > NEAR_M)).toEqual([]);
        expect(known.size).toBeGreaterThan(1);
    }, wholeDisc);
});
