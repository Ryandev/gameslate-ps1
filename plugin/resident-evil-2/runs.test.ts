import fs from 'node:fs';
import path from 'node:path';
import { createEvaluationContext, evaluate, GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { RE2_BUILDS, RE2_RAM, RE2_STATUS, RE2_SYSTEM } from './addresses.js';
import { RE2_ALL_GROUPS } from './evidence.js';
import { re2Pack } from './pack.js';
import { isMarked, re2BuildOf, readRe2Raw } from './raw.js';
import { RE2_FLAG_SETS } from './flag-sets.js';
import { re2PageNow } from './map-rules.js';
import { re2ShownFlag } from './places.js';
import { RUNS, snapshotsIn, type Snapshot } from './runs.fixtures.js';
import { readRe2Floors } from './sheets.js';
import { re2State } from './source.js';

const snapshots = snapshotsIn(RUNS);

function consoleOf({ buildId, dir }: Snapshot) {
    const psx = consolePsx(buildId);
    psx.ram.set(fs.readFileSync(path.join(dir, 'ram.bin')));
    const word = (address: number): number => psx.memory.read(BigInt(address), 4)?.readUInt32LE(0) ?? NaN;
    return { ...psx, word, below: re2BuildOf(buildId)?.dataBelow ?? NaN };
}

const SEEN_SETS = { doors: RE2_FLAG_SETS.doors, pickups: RE2_FLAG_SETS.pickups, latePickups: RE2_FLAG_SETS.latePickups, storyMarks: RE2_FLAG_SETS.story, sceneMarks: RE2_FLAG_SETS.scenes } as const;
const STEPS = (re2Pack.catalogue.walkthrough?.chapters ?? []).flatMap(c => c.steps);
function stepIn(state: GameState, id: string) {
    const done = STEPS.find(s => s.id === id)?.done;
    if (!done) throw new Error(`no step ${id}`);
    return evaluate(done, state, createEvaluationContext(re2Pack.catalogue, state));
}
const marksOn = (bytes: readonly number[]): number[] => Array.from({ length: bytes.length * 8 }, (_, i) => i).filter(i => isMarked(bytes, i));

describe.runIf(RUNS !== undefined)('Resident Evil 2: the runs', () => {
    it('RE2-10: the count of frames goes up from each moment of a run to the next', () => {
        const last = new Map<string, number>();
        for (const snapshot of snapshots) {
            const run = path.dirname(snapshot.dir);
            const { word } = consoleOf(snapshot);
            const frame = word(re2BuildOf(snapshot.buildId)?.frames ?? NaN);
            expect(frame, snapshot.where).toBeGreaterThan(last.get(run) ?? 0);
            last.set(run, frame);
        }
    });

    it("RE2-10, RE2-24: the state says what the game's own screen showed, on both discs", () => {
        const shown = new Map<string, Set<string>>();
        for (const snapshot of snapshots) {
            const { seen } = snapshot;
            if (!seen) continue;
            const { memory } = consoleOf(snapshot);
            const raw = readRe2Raw(memory);
            const state = raw && re2State(raw, 1, () => readRe2Floors(memory));
            const where = snapshot.where;
            if (!state) throw new Error(`no state: ${where}`);
            const facts = shown.get(snapshot.buildId) ?? new Set<string>();
            Object.keys(seen).forEach(fact => facts.add(fact === 'condition' || fact === 'story' ? `${fact} ${seen[fact]}` : fact));
            shown.set(snapshot.buildId, facts);
            if (seen.condition !== undefined) {
                expect(['fine', 'caution', 'danger', 'poisoned'].filter(word => state.flags[word]), where).toEqual([seen.condition]);
            }
            if (seen.story !== undefined) expect(state.variant, where).toBe(seen.story);
            if (seen.bag !== undefined) {
                expect([...(state.inventory ?? [])].sort(), where).toEqual(Object.keys(seen.bag).sort());
                expect(state.counters, where).toMatchObject(seen.bag);
            }
            if (seen.isDead !== undefined) expect(state, where).toMatchObject({ phase: 'cutscene', flags: { gameOver: seen.isDead } });
            if (seen.isOther !== undefined) {
                expect(state.inventory === undefined, where).toBe(seen.isOther);
                expect('fine' in state.flags, where).toBe(!seen.isOther);
            }
            for (const id of seen.steps?.over ?? []) expect(stepIn(state, id), `${where} ${id}`).toBe('met');
            for (const id of seen.steps?.toDo ?? []) expect(stepIn(state, id), `${where} ${id}`).toBe('unmet');
            for (const [fact, set] of Object.entries(SEEN_SETS)) {
                const marks = seen[fact as keyof typeof SEEN_SETS];
                if (marks !== undefined) expect(marksOn(state.flagSets?.[set] ?? []), `${where} ${fact}`).toEqual(marks);
            }
        }
        /* on each disc, so that an address off on one of them can't hide behind the other */
        for (const { id } of RE2_BUILDS) {
            expect([...(shown.get(id) ?? [])], id).toEqual(
                expect.arrayContaining(['condition fine', 'condition caution', 'condition danger', 'condition poisoned', 'bag', 'doors', 'pickups', 'latePickups', 'storyMarks']),
            );
        }
        expect([...shown.values()].flatMap(facts => [...facts].filter(f => f.startsWith('story '))).sort()).toEqual(['story claire-a', 'story claire-b', 'story leon-a', 'story leon-b']);
        /* RE2-24: the other set of the story's marks, and a step ticking, were seen on one disc */
        expect([...shown.values()].some(facts => facts.has('sceneMarks') && facts.has('steps'))).toBe(true);
        /* Sherry was seen on her own disc; nobody else was (README, Not seen) */
        expect([...shown.values()].some(facts => facts.has('isOther')) && [...shown.values()].some(facts => facts.has('isDead'))).toBe(true);
    });

    it('RE2-10: has snapshots of both discs', () => {
        expect(new Set(snapshots.map(s => s.buildId)).size).toBe(2);
    });

    it('RE2-10: every snapshot is told as what it is, and in a room the arrow stands inside that room on the page', { timeout: 120_000 }, () => {
        const placed = new Map<string, number>();
        const hidden: string[] = [];
        for (const snapshot of snapshots) {
            const psx = consoleOf(snapshot);
            const raw = readRe2Raw(psx.memory);
            const state = raw && re2State(raw, 1, () => readRe2Floors(psx.memory), RE2_ALL_GROUPS);
            const where = snapshot.where;
            if (!raw || !state) throw new Error(`no state: ${where}`);
            GameStateSchema.parse(state);
            const system = psx.word(RE2_RAM.system - psx.below);
            const isPlay = (system & RE2_SYSTEM.inRoom) !== 0 && (system & RE2_SYSTEM.demo) === 0;
            expect(state.phase === 'title', where).toBe(!isPlay);
            if (!isPlay) continue;
            /* Leon's disc never says Claire */
            const isClaire = (psx.word(RE2_RAM.status - psx.below) & RE2_STATUS.claire) !== 0;
            expect(isClaire, where).toBe(snapshot.buildId.startsWith('SLUS-00592'));
            expect(state.variant?.startsWith(isClaire ? 'claire' : 'leon'), where).toBe(true);
            /* Next's mark may wait in the room the player is in, so that one is drawn */
            const now = re2PageNow(raw);
            if (state.flags[re2ShownFlag(now.floor, now.piece)] !== true) hidden.push(`${where}: ${now.floor}-${now.piece}`);
            /* on the game's own page the arrow itself is there to compare with (map-screens.test.ts): the game has it outside the room now and then */
            if (state.position === null || snapshot.seen?.page?.hasArrow) continue;
            const { floor, piece } = re2PageNow(raw);
            const on = readRe2Floors(psx.memory)?.[floor]?.pieces[piece];
            if (!on) throw new Error(`a spot in no room: ${where}`);
            const box = { left: on.x, top: on.y, right: on.x + on.width, bottom: on.y + on.height };
            const { x, z } = state.position;
            expect(x >= box.left && x <= box.right && z >= box.top && z <= box.bottom, `${where}: ${x},${z} in ${JSON.stringify(box)}`).toBe(true);
            placed.set(snapshot.buildId, (placed.get(snapshot.buildId) ?? 0) + 1);
        }
        expect(hidden).toEqual([]);
        /* on each disc: addresses that are off find no play at all, and nothing above would say so */
        expect([...placed.values()].filter(rooms => rooms > 5)).toHaveLength(2);
    });
});
