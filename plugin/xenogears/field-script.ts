/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import {
    LITERAL_MODE,
    OTHER_OP,
    readFlagOp,
    readSharedOp,
    scriptBit,
    u16At,
    writerOf,
    type ScriptBit,
    type ScriptOp,
    type ScriptReader,
    type WrittenAt,
} from '../gift-flag.js';

/*
 * Xenogears' field scripts: how long each op is, and what the ones a gift needs do. A length is how
 * far the op's handler in the running game moves the script on (0 for the modes below).
 */
const MAIN_OP_LEN: readonly number[] = [
    /* 0x00 */ 1, 3, 8, 4, 1, 3, 5, 3, 3, 3, 4, 3, 1, 1, 1, 1,
    /* 0x10 */ 9, 9, 4, 1, 1, 1, 3, 18, 5, 6, 2, 7, 4, 7, 1, 2,
    /* 0x20 */ 3, 3, 1, 1, 2, 2, 3, 2, 2, 2, 1, 1, 2, 8, 3, 3,
    /* 0x30 */ 3, 5, 5, 1, 5, 6, 3, 3, 6, 6, 6, 6, 3, 3, 6, 6,
    /* 0x40 */ 6, 5, 5, 3, 5, 8, 1, 6, 7, 8, 6, 8, 8, 10, 6, 8,
    /* 0x50 */ 8, 10, 2, 4, 5, 7, 10, 11, 4, 1, 1, 1, 3, 2, 1, 2,
    /* 0x60 */ 1, 8, 2, 8, 1, 8, 2, 4, 4, 3, 3, 3, 3, 8, 8, 2,
    /* 0x70 */ 2, 3, 3, 8, 3, 3, 1, 1, 4, 1, 1, 4, 4, 4, 4, 3,
    /* 0x80 */ 5, 5, 5, 5, 5, 5, 5, 3, 3, 6, 4, 5, 3, 3, 7, 3,
    /* 0x90 */ 3, 4, 1, 3, 5, 2, 1, 3, 5, 1, 3, 5, 1, 4, 1, 1,
    /* 0xA0 */ 7, 3, 2, 8, 4, 3, 3, 1, 5, 2, 2, 1, 4, 7, 7, 4,
    /* 0xB0 */ 4, 4, 2, 3, 3, 5, 5, 1, 1, 4, 2, 2, 1, 3, 3, 3,
    /* 0xC0 */ 3, 3, 3, 1, 2, 2, 1, 3, 3, 4, 8, 4, 4, 1, 1, 5,
    /* 0xD0 */ 11, 1, 4, 4, 5, 3, 3, 3, 3, 3, 17, 5, 5, 6, 6, 6,
    /* 0xE0 */ 7, 14, 5, 5, 1, 17, 9, 7, 7, 7, 6, 20, 15, 8, 3, 3,
    /* 0xF0 */ 7, 11, 9, 7, 2, 4, 2, 5, 4, 2, 5, 5, 6, 1, 1, 1,
];

/** After `0xFE`: the length without that byte. */
const EX_OP_LEN: readonly number[] = [
    /* 0x00 */ 0, 1, 4, 3, 3, 6, 6, 2, 7, 3, 3, 3, 13, 3, 5, 6,
    /* 0x10 */ 5, 6, 3, 5, 5, 5, 1, 3, 2, 2, 1, 5, 8, 8, 2, 1,
    /* 0x20 */ 2, 3, 3, 20, 1, 2, 15, 2, 3, 3, 3, 3, 3, 3, 3, 3,
    /* 0x30 */ 5, 5, 5, 5, 6, 6, 6, 6, 5, 3, 3, 3, 5, 10, 10, 7,
    /* 0x40 */ 7, 3, 3, 1, 1, 2, 2, 3, 8, 1, 3, 1, 2, 2, 1, 1,
    /* 0x50 */ 1, 1, 1, 1, 1, 1, 3, 1, 3, 3, 3, 3, 4, 7, 3, 8,
    /* 0x60 */ 9, 1, 5, 5, 3, 5, 9, 19, 6, 5, 3, 5, 1, 1, 4, 8,
    /* 0x70 */ 3, 3, 10, 12, 3, 4, 16, 11, 1, 1, 1, 1, 1, 1, 1, 1,
    /* 0x80 */ 15, 8, 25, 3, 9, 3, 2, 1, 18, 11, 3, 3, 7, 3, 5, 8,
    /* 0x90 */ 9, 14, 14, 11, 10, 14, 1, 2, 3, 2, 9, 3, 3, 3, 9, 4,
    /* 0xA0 */ 12, 5, 1, 2, 1, 7, 5, 9, 7, 7, 2, 4, 4, 4, 7, 18,
    /* 0xB0 */ 6, 1, 4, 4, 4, 1, 2, 3, 4, 9, 10, 3, 4, 7, 1, 13,
    /* 0xC0 */ 3, 7, 9, 1, 2, 5, 5, 5, 18, 18, 2, 1, 1, 3, 3, 5,
    /* 0xD0 */ 5, 1, 3, 17, 10, 5, 5, 6, 2, 2, 1, 3, 5, 6, 5, 3,
    /* 0xE0 */ 2, 5, 1,
];

/* Ops whose next byte is a mode: how long they are then */
const MAIN_OP_LEN_BY_MODE: Readonly<Record<number, (mode: number) => number>> = {
    0x10: mode => (mode === 0 ? 9 : 2),
    0x11: mode => (mode === 0 ? 9 : 4),
    0x57: mode => ((mode & 3) === 3 ? 2 : 11),
    0x73: mode => (mode === 0 ? 2 : 8),
    0xd4: mode => (mode === 0xff ? 6 : 5),
    0xfc: mode => (mode === 0xff ? 6 : 5),
};

const EX_OP_LEN_BY_MODE: Readonly<Record<number, (mode: number) => number>> = {
    0x27: mode => (mode === 0 ? 4 : 2),
    0x5c: mode => (mode > 1 ? 4 : 2),
    0x77: mode => (mode === 1 ? 11 : 2),
    0xb0: mode => (mode === 1 ? 2 : 6),
    0xd4: mode => ((mode & 1) !== 0 ? 10 : 2),
    0xdd: mode => (mode > 1 ? 2 : 6),
};

export function xgOpLength(code: Uint8Array, pc: number): number {
    const op = code[pc] ?? 0;
    const next = code[pc + 1] ?? 0;
    if (op !== 0xfe) return MAIN_OP_LEN_BY_MODE[op]?.(next) ?? (MAIN_OP_LEN[op] || 1);
    return 1 + (EX_OP_LEN_BY_MODE[next]?.(code[pc + 2] ?? 0) ?? (EX_OP_LEN[next] || 1));
}

export function splitOps(code: Uint8Array): Uint8Array[] {
    const ops: Uint8Array[] = [];
    for (let pc = 0; pc < code.length; ) {
        const next = pc + xgOpLength(code, pc);
        ops.push(code.subarray(pc, next));
        pc = next;
    }
    return ops;
}

/* Ops that go to the address in their last two bytes, or on: what each asks isn't about a flag */
const BRANCHES = new Set([0x0a, 0x31, 0x32, 0x84, 0x85, 0x86, 0x89, 0x8a, 0x8b, 0x8e, 0x91, 0xb9, 0xc9, 0xcb, 0xcc, 0xe2, 0xe3, 0xfb]);
const EX_BRANCHES = new Set([0x02, 0x05, 0x06, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37]);
/* The ops that write a variable they name, by the operands their handlers hand the game's "set a variable" */
const WRITERS: WrittenAt = [
    [
        [1],
        [
            0x2e, 0x2f, 0x30, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3c, 0x3d, 0x3e, 0x41, 0x42, 0x43,
            0x6d, 0x6e, 0x88, 0xa5, 0xa8, 0xaf, 0xb0, 0xb1, 0xca, 0xde, 0xdf,
        ],
    ],
    [[3], [0x34, 0x48, 0x49, 0x82]],
    [[1, 3], [0xdc]],
    [[1, 3, 5], [0xad, 0xae, 0xf0, 0xf3]],
    [[2, 4, 6], [0x2d, 0xed]],
    [[9, 11, 13], [0xec]],
    [[14, 16, 18], [0xeb]],
];
/** After `0xFE`. */
const EX_WRITERS: WrittenAt = [
    [
        [2],
        [
            0x22, 0x2c, 0x2d, 0x2e, 0x2f, 0x38, 0x69, 0x71, 0x72, 0x73, 0x76, 0x85, 0x8b, 0xad,
            0xb4, 0xbb, 0xc0, 0xcd,
        ],
    ],
    [[3], [0x75]],
    [[4], [0xc7]],
    [[2, 4], [0xc1, 0xd5, 0xd6]],
    [[2, 4, 6], [0xa8, 0xa9]],
    [[2, 4, 6, 8], [0xb9]],
    [[13, 15, 17], [0xaf]],
    [[14, 16], [0xd3]],
];
const writes = writerOf(WRITERS);
const exWrites = writerOf(EX_WRITERS);
/** The number that stands for whoever runs the script, where an op names an actor. */
const SELF_ACTOR = 0xfb;

/** `0x3A`/`0x3B` name a variable and a bit, `0x3F`/`0x40` a variable and a mask, `0xFE 0x0A`/`0x0B` pack both in one. */
function readXgFlagOp(op: Uint8Array): ScriptOp {
    if (op[0] === 0xfe) {
        const packed = u16At(op, 2);
        return readFlagOp(op[1] === 0x0a ? 'set' : 'clear', packed >>> 4, 1 << (packed & 0x0f));
    }
    if (((op[5] ?? 0) & LITERAL_MODE) === 0) return { kind: 'writes', words: [u16At(op, 1) & ~1] };
    const value = u16At(op, 3);
    if (op[0] === 0x3a || op[0] === 0x3b)
        return readFlagOp(op[0] === 0x3a ? 'set' : 'clear', u16At(op, 1), value < 16 ? 1 << value : 0);
    return readFlagOp(op[0] === 0x3f ? 'set' : 'clear', u16At(op, 1), value);
}

/** `0xA6` picks one of the `0x01` jumps written after it. */
function pickedJumps(code: Uint8Array, after: number): ScriptOp {
    const to: number[] = [];
    for (let pc = after; code[pc] === 0x01; pc += 3) to.push(pc);
    return { kind: 'jump', to, falls: to.length === 0 };
}

const actorOf = (op: Uint8Array): number | 'self' => (op[1] === SELF_ACTOR ? 'self' : (op[1] ?? 0));

const branch = (op: Uint8Array): ScriptOp => ({ kind: 'jump', to: [u16At(op, op.length - 2)], falls: true });

function readXgOp(code: Uint8Array, pc: number, op: Uint8Array): ScriptOp {
    const shared = readSharedOp(op);
    if (shared) return shared;
    const first = op[0] ?? 0;
    switch (first) {
        case 0x06:
            return { kind: 'jump', to: [u16At(op, 1)], falls: true };
        case 0x28:
            return { kind: 'show', actor: actorOf(op) };
        case 0x29:
            return { kind: 'hide', actor: actorOf(op) };
        case 0x3a:
        case 0x3b:
        case 0x3f:
        case 0x40:
            return readXgFlagOp(op);
        case 0x8c:
        case 0x8f:
            return { kind: 'give' };
        case 0xa6:
            return pickedJumps(code, pc + op.length);
        case 0xfe:
            if (op[1] === 0x0a || op[1] === 0x0b) return readXgFlagOp(op);
            return EX_BRANCHES.has(op[1] ?? 0) ? branch(op) : (exWrites(op[1] ?? 0, op) ?? OTHER_OP);
        default:
            return BRANCHES.has(first) ? branch(op) : (writes(first, op) ?? OTHER_OP);
    }
}

/** An op past the end of the game's own table is no op: whatever is there, it isn't a script. */
const isXgOp = (code: Uint8Array, pc: number): boolean => code[pc] !== 0xfe || (code[pc + 1] ?? 0) < EX_OP_LEN.length;

export const xgScriptReader: ScriptReader = {
    lengthAt: (code, pc) => (isXgOp(code, pc) ? xgOpLength(code, pc) : null),
    readOp: readXgOp,
};

/** The one bit an op sets for good; `null` for any other op. */
export function flagSetBy(op: Uint8Array): ScriptBit | null {
    const read = readXgOp(op, 0, op);
    if (read.kind !== 'set' || (read.bits & (read.bits - 1)) !== 0) return null;
    return scriptBit(read);
}
