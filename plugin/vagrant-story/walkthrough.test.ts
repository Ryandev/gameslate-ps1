import fs from 'node:fs';
import path from 'node:path';
import {
    createEvaluationContext,
    evaluate,
    findNextStep,
    guardNotNull,
    type Condition,
    type GameState,
    type WalkthroughStep,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { VS_STATE_FLAGS_BASE, VS_STORY, VS_US_BUILD } from './addresses.js';
import { VS_ROOMS_SET, vsBit } from './checklists.js';
import { VS_SIGILS, VS_STORY_FLAGS } from './items.js';
import { parseVsMenu5DoorTables, parseVsMpdRoom, readVsZoneMapLookup } from './mpd.js';
import { vsPack } from './pack.js';
import { vsLocationForScene } from './places.js';
import { seedWineCellarConsole } from './source.fixtures.js';
import { vsSource } from './source.js';

const cat = vsPack.catalogue;
const chapters = cat.walkthrough?.chapters ?? [];
const STEPS: readonly WalkthroughStep[] = chapters.flatMap(c => c.steps);
const LAST = 'step_last_fight';

const nextId = (state: GameState): string | undefined => {
    guardNotNull(cat.walkthrough, 'no walkthrough');
    return findNextStep(cat.walkthrough, state, createEvaluationContext(cat, state))?.step.id;
};

/** A new game's state, before anything is done. */
const newGame = (): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'wine-cellar',
    position: null,
    inventory: [],
    objectives: {},
    flags: Object.fromEntries([
        ...VS_STORY_FLAGS.map(f => [f.id, false]),
        ...VS_SIGILS.map(s => [`found_${s.id}`, false]),
    ]),
    flagSets: { [VS_ROOMS_SET]: Array.from({ length: 64 }, () => 0) },
    counters: { storyProgress: 0, routeProgress: 0 },
});

/** The state once `cond` holds its own way (the first of an `any`), as the game sets it: values only rise. */
function after(state: GameState, cond: Condition | undefined): GameState {
    if (!cond) return state;
    if ('any' in cond) return after(state, cond.any[0]);
    if ('all' in cond) return cond.all.reduce(after, state);
    if ('counter' in cond) {
        const now = Math.max(state.counters?.[cond.counter] ?? 0, cond.gte ?? 0);
        return { ...state, counters: { ...state.counters, [cond.counter]: now } };
    }
    if ('flag' in cond) return { ...state, flags: { ...state.flags, [cond.flag]: true } };
    if ('has' in cond) return { ...state, inventory: [...(state.inventory ?? []), cond.has] };
    if (!('bit' in cond)) throw new Error(`no such condition in the steps: ${JSON.stringify(cond)}`);
    const { set, index, mask } = cond.bit;
    const bytes = [...(state.flagSets?.[set] ?? [])];
    bytes[index] = (bytes[index] ?? 0) | mask;
    return { ...state, flagSets: { ...state.flagSets, [set]: bytes } };
}
const stepDone = (step: WalkthroughStep, state: GameState) =>
    step.done !== undefined && evaluate(step.done, state, createEvaluationContext(cat, state)) === 'met';
const having = (steps: readonly WalkthroughStep[]) => steps.reduce((s, step) => after(s, step.done), newGame());

describe('VS-24: Next, from the manor to the last fight', () => {
    it('VS-24: every step comes up in its turn, standing where it sends the player too, and the last one stays', () => {
        STEPS.forEach((step, i) => {
            const before = having(STEPS.slice(0, i));
            expect(nextId(before)).toBe(step.id);
            expect(nextId({ ...before, locationId: step.locationId ?? 'cutscene' }), 'there').toBe(step.id);
        });
        expect(nextId(having(STEPS))).toBe(LAST);
        expect(STEPS.filter(s => !s.done).map(s => s.id)).toEqual([LAST]);
    });

    it('VS-24: a step left out is next though the rest of its chapter is done, up to the way out of it', () => {
        for (const c of chapters) {
            const from = STEPS.findIndex(s => s.id === c.steps[0]?.id);
            const wayOut = c.steps.filter(s => s.done).length - 1;
            /* the story's own values rise past a step they stand for, so only a thing of its own can be left out */
            const ownThing = (s: WalkthroughStep) => s.done && !('counter' in s.done) && !('any' in s.done);
            c.steps.slice(0, wayOut).filter(ownThing).forEach(left => {
                const rest = c.steps.slice(0, wayOut).filter(s => s !== left);
                expect(nextId(having([...STEPS.slice(0, from), ...rest])), left.id).toBe(left.id);
            });
        }
    });

    it('VS-24: the quarry entered too soon still sends the player for the sigils its doors want', () => {
        const at = (id: string) => STEPS.findIndex(s => s.id === id);
        const early = after(having(STEPS.slice(0, at('step_east_melissa'))), STEPS[at('step_quarry_door')]?.done);
        expect(nextId(early)).toBe('step_east_melissa');
        const noAster = after(having(STEPS.slice(0, at('step_sigils_aster'))), STEPS[at('step_quarry_door')]?.done);
        expect(nextId(noAster)).toBe('step_sigils_aster');
    });

    it('VS-24: the way into the mines that misses the Bronze Door leaves no step behind', () => {
        const at = STEPS.findIndex(s => s.id === 'step_town_bronze');
        expect(nextId(after(having(STEPS.slice(0, at)), { counter: 'routeProgress', gte: 24 }))).toBe('step_mines2_dragon');
    });

    it('VS-24: the fight in the clearing is Next while it goes on, before the story moves', () => {
        const at = STEPS.findIndex(s => s.id === 'step_forest_south');
        const fighting = after(having(STEPS.slice(0, at)), { all: [{ counter: 'storyProgress', gte: 42 }, vsBit(VS_ROOMS_SET, 201)] });
        expect(fighting.counters).toMatchObject({ storyProgress: 42, routeProgress: 20 });
        expect(nextId(fighting)).toBe('step_forest_dragon');
    });

    it('VS-24: the shrine’s door opens with the scene there, before anyone has touched it again', () => {
        const at = STEPS.findIndex(s => s.id === 'step_catacombs_ghost');
        const shaken = after(having(STEPS.slice(0, at)), { flag: 'shrine_open' });
        expect(shaken.counters?.routeProgress).toBe(4);
        expect(nextId(shaken)).toBe('step_catacombs_spring');
    });

    it('VS-24: a sigil used up on its door stays found, and one never found is not', () => {
        const withSigil = (id: string, byte: number) => {
            const psx = seedWineCellarConsole();
            const offset = VS_SIGILS.find(s => s.id === id)?.offset ?? -1;
            psx.write(VS_STATE_FLAGS_BASE + 0x388 + offset, 1, byte);
            return vsSource.createSession(psx.memory)?.poll()?.flags[`found_${id}`];
        };
        expect([0, 1, 2].map(byte => withSigil('sigil_fern', byte))).toEqual([false, true, true]);
        /* a new game starts this one at 2, so nothing says whether it was found */
        expect(withSigil('sigil_stock', 2)).toBeUndefined();
    });

    it('VS-24: a game begun again starts the steps again, with every boss of the last one beaten', () => {
        const psx = seedWineCellarConsole();
        /* the fixture's save keeps the Minotaur's kill bit */
        psx.write(VS_STATE_FLAGS_BASE + VS_STORY.PROGRESS, 1, 1);
        const state = vsSource.createSession(psx.memory)?.poll();
        guardNotNull(state, 'no state');
        expect(state.flags.beaten_minotaur).toBe(true);
        expect(nextId(state)).toBe('step_cellar_halls');
    });
});

describe('VS-25: what a step says', () => {
    it.each(STEPS.map(s => [s.id, s] as const))('VS-25: %s is a short title and one to four short sentences', (_, step) => {
        expect(step.title.length).toBeLessThanOrEqual(48);
        expect(step.title).not.toMatch(/[.!]$/);
        const sentences = step.text.split(/(?<=[.!?])\s+/);
        expect(sentences.length).toBeLessThanOrEqual(4);
        for (const s of sentences) expect(s.split(' ').length, s).toBeLessThanOrEqual(30);
    });
});

/* ---- VS-26: the disc's own scripts and doors ---- */

/** the files whose script sets the value a step waits for: the room it happens in (MAPnnn), or the event that room's fight ends in */
const SET_BY: Readonly<Record<string, string>> = {
    step_manor: 'MAP009', step_cellar_halls: 'MAP017', step_cellar_lever: 'MAP021', step_cellar_beast: '0021',
    step_cellar_winehall: '0012', step_cellar_down: 'MAP028', step_catacombs_ghost: 'MAP034', step_catacombs_lily: 'MAP046',
    step_sanctum_stone: '0017', step_sanctum_dragon: '0018', step_sanctum_up: 'MAP147', step_town_scout: '0064',
    step_town_crimson: '0036', step_town_crimson_door: 'MAP105', step_town_mines: 'MAP260', step_mines_wyvern: '0051',
    step_mines_fire: '0052', step_mines_ogre: '0053', step_mines_out: 'MAP152', step_town_villeport: '0042',
    step_town_over: 'MAP220', step_undercity_crab: '0054', step_undercity_out: 'MAP200',
    step_forest_dragon: '0023', step_forest_hewn: 'MAP203 0025', step_forest_out: 'MAP108', step_keep_duel: '0065',
    step_mines2_clock: 'MAP288', step_mines2_dragon: '0077', step_mines2_out: 'MAP241', step_mines2_street: 'MAP162',
    step_east_bazaar: '0057', step_sigils_ambush: '0073', step_quarry_door: 'MAP311', step_quarry_water: '0060',
    step_quarry_ogre: '0061', step_quarry_dragon: '0062', step_quarry_out: 'MAP139', step_temple_hall: 'MAP140',
    step_temple_kali: '0050', step_temple_up: 'MAP171', step_temple_cathedral: 'MAP087', step_cathedral_water: '0031',
    step_cathedral_fire: '0046', step_cathedral_flame: 'MAP090', step_cathedral_acacia: 'MAP083', step_cathedral_lever: 'MAP075 0088',
    step_cathedral_dao: '0045', step_cathedral_nightmare: '0043',
};
/** the doors a step opens with a key or a sigil: the room it is in, the one behind it, and what it wants */
const DOORS: ReadonlyArray<readonly [step: string, from: number, to: number, wants: string]> = [
    ['step_cellar_chamomile', 13, 10, 'Chamomile Sigil'], ['step_catacombs_lily_door', 40, 47, 'Lily Sigil'],
    ['step_town_crimson_door', 147, 105, 'Crimson Key'], ['step_mines_hyacinth', 269, 271, 'Hyacinth Sigil'],
    ['step_mines_fern_door', 280, 281, 'Fern Sigil'], ['step_town_bronze', 160, 410, 'Bronze Key'],
    ['step_town_park', 166, 247, 'Bronze Key'], ['step_east_melissa', 250, 251, 'Iron Key'],
    ['step_sigils_clematis', 225, 227, 'Iron Key'], ['step_sigils_aster', 122, 123, 'Clematis Sigil'],
    ['step_quarry_door', 224, 311, 'Iron Key'], ['step_quarry_aster', 312, 313, 'Aster Sigil'],
    ['step_quarry_eulelia', 323, 324, 'Eulelia Sigil'], ['step_quarry_melissa', 332, 334, 'Melissa Sigil'],
    ['step_temple_silver_door', 143, 144, 'Silver Key'], ['step_cathedral_acacia', 84, 83, 'Laurel Sigil'],
    ['step_cathedral_dao', 77, 94, 'Calla Sigil'], ['step_cathedral_nightmare', 90, 91, 'Acacia Sigil'],
    ['step_cathedral_nightmare', 91, 96, 'Palm Sigil'],
];

/** the script opcode that sets one flag to a value */
const SET_FLAG = 0x50;
const EQUALS = 0x70;
const setBytes = (offset: number, value: number) =>
    Buffer.from([SET_FLAG, EQUALS | (offset >> 6), (offset & 0x3f) << 2, value]);
/** `[0x40, how | flag, flag << 2, value, u16 skip]`: skips ahead unless the flag compares as asked */
const UNLESS = 0x40;
/** `[0x42, u16 skip]`: skips ahead, as before the other half of a choice */
const JUMP = 0x42;
const COMPARE: Readonly<Record<number, readonly [string, (flag: number, value: number) => boolean]>> = {
    0x00: ['<=', (f, v) => f <= v], 0x10: ['>=', (f, v) => f >= v], 0x20: ['==', (f, v) => f === v],
    0x30: ['!=', (f, v) => f !== v], 0x40: ['<', (f, v) => f < v], 0x50: ['>', (f, v) => f > v],
    0x60: ['&', (f, v) => (f & v) !== 0],
};
/** the first entries of `opcodeLengths` in `BATTLE.PRG`, which has how many bytes each opcode takes */
const OPCODE_LENGTHS_START = [1, 10, 3, 3, 4, 18, 11, 11, 38, 0, 1, 1];
const SCRIPT_HEADER_BYTES = 16;

type Script = ReadonlyArray<{ readonly at: number; readonly bytes: Buffer }>;
const flagOf = (op: Buffer) => ((op.readUInt8(1) & 0x0f) << 6) | (op.readUInt8(2) >> 2);

/** One script's instructions, from its header to the text after them. */
function readScript(script: Buffer, lengths: Buffer): Script {
    const ops: Array<{ at: number; bytes: Buffer }> = [];
    if (script.length < SCRIPT_HEADER_BYTES) return ops;
    const end = Math.min(script.readUInt16LE(2), script.length);
    for (let at = SCRIPT_HEADER_BYTES; at < end; ) {
        const length = lengths.readUInt8(script.readUInt8(at));
        if (length === 0) throw new Error(`no such opcode: 0x${script.readUInt8(at).toString(16)}`);
        ops.push({ at, bytes: script.subarray(at, at + length) });
        at += length;
    }
    return ops;
}

/** A room's scripts: the one run on entering, then its local ones, each at the place a table of 16 gives. */
function roomScripts(room: Buffer, lengths: Buffer): Script[] {
    const section = (header: number) => {
        const from = room.readUInt32LE(header);
        return room.subarray(from, from + room.readUInt16LE(header + 4));
    };
    const entry = section(0x10);
    const local = section(0x18);
    const starts = Array.from({ length: 16 }, (_, i) => (2 * i + 2 <= local.length ? local.readUInt16LE(2 * i) : 0));
    const first = Math.min(...starts.filter(at => at > 0));
    const own = starts.slice(0, Math.min(16, first / 2)).filter(at => at > 0 && at < local.length);
    return [entry, ...own.map(at => local.subarray(at))].map(script => readScript(script, lengths));
}

interface FlagGuard {
    readonly flag: number;
    readonly holds: (value: number) => boolean;
    readonly text: string;
}

/** What a script asks of flags on the way to its instruction at `at`: each test round it, and each whose other half it is in. */
function guardsRound(script: Script, at: number): FlagGuard[] {
    return script.flatMap(({ at: from, bytes: op }): FlagGuard[] => {
        const compare = op.readUInt8(0) === UNLESS ? COMPARE[op.readUInt8(1) & 0xf0] : undefined;
        if (!compare || from >= at) return [];
        const [sign, met] = compare;
        const value = op.readUInt8(3);
        const flag = flagOf(op);
        const text = `0x${flag.toString(16)} ${sign} ${value}`;
        const other = from + op.readUInt16LE(4);
        if (other > at) return [{ flag, holds: f => met(f, value), text }];
        const over = script.find(o => o.at + o.bytes.length === other);
        const skipped = over?.bytes.readUInt8(0) === JUMP && over.at + over.bytes.readUInt16LE(1) > at;
        return skipped ? [{ flag, holds: f => !met(f, value), text: `not ${text}` }] : [];
    });
}

/** Where a script sets flags outright, and to what. */
const flagsSet = (script: Script) =>
    script.filter(o => o.bytes.readUInt8(0) === SET_FLAG && (o.bytes.readUInt8(1) & 0xf0) === EQUALS)
        .map(o => ({ at: o.at, flag: flagOf(o.bytes), value: o.bytes.readUInt8(3) }));

/** the developers' own test room jumps to any point of the story: its events are 504 and up */
const TEST_ROOM_EVENTS = 504;

function waitsFor(cond: Condition | undefined): { offset: number; value: number } | undefined {
    if (cond && 'counter' in cond) {
        return { offset: cond.counter === 'routeProgress' ? VS_STORY.ROUTE : VS_STORY.PROGRESS, value: cond.gte ?? 0 };
    }
    const flag = cond && 'flag' in cond ? VS_STORY_FLAGS.find(f => f.id === cond.flag) : undefined;
    return flag && { offset: flag.offset, value: flag.from };
}

it('VS-26: the table above has every step that waits for a value of the story’s', () => {
    expect(Object.keys(SET_BY)).toEqual(STEPS.filter(s => waitsFor(s.done)).map(s => s.id));
});

it('VS-26: a step that opens a door names the key or sigil it wants', () => {
    for (const [id, , , wants] of DOORS) {
        const step = STEPS.find(s => s.id === id);
        expect(`${step?.title} ${step?.text}`, id).toContain(wants);
    }
});

/** the room a step waits for Ashley to enter, if that is what it waits for */
function roomOf(step: WalkthroughStep | undefined): number | undefined {
    const own = step?.done && 'any' in step.done ? step.done.any[0] : step?.done;
    return own && 'bit' in own ? own.bit.index * 8 + Math.log2(own.bit.mask) : undefined;
}

it('VS-26: a step done by going through its door is done in the room behind it', () => {
    const through = DOORS.flatMap(([id, , to]) => {
        const room = roomOf(STEPS.find(s => s.id === id));
        return room === undefined ? [] : [[id, room, to]];
    });
    expect(through.length).toBeGreaterThan(8);
    /* that one runs on, to the save past the timed door behind it */
    expect(through.filter(([, room, to]) => room !== to)).toEqual([['step_mines_hyacinth', 273, 271]]);
});

it('VS-24: no step waits for a sigil in hand, which its door uses up', () => {
    const sigils = VS_SIGILS.map(s => s.id);
    expect(STEPS.filter(s => s.done && 'has' in s.done && sigils.includes(s.done.has)).map(s => s.id)).toEqual([]);
});

const rom = process.env.VS_ROM ?? '';
describe.runIf(rom !== '')('VS-26: the disc has the story, the doors and the places as the steps do', () => {
    const fd = rom ? fs.openSync(rom, 'r') : 0;
    const disc = rom
        ? openPsxDisc({
              name: 'disc.bin',
              size: fs.fstatSync(fd).size,
              read: (offset, length) => {
                  const buf = new Uint8Array(length);
                  return buf.subarray(0, fs.readSync(fd, buf, 0, length, offset));
              },
          })
        : null;
    const read = (name: string): Buffer | null => {
        const entry = disc?.findFile(name);
        return disc && entry ? Buffer.from(disc.readRange(entry.lba, entry.size)) : null;
    };
    const roomFile = (room: number) => `MAP${String(room).padStart(3, '0')}`;

    const scripts = new Map<string, Buffer>();
    for (let i = 0; i < 512; i++) {
        const room = read(`MAP/${roomFile(i)}.MPD`);
        if (room) scripts.set(roomFile(i), room);
        const event = i < TEST_ROOM_EVENTS ? read(`EVENT/${String(i).padStart(4, '0')}.EVT`) : null;
        if (event) scripts.set(String(i).padStart(4, '0'), event);
    }

    it('VS-26: each value a step waits for is set where the step sends the player, and nowhere else', () => {
        expect(scripts.size).toBeGreaterThan(400);
        for (const step of STEPS) {
            const waits = waitsFor(step.done);
            if (!waits) continue;
            const pattern = setBytes(waits.offset, waits.value);
            const setters = [...scripts].filter(([, bytes]) => bytes.includes(pattern)).map(([name]) => name);
            expect(setters.sort(), step.id).toEqual((SET_BY[step.id] ?? '').split(' ').sort());
        }
    }, 60_000);

    it('VS-26: no value a step waits for is set only after a later step’s own script has run', () => {
        const battle = read('BATTLE/BATTLE.PRG');
        guardNotNull(battle, 'no BATTLE.PRG');
        const table = battle.indexOf(Buffer.from(OPCODE_LENGTHS_START));
        expect(table).toBeGreaterThan(0);
        const lengths = battle.subarray(table, table + 256);
        /* the step each script belongs to: the first that waits for what it sets, or for its room to be entered */
        const belongsTo = new Map<string, number>();
        STEPS.forEach((step, i) => {
            const room = roomOf(step);
            const own = [...(SET_BY[step.id]?.split(' ') ?? []), ...(room === undefined ? [] : [roomFile(room)])];
            for (const name of own) if (!belongsTo.has(name)) belongsTo.set(name, i);
        });
        const allScripts = [...scripts].flatMap(([name, file]) =>
            (name.startsWith('MAP') ? roomScripts(file, lengths) : [readScript(file, lengths)]).map(script => ({ name, script })),
        );
        const sets = allScripts.flatMap(({ name, script }) => flagsSet(script).map(set => ({ name, script, ...set })));
        const tooLate: string[] = [];
        let asked = 0;
        STEPS.forEach((step, i) => {
            const waits = waitsFor(step.done);
            if (!waits) return;
            const own = sets.filter(s => s.flag === waits.offset && s.value === waits.value);
            expect([...new Set(own.map(s => s.name))].sort(), step.id).toEqual((SET_BY[step.id] ?? '').split(' ').sort());
            for (const { name, script, at } of own) {
                for (const guard of guardsRound(script, at).filter(g => !g.holds(0))) {
                    const from = sets.filter(s => s.flag === guard.flag && guard.holds(s.value)).map(s => belongsTo.get(s.name) ?? -1);
                    if (from.length === 0) continue;
                    asked += 1;
                    const first = Math.min(...from);
                    if (first > i) tooLate.push(`${step.id}: ${name} asks ${guard.text}, first set by ${STEPS[first]?.id}`);
                }
            }
        });
        expect(asked).toBeGreaterThan(5);
        expect([...new Set(tooLate)]).toEqual([]);
    }, 60_000);

    it('VS-26: each door is where its step says, wants what it says, and leads to the area it names', () => {
        guardNotNull(disc, 'VS_ROM is no disc image');
        const lookup = readVsZoneMapLookup(disc.exe.bytes);
        const menu = read('MENU/MENU5.PRG');
        guardNotNull(menu, 'no MENU5.PRG');
        const tables = parseVsMenu5DoorTables(menu);
        const parsed = (id: number) => {
            const bytes = read(`MAP/${roomFile(id)}.MPD`);
            return bytes ? parseVsMpdRoom(id, bytes, lookup, tables) : null;
        };
        for (const [id, from, to, wants] of DOORS) {
            const door = parsed(from)?.doors.find(d => d.destMpdId === to);
            expect(door?.lockLabel, `${id}: ${from} to ${to}`).toBe(wants);
        }
        /* a step done by entering a room sends the player to that room's area */
        for (const step of STEPS) {
            const room = roomOf(step);
            if (room === undefined) continue;
            expect(vsLocationForScene(parsed(room)?.sceneId ?? 0, room), step.id).toBe(step.locationId);
        }
    }, 60_000);
});

const snapshots = process.env.VS_SNAPSHOTS ?? '';
it.runIf(snapshots !== '')('VS-24: across the recorded run Next only moves on, with every step before it done and none after', () => {
    const frames = fs.readdirSync(snapshots).filter(f => /^\d+$/.test(f)).sort();
    let last = 0;
    let played = 0;
    for (const frame of frames) {
        const psx = consolePsx(VS_US_BUILD);
        psx.ram.set(fs.readFileSync(path.join(snapshots, frame, 'ram.bin')));
        const state = vsSource.createSession(psx.memory)?.poll();
        if (!state || state.phase === 'title') continue;
        const at = STEPS.findIndex(s => s.id === nextId(state));
        expect(at, `Next at ${frame}`).toBeGreaterThanOrEqual(last);
        const ahead = STEPS.slice(at + 1).filter(s => s.done && stepDone(s, state));
        expect(ahead.map(s => s.id), `done ahead of Next at ${frame}`).toEqual([]);
        const behind = STEPS.slice(0, at).filter(s => !stepDone(s, state));
        expect(behind.map(s => s.id), `left behind at ${frame}`).toEqual([]);
        last = at;
        played += 1;
    }
    expect(played).toBeGreaterThan(10);
    expect(STEPS[last]?.id).toBe(LAST);
});
