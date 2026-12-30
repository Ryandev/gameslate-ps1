import { append, extent, guard, type Bytes } from '@mabelguide/sdk';

/*
 * What a room's own scripts put in it, from the room's file on the disc. A script is a row of steps, each a number and as
 * many bytes as that number has; tests stand around the steps they decide. The lengths were worked out from the
 * program's own routine for each step, and every script of both discs reads to its end with them (`scripts.disc.test.ts`).
 */
export const RE2_STEP_BYTES: readonly number[] = [
    1, 1, 1, 4, 4, 2, 4, 4, 2, 1, 3, 1, 1, 6, 2, 4, 2, 4, 2, 4, 6, 2, 2, 6, 2, 1, 2, 6, 1, 4, 1, 1, 1, 4, 4, 6, 4, 3, 6, 4, 1, 2, 1, 6, 20, 38,
    3, 4, 1, 1, 8, 8, 4, 3, 12, 4, 3, 8, 16, 32, 2, 3, 6, 4, 8, 10, 1, 4, 22, 5, 10, 2, 16, 8, 2, 3, 5, 22, 22, 4, 4, 6, 6, 6, 22, 6, 4, 8, 4, 4,
    2, 2, 3, 2, 2, 2, 14, 4, 2, 1, 16, 2, 1, 28, 40, 30, 6, 4, 1, 4, 6, 2, 1, 1, 16, 8, 4, 22, 3, 4, 6, 1, 16, 16, 6, 6, 6, 6, 2, 3, 3, 1, 2,
    6, 1, 1, 3, 1,
];
const STEP = { filler: 0x00, end: 0x01, when: 0x06, otherwise: 0x07, test: 0x21, set: 0x22, door: 0x3b, thing: 0x4e, doorCornered: 0x68, thingCornered: 0x69 } as const;
/** Steps that ask something other than a mark: whatever they ask, the answer isn't known here. */
const OTHER_TESTS: readonly number[] = [0x1c, 0x23, 0x3e, 0x5e];
/** Both scripts of a room, among the file's list of what it holds. */
const HEADER = { parts: 8, count: 23, scripts: [16, 17] } as const;
export const RE2_ROOM_HEADER_BYTES = HEADER.parts + 4 * HEADER.count;
/** A place given by four corners has this many bytes more than one given by a corner and two sides. */
const CORNERS_MORE = 8;
const FIELDS = { level: 4, area: 6, item: 14, count: 16, mark: 18, toStage: 22, toRoom: 23, lock: 29, key: 30, arriveX: 14, arriveY: 16, arriveZ: 18, arriveLevel: 25 } as const;
const HAS_LOCK = 0x80;

/** One test of a mark, by the game's numbers for the bank and the mark. */
export interface Re2Test {
    readonly bank: number;
    readonly mark: number;
    readonly value: number;
}
/** A step is run when all of these are so, or, for the other branch, when not all are. Null is a test not known here. */
export interface Re2When {
    readonly isOther: boolean;
    readonly tests: readonly (Re2Test | null)[];
}

interface Placed {
    /** The middle of the area it is reached from. */
    readonly x: number;
    readonly z: number;
    readonly level: number;
    /** Its shorter side: a thing the story hands over later is kept in a speck of an area, out of the room. */
    readonly reach: number;
    readonly when: readonly Re2When[];
}
export interface Re2Thing extends Placed {
    readonly kind: 'thing';
    readonly item: number;
    readonly count: number;
    readonly mark: number;
}
export interface Re2Door extends Placed {
    readonly kind: 'door';
    readonly to: { readonly stage: number; readonly room: number };
    readonly lock: number;
    readonly key: number;
}
export interface Re2Arrival {
    readonly x: number;
    readonly z: number;
    readonly level: number;
}
/** Any door, locked or not, and where it leads. */
export interface Re2Exit extends Placed {
    readonly kind: 'exit';
    readonly to: Re2Door['to'];
    /** What its lock asks for; null for a door with none. */
    readonly key: number | null;
    /** Where the player then stands in that room. */
    readonly arrives: Re2Arrival;
}
/** A thing or a way kept in less of an area than this is for a scene to use, or a search: it has no spot of its own. */
export const RE2_LEAST_REACH = 100;
export type Re2Found = Re2Thing | Re2Door | Re2Exit;
/** A step that sets a mark, or clears it. */
export interface Re2Set extends Re2Test {
    readonly when: readonly Re2When[];
}

interface Part {
    readonly from: number;
    readonly to: number;
}
/** Where one part of a room's file lies, by its header; null for one the room hasn't got. */
export function re2PartOf(header: Bytes, part: number, fileBytes: number): Part | null {
    const parts = Array.from({ length: HEADER.count }, (_, i) => header.readUInt32LE(HEADER.parts + 4 * i));
    const from = parts[part] ?? 0;
    return from === 0 ? null : { from, to: extent([fileBytes, ...parts.filter(at => at > from)], 'where a part may end').min };
}

/** Where the parts with the scripts lie. */
export const re2ScriptParts = (header: Bytes, fileBytes: number): Part[] => HEADER.scripts.flatMap(part => re2PartOf(header, part, fileBytes) ?? []);

function areaOf(step: Bytes, isCornered: boolean): Pick<Placed, 'x' | 'z' | 'reach'> {
    const at = (i: number): number => step.readInt16LE(FIELDS.area + 2 * i);
    if (!isCornered) return { x: at(0) + at(2) / 2, z: at(1) + at(3) / 2, reach: Math.min(at(2), at(3)) };
    const along = (first: number): { readonly mean: number; readonly side: number } => {
        const values = [0, 2, 4, 6].map(i => at(first + i));
        const sides = extent(values, 'the corners of a place');
        return { mean: values.reduce((sum, v) => sum + v, 0) / values.length, side: sides.max - sides.min };
    };
    const [x, z] = [along(0), along(1)];
    return { x: x.mean, z: z.mean, reach: Math.min(x.side, z.side) };
}

function foundIn(step: Bytes, when: readonly Re2When[]): Re2Found[] {
    const kind = step.readUInt8(0);
    const isCornered = kind === STEP.doorCornered || kind === STEP.thingCornered;
    const more = isCornered ? CORNERS_MORE : 0;
    if (kind === STEP.thing || kind === STEP.thingCornered) {
        const [item, count, mark] = [FIELDS.item, FIELDS.count, FIELDS.mark].map(at => step.readUInt16LE(at + more));
        guard(item !== undefined && count !== undefined && mark !== undefined, 'a thing is cut short');
        return [{ kind: 'thing', ...areaOf(step, isCornered), level: step.readUInt8(FIELDS.level), when, item, count, mark }];
    }
    if (kind !== STEP.door && kind !== STEP.doorCornered) return [];
    const lock = step.readUInt8(FIELDS.lock + more);
    const to = { stage: step.readUInt8(FIELDS.toStage + more), room: step.readUInt8(FIELDS.toRoom + more) };
    const arrives = { x: step.readInt16LE(FIELDS.arriveX + more), z: step.readInt16LE(FIELDS.arriveZ + more), level: step.readUInt8(FIELDS.arriveLevel + more) };
    const key = (lock & HAS_LOCK) === 0 ? null : step.readUInt8(FIELDS.key + more);
    const exit: Re2Exit = { kind: 'exit', ...areaOf(step, isCornered), level: step.readUInt8(FIELDS.level), when, to, key, arrives };
    if (key === null) return [exit];
    return [exit, { ...areaOf(step, isCornered), level: exit.level, when, to, kind: 'door', lock: lock & ~HAS_LOCK, key }];
}

const markAt = (script: Bytes, at: number): Re2Test => ({ bank: script.readUInt8(at + 1), mark: script.readUInt8(at + 2), value: script.readUInt8(at + 3) });

/** The tests a branch begins with. */
function testsAt(script: Bytes, from: number, to: number): (Re2Test | null)[] {
    const tests: (Re2Test | null)[] = [];
    let at = from;
    while (at < to) {
        const kind = script.readUInt8(at);
        if (kind === STEP.test) tests.push(markAt(script, at));
        else if (OTHER_TESTS.includes(kind)) tests.push(null);
        else break;
        at += RE2_STEP_BYTES[kind] ?? NaN;
    }
    return tests;
}

interface Branch extends Re2When {
    readonly to: number;
}

/** One script: what it puts in the room, and the scripts it starts, at once or when the player does something. */
interface Script {
    readonly found: readonly Re2Found[];
    readonly sets: readonly Re2Set[];
    readonly starts: readonly number[];
    readonly from: number;
    /** Where reading stopped, and the last step before it but the filler that makes a script's length even. */
    readonly end: number;
    readonly lastStep: number | undefined;
}

/** Wherever a step names a script it is this and the script's number. */
const RUN = 0x18;
const startedBy = (step: Bytes): number[] =>
    Array.from({ length: step.length - 1 }, (_, i) => i).flatMap(i => (step.readUInt8(i) === RUN ? [step.readUInt8(i + 1)] : []));

function readScript(part: Bytes, from: number, to: number, isLast: boolean): Script {
    const found: Re2Found[] = [];
    const sets: Re2Set[] = [];
    const starts: number[] = [];
    let branches: Branch[] = [];
    let at = from;
    let lastStep: number | undefined;
    while (at < to) {
        const here = at;
        const kind = part.readUInt8(here);
        const bytes = RE2_STEP_BYTES[kind];
        guard(bytes !== undefined && here + bytes <= to, () => `a script goes wrong at ${here}: step ${kind}`);
        branches = branches.filter(b => here < b.to);
        const after = here + bytes;
        if (kind === STEP.when) {
            const end = after + part.readUInt16LE(here + 2);
            branches.push({ to: end, isOther: false, tests: testsAt(part, after, end) });
        } else if (kind === STEP.otherwise) {
            /* it is the last step of the branch it is the other of */
            const first = branches.filter(b => b.to === after).at(-1);
            guard(first !== undefined, () => `an other branch of nothing at ${here}`);
            branches = [...branches.filter(b => b !== first), { to: here + part.readUInt16LE(here + 2), isOther: true, tests: first.tests }];
        } else {
            const when = branches.map(({ isOther, tests }) => ({ isOther, tests }));
            append(found, foundIn(part.subarray(here, after), when));
            if (kind === STEP.set) sets.push({ ...markAt(part, here), when });
        }
        append(starts, startedBy(part.subarray(here, after)));
        at = after;
        if (kind !== STEP.filler) lastStep = kind;
        /* the last script of a part is followed by bytes that are none of its; an end inside a branch isn't the script's */
        if (isLast && kind === STEP.end && branches.length === 0) break;
    }
    return { found, sets, starts, from, end: at, lastStep };
}

/** Each script of a part, in the file's order. */
export function re2ScriptsIn(part: Bytes): Script[] {
    const starts = Array.from({ length: part.readUInt16LE(0) / 2 }, (_, i) => part.readUInt16LE(2 * i));
    return starts.map((from, i) => readScript(part, from, starts[i + 1] ?? part.length, i === starts.length - 1));
}

/** In the room's second part, the first two are run when it is entered; the rest only if one that is run starts them. */
const ON_ENTRY = [0, 1];

/** A room's scripts that are ever run: one that nothing starts does nothing. */
function runIn(parts: readonly Bytes[]): Script[] {
    const [before = [], main = []] = parts.map(re2ScriptsIn);
    const run = new Set<number>();
    const todo = [...ON_ENTRY, ...before.flatMap(s => s.starts)];
    for (let next = todo.pop(); next !== undefined; next = todo.pop()) {
        if (run.has(next)) continue;
        run.add(next);
        append(todo, main[next]?.starts ?? []);
    }
    return [...before, ...main.filter((_, i) => run.has(i))];
}

/** The things and the doors a room's scripts put in it. */
export const re2FoundIn = (parts: readonly Bytes[]): Re2Found[] => runIn(parts).flatMap(s => s.found);
/** The marks they set and clear. */
export const re2SetsIn = (parts: readonly Bytes[]): Re2Set[] => runIn(parts).flatMap(s => s.sets);

/** Marks whose value is known: undefined for one that isn't. */
export type Re2Known = (bank: number, mark: number) => number | undefined;

/** What each test comes to; undefined for one that isn't known. */
const answersTo = (tests: Re2When['tests'], known: Re2Known): (boolean | undefined)[] =>
    tests.map(t => {
        const value = t && known(t.bank, t.mark);
        return t === null || value === undefined || value === null ? undefined : value === t.value;
    });

/** Whether a step is run whatever the marks that aren't known are. */
export const re2IsSure = (when: readonly Re2When[], known: Re2Known): boolean =>
    when.every(({ isOther, tests }) => (isOther ? answersTo(tests, known).includes(false) : answersTo(tests, known).every(a => a === true)));

/** Whether a step may be run at all, whatever the marks that aren't known are. */
export function re2MayBe(when: readonly Re2When[], known: Re2Known): boolean {
    return when.every(({ isOther, tests }) => {
        const answers = answersTo(tests, known);
        return isOther ? tests.length === 0 || answers.some(a => a !== true) : !answers.includes(false);
    });
}
