import { append, guard, type Bytes } from '@mabelguide/sdk';

/*
 * How the first game writes its scripts: rows of steps, each a number and as many bytes as that number has, in blocks that say how long
 * they are. An event is written another way, with rows of these steps in it.
 */
export const RE1_STEP_BYTES: readonly number[] = [
    2, 2, 2, 2, 4, 4, 4, 6, 4, 2, 2, 4, 26, 18, 2, 8, 2, 2, 10, 4, 4, 2, 2, 10, 26, 4, 2, 22, 6, 2, 4, 28, 14, 14, 4, 2, 4, 4, 0, 2, 6, 2, 12, 4, 2,
    4, 0, 4, 12, 4, 4, 2, 8, 4, 4, 4, 4, 2, 4, 6, 6, 12, 2, 6, 16, 4, 4, 4, 2, 2, 44, 14, 2, 2, 2, 2, 4, 2, 4, 6, 6, 8, 2,
];
/** Two steps say in themselves how long they are. */
const CREATURE = { step: 0x28, what: 3, short: [6, 8], shortBytes: 4, long: 1, longBytes: 8 } as const;
const PLAYER = { step: 0x33, what: 1, short: [0, 4, 6, 7], longBytes: 4 } as const;

const has = (list: readonly number[], value: number): boolean => list.includes(value);
function bytesOf(script: Bytes, at: number): number {
    const step = script.readUInt8(at);
    if (step === PLAYER.step && !has(PLAYER.short, script.readUInt8(at + PLAYER.what))) return PLAYER.longBytes;
    if (step !== CREATURE.step) return RE1_STEP_BYTES[step] ?? 0;
    const what = script.readUInt8(at + CREATURE.what);
    if (what === CREATURE.long) return CREATURE.longBytes;
    return has(CREATURE.short, what) ? CREATURE.shortBytes : RE1_STEP_BYTES[step] ?? 0;
}
export function re1StepBytes(script: Bytes, at: number): number {
    const bytes = bytesOf(script, at);
    guard(bytes > 0 && at + bytes <= script.length, () => `no step ${script.readUInt8(at)} at ${at}`);
    return bytes;
}

/**
 * The blocks of steps in a script: each begins with its length, and a length of nought ends them. So does one that doesn't fit: an event
 * of one room of the disc says a wrong length (`rooms.disc.test.ts`).
 */
export function re1Blocks(script: Bytes): Bytes[] {
    const blocks: Bytes[] = [];
    let at = 0;
    while (at + 2 <= script.length) {
        const bytes = script.readUInt16LE(at);
        if (bytes < 2 || at + bytes > script.length) break;
        blocks.push(script.subarray(at + 2, at + bytes));
        at += bytes;
    }
    return blocks;
}

/** An event's own steps. */
const EVENT = { moves: 0x01, turns: [0x02, 0x03], blocks: 0x06, one: 0x07, control: 0xf6, until: 0xfc, end: 0xff } as const;
const EVENT_BYTES: Readonly<Record<number, number>> = { 0x04: 3, 0x05: 4, 0x06: 2, 0x07: 2, 0x08: 2, 0x09: 2, 0xf8: 4, 0xfa: 4, 0xfc: 2 };
/** The steps that move somebody, and those that turn or slide a thing: other numbers than the event's, until their own end. */
const MOVE_BYTES: Readonly<Record<number, number>> = { 0x81: 2, 0x83: 7, 0x84: 4, 0x85: 4, 0x87: 4, 0x88: 4, 0x89: 2, 0x8a: 2 };
const MOVES = { bytes: MOVE_BYTES, ends: [0x80, 0x8b], walk: 0x81, walkBits: 0x0f, walkMore: 8 } as const;
const TURN_BYTES: Readonly<Record<number, number>> = { 0x05: 4, 0x06: 4, 0x07: 8, 0x08: 3, 0x09: 2, 0x0a: 4, 0x0b: 8 };
const TURNS = { bytes: TURN_BYTES, ends: [0x01] } as const;

/** The rows of steps in an event, whenever in it each is run. */
export function re1EventRows(event: Bytes): Bytes[] {
    const rows: Bytes[] = [];
    let within: typeof MOVES | typeof TURNS | null = null;
    let at = 0;
    while (at < event.length) {
        const step = event.readUInt8(at);
        if (step === EVENT.end) within = null;
        if (within !== null && step < EVENT.control) {
            const more = step === MOVES.walk && within === MOVES && at + 1 < event.length && (event.readUInt8(at + 1) & MOVES.walkBits) !== 0 ? MOVES.walkMore : 0;
            if (has(within.ends, step)) within = null;
            at += (within?.bytes[step] ?? 1) + more;
            continue;
        }
        if (step === EVENT.moves) within = MOVES;
        if (has(EVENT.turns, step)) within = TURNS;
        if (step !== EVENT.blocks && step !== EVENT.one && step !== EVENT.until) {
            at += EVENT_BYTES[step] ?? 1;
            continue;
        }
        /* the first says how long it is after its own number, and the others with it */
        const bytes = event.readUInt8(at + 1) + (step === EVENT.blocks ? 1 : 0);
        guard(bytes >= 2 && at + bytes <= event.length, () => `an event's row of ${bytes} at ${at} of ${event.length}`);
        const inside = event.subarray(at + 2, at + bytes);
        if (step === EVENT.blocks) append(rows, re1Blocks(inside));
        /* a single step may say less than it has: the rest of it is noughts, which the event passes over */
        if (step === EVENT.one) rows.push(event.subarray(at + 2, at + 2 + Math.max(inside.length, re1StepBytes(event, at + 2))));
        at += bytes;
    }
    return rows;
}

/** The events of a room: a list of where each begins, ended by nought. */
export function re1Events(part: Bytes): Bytes[] {
    const starts: number[] = [];
    for (let at = 0; at + 4 <= part.length && part.readUInt32LE(at) !== 0; at += 4) starts.push(part.readUInt32LE(at));
    return starts.map((from, i) => part.subarray(from, starts[i + 1] ?? part.length));
}
