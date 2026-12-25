import fs from 'node:fs';
import path from 'node:path';
import { decodeHeights, isValidAssetOutput, type GameState, type InputFile } from '@gameslate/sdk';
import type { AssetExtractor, GamePlugin } from '@gameslate/sdk/plugin';
import { describe, expect, it } from 'vitest';
import { CC_US_CD1_BUILD, ccExtractor } from './chrono-cross/assets.js';
import { ccSource } from './chrono-cross/source.js';
import { consolePsx } from './fake-psx.js';
import { FFT_US_BUILD } from './final-fantasy-tactics/addresses.js';
import { fftExtractor } from './final-fantasy-tactics/assets.js';
import { fftSource } from './final-fantasy-tactics/source.js';
import { heightAt, type GroundTriangle } from './height-shading.js';
import { VS_US_BUILD } from './vagrant-story/addresses.js';
import { vsExtractor } from './vagrant-story/assets.js';
import { vsSource } from './vagrant-story/source.js';
import { XG_US_CD1_BUILD, XG_US_CD2_BUILD } from './xenogears/addresses.js';
import { xgExtractor } from './xenogears/assets.js';
import { xenogearsSource } from './xenogears/source.js';

/*
 * The recorded runs, held up against the maps built from the disc: the height the app shades by is
 * the player's own, so it has to be the drawn ground's under them, up being more in both.
 */
const TIMEOUT_MS = 120_000; /* builds a few places' maps and reads every snapshot: room, not a budget */
/** A step of rounding between a slope and the whole units a position is kept in. */
const ON_GROUND = 2;

function discInput(file: string): InputFile {
    const fd = fs.openSync(file, 'r');
    return {
        name: path.basename(file),
        size: fs.fstatSync(fd).size,
        read(offset, length) {
            const buf = new Uint8Array(length);
            return buf.subarray(0, fs.readSync(fd, buf, 0, length, offset));
        },
    };
}

interface Sample {
    readonly frame: string;
    readonly you: number;
    /** The drawn ground's heights where the player is. */
    readonly under: readonly number[];
}

/** Every snapshot in play in a room the maps have, with the ground the map draws under the player. */
function samples(o: {
    dirs: readonly string[];
    discs: readonly string[];
    buildOf: (ram: Buffer) => string;
    source: GamePlugin;
    extractor: AssetExtractor;
}): Sample[] {
    const inputs = o.discs.map(discInput);
    const places = new Map<string, ReturnType<AssetExtractor['buildAsset']>>();
    const placeOf = (id: string) => {
        const built = places.get(id) ?? o.extractor.buildAsset(id, inputs);
        places.set(id, built);
        return built;
    };
    const groundUnder = ({ locationId, position }: GameState): number[] => {
        if (!position) return [];
        const outputs = placeOf(locationId);
        const place = outputs.find(out => out.kind === 'location');
        const layer = place?.kind === 'location' ? place.location.map?.layers.find(l => l.rooms.includes(position.roomId ?? -1)) : undefined;
        const plan = outputs.find(out => out.kind === 'floorplan' && out.id === layer?.id);
        if (plan?.kind !== 'floorplan' || !plan.drawing.heights || !layer?.affine) return [];
        expect(isValidAssetOutput(plan), plan.id).toBe(true);
        const [a, b, tx, c, d, ty] = layer.affine;
        const [u, w] = [a * position.x + b * position.z + tx, c * position.x + d * position.z + ty];
        const { triangles } = decodeHeights(plan.drawing.heights.data);
        const heights: number[] = [];
        for (let i = 0; i < triangles.length; i += 9) {
            const corner = (n: number): [number, number, number] => [
                triangles[i + n * 3] ?? NaN,
                triangles[i + n * 3 + 2] ?? NaN,
                triangles[i + n * 3 + 1] ?? NaN,
            ];
            const t: GroundTriangle = [corner(0), corner(1), corner(2)];
            const height = heightAt(t, u, w);
            if (height !== null) heights.push(height);
        }
        return heights;
    };
    return o.dirs
        .flatMap(dir => fs.readdirSync(dir).sort().map(frame => path.join(dir, frame, 'ram.bin')))
        .filter(file => fs.existsSync(file))
        .flatMap((frame): Sample[] => {
            const ram = fs.readFileSync(frame);
            const psx = consolePsx(o.buildOf(ram));
            psx.ram.set(ram);
            const state = o.source.createSession(psx.memory)?.poll();
            if (state?.phase !== 'in_stage' || state.position?.roomId === undefined) return [];
            return [{ frame, you: state.position.y, under: groundUnder(state) }];
        });
}

const isOnGround = ({ you, under }: Sample): boolean => under.some(h => Math.abs(h - you) <= ON_GROUND);
const levels = (list: readonly Sample[]): number => new Set(list.filter(isOnGround).map(s => s.you)).size;

describe('the live height against the drawn ground (HEIGHT-02)', () => {
    const vs = { dir: process.env.VS_SNAPSHOTS ?? '', disc: process.env.VS_ROM ?? '' };
    it.runIf(Boolean(vs.dir && vs.disc))('HEIGHT-02: Ashley stands on the drawn ground, or is above it, as in a jump', () => {
        const seen = samples({ dirs: [vs.dir], discs: [vs.disc], buildOf: () => VS_US_BUILD, source: vsSource, extractor: vsExtractor() });
        /* a doorway too, walked through on the way out */
        expect(seen.filter(s => s.under.length === 0)).toEqual([]);
        expect(levels(seen)).toBeGreaterThanOrEqual(3);
        const off = seen.filter(s => !isOnGround(s));
        expect(off.filter(s => s.under.every(h => s.you < h))).toEqual([]);
        expect(off.length).toBeLessThan(seen.length / 4);
    }, TIMEOUT_MS);

    const cc = { dir: process.env.CC_SNAPSHOTS ?? '', disc: process.env.CC_CD1_ROM ?? '' };
    it.runIf(Boolean(cc.dir && cc.disc))('HEIGHT-02: Serge stands on the drawn ground, down the stair too, once the lift has brought him up to it', () => {
        const seen = samples({ dirs: [cc.dir], discs: [cc.disc], buildOf: () => CC_US_CD1_BUILD, source: ccSource, extractor: ccExtractor() });
        expect(levels(seen)).toBeGreaterThanOrEqual(3);
        /* the lift comes from below, and only at the start: after it every sample is on the ground */
        const lift = seen.filter(s => !isOnGround(s));
        expect(lift.filter(s => s.under.some(h => s.you >= h))).toEqual([]);
        expect(seen.filter(s => s.under.length === 0)).toEqual([]);
        const landed = seen.findIndex((_, i) => seen.slice(i).every(isOnGround));
        expect(landed).toBeGreaterThanOrEqual(0);
        expect(seen.length - landed).toBeGreaterThan(seen.length / 2);
    }, TIMEOUT_MS);

    const fft = { dir: process.env.FFT_SNAPSHOTS ?? '', disc: process.env.FFT_ROM ?? '' };
    it.runIf(Boolean(fft.dir && fft.disc))('HEIGHT-02, FFT-23: Ramza stands on the drawn ground in every sample of both battlefields', () => {
        const seen = samples({ dirs: [fft.dir], discs: [fft.disc], buildOf: () => FFT_US_BUILD, source: fftSource, extractor: fftExtractor() });
        expect(seen.length).toBeGreaterThan(5);
        expect(seen.filter(s => !isOnGround(s))).toEqual([]);
        expect(seen.every(s => s.you > 0)).toBe(true);
    }, TIMEOUT_MS);

    const xg = { dir: process.env.XG_SNAPSHOTS ?? '', disc: process.env.XG_CD1_ROM ?? '' };
    it.runIf(Boolean(xg.dir && xg.disc))('HEIGHT-02: Fei stands on the drawn ground in every sample', () => {
        const seen = samples({ dirs: [xg.dir], discs: [xg.disc], buildOf: () => XG_US_CD1_BUILD, source: xenogearsSource, extractor: xgExtractor() });
        expect(seen.length).toBeGreaterThan(5);
        expect(seen.filter(s => !isOnGround(s))).toEqual([]);
    }, TIMEOUT_MS);

    /* that run never leaves one level floor; the shared saves (README) stand above and below 0 */
    const runs = process.env.XG_SAVE_RUNS ?? '';
    const cd2 = process.env.XG_CD2_ROM ?? '';
    it.runIf(Boolean(runs && xg.disc && cd2))('HEIGHT-02: in the shared saves too, on ground above and below 0', () => {
        const dirs = fs.readdirSync(runs).map(run => path.join(runs, run, 'snapshots')).filter(dir => fs.existsSync(dir));
        const discOf = (ram: Buffer) => (ram.readUInt16LE(0x1807c) === 2 ? XG_US_CD2_BUILD : XG_US_CD1_BUILD);
        const seen = samples({ dirs, discs: [xg.disc, cd2], buildOf: discOf, source: xenogearsSource, extractor: xgExtractor() });
        expect(seen.filter(s => !isOnGround(s))).toEqual([]);
        expect(seen.some(s => s.you > 0)).toBe(true);
        expect(seen.some(s => s.you < 0)).toBe(true);
    }, TIMEOUT_MS * 5);
});
