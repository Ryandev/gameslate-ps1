import { append, extent, guard, type Bytes } from '@mabelguide/sdk';
import { re2BranchesOf, re2TestAt, type Re2BranchSteps, type Re2Test, type Re2When } from '../resident-evil-2/branches.js';

/*
 * What a room's own scripts put in it, from the room's file on the disc: its doors, what lies about, and the marks they set. A script is a
 * row of steps, each a number and as many bytes as that number has. The lengths are from the program's own routine for each step, and every
 * script of the disc reads to its end with them (`rooms.disc.test.ts`).
 */
export const RE3_STEP_BYTES: readonly number[] = [
    1, 2, 1, 2, 4, 2, 4, 4, 2, 1, 3, 1, 1, 6, 4, 2, 4, 2, 4, 2, 4, 6, 2, 2, 6, 2, 4, 2, 1, 4, 4, 4, 6, 4, 2, 1, 2, 4, 6, 1, 1, 8, 6,
    2, 4, 4, 6, 2, 6, 6, 6, 4, 10, 6, 3, 2, 2, 16, 16, 3, 1, 2, 2, 3, 4, 3, 3, 6, 6, 4, 11, 3, 4, 1, 1, 1, 4, 4, 6, 1, 2, 1, 2, 3, 4,
    8, 8, 6, 6, 8, 2, 6, 2, 1, 3, 2, 22, 32, 40, 20, 28, 10, 2, 22, 30, 14, 16, 2, 4, 4, 4, 2, 16, 18, 22, 24, 5, 2, 3, 12, 6, 4, 2,
    6, 1, 24, 2, 40, 4, 8, 10, 1, 4, 2, 1, 1, 4, 2, 1, 1, 1, 1, 4, 2,
];
const STEP = { when: 0x06, otherwise: 0x07, run: 0x19, either: 0x1d, test: 0x4c, set: 0x4d, give: 0x36, takeAway: 0x3e, door: 0x61, doorCornered: 0x62, use: 0x63, useCornered: 0x64, remade: 0x65, thing: 0x67, thingCornered: 0x68, creature: 0x7d } as const;
/** What is asked beside a mark: a number, a door, the music, a thing taken or held, somebody's own state, a button. */
const OTHER_TESTS: readonly number[] = [0x4e, 0x27, 0x35, 0x36, 0x43, 0x6b, 0x6c, 0x6d];
const BRANCHES: Re2BranchSteps = { when: STEP.when, otherwise: STEP.otherwise, test: STEP.test, either: STEP.either, otherTests: OTHER_TESTS, bytes: RE3_STEP_BYTES };
/** A place given by four corners has this many bytes more than one given by a corner and two sides. */
const CORNERS_MORE = 8;
const FIELDS = { level: 4, area: 6, item: 14, mark: 18, arriveX: 14, arriveY: 16, arriveZ: 18, toStage: 22, toRoom: 23, lock: 29, key: 30, creature: 3 } as const;
/** A spot made into another one: what it is from then on, and for a thing which it is and its mark. */
const REMADE = { kind: 2, item: 4, mark: 8, isThing: 2 } as const;
const HAS_LOCK = 0x80;
/** An area less than this across is for a scene to use, or holds what is handed over: it is no spot of the room. */
export const RE3_LEAST_REACH = 100;

/** Two locks' keys are numbers of no thing: what opens such a door is used somewhere else. */
export const RE3_NO_THING: readonly number[] = [113, 118];

/** Among the parts the file's header lists. */
export const RE3_SCRIPTS_PART = 16;

interface Placed {
    /** The middle of the area it is used from. */
    readonly x: number;
    readonly z: number;
    /** Its shorter side: a door a scene opens is kept in a speck of an area. */
    readonly reach: number;
    readonly level: number;
}
export interface Re3Lock {
    readonly mark: number;
    /** A thing's number, or one of the two for a bar on one side. */
    readonly key: number;
}
export interface Re3Door extends Placed {
    readonly to: { readonly stage: number; readonly room: number };
    /** Where the player then stands in that room. */
    readonly arrives: { readonly x: number; readonly y: number; readonly z: number };
    readonly lock: Re3Lock | null;
    readonly when: readonly Re2When[];
    readonly isRun: boolean;
}
export interface Re3Thing extends Placed {
    readonly item: number;
    readonly mark: number;
    readonly when: readonly Re2When[];
}
/** A thing that a scene hands over: straight into the bag, with no mark of its own, or by making a spot of the room into that thing. */
export interface Re3Given {
    readonly item: number;
    readonly mark: number | null;
    readonly when: readonly Re2When[];
}
export interface Re3Set extends Re2Test {
    readonly when: readonly Re2When[];
}

function areaOf(step: Bytes, isCornered: boolean): Placed {
    const at = (i: number): number => step.readInt16LE(FIELDS.area + 2 * i);
    const level = step.readUInt8(FIELDS.level);
    if (!isCornered) return { x: at(0) + at(2) / 2, z: at(1) + at(3) / 2, reach: Math.min(at(2), at(3)), level };
    const [xs, zs] = [[at(0), at(2), at(4), at(6)], [at(1), at(3), at(5), at(7)]];
    const sideOf = (values: readonly number[]): number => {
        const { min, max } = extent(values, 'the corners of a door');
        return max - min;
    };
    const middle = (values: readonly number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length;
    return { x: middle(xs), z: middle(zs), reach: Math.min(sideOf(xs), sideOf(zs)), level };
}

function doorIn(step: Bytes, when: readonly Re2When[]): Omit<Re3Door, 'isRun'>[] {
    const kind = step.readUInt8(0);
    if (kind !== STEP.door && kind !== STEP.doorCornered) return [];
    const more = kind === STEP.doorCornered ? CORNERS_MORE : 0;
    const lock = step.readUInt8(FIELDS.lock + more);
    return [{
        ...areaOf(step, more > 0),
        to: { stage: step.readUInt8(FIELDS.toStage + more), room: step.readUInt8(FIELDS.toRoom + more) },
        arrives: { x: step.readInt16LE(FIELDS.arriveX + more), y: step.readInt16LE(FIELDS.arriveY + more), z: step.readInt16LE(FIELDS.arriveZ + more) },
        lock: (lock & HAS_LOCK) === 0 ? null : { mark: lock & ~HAS_LOCK, key: step.readUInt8(FIELDS.key + more) },
        when,
    }];
}

function thingIn(step: Bytes, when: readonly Re2When[]): Re3Thing[] {
    const kind = step.readUInt8(0);
    if (kind !== STEP.thing && kind !== STEP.thingCornered) return [];
    const more = kind === STEP.thingCornered ? CORNERS_MORE : 0;
    return [{ ...areaOf(step, more > 0), item: step.readUInt16LE(FIELDS.item + more), mark: step.readUInt16LE(FIELDS.mark + more), when }];
}

function givenIn(step: Bytes, when: readonly Re2When[]): Re3Given[] {
    const kind = step.readUInt8(0);
    if (kind === STEP.give) return [{ item: step.readUInt8(1), mark: null, when }];
    if (kind !== STEP.remade || step.readUInt8(REMADE.kind) !== REMADE.isThing) return [];
    return [{ item: step.readUInt16LE(REMADE.item), mark: step.readUInt16LE(REMADE.mark), when }];
}

/** A spot where the player looks at something or takes it. */
export type Re3Use = Placed;
function useIn(step: Bytes): Re3Use[] {
    const kind = step.readUInt8(0);
    return kind === STEP.use || kind === STEP.thing || kind === STEP.thingCornered ? [areaOf(step, kind === STEP.thingCornered)] : [];
}

/** Wherever a step names a script it is the number for running one, and the script's own. */
const startedBy = (step: Bytes): number[] =>
    Array.from({ length: step.length - 1 }, (_, i) => i).flatMap(i => (step.readUInt8(i) === STEP.run ? [step.readUInt8(i + 1)] : []));

interface Script {
    readonly doors: Omit<Re3Door, 'isRun'>[];
    readonly uses: Re3Use[];
    readonly things: Re3Thing[];
    readonly gives: Re3Given[];
    readonly takesAway: number[];
    readonly sets: Re3Set[];
    readonly creatures: number[];
    readonly starts: number[];
}

function readScript(part: Bytes, from: number, to: number, isLast: boolean): Script {
    const script: Script = { doors: [], uses: [], things: [], gives: [], takesAway: [], sets: [], creatures: [], starts: [] };
    const branches = re2BranchesOf(part, BRANCHES);
    let at = from;
    while (at < to) {
        const bytes = RE3_STEP_BYTES[part.readUInt8(at)];
        /* the last script is followed by bytes that are none of its */
        if (isLast && (bytes === undefined || at + bytes > to)) break;
        guard(bytes !== undefined && at + bytes <= to, () => `a script goes wrong at ${at}`);
        const step = part.subarray(at, at + bytes);
        if (!branches.enter(at)) {
            const when = branches.now();
            append(script.doors, doorIn(step, when));
            append(script.uses, useIn(step));
            append(script.things, thingIn(step, when));
            append(script.gives, givenIn(step, when));
            if (step.readUInt8(0) === STEP.takeAway) script.takesAway.push(step.readUInt8(1));
            if (step.readUInt8(0) === STEP.set) script.sets.push({ ...re2TestAt(part, at), when });
            if (step.readUInt8(0) === STEP.creature) script.creatures.push(step.readUInt8(FIELDS.creature));
        }
        append(script.starts, startedBy(step));
        at += bytes;
    }
    return script;
}

/** Run as the player comes in, and all the while they are there; the rest only if one that is run starts them. */
const ON_ENTRY = [0, 1];
function runIn(scripts: readonly Script[]): ReadonlySet<Script> {
    const run = new Set<Script>();
    const todo = [...ON_ENTRY];
    for (let next = todo.pop(); next !== undefined; next = todo.pop()) {
        const script = scripts[next];
        if (script === undefined || run.has(script)) continue;
        run.add(script);
        append(todo, script.starts);
    }
    return run;
}

export interface Re3Script {
    readonly doors: readonly Re3Door[];
    readonly uses: readonly Re3Use[];
    /** Those of the scripts that are ever run: the discs have some that nothing starts. */
    readonly things: readonly Re3Thing[];
    /** What the scripts hand over and take out of the bag: the Manual's ticks are held to them. */
    readonly gives: readonly Re3Given[];
    readonly takesAway: readonly number[];
    readonly sets: readonly Re3Set[];
    /** The game's numbers for the kinds of who is put in it: what the Manual says of them is held to this. */
    readonly creatures: readonly number[];
}
/** What a room's scripts put in it, whenever in the story each is run. */
export function re3ScriptsIn(part: Bytes): Re3Script {
    const count = part.readUInt16LE(0) / 2;
    const starts = Array.from({ length: count }, (_, i) => part.readUInt16LE(2 * i));
    const scripts = starts.map((from, i) => readScript(part, from, starts[i + 1] ?? part.length, i === count - 1));
    const run = runIn(scripts);
    const ran = scripts.filter(s => run.has(s));
    return {
        doors: scripts.flatMap(s => s.doors.map(door => ({ ...door, isRun: run.has(s) }))),
        uses: scripts.flatMap(s => s.uses),
        things: ran.flatMap(s => s.things),
        gives: ran.flatMap(s => s.gives),
        takesAway: [...new Set(ran.flatMap(s => s.takesAway))],
        sets: ran.flatMap(s => s.sets),
        creatures: [...new Set(ran.flatMap(s => s.creatures))],
    };
}
