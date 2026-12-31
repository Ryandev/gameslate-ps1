import { GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { readsThatDontAbort } from '../fake-psx.js';
import { RE3_BUILD, RE3_FIGURE, RE3_PLAYER, RE3_PLAYER_MARKS, RE3_PROGRAM, RE3_RAM, RE3_SYSTEM } from './addresses.js';
import { HALVES, HERE, LIFE, PLAIN, seedRe3Console, type Console } from './console.fixtures.js';
import { RE3_ALL_GROUPS, RE3_EVIDENCE_GROUPS, RE3_TRACKED, type Re3EvidenceGroup } from './evidence.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import { RE3_ITEMS } from './items.js';
import { re3FloorOf } from './pages.js';
import { re3AreaFlag, re3AreaOf, RE3_AREAS, re3BeenFlag, re3HaveFlag, re3HereFlag, re3RoomNumber, re3ShownFlag } from './places.js';
import { re3PlacesReader } from './program.js';
import { readRe3Raw } from './raw.js';
import { RE3_SHEETS } from './sheets.js';
import { re3Condition, RE3_MENUS_ID, RE3_MOST_PLACES, re3Phase, re3Source, re3State } from './source.js';

const { playing } = RE3_SYSTEM;

const decode = (memory: Console['memory'], tracked: ReadonlySet<Re3EvidenceGroup> = RE3_ALL_GROUPS): GameState | null => {
    const raw = readRe3Raw(memory);
    return raw && re3State(raw, 1, re3PlacesReader(memory), tracked);
};
/** The state, which must be there: a row on a field of a null state would pass for the wrong reason. */
const wholeState = (psx: Console, tracked?: ReadonlySet<Re3EvidenceGroup>): GameState => {
    const state = decode(psx.memory, tracked);
    if (!state) throw new Error('no state');
    GameStateSchema.parse(state);
    return state;
};
const flagsOn = (state: GameState): string[] => Object.entries(state.flags).filter(([id, on]) => on && id.startsWith('room_')).map(([id]) => id).sort();

describe('Resident Evil 3: reading the console', () => {
    it('RE3-08: reads the one build, and refuses another', () => {
        expect([...re3Source.supportedBuildIds.keys()]).toEqual([RE3_BUILD]);
        const { memory } = seedRe3Console();
        expect(() => readRe3Raw({ ...memory, buildId: 'SLUS-00923.00000000' })).toThrow('not a build');
    });

    it('RE3-08: a read that fails gives no state, whichever it is', () => {
        const { reads, survivors } = readsThatDontAbort(seedRe3Console().memory, memory => decode(memory));
        expect(survivors).toEqual([]);
        const { '20f': first, '415': other } = RE3_PROGRAM.halves;
        const { frames, system, door, player, room, marks, carried } = RE3_RAM;
        expect([...reads].sort()).toEqual([frames, system, door, player, room, marks, carried, RE3_PROGRAM.places, first.from, first.moved, other.from, other.moved].sort());
    });

    it('RE3-08: a picture that passes during every try gives no state', () => {
        const { memory, writeU32 } = seedRe3Console();
        let frame = 0;
        const moving = { ...memory, read: (address: bigint, n: number) => {
            if (Number(address) === RE3_RAM.frames) writeU32(RE3_RAM.frames, frame++);
            return memory.read(address, n);
        } };
        expect(readRe3Raw(moving)).toBeNull();
        expect(frame).toBeGreaterThan(2);
    });

    it('RE3-08: keeps the program\'s own table once it has been read whole, and not before', () => {
        const { memory } = seedRe3Console();
        let isBlocked = true;
        let reads = 0;
        const read = re3PlacesReader({ ...memory, read: (address, n) => {
            reads++;
            return isBlocked && Number(address) === RE3_PROGRAM.halves['415'].moved ? null : memory.read(address, n);
        } });
        expect(read()).toBeNull();
        isBlocked = false;
        const places = read();
        expect(places?.halves).toHaveLength(2);
        const before = reads;
        expect(read()).toBe(places);
        expect(reads).toBe(before);
    });

    it('RE3-08: tells a player what a run has shown, and nothing before the place has been', () => {
        const psx = seedRe3Console();
        psx.holdMap(3);
        expect(RE3_EVIDENCE_GROUPS.filter(g => !RE3_TRACKED.has(g))).toEqual(['ill', 'maps', 'story']);
        expect(decode(psx.memory, new Set())).toBeNull();
        const told = re3Source.createSession(psx.memory)?.poll();
        expect(told).toMatchObject({ phase: 'in_stage', flags: { fine: true }, position: { headingDeg: 180, roomId: re3RoomNumber(HERE.sheet, HERE.place) } });
        expect(told?.flags).not.toHaveProperty('poisoned');
        expect(told?.flags[re3ShownFlag(3, 0)]).toBe(false);
    });

    it("RE3-08, RE3-10: gives no word for a mark whose word hasn't been seen, not even the health's", () => {
        const psx = seedRe3Console();
        psx.player(RE3_PLAYER.marks, 2, 0x200);
        expect(wholeState(psx, RE3_TRACKED).flags).toMatchObject({ fine: false, caution: false, danger: false });
    });

    it.each(RE3_EVIDENCE_GROUPS.filter(g => g !== 'place' && g !== 'maps'))('RE3-08: without %s its own values are left out, and nothing else', group => {
        const psx = seedRe3Console();
        const all = wholeState(psx);
        const less = wholeState(psx, new Set(RE3_EVIDENCE_GROUPS.filter(g => g !== group)));
        const keysOf = ({ position, inventory, flags, flagSets, counters }: GameState): string[] => [
            ...(position ? ['position'] : []), ...(inventory ? ['inventory'] : []), ...(flags.bagRead ? ['bagRead'] : []),
            ...Object.keys(flags).map(f => (/^(room|area)_/.test(f) ? 'rooms' : f.startsWith('have_') ? 'have' : f)).filter(f => f !== 'bagRead'), ...Object.keys(flagSets ?? {}), ...Object.keys(counters ?? {}).map(c => (c.startsWith('box-') ? 'box' : 'counts')),
        ];
        const left = new Set(keysOf(less));
        const own = { position: ['position'], condition: ['caution', 'danger', 'fine', 'poisoned'], ill: ['poisoned'], bag: ['bagRead', 'counts', 'have', 'inventory'], box: ['box', 'have'], explored: ['rooms'], doors: ['doors-unlocked'], pickups: ['picked-up'], latePickups: ['picked-up-late'], story: ['story-marks'], gameOver: ['gameOver'] };
        expect([...new Set(keysOf(all))].filter(k => !left.has(k)).sort()).toEqual(own[group]);
    });
});

describe('Resident Evil 3: the areas come to', () => {
    it('RE3-36: an area is told once a room of it is on the Map, and no other', () => {
        const psx = seedRe3Console();
        const on = (): string[] => RE3_AREAS.filter(area => wholeState(psx, RE3_TRACKED).flags[re3AreaFlag(area)]);
        const before = on();
        expect(before).toContain(re3AreaOf(HERE.sheet, re3FloorOf(HERE.sheet, HERE.place)));
        expect(before).not.toContain('downtown');
        psx.enter(1, 1);
        expect(on().filter(area => !before.includes(area))).toEqual(['downtown']);
    });
});

describe('Resident Evil 3: what has been had', () => {
    const had = (tracked: ReadonlySet<Re3EvidenceGroup>): Record<string, boolean> => {
        const psx = seedRe3Console();
        for (let slot = 0; slot < 10; slot++) psx.setSlot('bag', 0, slot, slot === 0 ? [3, 15] : [0, 0]);
        for (let slot = 0; slot < 64; slot++) psx.setSlot('box', 0, slot, slot === 5 ? [60, 1] : [0, 0]);
        return Object.fromEntries(Object.entries(wholeState(psx, tracked).flags).filter(([flag]) => flag.startsWith('have_')));
    };

    it('RE3-22: tells of every thing there is whether it is had, in the bag or in the box', () => {
        const flags = had(RE3_TRACKED);
        expect(Object.keys(flags).sort()).toEqual([...new Set(RE3_ITEMS.values())].map(re3HaveFlag).sort());
        expect(Object.keys(flags).filter(flag => flags[flag]).sort()).toEqual([re3HaveFlag('handgun'), re3HaveFlag('wrench')]);
    });

    it.each(['bag', 'box'] as const)('RE3-22: says nothing of it while the %s isn’t told', group => {
        expect(had(new Set([...RE3_TRACKED].filter(g => g !== group)))).toEqual({});
    });
});

describe('Resident Evil 3: what the player is doing', () => {
    const fine = { life: LIFE.now, most: LIFE.most, marks: 0 };
    const row = (system: number, more: Partial<Parameters<typeof re3Phase>[0]> = {}) => re3Phase({ system, isDoor: false, isScreen: false, ...fine, ...more });

    it.each([
        ['play', playing, {}, 'in_stage'],
        ['the title', 0, { isScreen: true }, 'title'],
        ["the title's demo", playing | RE3_SYSTEM.demo, {}, 'title'],
        ['a game with nobody in it yet', playing, { most: 0 }, 'title'],
        ['a door', playing, { isDoor: true }, 'loading'],
        ["a room's files", playing | RE3_SYSTEM.reading, {}, 'loading'],
        ['a screen over the game', playing, { isScreen: true }, 'paused'],
        ['a save', playing | RE3_SYSTEM.saving, {}, 'paused'],
        ['the clock run out', playing | 0x200, {}, 'cutscene'],
        ['the health run out', playing | 0x20000, {}, 'cutscene'],
        ['the last screen', playing | 0x40, {}, 'cutscene'],
        ['health below nothing', playing, { life: -1 }, 'cutscene'],
        ['the mark of the dead', playing, { marks: RE3_PLAYER_MARKS.dead }, 'cutscene'],
        ['hardly any health', playing, { life: 0 }, 'in_stage'],
    ] as const)('RE3-09: %s', (_what, system, more, phase) => {
        expect(row(system, more)).toBe(phase);
    });

    it('RE3-09: takes the door and the screen each from its own byte', () => {
        const psx = seedRe3Console();
        expect(wholeState(psx).phase).toBe('in_stage');
        psx.setScreen(2);
        expect(wholeState(psx).phase).toBe('paused');
        psx.setScreen(0);
        psx.setDoor(1);
        expect(wholeState(psx)).toMatchObject({ phase: 'loading', locationId: 'police-station', position: null });
    });

    it('RE3-09: tells nothing of the last game on the title', () => {
        const psx = seedRe3Console();
        psx.setSystem(0);
        expect(decode(psx.memory)).toEqual({
            phase: 'title', provenance: { source: 'ram', asOf: 1 }, locationId: RE3_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {},
        });
    });

    it('RE3-09: the game beside the main one is not told as the story, nor a room the story has not', () => {
        const other = seedRe3Console();
        other.setSystem(playing | RE3_SYSTEM.otherGame);
        expect(decode(other.memory)).toBeNull();
        for (const [stage, room] of [[5, 0], [-1, 0], [0, -1]] as const) {
            const psx = seedRe3Console();
            psx.setRoom(stage, room);
            expect(decode(psx.memory)).toBeNull();
        }
    });
});

describe('Resident Evil 3: health', () => {
    const { ill } = RE3_PLAYER_MARKS;
    it.each([
        [200, 0, 'fine'], [101, 0, 'fine'], [100, 0, 'caution'], [41, 0, 'caution'], [40, 0, 'caution'], [21, 0, 'caution'], [20, 0, 'danger'], [0, 0, 'danger'],
        [200, 0x100, 'poison'], [5, 0x200, 'poison'], [5, ~ill & 0xffff, 'danger'],
    ] as const)('RE3-10: %i with marks %i is %s', (life, marks, word) => {
        expect(re3Condition({ life, marks })).toBe(word);
    });

    it('RE3-10: one word at a time, and none once the player is dead', () => {
        const psx = seedRe3Console();
        expect(wholeState(psx).flags).toMatchObject({ fine: true, caution: false, danger: false, poisoned: false, gameOver: false });
        psx.player(RE3_PLAYER.life, 2, 60);
        expect(wholeState(psx).flags).toMatchObject({ fine: false, caution: true, danger: false, poisoned: false, gameOver: false });
        psx.player(RE3_PLAYER.marks, 2, 0x100);
        expect(wholeState(psx).flags).toMatchObject({ fine: false, caution: false, danger: false, poisoned: true, gameOver: false });
        psx.player(RE3_PLAYER.marks, 2, RE3_PLAYER_MARKS.dead);
        expect(wholeState(psx).flags).toMatchObject({ fine: false, caution: false, danger: false, poisoned: false, gameOver: true });
    });
});

describe('Resident Evil 3: things', () => {
    it('RE3-11: gives the bag to its last slot, two slots of a thing added up, and the box apart', () => {
        const { inventory, counters } = wholeState(seedRe3Console());
        expect(inventory).toEqual(['handgun', 'handgun-bullets', 'ink-ribbon', 'lockpick']);
        expect(counters).toEqual({ handgun: 15, 'handgun-bullets': 42, 'ink-ribbon': 2, lockpick: 1, 'box-green-herb': 3, 'box-shotgun-shells': 7 });
    });

    it("RE3-11: gives the other one's own bag and box while they are played", () => {
        const psx = seedRe3Console();
        psx.play(1);
        expect(wholeState(psx)).toMatchObject({ inventory: ['assault-rifle'], counters: { 'assault-rifle': 99, 'box-red-herb': 8 } });
        expect(wholeState(psx).counters).not.toHaveProperty('handgun');
    });

    it('RE3-11: gives no state when the game does not say one way whose bag it is', () => {
        for (const [set, bagOf] of [[0, 1], [1, 0], [2, 2]] as const) {
            const psx = seedRe3Console();
            psx.play(set, bagOf);
            expect(decode(psx.memory)).toBeNull();
        }
    });

    it('RE3-11: counts a thing as one where the game has no figure beside it', () => {
        const psx = seedRe3Console();
        psx.setSlot('bag', 0, 5, [130, 250, RE3_FIGURE.none]);
        psx.setSlot('box', 0, 5, [130, 250, RE3_FIGURE.none]);
        expect(wholeState(psx).counters).toMatchObject({ handgun: 15, 'reloading-tool': 1, 'box-reloading-tool': 1 });
    });

    it('RE3-11: gives no number for a weapon without end, and the number of any other', () => {
        const psx = seedRe3Console();
        /* the figures of the runs: endless in the bag, a launcher and a rifle endless in the box, then a number, rounds and a share */
        [3, 7, 23].forEach((figure, slot) => psx.setSlot('box', 0, slot, [[5, 20, 15][slot] ?? 0, 6, figure]));
        [1, 13, 22].forEach((figure, slot) => psx.setSlot('bag', 0, slot, [[5, 22, 15][slot] ?? 0, 6, figure]));
        expect(wholeState(psx).counters).toMatchObject({ 'box-magnum': 1, 'box-mine-thrower': 1, 'box-assault-rifle': 1, magnum: 6, 'magnum-bullets': 6, 'assault-rifle': 6 });
    });

    it('RE3-11: leaves out a number without a name', () => {
        const psx = seedRe3Console();
        expect(RE3_ITEMS.has(44)).toBe(false);
        psx.setSlot('bag', 0, 0, [44, 1]);
        expect(wholeState(psx).inventory).toEqual(['handgun-bullets', 'ink-ribbon', 'lockpick']);
    });
});

describe("Resident Evil 3: the story's marks", () => {
    const marksOn = (state: GameState, set: string): number[] => (state.flagSets?.[set] ?? []).flatMap((byte, i) => [0, 1, 2, 3, 4, 5, 6, 7].filter(bit => (byte >> bit) & 1).map(bit => 8 * i + bit));

    it('RE3-15: tells each row apart, by the numbers the scripts have for its marks', () => {
        const state = wholeState(seedRe3Console());
        expect(Object.fromEntries(Object.values(RE3_FLAG_SETS).map(set => [set, marksOn(state, set)]))).toEqual({
            'doors-unlocked': [6, 63], 'picked-up': [2, 255], 'picked-up-late': [3, 254], 'story-marks': [4, 253],
        });
    });

    it('RE3-15: tells nobody the rows no run has shown', () => {
        expect(Object.keys(wholeState(seedRe3Console(), RE3_TRACKED).flagSets ?? {}).sort()).toEqual(['doors-unlocked', 'picked-up', 'picked-up-late']);
    });
});

describe('Resident Evil 3: the room and the map', () => {
    it("RE3-12: gives the place the program has for the room, and the spot within the room in dots of the page", () => {
        expect(wholeState(seedRe3Console())).toMatchObject({
            locationId: 'police-station',
            position: { x: -1200 / 450, z: -3400 / 450, headingDeg: 180, roomId: re3RoomNumber(HERE.sheet, HERE.place) },
        });
        const psx = seedRe3Console();
        psx.setRoom(PLAIN.stage, PLAIN.room);
        expect(wholeState(psx)).toMatchObject({ locationId: 'uptown', position: { roomId: re3RoomNumber(PLAIN.stage, PLAIN.room) } });
    });

    it('RE3-12: a room in two halves is a place of its own on each side', () => {
        const psx = seedRe3Console();
        psx.setRoom(HALVES.stage, HALVES.room);
        psx.player(RE3_PLAYER.x, 4, HALVES.from - 1);
        expect(wholeState(psx)).toMatchObject({ locationId: 'downtown-upper-passage', position: { roomId: re3RoomNumber(1, HALVES.room) } });
        psx.player(RE3_PLAYER.x, 4, HALVES.from);
        expect(wholeState(psx)).toMatchObject({ locationId: 'downtown', position: { x: (HALVES.from + 500) / 450, roomId: re3RoomNumber(1, HALVES.second) } });
    });

    it.each([[0, 90], [2048, 270], [3072, 0], [-1024, 0], [4096 + 1024, 180]])('RE3-12: facing %i is %i degrees', (facing, degrees) => {
        const psx = seedRe3Console();
        psx.player(RE3_PLAYER.facing, 2, facing);
        expect(wholeState(psx).position?.headingDeg).toBe(degrees);
    });

    it('RE3-13: tells every place of every sheet, been in, on a map that is held, and where the player is', () => {
        const psx = seedRe3Console();
        expect(flagsOn(wholeState(psx))).toEqual([re3ShownFlag, re3BeenFlag, re3HereFlag].map(flag => flag(HERE.sheet, HERE.place)).sort());
        psx.enter(1, 0);
        psx.enter(6, 31);
        psx.enter(4, 40);
        psx.holdMap(3);
        const state = wholeState(psx);
        const marked = [[1, 0], [6, 31], [4, 40], [HERE.sheet, HERE.place]] as const;
        const onMap = Array.from({ length: RE3_MOST_PLACES }, (_, place) => re3ShownFlag(3, place));
        expect(flagsOn(state)).toEqual([...marked.flatMap(([sheet, place]) => [re3ShownFlag(sheet, place), re3BeenFlag(sheet, place)]), re3HereFlag(HERE.sheet, HERE.place), ...onMap].sort());
        expect(Object.keys(state.flags).filter(id => id.startsWith('room_'))).toHaveLength(RE3_SHEETS * RE3_MOST_PLACES * 3);
    });
});
