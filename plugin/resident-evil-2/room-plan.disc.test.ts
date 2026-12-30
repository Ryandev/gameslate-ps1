import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { openRe2Discs, RE2_REAL_ROOMS } from './assets.js';
import { DISCS, fileAt } from './discs.fixtures.js';
import { re2PageNow } from './map-rules.js';
import { readRe2Raw } from './raw.js';
import { re2PlacedOn } from './room-drawings.js';
import { RE2_FLOOR_AT, RE2_SQUARES, type Re2Plan } from './room-plan.js';
import { re2RoomsOn } from './rooms-disc.js';
import { RUNS, snapshotsIn } from './runs.fixtures.js';
import { re2SpotOn } from './sheets.js';

/** The player's middle may be this far over a line the game stops them at, in squares. */
const OVER = 2;
/** The two sides of a door are drawn no further apart than this, in pixels of the page. */
const DOOR_APART = 6;

describe.runIf(DISCS.length > 0)("Resident Evil 2: the real rooms, from the player's discs", () => {
    const open = () =>
        DISCS.flatMap(at => {
            const disc = openPsxDisc(fileAt(at));
            const opened = disc && openRe2Discs([disc]);
            const [story] = opened?.stories ?? [];
            return opened && story ? [{ buildId: disc.buildId, floors: opened.map.floors, plansOn: (floor: number) => re2PlacedOn(re2RoomsOn(floor, story), opened.map.floors), story }] : [];
        });

    it('RE2-48: every room of a page drawn so has its floor', () => {
        const missing = open().flatMap(({ buildId, floors, plansOn }) =>
            RE2_REAL_ROOMS.flatMap(floor => {
                const drawn = new Set(plansOn(floor).map(p => p.piece));
                return (floors[floor]?.pieces ?? []).flatMap((_, piece) => (drawn.has(piece) ? [] : [`${buildId} ${floor}.${piece}`]));
            }),
        );
        expect(missing).toEqual([]);
    });

    it('RE2-49: a door between two rooms of a page is in the wall of both, at one place', () => {
        const wrong: string[] = [];
        let doors = 0;
        for (const { buildId, plansOn, story } of open()) {
            for (const floor of RE2_REAL_ROOMS) {
                const plans = plansOn(floor);
                const rooms = re2RoomsOn(floor, story);
                const middles = (piece: number): { x: number; y: number }[] => {
                    const plan = plans.find(p => p.piece === piece)?.plan;
                    return (plan?.doorways ?? []).map(d => ({ x: (plan?.x ?? 0) + (d.x + d.width / 2) / RE2_SQUARES, y: (plan?.y ?? 0) + (d.y + d.height / 2) / RE2_SQUARES }));
                };
                for (const room of rooms) {
                    for (const next of rooms) {
                        const leads = room.found.some(f => f.kind === 'exit' && next.id.stage === f.to.stage && next.id.room === f.to.room);
                        const isBack = next.found.some(f => f.kind === 'exit' && room.id.stage === f.to.stage && room.id.room === f.to.room);
                        if (!leads || !isBack || room.page.piece >= next.page.piece) continue;
                        doors++;
                        const apart = Math.min(...middles(room.page.piece).flatMap(a => middles(next.page.piece).map(b => Math.hypot(a.x - b.x, a.y - b.y))));
                        if (!(apart <= DOOR_APART)) wrong.push(`${buildId} ${floor}: ${room.page.piece} and ${next.page.piece}, ${apart.toFixed(1)} apart`);
                    }
                }
            }
        }
        expect(wrong).toEqual([]);
        expect(doors).toBeGreaterThan(20);
    });

    it.runIf(RUNS !== undefined)('RE2-48: wherever the player stood in a run is floor there', { timeout: 120_000 }, () => {
        const discs = new Map(open().map(d => [d.buildId, { ...d, plans: new Map(RE2_REAL_ROOMS.map(floor => [floor, d.plansOn(floor)])) }]));
        const squaresBy = (plan: Re2Plan, spot: { readonly x: number; readonly y: number }): number[] => {
            const [x, y] = [Math.floor((spot.x - plan.x) * RE2_SQUARES), Math.floor((spot.y - plan.y) * RE2_SQUARES)];
            return [-OVER, 0, OVER].flatMap(dy => [-OVER, 0, OVER].map(dx => plan.squares[(y + dy) * plan.across + x + dx] ?? 0));
        };
        const off: string[] = [];
        let stood = 0;
        for (const { buildId, dir, where } of snapshotsIn(RUNS)) {
            const psx = consolePsx(buildId);
            psx.ram.set(fs.readFileSync(path.join(dir, 'ram.bin')));
            const raw = readRe2Raw(psx.memory);
            const disc = discs.get(buildId);
            if (!raw || !disc) continue;
            const page = re2PageNow(raw);
            const plan = disc.plans.get(page.floor)?.find(p => p.piece === page.piece)?.plan;
            const spot = re2SpotOn(disc.floors, page, raw);
            if (!plan || !spot) continue;
            stood++;
            const near = squaresBy(plan, spot);
            if (!near.some(s => s >= RE2_FLOOR_AT)) off.push(`${where}: ${page.floor}.${page.piece}, storey ${raw.level}, ${near.join()}`);
        }
        expect(off).toEqual([]);
        expect(stood).toBeGreaterThan(10);
    });
});
