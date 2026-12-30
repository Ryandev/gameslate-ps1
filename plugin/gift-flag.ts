/*
 * Which bit of the save says a gift was taken, read from its own script. Xenogears and Chrono Cross
 * run one kind of field script (an actor's init, loop, talk and touch, each a list of ops), so the
 * rule is here once and each game says what its ops do (`ScriptReader`).
 *
 * Someone who gives once tests a bit, gives, and sets it. So the bit that is a gift's is the one
 * which, by every path through the script: keeps the gift back once it's set, is set whenever the
 * gift is given, is never set without it, and is touched by nothing else in the field. When no bit
 * or more than one passes, the gift has none: a pin that never ticks beats one that ticks wrongly.
 */

import { append } from '@mabelguide/sdk';

export interface ScriptBit {
    /** Byte of the script variables the game saves. */
    readonly byteIndex: number;
    readonly mask: number;
}

/** What an op does, as far as a gift goes. Script variables are words, named by their even byte. */
export type ScriptOp =
    | { readonly kind: 'end' | 'return' | 'give' | 'other' }
    /** Puts a value in whole variables. */
    | { readonly kind: 'writes'; readonly words: readonly number[] }
    /** Writes a variable that another picks: it could be any. */
    | { readonly kind: 'writesAny' }
    | { readonly kind: 'sub'; readonly to: number }
    /** Goes to one of `to`, or on to the next op when it `falls`. */
    | { readonly kind: 'jump'; readonly to: readonly number[]; readonly falls: boolean }
    /** Goes on to the next op when the word compares so with `value`, else to `to`. */
    | { readonly kind: 'test'; readonly word: number; readonly compare: Compare; readonly value: number; readonly to: number }
    | { readonly kind: 'set' | 'clear'; readonly word: number; readonly bits: number }
    | { readonly kind: 'call'; readonly actor: number; readonly slot: number }
    /** Takes an actor off the field, or puts it back; `'self'` is whoever runs the script. */
    | { readonly kind: 'hide' | 'show'; readonly actor: number | 'self' };

export type Compare = 'equal' | 'differs' | 'anyBit' | 'unknown';

export interface ScriptReader {
    /** An op's length in bytes; `null` for one nobody knows. */
    lengthAt(code: Uint8Array, pc: number): number | null;
    readOp(code: Uint8Array, pc: number, op: Uint8Array): ScriptOp;
}

export interface FieldScript {
    readonly reader: ScriptReader;
    readonly code: Uint8Array;
    /** Where each actor's 32 slots start in `code`; `null` for a slot it hasn't. */
    readonly slots: ReadonlyArray<ReadonlyArray<number | null>>;
}

/** An actor's slots as both games store them: 0 for a slot it hasn't. */
export const slotStart = (stored: number): number | null => (stored === 0 ? null : stored);

export const u16At = (op: Uint8Array, at: number): number => (op[at] ?? 0) | ((op[at + 1] ?? 0) << 8);

const COMPARES: Readonly<Record<number, Compare>> = { 0: 'equal', 1: 'differs', 7: 'differs', 6: 'anyBit', 9: 'anyBit' };
/** Set in an op's last byte: its value is a number, not a variable's name. */
export const LITERAL_MODE = 0x40;
export const OTHER_OP: ScriptOp = { kind: 'other' };

/** `0x02`: a variable, a value, how they compare, and where to go when they don't. */
function readTest(op: Uint8Array): ScriptOp {
    const mode = op[5] ?? 0;
    const compare = (mode & 0xf0) === LITERAL_MODE ? (COMPARES[mode & 0x0f] ?? 'unknown') : 'unknown';
    return { kind: 'test', word: u16At(op, 1) & ~1, compare, value: u16At(op, 3), to: u16At(op, 6) };
}

/** Ops, by where in each the variables it writes are named. */
export type WrittenAt = ReadonlyArray<readonly [at: readonly number[], ops: readonly number[]]>;

/** What a game's table of writers says of an op it lists; `null` for one it doesn't. */
export function writerOf(table: WrittenAt): (code: number, op: Uint8Array) => ScriptOp | null {
    const places = new Map(table.flatMap(([at, ops]) => ops.map(code => [code, at] as const)));
    return (code, op) => {
        const at = places.get(code);
        return at ? { kind: 'writes', words: at.map(i => u16At(op, i) & ~1) } : null;
    };
}

/** The ops both games write alike; `null` for one each must read itself. */
export function readSharedOp(op: Uint8Array): ScriptOp | null {
    const [code = 0] = op;
    switch (code) {
        case 0x00:
            return { kind: 'end' };
        case 0x01:
            return { kind: 'jump', to: [u16At(op, 1)], falls: false };
        case 0x02:
            return readTest(op);
        case 0x05:
            return { kind: 'sub', to: u16At(op, 1) };
        case 0x07:
        case 0x08:
        case 0x09:
            return { kind: 'call', actor: op[1] ?? 0, slot: (op[2] ?? 0) & 0x1f };
        case 0x0d:
            return { kind: 'return' };
        default:
            return null;
    }
}

/** `0..0x3FF`: the variables the save holds. One past them is forgotten as the field is left. */
const SAVED_VARS_BYTES = 0x400;

export function readFlagOp(kind: 'set' | 'clear', variable: number, bits: number): ScriptOp {
    return variable < SAVED_VARS_BYTES && bits > 0 && bits <= 0xffff
        ? { kind, word: variable & ~1, bits }
        : { kind: 'writes', words: [variable & ~1] };
}

/** The byte and mask of a word's one bit. */
export function scriptBit({ word, bits }: { readonly word: number; readonly bits: number }): ScriptBit {
    return bits > 0xff ? { byteIndex: word + 1, mask: bits >>> 8 } : { byteIndex: word, mask: bits };
}

/** What an actor runs as the field opens. */
export const INIT_SLOT = 0;
/** The slots before it run by themselves or for the player; from it on, only when a script calls them. */
const FIRST_CALLED_SLOT = 4;
/** Slots the game itself runs, for whoever is on the field: talked to, and touched. */
const PLAYER_SLOTS: readonly number[] = [2, 3];

export interface WordBit {
    readonly word: number;
    /** The bit's value in the word. */
    readonly bits: number;
}

export interface Step {
    readonly pc: number;
    readonly op: ScriptOp;
    /** Where the op after it starts. */
    readonly after: number;
}

function stepAt(script: FieldScript, pc: number): Step | null {
    const length = script.reader.lengthAt(script.code, pc);
    if (length === null || pc + length > script.code.length) return null;
    const bytes = script.code.subarray(pc, pc + length);
    return { pc, after: pc + length, op: script.reader.readOp(script.code, pc, bytes) };
}

/** Where a script can go after an op, whatever its variables hold. */
function nextOf({ op, after }: Step): readonly number[] {
    if (op.kind === 'end' || op.kind === 'return') return [];
    if (op.kind === 'sub' || op.kind === 'test') return [op.to, after];
    if (op.kind === 'jump') return op.falls ? [...op.to, after] : op.to;
    return [after];
}

/** Every op a script can reach from `start`; `null` when it runs into bytes nobody can read. */
export function reachable(script: FieldScript, start: number): Step[] | null {
    const steps = new Map<number, Step>();
    const todo = [start];
    for (let pc = todo.pop(); pc !== undefined; pc = todo.pop()) {
        if (steps.has(pc)) continue;
        const step = stepAt(script, pc);
        if (!step) return null;
        steps.set(pc, step);
        append(todo, nextOf(step));
    }
    return [...steps.values()];
}

/** Whether a test passes with the bit so; `null` when the word's other bits decide. */
function testPasses(op: Extract<ScriptOp, { kind: 'test' }>, bit: WordBit, isSet: boolean): boolean | null {
    if (op.word !== bit.word) return null;
    const asked = (op.value & bit.bits) !== 0;
    switch (op.compare) {
        case 'equal':
            return asked === isSet ? null : false;
        case 'differs':
            return asked === isSet ? null : true;
        case 'anyBit':
            if (!asked) return null;
            return isSet ? true : op.value === bit.bits ? false : null;
        case 'unknown':
            return null;
    }
}

/** Whether an op sets the bit, alone or with others. */
const setsBit = (op: ScriptOp, bit: WordBit): boolean =>
    op.kind === 'set' && op.word === bit.word && (op.bits & bit.bits) !== 0;

interface RunState {
    readonly pc: number;
    readonly isSet: boolean;
    /** Whether the watched op (a give, or the actor hiding) has run. */
    readonly seen: boolean;
    readonly returns: readonly number[];
}

type Outcome = Pick<RunState, 'isSet' | 'seen'>;

interface Watch {
    readonly bit: WordBit;
    readonly isSet: boolean;
    /** What an op leaves of `seen`. */
    readonly sees: (op: ScriptOp, seen: boolean) => boolean;
    /** Whether a slot another actor runs sets the bit; `null` when it depends. */
    readonly callSets: (actor: number, slot: number) => boolean | null;
}

/** Past this many states or calls deep, a script is too tangled to say anything of. */
const MAX_STATES = 50_000;
const MAX_CALLS = 8;

/** The state once an op has run, before the script moves on; `null` when whether it set the bit can't be told. */
function runOp(op: ScriptOp, state: RunState, { bit, sees, callSets }: Watch): RunState | null {
    const sets = op.kind === 'call' ? callSets(op.actor, op.slot) : setsBit(op, bit);
    return sets === null ? null : { ...state, isSet: state.isSet || sets, seen: sees(op, state.seen) };
}

type Place = Pick<RunState, 'pc' | 'returns'>;

/** Where a script goes after an op and with what to return to; `passes` says how a test went, if that's known. */
function placesAfter(step: Step, returns: readonly number[], passes: boolean | null): Place[] {
    const { op, after } = step;
    if (op.kind === 'sub') return [{ pc: op.to, returns: [...returns, after] }];
    if (op.kind === 'return') return returns.slice(-1).map(pc => ({ pc, returns: returns.slice(0, -1) }));
    if (op.kind === 'test' && passes !== null) return [{ pc: passes ? after : op.to, returns }];
    return nextOf(step).map(pc => ({ pc, returns }));
}

function statesAfter(step: Step, state: RunState, watch: Watch): RunState[] {
    const passes = step.op.kind === 'test' ? testPasses(step.op, watch.bit, state.isSet) : null;
    return placesAfter(step, state.returns, passes).map(place => ({ ...state, ...place }));
}

/**
 * How the bit and the watched op stand wherever a script stops, a wait it never leaves included;
 * `null` when that can't be told.
 */
function outcomes(script: FieldScript, start: number, watch: Watch): Outcome[] | null {
    const visited = new Map<string, Outcome>();
    const cameFrom = new Map<string, string[]>();
    const ends: string[] = [];
    const todo: Array<{ readonly state: RunState; readonly from: string | null }> = [
        { state: { pc: start, isSet: watch.isSet, seen: false, returns: [] }, from: null },
    ];
    for (let item = todo.pop(); item !== undefined; item = todo.pop()) {
        const { state, from } = item;
        const key = [state.pc, state.isSet, state.seen, ...state.returns].join();
        if (from !== null) cameFrom.set(key, [...(cameFrom.get(key) ?? []), from]);
        if (visited.has(key)) continue;
        const step = stepAt(script, state.pc);
        if (!step || visited.size > MAX_STATES || state.returns.length > MAX_CALLS) return null;
        const now = runOp(step.op, state, watch);
        if (!now) return null;
        visited.set(key, now);
        const next = statesAfter(step, now, watch);
        if (next.length === 0) ends.push(key);
        append(todo, next.map(n => ({ state: n, from: key })));
    }
    return [...ends, ...neverEnding(visited.keys(), ends, cameFrom)].flatMap(key => visited.get(key) ?? []);
}

/** The states no path leads to an end from. */
function neverEnding(states: Iterable<string>, ends: readonly string[], cameFrom: ReadonlyMap<string, readonly string[]>): string[] {
    const canEnd = new Set<string>();
    const todo = [...ends];
    for (let key = todo.pop(); key !== undefined; key = todo.pop()) {
        if (canEnd.has(key)) continue;
        canEnd.add(key);
        append(todo, cameFrom.get(key) ?? []);
    }
    return [...states].filter(key => !canEnd.has(key));
}

const giveSeen = (op: ScriptOp, seen: boolean): boolean => seen || op.kind === 'give';
const isBitSet = (op: ScriptOp, bit: WordBit): boolean =>
    op.kind === 'set' && op.word === bit.word && op.bits === bit.bits;
const startOf = ({ slots }: FieldScript, actor: number, slot: number): number | null => slots[actor]?.[slot] ?? null;
const slotName = (actor: number, slot: number): string => `${actor}:${slot}`;

/** The gift, as its actor's scripts tell it: the slots that give, and the slots those call. */
interface Gift {
    readonly script: FieldScript;
    readonly actor: number;
    readonly giving: ReadonlyArray<{ readonly slot: number; readonly start: number; readonly steps: readonly Step[] }>;
}

function readGift(script: FieldScript, actor: number): Gift | null {
    const giving = [];
    for (const [slot, start] of (script.slots[actor] ?? []).entries()) {
        if (start === null) continue;
        const steps = reachable(script, start);
        if (!steps) return null;
        if (steps.some(s => s.op.kind === 'give')) giving.push({ slot, start, steps });
    }
    return giving.length > 0 ? { script, actor, giving } : null;
}

interface SlotRun {
    /** Who runs which slot (`slotName`). */
    readonly name: string;
    readonly gives: boolean;
    readonly steps: readonly Step[];
}

/** The gift's own slots: those that give, and those only they call. */
function ownSlots({ script, actor, giving }: Gift): SlotRun[] {
    const called = new Map<string, SlotRun>();
    for (const { op } of giving.flatMap(g => g.steps)) {
        if (op.kind !== 'call' || op.slot < FIRST_CALLED_SLOT) continue;
        const start = startOf(script, op.actor, op.slot);
        const steps = start === null ? null : reachable(script, start);
        if (steps) called.set(slotName(op.actor, op.slot), { name: slotName(op.actor, op.slot), gives: false, steps });
    }
    return [...giving.map(({ slot, steps }) => ({ name: slotName(actor, slot), gives: true, steps })), ...called.values()];
}

function isGiftBit(gift: Gift, bit: WordBit): boolean {
    const { script, actor, giving } = gift;
    const callSets = (called: number, slot: number): boolean | null => {
        const start = startOf(script, called, slot);
        if (start === null || !reachable(script, start)?.some(s => setsBit(s.op, bit))) return false;
        const ends = outcomes(script, start, { bit, isSet: false, sees: giveSeen, callSets: () => false });
        return ends && ends.length > 0 && ends.every(e => e.isSet) ? true : null;
    };
    const run = (start: number, isSet: boolean): Outcome[] | null =>
        outcomes(script, start, { bit, isSet, sees: giveSeen, callSets });
    const hiddenOnceSet = (): boolean => {
        const isSelf = (who: number | 'self'): boolean => who === 'self' || who === actor;
        const hides = (op: ScriptOp, seen: boolean): boolean =>
            op.kind === 'hide' && isSelf(op.actor) ? true : op.kind === 'show' && isSelf(op.actor) ? false : seen;
        const start = startOf(script, actor, INIT_SLOT);
        const ends = start === null ? null : outcomes(script, start, { bit, isSet: true, sees: hides, callSets: () => false });
        return ends !== null && ends.length > 0 && ends.every(e => e.seen);
    };
    return giving.every(({ slot, start }) => {
        const [fresh, taken] = [run(start, false), run(start, true)];
        if (!fresh || !taken) return false;
        const setAsGiven = fresh.some(e => e.seen) && fresh.every(e => e.seen === e.isSet);
        const keptBack = taken.length > 0 && taken.every(e => !e.seen);
        return setAsGiven && (keptBack || (PLAYER_SLOTS.includes(slot) && hiddenOnceSet()));
    });
}

/** Whether an op could change the bit. */
function changes(op: ScriptOp, bit: WordBit): boolean {
    if (op.kind === 'writesAny') return true;
    if (op.kind === 'writes') return op.words.includes(bit.word);
    return (op.kind === 'set' || op.kind === 'clear') && op.word === bit.word && (op.bits & bit.bits) !== 0;
}

/** Whether nothing in the field but the gift's own slots could change the bit, or run what sets it. */
function isLeftAlone({ script }: Gift, bit: WordBit, own: readonly SlotRun[]): boolean {
    const ownNames = new Set(own.filter(o => o.gives || o.steps.some(s => setsBit(s.op, bit))).map(o => o.name));
    const runs = script.slots.flatMap((slots, actor) =>
        slots.flatMap((start, slot) => (start === null ? [] : [{ name: slotName(actor, slot), start }])),
    );
    return runs.every(({ name, start }) => {
        const steps = reachable(script, start);
        /* Bytes nobody can read could do anything */
        if (!steps) return false;
        if (ownNames.has(name)) return !steps.some(s => changes(s.op, bit) && !isBitSet(s.op, bit));
        return !steps.some(
            ({ op }) => changes(op, bit) || (op.kind === 'call' && ownNames.has(slotName(op.actor, op.slot))),
        );
    });
}

/** The bit the game sets as an actor's gift is taken; `null` when its scripts name none, or no one bit. */
export function findGiftBit(script: FieldScript, actor: number): ScriptBit | null {
    const gift = readGift(script, actor);
    if (!gift) return null;
    const own = ownSlots(gift);
    const candidates = new Map<string, WordBit>();
    for (const { op } of own.flatMap(o => o.steps)) {
        if (op.kind === 'set' && op.bits !== 0 && (op.bits & (op.bits - 1)) === 0)
            candidates.set(`${op.word}:${op.bits}`, { word: op.word, bits: op.bits });
    }
    const bits = [...candidates.values()].filter(b => isGiftBit(gift, b));
    const [bit] = bits;
    if (!bit || bits.length > 1 || !isLeftAlone(gift, bit, own)) return null;
    return scriptBit(bit);
}

/** A bit of the save as a script finds it. */
export interface KnownBit extends WordBit {
    readonly isSet: boolean;
}

/**
 * Whether an actor is off the field once its set-up has run, with these bits so, whatever else the
 * set-up asks about; `false` when that can't be told.
 */
export function isHiddenAtStart(script: FieldScript, actor: number, known: readonly KnownBit[]): boolean {
    const start = startOf(script, actor, INIT_SLOT);
    if (start === null) return false;
    const visited = new Map<string, boolean>();
    const cameFrom = new Map<string, string[]>();
    const ends: string[] = [];
    const todo: Array<Place & { readonly isHidden: boolean; readonly from: string | null }> = [
        { pc: start, returns: [], isHidden: false, from: null },
    ];
    for (let state = todo.pop(); state !== undefined; state = todo.pop()) {
        const key = [state.pc, state.isHidden, ...state.returns].join();
        if (state.from !== null) cameFrom.set(key, [...(cameFrom.get(key) ?? []), state.from]);
        if (visited.has(key)) continue;
        const step = stepAt(script, state.pc);
        if (!step || visited.size > MAX_STATES || state.returns.length > MAX_CALLS) return false;
        const { op } = step;
        const isSelf = (op.kind === 'hide' || op.kind === 'show') && (op.actor === 'self' || op.actor === actor);
        const isHidden = isSelf ? op.kind === 'hide' : state.isHidden;
        visited.set(key, isHidden);
        const passes = op.kind === 'test' ? (known.map(k => testPasses(op, k, k.isSet)).find(p => p !== null) ?? null) : null;
        const next = placesAfter(step, state.returns, passes);
        if (next.length === 0) ends.push(key);
        append(todo, next.map(n => ({ ...n, isHidden, from: key })));
    }
    /* a wait it never leaves counts as where it stops */
    return [...ends, ...neverEnding(visited.keys(), ends, cameFrom)].every(key => visited.get(key) === true);
}
