import fs from 'node:fs';
import path from 'node:path';
import type { GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { FFT_US_BUILD } from './addresses.js';
import { fftWorldCoordsToVec3 } from './map.js';
import { FFT_WORLD_MAP_LOCATION_ID } from './places.js';
import { fftSource } from './source.js';
import { parseFftIvaliceWorldGraph } from './terrain.js';

/*
 * The World Map run (verify/final-fantasy-tactics-world-map.steps), decoded as shipped. Every
 * expectation is read from the player's disc or from the run's own snapshots.
 */
const run = process.env.FFT_WORLD_MAP_RUN ?? '';
const rom = process.env.FFT_ROM ?? '';

type Point = readonly [number, number];

/** How far a point is from a stretch of road, in the map's units. */
function awayFrom([px, pz]: Point, [ax, az]: Point, [bx, bz]: Point): number {
    const [dx, dz] = [bx - ax, bz - az];
    const along = ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1);
    const t = Math.min(1, Math.max(0, along));
    return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

const turnBetween = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe('Final Fantasy Tactics World Map run', () => {
    it.skipIf(!run || !rom)(
        'FFT-14, FFT-15: the arrow keeps to the roads, faces the way it walks, rests on the places facing down, and only then is anything paused',
        () => {
            const fd = fs.openSync(rom, 'r');
            const disc = openPsxDisc({
                name: 'disc.bin',
                size: fs.fstatSync(fd).size,
                read(offset, length) {
                    const bytes = new Uint8Array(length);
                    return bytes.subarray(0, fs.readSync(fd, bytes, 0, length, offset));
                },
            });
            if (!disc) throw new Error('FFT_ROM is no PlayStation disc');
            const graph = parseFftIvaliceWorldGraph(disc);
            fs.closeSync(fd);
            const flat = (x: number, y: number): Point => {
                const [wx, , wz] = fftWorldCoordsToVec3(x, y);
                return [wx, wz];
            };
            const roads = graph.routes.map(route => route.map(([x, y]) => flat(x, y)));
            const places = graph.nodes.map(n => flat(n.x, n.y));

            const seen: Array<{ frame: string; at: NonNullable<GameState['position']>; phase: GameState['phase'] }> = [];
            for (const frame of fs.readdirSync(run).sort()) {
                const file = path.join(run, frame, 'ram.bin');
                if (!fs.existsSync(file)) continue;
                const psx = consolePsx(FFT_US_BUILD);
                psx.ram.set(fs.readFileSync(file));
                const state = fftSource.createSession(psx.memory)?.poll();
                if (!state) throw new Error(`${frame} decodes to nothing`);
                if (state.locationId !== FFT_WORLD_MAP_LOCATION_ID || state.phase === 'loading') continue;
                if (!state.position) throw new Error(`${frame} is on the map with no place`);
                seen.push({ frame, at: state.position, phase: state.phase });
            }

            const ways = new Set<number>();
            const rests = new Set<string>();
            const phases = new Set(seen.map(s => s.phase));
            seen.forEach(({ frame, at, phase }, i) => {
                const here: Point = [at.x, at.z];
                const off = roads.flatMap(road =>
                    road.slice(1).map((to, j) => awayFrom(here, road[j] ?? to, to)),
                );
                /* the game steps whole units between a road's points */
                expect(Math.min(...off), frame).toBeLessThan(1.5);
                if (places.some(([x, z]) => x === at.x && z === at.z)) rests.add(here.join());
                const before = seen[i - 1];
                const after = seen[i + 1];
                const walking = [before, after].some(s => s && (s.at.x !== at.x || s.at.z !== at.z));
                if (walking) expect(phase, frame).toBe('in_stage');
                else expect(at.headingDeg, frame).toBe(180);
                /* snapshots of one walk are 6 frames apart */
                if (!before || Number(frame) - Number(before.frame) > 6) return;
                const [dx, dz] = [at.x - before.at.x, at.z - before.at.z];
                if (Math.hypot(dx, dz) < 4) return;
                const went = (Math.atan2(dx, dz) * 180) / Math.PI;
                /* a road bends between two snapshots */
                expect(turnBetween(at.headingDeg ?? NaN, went), frame).toBeLessThan(45);
                ways.add(Math.round((went + 360) / 90) % 4);
            });
            expect([...ways].sort()).toEqual([0, 1, 2, 3]);
            expect(rests.size).toBeGreaterThanOrEqual(3);
            expect([...phases].sort()).toEqual(['in_stage', 'paused']);
        },
        /* not a budget: a run of 2 MiB snapshots */
        300_000,
    );
});
