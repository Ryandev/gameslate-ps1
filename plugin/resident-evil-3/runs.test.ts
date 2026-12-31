import fs from 'node:fs';
import path from 'node:path';
import { GameStateSchema, playerWorldPosition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { fileAt } from '../resident-evil-2/discs.fixtures.js';
import { RE2_FLOOR_AT, RE2_SQUARES, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { RE3_BUILD, RE3_RAM, RE3_SYSTEM } from './addresses.js';
import { buildRe3Part, re3PagesIn } from './assets.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import { RE3_AREAS, re3PageId } from './places.js';
import { re3PlacesReader } from './program.js';
import { readRe3Raw } from './raw.js';
import { readRe3Disc } from './rooms-disc.js';
import { COMPASS, RUNS, snapshotsIn, type Seen, type Snapshot } from './runs.fixtures.js';
import { RE3_MENUS_ID, re3State } from './source.js';

const snapshots = snapshotsIn(RUNS);

const PHASE_OF: Readonly<Record<Seen['screen'], GameState['phase']>> = { title: 'title', demo: 'title', play: 'in_stage', menu: 'paused', door: 'loading', dark: 'loading', over: 'cutscene' };

/** A player's own middle comes this near to a wall's line, in squares. */
const BESIDE = 2;
function isFloorNear(plan: Re2Plan, x: number, y: number): boolean {
    const [atX, atY] = [Math.floor((x - plan.x) * RE2_SQUARES), Math.floor((y - plan.y) * RE2_SQUARES)];
    const around = Array.from({ length: 2 * BESIDE + 1 }, (_, i) => i - BESIDE);
    return around.some(dy => around.some(dx => (plan.squares[(atY + dy) * plan.across + atX + dx] ?? 0) >= RE2_FLOOR_AT));
}

/** What a player would be told of a moment, by the groups that are on and the position. */
function toldOf({ dir, where }: Snapshot) {
    const psx = consolePsx(RE3_BUILD);
    psx.ram.set(fs.readFileSync(path.join(dir, 'ram.bin')));
    const raw = readRe3Raw(psx.memory);
    const state = raw && re3State(raw, 1, re3PlacesReader(psx.memory));
    if (!state) throw new Error(`no state: ${where}`);
    GameStateSchema.parse(state);
    return { state, system: psx.memory.read(BigInt(RE3_RAM.system), 4)?.readUInt32LE(0) ?? NaN };
}

const countsOf = ({ counters }: GameState, isBox: boolean): Record<string, number> =>
    Object.fromEntries(Object.entries(counters ?? {}).filter(([id]) => id.startsWith('box-') === isBox).map(([id, count]) => [id.replace(/^box-/, ''), count]));
const compassOf = (degrees: number): string | undefined => COMPASS[Math.round(degrees / 45) % COMPASS.length];
const marksOn = ({ flagSets }: GameState, set: string): number[] => (flagSets?.[set] ?? []).flatMap((byte, i) => [0, 1, 2, 3, 4, 5, 6, 7].filter(bit => (byte >> bit) & 1).map(bit => 8 * i + bit));
const flagsOn = ({ flags }: GameState, end: string): string[] => Object.keys(flags).filter(id => id.endsWith(end) && flags[id]);

describe.runIf(RUNS !== undefined)('Resident Evil 3: the runs', () => {
    it("RE3-14: the state says what the game's own screen showed", () => {
        const facts = new Set<string>();
        for (const snapshot of snapshots) {
            const { seen, where } = snapshot;
            if (!seen) continue;
            const { state } = toldOf(snapshot);
            facts.add(seen.screen);
            expect(state.phase, where).toBe(PHASE_OF[seen.screen]);
            expect(state.flags.gameOver ?? false, where).toBe(seen.screen === 'over');
            if (seen.condition !== undefined) {
                facts.add(seen.condition);
                expect(['fine', 'caution', 'danger', 'poisoned'].filter(word => state.flags[word]), where).toEqual([seen.condition]);
            }
            if (seen.bag !== undefined) {
                facts.add('bag');
                expect([...(state.inventory ?? [])].sort(), where).toEqual(Object.keys(seen.bag).sort());
                expect(countsOf(state, false), where).toEqual(seen.bag);
            }
            if (seen.box !== undefined) {
                facts.add('box');
                expect(countsOf(state, true), where).toEqual(seen.box);
            }
            if (seen.area !== undefined) expect(state.locationId, where).toBe(seen.area);
            if (seen.coloured !== undefined) {
                facts.add('coloured');
                expect(flagsOn(state, '_been'), where).toHaveLength(seen.coloured);
            }
            if (seen.pickups !== undefined) {
                facts.add(`picked up ${seen.pickups.length}`);
                expect(marksOn(state, RE3_FLAG_SETS.pickups), where).toEqual(seen.pickups);
            }
            if (seen.doors !== undefined) {
                facts.add(`unlocked ${seen.doors.length}`);
                expect(marksOn(state, RE3_FLAG_SETS.doors), where).toEqual(seen.doors);
            }
            if (seen.lateSince !== undefined) {
                const { moment, marks } = seen.lateSince;
                const earlier = snapshots.find(s => s.where === moment);
                if (!earlier) throw new Error(`${where} asks for ${moment}`);
                const before = toldOf(earlier).state;
                facts.add(marks.length === 0 ? 'asked, not taken' : `took ${marks.join()}`);
                expect(marksOn(before, RE3_FLAG_SETS.latePickups).filter(m => marks.includes(m)), where).toEqual([]);
                expect(marksOn(state, RE3_FLAG_SETS.latePickups), where).toEqual([...marksOn(before, RE3_FLAG_SETS.latePickups), ...marks].sort((a, b) => a - b));
                /* and the first two stages' row has nothing of it */
                expect(marksOn(state, RE3_FLAG_SETS.pickups), where).toEqual(marksOn(before, RE3_FLAG_SETS.pickups));
            }
            if (seen.arrow !== undefined) {
                facts.add(`arrow ${seen.arrow}`);
                expect(compassOf(state.position?.headingDeg ?? NaN), where).toBe(seen.arrow);
            }
        }
        expect([...facts].sort()).toEqual(['arrow E', 'arrow N', 'arrow NE', 'arrow NW', 'arrow SW', 'arrow W', 'asked, not taken', 'bag', 'box', 'caution', 'coloured', 'danger', 'demo', 'door', 'fine', 'menu', 'over', 'picked up 0', 'picked up 1', 'picked up 2', 'play', 'title', 'took 11', 'took 40', 'took 79', 'unlocked 0', 'unlocked 1']);
    });

    it('RE3-14: every moment has a state, and while a game is played one room with the player in it', () => {
        const rooms = new Set<number>();
        for (const snapshot of snapshots) {
            const { state, system } = toldOf(snapshot);
            const isPlay = (system & RE3_SYSTEM.playing) !== 0 && (system & RE3_SYSTEM.demo) === 0;
            expect(state.locationId === RE3_MENUS_ID, snapshot.where).toBe(!isPlay);
            expect(flagsOn(state, '_here'), snapshot.where).toHaveLength(isPlay ? 1 : 0);
            if (state.position?.roomId !== undefined) rooms.add(state.position.roomId);
        }
        expect(rooms.size).toBeGreaterThan(5);
    });

    it.runIf(process.env.RE3_DISC)('RE3-35: every spot the player stood at, moved by its room’s shift, is on the floor drawn for that room', { timeout: 240_000 }, () => {
        const opened = openPsxDisc(fileAt(process.env.RE3_DISC ?? ''));
        if (!opened) throw new Error('no disc');
        const disc = readRe3Disc(opened);
        const pages = RE3_AREAS.flatMap(area => re3PagesIn(area, disc));
        const layers = RE3_AREAS.flatMap(area => buildRe3Part(area, disc)).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : []));
        const stood = new Set<number>();
        const off: string[] = [];
        for (const snapshot of snapshots) {
            const { position } = toldOf(snapshot).state;
            if (position?.roomId === undefined) continue;
            const room = position.roomId;
            const layer = layers.find(l => l.rooms?.includes(room));
            /* the first scene's room has no floor to be found, and is not drawn */
            if (!layer) continue;
            const plan = pages.find(p => re3PageId(p) === layer.id)?.plans.find(p => p.piece === room % 0x100)?.plan;
            const spot = playerWorldPosition(layer, position);
            stood.add(room);
            if (!spot || !plan || !isFloorNear(plan, spot.x, spot.z)) off.push(snapshot.where);
        }
        expect(off).toEqual([]);
        /* rooms of the first streets, the Clock Tower and the factory */
        expect(new Set([...stood].map(id => id >> 8))).toEqual(new Set([0, 2, 4]));
    });
});
