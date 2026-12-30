import fs from 'node:fs';
import path from 'node:path';
import type { GameState } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { FIELD_CAMERA_MOVE } from './addresses.js';
import { CC_US_CD1_BUILD } from './assets.js';
import { reachable } from '../gift-flag.js';
import { withDisc, type TestDisc } from './disc.fixtures.js';
import { TALK_SLOT } from './treasures.js';
import { CC_CONSUMABLES, CC_KEY_ITEMS } from './items.js';
import { readFieldScript } from './field-script.js';
import { CC_MISSIONS } from './missions.js';
import { answersOf, isSomebody, type Answer } from './people.js';
import { isWorldMapRoom, locationIdForRoom } from './places.js';
import { ccSource, readCcRaw } from './source.js';

/*
 * The runs behind the groups `CC_TRACKED` turns on (README, Verification), decoded as shipped.
 * Every expectation is read from the disc or from the run's own snapshots.
 */

const cd1 = process.env['CC_CD1_ROM'] ?? '';
const cd2 = process.env['CC_CD2_ROM'] ?? '';
/* not a budget: whole runs of 2 MiB snapshots, or every room of a disc */
const LONG_MS = 300_000;
/** An entity's number when it is none of the game's named characters. */
const NO_CHARACTER = 0xffff;
const ROOMS = 700;

/* room/entity of who answers with no line (CC-32), by what their talk does; a body goes by its model elsewhere on the disc */
/** Moves or makes a sound, no more, but for three, looked at in their models, where the owner of a pet then speaks: 45/5 and 46/6 are cats, 47/7 a beast. */
const CRIES = [
    '107/9', '155/6', '210/7', '215/4', '216/4', '248/8', '29/6', '29/7', '30/5', '34/4', '39/5', '40/5',
    '41/6', '42/5', '43/5', '44/7', '45/5', '46/6', '47/7', '532/14', '532/16',
];
/** Moves, then runs 0xC9 and asks how that ended, as before a fight. */
const FIGHTS = ['135/5', '135/8', '136/8', '448/4', '469/5', '469/9', '523/5', '526/6'];
/** Sets a variable, or runs a script with no line in it: in the endings, Chronopolis and the Forbidden Island. What follows isn't known. */
const WORDLESS = ['477/11', '490/4', '492/4', '501/2', '542/4'];

interface Sample {
    frame: number;
    state: GameState;
}

/** Every snapshot of a run from the first room on, decoded as shipped, with the console it is of. */
function* consolesOf(run: string): Generator<Sample & { memory: GameMemory }> {
    let started = false;
    for (const name of fs.readdirSync(run).sort()) {
        const file = path.join(run, name, 'ram.bin');
        if (!fs.existsSync(file)) continue;
        const psx = consolePsx(CC_US_CD1_BUILD);
        psx.ram.set(fs.readFileSync(file));
        const state = ccSource.createSession(psx.memory)?.poll();
        /* the logos, the title and the name entry before the first room */
        if (!started && !state?.position) continue;
        started = true;
        if (!state) throw new Error(`${name} decodes to nothing`);
        yield { frame: Number(name), state, memory: psx.memory };
    }
}

const samplesOf = (run: string): Sample[] => Array.from(consolesOf(run), ({ frame, state }) => ({ frame, state }));

const pairsOf = (samples: readonly Sample[]) =>
    samples.slice(1).flatMap((now, i) => {
        const was = samples[i];
        return was ? [{ was, now }] : [];
    });

/** The SCENARIO values a room's scripts set (opcode 0x6c, an immediate operand). */
const chaptersSetIn = (disc: TestDisc, room: number): number[] =>
    disc.ops(room).flatMap(op => {
        const word = (op[1] ?? 0) | ((op[2] ?? 0) << 8);
        return op[0] === 0x6c && (word & 0x8000) !== 0 ? [word & 0x7fff] : [];
    });

describe('Chrono Cross evidence runs', () => {
    it.skipIf(!cd1 || !cd2)(
        'CC-10: every chapter starts where the save screen says, at a value the game’s scripts set',
        () => {
            const set = new Set<number>();
            for (const file of [cd1, cd2])
                withDisc(file, disc => {
                    const known = new Set(disc.chapterStarts());
                    const starts = CC_MISSIONS.map(m => m.startScenario);
                    expect(starts.filter(s => !known.has(s))).toEqual([]);
                    for (let id = 0; id < 540; id++) for (const s of chaptersSetIn(disc, id)) set.add(s);
                });
            /* the game starts at 0 */
            expect(CC_MISSIONS.map(m => m.startScenario).filter(s => s !== 0 && !set.has(s))).toEqual([]);
        },
        LONG_MS,
    );

    const storyRun = process.env['CC_STORY_RUN'] ?? '';
    it.skipIf(!storyRun || !cd1)(
        'CC-10: the chapter steps only to a value set by the script of the room the player is in, and never back',
        () => {
            withDisc(cd1, disc => {
                const steps: number[] = [];
                let room: number | undefined;
                for (const { was, now } of pairsOf(samplesOf(storyRun))) {
                    const before = was.state.counters?.['scenario'];
                    const after = now.state.counters?.['scenario'];
                    if (before === undefined || after === undefined) throw new Error(`${now.frame} has no chapter`);
                    room = was.state.position?.roomId ?? room;
                    if (after === before) continue;
                    expect(after, `${now.frame}`).toBeGreaterThan(before);
                    const rooms = [room, now.state.position?.roomId].filter(r => r !== undefined);
                    expect(rooms.flatMap(r => chaptersSetIn(disc, r)), `${now.frame}`).toContain(after);
                    steps.push(after);
                }
                const reached = CC_MISSIONS.filter(m => steps.includes(m.startScenario));
                expect(reached.length).toBeGreaterThanOrEqual(2);
            });
        },
        LONG_MS,
    );

    const worldRun = process.env['CC_WORLD_MAP_RUN'] ?? '';
    it.skipIf(!worldRun || !cd1)(
        'CC-09: on the World Map, on foot and at sea, the player goes the way they face, and stands by a pin when the game names a place',
        () => {
            withDisc(cd1, disc => {
                const samples = samplesOf(worldRun).filter(s => isWorldMapRoom(s.state.position?.roomId ?? 0));
                const ways = new Map<number, Set<number>>();
                for (const { was, now } of pairsOf(samples)) {
                    const [a, b] = [was.state.position, now.state.position];
                    if (!a || !b || a.roomId !== b.roomId || b.roomId === undefined) continue;
                    expect(now.state.flags['worldMap']).toBe(true);
                    /* a stand poked in is a jump over many frames, a step a few units over a few */
                    const [dx, dz] = [b.x - a.x, b.z - a.z];
                    if (now.frame - was.frame > 8 || Math.hypot(dx, dz) < 10) continue;
                    /* the way it went, as a heading: +x is 0, -z is 90 */
                    const went = (Math.atan2(-dz, dx) * 180) / Math.PI;
                    /* the boat turns as it sails, so its heading is within the turn */
                    const off = Math.abs(((went - (b.headingDeg ?? NaN) + 540) % 360) - 180);
                    expect(off, `${now.frame}`).toBeLessThan(50);
                    const seen = ways.get(b.roomId) ?? new Set();
                    ways.set(b.roomId, seen.add(Math.round((went + 360) / 90) % 4));
                }
                expect([...ways.values()].map(w => w.size)).toEqual([4, 4]);
                const named = new Set<number>();
                for (const { was, now } of pairsOf(samples)) {
                    const [before, at] = [was.state.position, now.state.position];
                    if (!before || !at || at.roomId === undefined) continue;
                    if (!now.state.flags['dialogOpen']) continue;
                    const pins = (disc.room(at.roomId)?.worldNodes ?? []).map(n => [n.position[0], n.position[2]] as const);
                    const away = pins.map(([x, z]) => Math.hypot(x - at.x, z - at.z));
                    /* nearer its pin than halfway to that pin's neighbour, so no other place fits */
                    const pin = pins[away.indexOf(Math.min(...away))];
                    if (!pin) throw new Error(`${now.frame} names a place in a room with no pins`);
                    const gaps = pins.map(([x, z]) => Math.hypot(x - pin[0], z - pin[1])).filter(d => d > 0);
                    expect(Math.min(...away), `${now.frame}`).toBeLessThan(Math.min(...gaps) / 2);
                    named.add(at.roomId);
                }
                expect([...named].sort()).toEqual([...ways.keys()].sort());
                expect(samples.flatMap(s => s.state.npcs ?? [])).toEqual([]);
            });
        },
        LONG_MS,
    );

    const allRuns = ['CC_SNAPSHOTS', 'CC_CHEST_RUN', 'CC_GIFT_RUN', 'CC_WORLD_MAP_RUN', 'CC_ITEMS_RUN', 'CC_STORY_RUN'].flatMap(name => process.env[name] ?? []);
    it.skipIf(allRuns.length < 6 || !cd1)(
        'CC-20: in every recorded room change, a place is given only once the new room’s own camera is on, and never lost outside one',
        () => {
            withDisc(cd1, disc => {
                let [changes, withheld] = [0, 0];
                for (const run of allRuns) {
                    let shown: number | undefined;
                    let arrived = true;
                    let place = '';
                    for (const { frame, state, memory } of consolesOf(run)) {
                        const raw = readCcRaw(memory);
                        if (!raw?.field || state.phase !== 'in_stage') continue;
                        const room = state.position?.roomId ?? raw.targetRoomId;
                        const camera = memory.read(BigInt(FIELD_CAMERA_MOVE), 12);
                        const own = disc.view(room).camera.move;
                        const isOwn = own.every((n, i) => camera?.readInt32LE(4 * i) === n);
                        if (!isOwn) {
                            expect([state.position, state.npcs], `${run} ${frame}`).toEqual([null, undefined]);
                            expect(state.locationId, `${run} ${frame}`).toBe(place);
                            withheld++;
                            if (arrived) changes++;
                            arrived = false;
                            continue;
                        }
                        arrived = true;
                        /* a scene may open before the game has put anyone in the room */
                        const { field } = raw;
                        const placed = field.entities[field.controlledEntity] ?? field.entities.find(e => e.playerMoves) ?? field.entities[field.partyEntityIdx[0]];
                        expect(state.position === null, `${run} ${frame}`).toBe(placed === undefined);
                        expect(state.npcs, `${run} ${frame}`).toBeDefined();
                        shown = room;
                        place = state.locationId;
                    }
                    expect(shown, run).toBeDefined();
                }
                /* every door the runs go through, each caught at least once on the way */
                expect(changes).toBeGreaterThanOrEqual(17);
                expect(withheld).toBeGreaterThanOrEqual(changes);
            });
        },
        LONG_MS,
    );

    const anyRun = allRuns.filter(run => run !== '');
    it.skipIf(anyRun.length === 0 || !cd1)(
        'CC-32, CC-33: in every recorded snapshot, a mark is one of the party the game draws, someone by name, or a body that answers',
        () => {
            withDisc(cd1, disc => {
                const answers = new Map<number, readonly Answer[]>();
                const bodies = new Map<number, number[]>();
                let [party, nobody] = [0, 0];
                for (const run of anyRun) {
                    for (const { frame, state, memory } of consolesOf(run)) {
                        const field = readCcRaw(memory)?.field;
                        const room = state.position?.roomId;
                        if (!field || !state.npcs || room === undefined || isWorldMapRoom(room)) continue;
                        const script = disc.script(room);
                        if (!script) throw new Error(`room ${room} is not on the disc`);
                        const own = answers.get(room) ?? answersOf(script) ?? [];
                        const sizes = bodies.get(room) ?? disc.modelBones(room);
                        answers.set(room, own);
                        bodies.set(room, sizes);
                        const marked = new Set(state.npcs.map(n => n.id));
                        for (const e of field.entities.filter(one => one.visibleActor)) {
                            const at = `${run} ${frame} ${e.index}`;
                            expect(e.answer, at).toBe(own[e.index]);
                            /* a chest's body and a character's are the game's own, kept out of the room's file */
                            if (e.actorId === NO_CHARACTER && e.answer === 'none') expect(sizes, at).toContain(e.bones);
                            const isParty = field.partyEntityIdx.includes(e.index);
                            const isPlayer = state.position?.x === e.x && state.position.z === e.z;
                            if (isParty && !isPlayer) {
                                expect(marked.has(`npc-${e.index}`), at).toBe(true);
                                party++;
                            }
                            if (e.actorId === NO_CHARACTER && own[e.index] === 'none') {
                                expect(marked.has(`npc-${e.index}`), at).toBe(false);
                                nobody++;
                            }
                        }
                    }
                }
                expect(party).toBeGreaterThan(0);
                expect(nobody).toBeGreaterThan(0);
            });
        },
        LONG_MS,
    );

    it.skipIf(!cd1)(
        'CC-32: on the disc, what answers without turning has a body far from the least a person has, either way',
        () => {
            withDisc(cd1, disc => {
                const [small, large]: [number[], number[]] = [[], []];
                for (let room = 0; room < ROOMS; room++) {
                    if (locationIdForRoom(room, 1) === null) continue;
                    const script = disc.script(room);
                    const read = script && readFieldScript(script);
                    if (!script || !read) continue;
                    const answers = answersOf(script) ?? [];
                    const bones = disc.modelBones(room);
                    disc.modelsSetUp(room).forEach((model, entity) => {
                        const count = model === null ? undefined : bones[model];
                        if (answers[entity] !== 'says' || count === undefined) return;
                        (isSomebody({ answer: 'says', bones: count }) ? large : small).push(count);
                    });
                }
                expect(small.length).toBeGreaterThan(20);
                expect(large.length).toBeGreaterThan(100);
                expect(Math.min(...large) - Math.max(...small)).toBeGreaterThanOrEqual(4);
            });
        },
        LONG_MS,
    );

    it.skipIf(!cd1 || !cd2)(
        'CC-32: on both discs every talk can be read, and the bodies of a person’s size that answer without a line are these',
        () => {
            const wordless = new Set<string>();
            for (const [file, number] of [[cd1, 1], [cd2, 2]] as const)
                withDisc(file, disc => {
                    for (let room = 0; room < ROOMS; room++) {
                        if (locationIdForRoom(room, number) === null) continue;
                        const script = disc.script(room);
                        const read = script && readFieldScript(script);
                        if (!script || !read) continue;
                        const answers = answersOf(script) ?? [];
                        const bones = disc.modelBones(room);
                        disc.modelsSetUp(room).forEach((model, entity) => {
                            const start = read.slots[entity]?.[TALK_SLOT] ?? null;
                            if (start === null) return;
                            const steps = reachable(read, start);
                            expect(steps, `${room}/${entity}`).not.toBeNull();
                            const isEmpty = steps?.length === 1 && steps[0]?.op.kind === 'end';
                            const isPersonSized = model !== null && isSomebody({ answer: 'says', bones: bones[model] ?? 0 });
                            if (!isEmpty && isPersonSized && answers[entity] === 'none') wordless.add(`${room}/${entity}`);
                        });
                    }
                });
            expect([...wordless].sort()).toEqual([...CRIES, ...FIGHTS, ...WORDLESS].sort());
        },
        LONG_MS,
    );

    const itemsRun = process.env['CC_ITEMS_RUN'] ?? '';
    it.skipIf(!itemsRun || !cd1)(
        'CC-11: a chest’s key item or Elements are held as the game gives them, and nothing but using one takes from a count',
        () => {
            withDisc(cd1, disc => {
                const gained: string[] = [];
                let used = 0;
                for (const { was, now } of pairsOf(samplesOf(itemsRun))) {
                    const held = (s: GameState) => (s.inventory ?? []).filter(id => id.startsWith('key_'));
                    const counts = (s: GameState) => CC_CONSUMABLES.map(c => s.counters?.[c.countId] ?? 0);
                    const newKeys = held(now.state).filter(id => !held(was.state).includes(id));
                    const change = counts(now.state).map((n, i) => n - (counts(was.state)[i] ?? NaN));
                    expect(held(was.state).filter(id => !held(now.state).includes(id)), `${now.frame}`).toEqual([]);
                    const changed = CC_CONSUMABLES.flatMap((c, i) => (change[i] === 0 ? [] : [{ id: c.id, element: c.elementId, by: change[i] ?? NaN }]));
                    if (newKeys.length === 0 && changed.length === 0) continue;
                    const lost = changed.find(c => c.by < 0);
                    if (lost) {
                        /* the only loss is one used, which healed someone */
                        expect(changed, `${now.frame}`).toEqual([{ ...lost, by: -1 }]);
                        expect(now.state.counters?.['hp'], `${now.frame}`).toBeGreaterThan(was.state.counters?.['hp'] ?? NaN);
                        used += 1;
                        continue;
                    }
                    /* anything gained is what the chest beside the player gives, its bit or its lid moving */
                    const at = now.state.position;
                    if (!at || at.roomId === undefined) throw new Error(`${now.frame} gained out of a room`);
                    const chests = [...(disc.room(at.roomId)?.chests ?? [])].sort(
                        (a, b) => Math.hypot(a.position[0] - at.x, a.position[2] - at.z) - Math.hypot(b.position[0] - at.x, b.position[2] - at.z),
                    );
                    const code = chests[0]?.lootCodes[0] ?? 0;
                    const key = CC_KEY_ITEMS.find(k => 0x400 + k.code === code);
                    const element = CC_CONSUMABLES.find(c => 0x200 + c.elementId === code);
                    expect(newKeys, `${now.frame}`).toEqual(key ? [key.id] : []);
                    expect(changed.map(c => [c.id, c.by]), `${now.frame}`).toEqual(element ? [[element.id, expect.any(Number)]] : []);
                    expect(changed.every(c => c.by > 0), `${now.frame}`).toBe(true);
                    gained.push(...newKeys, ...changed.map(c => c.id));
                }
                expect(gained.filter(id => id.startsWith('key_')).length).toBeGreaterThanOrEqual(2);
                expect(gained.filter(id => id.startsWith('cons_')).length).toBeGreaterThanOrEqual(1);
                expect(used).toBeGreaterThanOrEqual(1);
            });
        },
        LONG_MS,
    );
});
