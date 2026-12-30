import fs from 'node:fs';
import { GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { readsThatDontAbort } from '../fake-psx.js';
import plugin from '../live.js';
import { RE2_BUILDS, RE2_FLOORS, RE2_GAME_ID, RE2_PLAYER, RE2_RAM, RE2_ROOMS_IN_STAGE, RE2_SAVE, RE2_STATUS, RE2_SYSTEM } from './addresses.js';
import { CLAIRES_DISC, LEONS_DISC, HERE, LIFE, seedRe2Console, STAIRS, type Console } from './console.fixtures.js';
import { RE2_ALL_GROUPS, RE2_EVIDENCE_GROUPS, RE2_TRACKED, type Re2EvidenceGroup } from './evidence.js';
import { RE2_FLAG_SETS } from './flag-sets.js';
import { RE2_ITEMS } from './items.js';
import { isMarked, readRe2Raw } from './raw.js';
import { readRe2Floors, re2FloorReader, re2RoomMark } from './sheets.js';
import { re2Condition, RE2_MENUS_ID, re2Phase, re2Scenario, re2Source, re2State } from './source.js';

const OfferedSchema = z.object({ games: z.array(z.object({ id: z.string(), builds: z.array(z.object({ id: z.string(), sha1s: z.array(z.string()).optional() })) })) });

const stateOf = (psx: Console, tracked: ReadonlySet<Re2EvidenceGroup> = RE2_ALL_GROUPS): GameState | null => {
    const raw = readRe2Raw(psx.memory);
    const state = raw && re2State(raw, 1, re2FloorReader(psx.memory), tracked);
    if (state) GameStateSchema.parse(state);
    return state;
};
/** The state, which must be there: a row on a field of a null state would pass for the wrong reason. */
const wholeState = (psx: Console, tracked?: ReadonlySet<Re2EvidenceGroup>): GameState => {
    const state = stateOf(psx, tracked);
    if (!state) throw new Error('no state');
    return state;
};
const DISCS = [['Leon', LEONS_DISC], ['Claire', CLAIRES_DISC]] as const;

describe('Resident Evil 2: which game it is', () => {
    it('RE2-01: names each disc by its serial, its program and its sha1s, ours and then the published one', () => {
        expect(RE2_BUILDS.map(b => b.id.replace(/[0-9a-f]{8}$/, ''))).toEqual(['SLUS-00421.', 'SLUS-00592.']);
        for (const { sha1s } of RE2_BUILDS) {
            expect(sha1s).toHaveLength(2);
            for (const sha1 of sha1s) expect(sha1).toMatch(/^[0-9a-f]{40}$/);
        }
        expect([...re2Source.supportedBuildIds.keys()]).toEqual(RE2_BUILDS.map(b => b.id));
    });

    it('RE2-01: is offered with both discs, each taken by the sha1s it was read on', () => {
        const manifest = OfferedSchema.parse(JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8')));
        expect(manifest.games.find(g => g.id === RE2_GAME_ID)?.builds.map(({ id, sha1s }) => ({ id, sha1s }))).toEqual(RE2_BUILDS.map(({ id, sha1s }) => ({ id, sha1s: [...sha1s] })));
        expect(plugin.sources.map(s => s.gameId)).toContain(RE2_GAME_ID);
        expect(plugin.packs.map(p => p.id)).toContain(RE2_GAME_ID);
    });

    it('RE2-01: refuses a build nobody has read', () => {
        const { memory } = seedRe2Console();
        expect(() => readRe2Raw({ ...memory, buildId: 'SLUS-00748.00000000' })).toThrow('not a build');
    });
});

describe.each(DISCS)("Resident Evil 2: %s's disc", (_name, disc) => {
    it('RE2-02: a read that fails gives no state, whichever it is', () => {
        const { memory, build } = seedRe2Console(disc);
        const { reads, survivors } = readsThatDontAbort(memory, m => {
            const raw = readRe2Raw(m);
            return raw && re2State(raw, 1, re2FloorReader(m), RE2_ALL_GROUPS);
        });
        expect(survivors).toEqual([]);
        expect(reads).toContain(build.frames);
        expect(reads).toContain(RE2_RAM.save + RE2_SAVE.first - build.dataBelow);
        expect(reads).toContain(RE2_RAM.floors - build.tablesBelow);
        /* the frame, four pieces of play, the list of floors and each floor's rooms */
        expect(reads).toHaveLength(1 + 4 + 1 + RE2_FLOORS.count);
    });

    it('RE2-02: a frame that passes during every try gives no state', () => {
        const { memory, build, writeU32 } = seedRe2Console(disc);
        let frame = 0;
        const moving = { ...memory, read: (address: bigint, n: number) => {
            if (Number(address) === build.frames) writeU32(build.frames, frame++);
            return memory.read(address, n);
        } };
        expect(readRe2Raw(moving)).toBeNull();
        expect(frame).toBeGreaterThan(2);
    });

    it("RE2-04: gives the room, and the spot of the game's own arrow on the floor's page", () => {
        expect(wholeState(seedRe2Console(disc))).toMatchObject({
            phase: 'in_stage',
            locationId: 'police-station',
            /* 63 and 133 in the made-up table, 20 pixels right, 10 up, and the arrow's middle; a quarter turn from the right is down */
            position: { x: 89, y: 0, z: 129, headingDeg: 180, roomId: HERE.floor },
        });
    });
});

describe('Resident Evil 2: what the player is doing', () => {
    const row = (system: number, status = 0, maxLife: number = LIFE.most, life: number = LIFE.live) => re2Phase({ system, status, maxLife, life });
    const { inRoom } = RE2_SYSTEM;

    it.each([
        ['the title', 0x40, 0, LIFE.most, 'title'],
        ['a demo', inRoom | RE2_SYSTEM.demo, 0, LIFE.most, 'title'],
        ['a save loaded, the room not built', inRoom, 0, 0, 'title'],
        ['a door', inRoom | RE2_SYSTEM.door, 0, LIFE.most, 'loading'],
        ['a film', inRoom | RE2_SYSTEM.film, 0, LIFE.most, 'cutscene'],
        ['dead', inRoom | RE2_SYSTEM.gameOver, 0, LIFE.most, 'cutscene'],
        ['the ending', inRoom | RE2_SYSTEM.ending, 0, LIFE.most, 'cutscene'],
        ['the status screen', inRoom, RE2_STATUS.statusScreen, LIFE.most, 'paused'],
        ['the typewriter', inRoom | RE2_SYSTEM.saving, 0, LIFE.most, 'paused'],
        ['a scene', inRoom, RE2_STATUS.scene, LIFE.most, 'cutscene'],
        ['play', inRoom, RE2_STATUS.claire | RE2_STATUS.scenarioB, LIFE.most, 'in_stage'],
    ])('RE2-03: %s', (_what, system, status, maxLife, phase) => {
        expect(row(system, status, maxLife)).toBe(phase);
    });

    it('RE2-11: below nothing left the player is dead, though no mark of the program says so', () => {
        expect(row(inRoom, 0, LIFE.most, 0)).toBe('in_stage');
        expect(row(inRoom, 0, LIFE.most, -1)).toBe('cutscene');
        const psx = seedRe2Console();
        expect(wholeState(psx).flags).toMatchObject({ gameOver: false, danger: false });
        psx.player(RE2_PLAYER.life, 2, -0x8000);
        expect(wholeState(psx)).toMatchObject({ phase: 'cutscene', flags: { gameOver: true, fine: false, caution: false, danger: false, poisoned: false } });
    });

    it.each([['Ada', 0x0e], ['Sherry', 0x0f]])("RE2-12: while %s is played neither their things nor their health is told as the story's own", (_name, who) => {
        const psx = seedRe2Console();
        expect(wholeState(psx)).toMatchObject({ flags: { bagRead: true, fine: true }, counters: { shotgun: 5 } });
        psx.player(RE2_PLAYER.who, 1, who);
        const state = wholeState(psx);
        expect(state.inventory).toBeUndefined();
        expect(state.flags).toMatchObject({ bagRead: false, gameOver: false });
        for (const word of ['fine', 'caution', 'danger', 'poisoned']) expect(state.flags).not.toHaveProperty(word);
        expect(Object.keys(state.counters ?? {}).filter(k => !k.startsWith('box-'))).toEqual([]);
        expect(state).toMatchObject({ locationId: 'police-station', variant: 'leon-a', counters: { 'box-ink-ribbon': 3 } });
    });

    it('RE2-03: tells nothing of a save, a demo or the last game before a room is up', () => {
        const psx = seedRe2Console();
        psx.setSystem(0x40);
        expect(stateOf(psx)).toEqual({
            phase: 'title', provenance: { source: 'ram', asOf: 1 }, locationId: RE2_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {},
        });
    });

    it('RE2-03: the two short games are not told as the story', () => {
        for (const mode of [RE2_SYSTEM.fourthSurvivor, RE2_SYSTEM.tofu]) {
            const psx = seedRe2Console();
            psx.setSystem(inRoom | mode);
            expect(stateOf(psx)).toBeNull();
        }
    });

    it.each([
        [0, 'leon-a', LEONS_DISC, CLAIRES_DISC],
        [RE2_STATUS.claire, 'claire-a', CLAIRES_DISC, LEONS_DISC],
        [RE2_STATUS.scenarioB, 'leon-b', LEONS_DISC, CLAIRES_DISC],
        [RE2_STATUS.claire | RE2_STATUS.scenarioB, 'claire-b', CLAIRES_DISC, LEONS_DISC],
    ])("RE2-05: status %i is %s, and no story on the other's disc", (status, scenario, own, other) => {
        expect(re2Scenario(status >>> 0)).toBe(scenario);
        const psx = seedRe2Console(own);
        psx.setStatus(status >>> 0);
        expect(wholeState(psx).variant).toBe(scenario);
        const wrong = seedRe2Console(other);
        wrong.setStatus(status >>> 0);
        expect(wholeState(wrong)).toMatchObject({ locationId: 'police-station' });
        expect(wholeState(wrong).variant).toBeUndefined();
    });
});

describe('Resident Evil 2: health', () => {
    it.each([
        [200, false, 'fine'], [101, false, 'fine'], [100, false, 'caution'], [21, false, 'caution'], [20, false, 'danger'], [1, false, 'danger'], [200, true, 'poison'], [5, true, 'poison'],
    ] as const)('RE2-06: %i of 200, poisoned %s, is %s', (life, isPoisoned, word) => {
        expect(re2Condition({ life, maxLife: LIFE.most, isPoisoned })).toBe(word);
    });

    it("RE2-06: is the player's now, not the last save's", () => {
        const psx = seedRe2Console();
        expect(wholeState(psx).flags).toMatchObject({ fine: true, caution: false, danger: false, poisoned: false });
        psx.player(RE2_PLAYER.poison, 2, 8);
        expect(wholeState(psx).flags).toMatchObject({ fine: false, caution: false, danger: false, poisoned: true });
    });
});

describe('Resident Evil 2: things', () => {
    it("RE2-07: gives the bag with the character's own thing, adds up what lies in two slots, and counts a wide one once", () => {
        const { inventory, counters } = wholeState(seedRe2Console());
        expect(inventory).toEqual(['handgun-leon', 'handgun-bullets', 'shotgun', 'spade-key', 'lighter']);
        expect(counters).toMatchObject({ 'handgun-leon': 15, 'handgun-bullets': 42, shotgun: 5 });
    });

    it('RE2-07: gives the box apart from the bag, to its last slot', () => {
        const { inventory, counters } = wholeState(seedRe2Console());
        expect(inventory).not.toContain('ink-ribbon');
        expect(counters).toMatchObject({ 'box-ink-ribbon': 3, 'box-shotgun-shells': 14, 'box-green-herb': 2 });
    });

    it('RE2-07: leaves out a number without a name', () => {
        const psx = seedRe2Console();
        expect(RE2_ITEMS.has(120)).toBe(false);
        psx.setSlots(RE2_SAVE.bag.at, [[120, 1]]);
        expect(wholeState(psx).inventory).toEqual(['handgun-bullets', 'shotgun', 'spade-key', 'lighter']);
    });

    it("RE2-08, RE2-24: gives each of the save's marks at its own number", () => {
        const psx = seedRe2Console();
        const marks = [['pickups', 0], ['pickups', 93], ['pickups', 255], ['latePickups', 1], ['latePickups', 82], ['roomsSeen', 138], ['floorsSeen', 3], ['floorMaps', 19], ['doorsUnlocked', 5], ['doorsUnlocked', 40], ['story', 72], ['story', 149], ['scenes', 2], ['scenes', 104]] as const;
        for (const [bank, mark] of marks) psx.setMark(RE2_SAVE[bank].at, mark);
        const sets = wholeState(psx).flagSets ?? {};
        const on = (set: string): number[] => {
            const bytes = sets[set] ?? [];
            return Array.from({ length: bytes.length * 8 }, (_, i) => i).filter(i => isMarked(bytes, i));
        };
        expect(on(RE2_FLAG_SETS.pickups)).toEqual([0, 93, 255]);
        expect(on(RE2_FLAG_SETS.latePickups)).toEqual([1, 82]);
        expect(on(RE2_FLAG_SETS.rooms)).toEqual([138]);
        expect(on(RE2_FLAG_SETS.floors)).toEqual([3]);
        expect(on(RE2_FLAG_SETS.maps)).toEqual([19]);
        expect(on(RE2_FLAG_SETS.doors)).toEqual([5, 40]);
        expect(on(RE2_FLAG_SETS.story)).toEqual([72, 149]);
        expect(on(RE2_FLAG_SETS.scenes)).toEqual([2, 104]);
    });
});

describe('Resident Evil 2: the room and the page', () => {
    it('RE2-04: numbers the rooms of all seven parts in one row, and has none past the end of a part', () => {
        expect([re2RoomMark(0, 0), re2RoomMark(1, 0), re2RoomMark(6, 4)]).toEqual([0, 30, 127]);
        RE2_ROOMS_IN_STAGE.forEach((rooms, stage) => expect(re2RoomMark(stage, rooms)).toBeUndefined());
        expect([re2RoomMark(7, 0), re2RoomMark(-1, 0), re2RoomMark(0, -1)]).toEqual([undefined, undefined, undefined]);
    });

    it('RE2-04: a room on two floors has its spot on the one the player stands at', () => {
        const psx = seedRe2Console();
        psx.setRoom(STAIRS.stage, STAIRS.room);
        for (const { level, floor, piece } of [STAIRS.upstairs, STAIRS.below]) {
            psx.player(RE2_PLAYER.level, 1, level);
            expect(wholeState(psx).position).toMatchObject({ roomId: floor, x: 60 + piece + 20 + 6 });
        }
    });

    it('RE2-04: a room the game has drawn nowhere has no spot rather than a guessed one, and one that is not there no state', () => {
        const psx = seedRe2Console();
        /* 11C, between two rooms of the station: the game turns to the streets for it, and to no piece of theirs */
        psx.setRoom(0, 0x1c);
        for (let floor = 0; floor < RE2_FLOORS.count; floor++) psx.write(RE2_RAM.floors + floor * RE2_FLOORS.bytes + 4, 1, 8);
        expect(wholeState(psx)).toMatchObject({ locationId: 'police-station', position: null });
        psx.setRoom(0, 30);
        expect(stateOf(psx)).toBeNull();
    });

    it('RE2-04: behind a door there is no spot, and what is carried stays', () => {
        const psx = seedRe2Console();
        psx.setSystem(RE2_SYSTEM.inRoom | RE2_SYSTEM.door);
        const state = wholeState(psx);
        expect(state).toMatchObject({ phase: 'loading', position: null });
        expect(state.inventory).toContain('spade-key');
    });

    it('RE2-02: tables that are not tables are refused', () => {
        const psx = seedRe2Console();
        expect(readRe2Floors(psx.memory)).toHaveLength(RE2_FLOORS.count);
        psx.writeU32(RE2_RAM.floors + 3 * RE2_FLOORS.bytes, 0);
        expect(readRe2Floors(psx.memory)).toBeNull();
        expect(stateOf(psx)).toBeNull();
    });
});

describe('Resident Evil 2: what ships', () => {
    it('RE2-09: a value no run has shown stays out', () => {
        const psx = seedRe2Console();
        const hidden = RE2_EVIDENCE_GROUPS.filter(g => !RE2_TRACKED.has(g));
        const state = wholeState(psx, RE2_TRACKED);
        const all = wholeState(psx);
        expect(all.flags).toHaveProperty('gameOver');
        if (hidden.includes('gameOver')) expect(state.flags).not.toHaveProperty('gameOver');
        for (const [group, set] of [['doors', RE2_FLAG_SETS.doors], ['pickups', RE2_FLAG_SETS.pickups]] as const) {
            expect(all.flagSets).toHaveProperty([set]);
            expect(set in (state.flagSets ?? {})).toBe(!hidden.includes(group));
        }
        expect(Object.keys(all.counters ?? {}).some(k => k.startsWith('box-'))).toBe(true);
        expect(Object.keys(state.counters ?? {}).some(k => k.startsWith('box-'))).toBe(!hidden.includes('box'));
    });

    it('RE2-09: every group turns its own values off', () => {
        const psx = seedRe2Console();
        const all = JSON.stringify(wholeState(psx));
        for (const group of RE2_EVIDENCE_GROUPS) {
            const without = new Set(RE2_EVIDENCE_GROUPS.filter(g => g !== group));
            expect(JSON.stringify(stateOf(psx, without)), group).not.toBe(all);
        }
    });
});
