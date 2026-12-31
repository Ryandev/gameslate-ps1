import fs from 'node:fs';
import path from 'node:path';
import { createEvaluationContext, findNextStep, GameStateSchema, playerWorldPosition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { RE2_FLOOR_AT, RE2_SQUARES, type Re2Plan } from '../resident-evil-2/room-plan.js';
import { re3PageId } from '../resident-evil-3/places.js';
import { snapshotsIn, type Seen, type Snapshot } from '../resident-evil-3/runs.fixtures.js';
import { RE1_BUILD } from './addresses.js';
import { buildRe1Part } from './assets.js';
import { DISC, openRe1Disc } from './disc.fixtures.js';
import { RE1_FLAG_SETS } from './flag-sets.js';
import { re1Pack } from './pack.js';
import { readRe1Raw } from './raw.js';
import { RE1_AREAS } from './rooms-named.js';
import { RE1_EVERY_PLACE, RE1_MENUS_ID, re1State } from './source.js';

/*
 * The runs the README's Verification tells of, laid out as Resident Evil 3's are: `<RE1_RUNS>/<run>/<moment>/`. What a moment's `seen.json`
 * says was read off its picture by eye.
 */
const RUNS = process.env.RE1_RUNS;
const snapshots = snapshotsIn(RUNS);

const PHASE_OF: Readonly<Record<Seen['screen'], GameState['phase']>> = { title: 'title', demo: 'title', play: 'in_stage', menu: 'paused', door: 'loading', dark: 'loading', over: 'cutscene' };

function toldOf({ dir, where }: Snapshot): GameState {
    const psx = consolePsx(RE1_BUILD);
    psx.ram.set(fs.readFileSync(path.join(dir, 'ram.bin')));
    const raw = readRe1Raw(psx.memory);
    const state = raw && re1State(raw, 1);
    if (!state) throw new Error(`no state: ${where}`);
    return GameStateSchema.parse(state);
}
const countsOf = ({ counters }: GameState, isBox: boolean): Record<string, number> =>
    Object.fromEntries(Object.entries(counters ?? {}).filter(([id]) => id.startsWith('box-') === isBox).map(([id, count]) => [id.replace(/^box-/, ''), count]));
const marksOn = ({ flagSets }: GameState, set: string): number[] => (flagSets?.[set] ?? []).flatMap((byte, i) => [0, 1, 2, 3, 4, 5, 6, 7].filter(bit => (byte >> bit) & 1).map(bit => 8 * i + bit));
const nextOf = (state: GameState): string | undefined => findNextStep(re1Pack.catalogue.walkthrough ?? { chapters: [] }, state, createEvaluationContext(re1Pack.catalogue, state))?.step.id;
const find = (where: string): Snapshot => {
    const found = snapshots.find(s => s.where === where);
    if (!found) throw new Error(`no moment ${where}`);
    return found;
};

/** A player's own middle comes this near to a wall's line, in squares. */
const BESIDE = 2;
function isFloorNear(plan: Re2Plan, x: number, y: number): boolean {
    const [atX, atY] = [Math.floor((x - plan.x) * RE2_SQUARES), Math.floor((y - plan.y) * RE2_SQUARES)];
    const around = Array.from({ length: 2 * BESIDE + 1 }, (_, i) => i - BESIDE);
    return around.some(dy => around.some(dx => atX + dx >= 0 && atX + dx < plan.across && (plan.squares[(atY + dy) * plan.across + atX + dx] ?? 0) >= RE2_FLOOR_AT));
}

describe.runIf(RUNS !== undefined)('Resident Evil: the runs', () => {
    it("RE1-30: the state says what the game's own screen showed", () => {
        const facts = new Set<string>();
        for (const snapshot of snapshots) {
            const { seen, where } = snapshot;
            if (!seen) continue;
            const state = toldOf(snapshot);
            facts.add(seen.screen);
            expect(state.phase, where).toBe(PHASE_OF[seen.screen]);
            expect(state.flags.gameOver ?? false, where).toBe(seen.screen === 'over');
            if (seen.condition !== undefined) {
                facts.add(seen.condition);
                expect(['fine', 'caution', 'danger', 'poisoned'].filter(word => state.flags[word]), where).toEqual([seen.condition]);
            }
            if (seen.bag !== undefined) {
                facts.add('bag');
                /* in the order of the squares */
                expect(state.inventory, where).toEqual(Object.keys(seen.bag));
                expect(countsOf(state, false), where).toEqual(seen.bag);
            }
            if (seen.area !== undefined) {
                facts.add('area');
                expect(state.locationId, where).toBe(seen.area);
            }
            if (seen.variant !== undefined) {
                facts.add(seen.variant);
                expect(state.variant, where).toBe(seen.variant);
            }
        }
        expect([...facts].sort()).toEqual(['area', 'bag', 'caution', 'chris', 'danger', 'dark', 'demo', 'door', 'fine', 'jill', 'jill-arrange', 'menu', 'over', 'play', 'poisoned', 'title']);
    });

    it('RE1-30: what the player did on the screen is the one thing that changed', () => {
        const changed = (set: string, before: string, after: string): number[] => {
            const was = marksOn(toldOf(find(before)), set);
            return marksOn(toldOf(find(after)), set).filter(mark => !was.includes(mark));
        };
        /* a Clip off the first body, and a Blue Herb in the laboratory */
        expect([changed(RE1_FLAG_SETS.pickups, 'h1/byclip', 'h1/back'), changed(RE1_FLAG_SETS.pickups, 'k1/byblue', 'k1/b3')]).toEqual([[41], [233]]);
        /* a key's own door, undone by the game itself; without the key the same door only said it was locked */
        expect([changed(RE1_FLAG_SETS.doors, 'g4/before', 'g4/u1'), changed(RE1_FLAG_SETS.doors, 'g5/before', 'g5/u1')]).toEqual([[], [6]]);
        /* a round fired leaves the gun and not the box of rounds */
        expect([countsOf(toldOf(find('d1/start')), false), countsOf(toldOf(find('g2/fired')), false)].map(c => [c['colt-python'], c['magnum-rounds']])).toEqual([[2, 12], [1, 12]]);
        /* the gun put in the item box is there and no longer carried */
        const [before, after] = [toldOf(find('e2/box3')), toldOf(find('e2/box4'))];
        expect([countsOf(before, true)['colt-python'], countsOf(before, false)['colt-python'], countsOf(after, true)['colt-python'], countsOf(after, false)['colt-python']]).toEqual([undefined, 2, 2, undefined]);
    });

    it('RE1-30: Jill’s seventh and eighth squares are what the screen names there', () => {
        const squares = (where: string): (string | number | undefined)[][] => {
            const { inventory, counters } = toldOf(find(where));
            return (inventory ?? []).slice(6).map(id => [id, counters?.[id]]);
        };
        /* the program calls the Sword Key the Mansion Key on this screen, and has no number for it */
        expect(['r6/bag7', 'v1/sq7', 'v1/sq8'].map(squares)).toEqual([[['shells', 7]], [['shells', 7], ['sword-key', 1]], [['shells', 7], ['sword-key', 1]]]);
    });

    it('RE1-30: a map that is held brings up the floor the game’s own map drew by it, and no other', () => {
        const shownOn = (where: string, sheet: number): number => Object.entries(toldOf(find(where)).flags).filter(([id, on]) => on && new RegExp(`^room_${sheet}_\\d+$`).test(id)).length;
        const whole = (sheet: number): number => RE1_EVERY_PLACE.filter(p => p.sheet === sheet && p.floor === 0).length;
        /* neither map, the first floor's, the second floor's: only the hall and the dining room had been in */
        expect(['v1/z', 'v1/z0', 'v1/z1'].map(where => [shownOn(where, 0), shownOn(where, 1)])).toEqual([[2, 0], [whole(0), 0], [2, whole(1)]]);
    });

    it('RE1-30: Missions goes on as the story does', () => {
        expect(['hall1/h4', 'f1/tea1'].map(where => nextOf(toldOf(find(where))))).toEqual(['step_first_shot', 'step_beretta']);
    });

    it('RE1-30: the talk in the hall sets its one mark of the story, and Next goes on from it, not before', () => {
        /* she searched behind the stairs and came back; the third moment is in the talk itself */
        const states = ['z1/before', 'z1/behind', 'z1/talk', 'z1/talked', 'z1/up2on'].map(where => toldOf(find(where)));
        expect(states.map(state => marksOn(state, RE1_FLAG_SETS.story))).toEqual([[], [], [], [124], [124]]);
        expect(states.map(nextOf)).toEqual(['step_lockpick', 'step_lockpick', 'step_lockpick', 'step_blue_jewel', 'step_blue_jewel']);
    });

    it('RE1-30: the main stairs lead to the hall’s upper floor, which comes up as the game’s own map drew it', () => {
        const [foot, top] = ['z1/foot', 'z1/up2f'].map(where => toldOf(find(where)));
        const added = Object.keys(top?.flags ?? {}).filter(id => /^room_\d+_\d+$/.test(id) && top?.flags[id] === true && foot?.flags[id] !== true);
        expect(added).toEqual(['room_1_3']);
        /* she goes up looking north, away from the front doors, and comes out the same way */
        expect([foot, top].map(state => Math.round((state?.position?.headingDeg ?? NaN) / 10) * 10)).toEqual([0, 0]);
    });

    it('RE1-30: every moment has a state, and one room with the player in it while a game is played', () => {
        const rooms = new Set<number>();
        for (const snapshot of snapshots) {
            const state = toldOf(snapshot);
            const here = Object.keys(state.flags).filter(id => id.endsWith('_here') && state.flags[id]);
            expect(here, snapshot.where).toHaveLength(state.locationId === RE1_MENUS_ID ? 0 : 1);
            if (state.position?.roomId !== undefined) rooms.add(state.position.roomId);
        }
        expect(rooms.size).toBeGreaterThan(4);
    });

    it.runIf(DISC)('RE1-31: every spot the player stood at, moved by its room’s shift, is on the floor drawn for that room', { timeout: 240_000 }, () => {
        const { pages, read, pins } = openRe1Disc();
        const layers = RE1_AREAS.flatMap(area => buildRe1Part(area, read, pins)).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : []));
        const stood = new Set<number>();
        const off: string[] = [];
        for (const snapshot of snapshots) {
            const { position } = toldOf(snapshot);
            if (position?.roomId === undefined) continue;
            const room = position.roomId;
            const layer = layers.find(l => l.rooms?.includes(room));
            const plan = pages.find(({ page }) => re3PageId(page) === layer?.id)?.page.plans.find(p => p.piece === room % 0x100)?.plan;
            const spot = layer && playerWorldPosition(layer, position);
            stood.add(room);
            if (!spot || !plan || !isFloorNear(plan, spot.x, spot.z)) off.push(snapshot.where);
        }
        expect(off).toEqual([]);
        expect(stood.size).toBeGreaterThan(4);
    });

    it('RE1-31: a player who runs straight on goes the way the state has them face', () => {
        /* Up alone was held between the two moments of each pair, in the dining room and beside the laboratory's lift */
        for (const [from, to] of [['f1/bag', 'f1/dine1'], ['e3/in50c', 'e3/after10']] as const) {
            const [before, after] = [toldOf(find(from)).position, toldOf(find(to)).position];
            if (!before || !after) throw new Error(`no spot: ${from}`);
            const [across, down] = [after.x - before.x, after.z - before.z];
            expect(Math.hypot(across, down), to).toBeGreaterThan(5);
            expect(after.headingDeg, to).toBe(before.headingDeg);
            expect((Math.atan2(across, -down) * 180) / Math.PI + 360, to).toBeCloseTo(before.headingDeg ?? NaN, 0);
        }
    });
});
