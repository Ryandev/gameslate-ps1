import {
    LITERAL_MODE,
    OTHER_OP,
    readFlagOp,
    readSharedOp,
    u16At,
    writerOf,
    slotStart,
    type FieldScript,
    type ScriptOp,
    type ScriptReader,
    type WrittenAt,
} from '../gift-flag.js';

/* Chrono Cross's field scripts: how long each op is, and what the ones a gift needs do. */

/* Primary Field VM opcode fixed lengths (-1 marks operand-dependent or 0xFE extended opcodes) */
const PRIMARY_OP_LEN: readonly number[] = [
    /* 0x00 */ 1, 3, 8, 1, 1, 3, 1, 3, 3, 3, 1, 1, 1, 1, 3, 3,
    /* 0x10 */ 6, 3, 3, 6, 6, 6, 6, 3, 3, 6, 6, 6, 5, 5, 3, 5,
    /* 0x20 */ 6, 6, 8, 8, 8, 8, 8, 3, 3, 3, 4, 2, 1, 3, 2, 2,
    /* 0x30 */ 3, 4, 4, 3, 2, 3, 3, 2, 2, 2, 1, 1, 3, 4, 3, -1,
    /* 0x40 */ -1, 3, -1, -1, 3, -1, -1, 2, 8, 3, 4, 3, 12, 16, 5, 5,
    /* 0x50 */ 5, 5, 5, 5, 1, 4, 4, 4, 4, 1, 5, -1, -1, -1, -1, 2,
    /* 0x60 */ 1, -1, 11, 3, 4, 3, 5, 3, 11, 5, 5, 5, 3, 3, 5, 7,
    /* 0x70 */ 8, 4, 4, 6, 5, 5, 5, 5, 5, 6, 6, 3, 1, 2, 3, 1,
    /* 0x80 */ 3, 3, 5, 10, 23, 1, 2, 7, 3, 5, 1, 5, 5, 2, 2, 17,
    /* 0x90 */ -1, 2, 4, 2, 5, 5, 3, 3, 5, 5, 5, 6, 5, 2, 3, 1,
    /* 0xA0 */ 2, 8, 4, 7, 3, 3, 2, 9, 4, 4, 5, 5, 4, 2, 2, 8,
    /* 0xB0 */ 4, 2, -1, 4, 5, 3, 5, 4, 3, -1, -1, 4, 7, 4, 1, -1,
    /* 0xC0 */ 2, -1, 9, 5, 2, 7, -1, 3, 14, 7, 1, 1, 2, 5, 5, 4,
    /* 0xD0 */ 3, 3, 1, 5, 5, 5, 4, 5, 8, 5, 1, 5, 5, -1, 8, 9,
    /* 0xE0 */ 4, 2, 1, 5, 5, 5, 5, 5, 5, 5, 1, 1, 1, 1, 1, 1,
    /* 0xF0 */ 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, 1,
];

/* Exact total instruction length (including 0xFE and <sub_op>) verified in field.prg */
const EXT_OP_LEN_00_85: readonly number[] = [
    /* 0x00 */ 3, 3, 4, 6, 3, 4, 3, 3, 5, 5, 5, 3, 4, 4, 4, 5,
    /* 0x10 */ 2, 4, 8, 8, 3, 4, 1, 3, 3, 3, 2, 4, 2, 6, 6, 6,
    /* 0x20 */ 6, 8, 8, 8, 8, 3, 3, 2, 4, 4, 3, 5, 3, 4, 2, 2,
    /* 0x30 */ 9, 3, 2, 3, 13, 5, 4, 6, 7, 7, 7, 6, 4, 6, 6, 2,
    /* 0x40 */ 4, 3, 3, 6, 2, -1, 9, 9, 11, 7, 4, 3, 3, 3, 3, 5,
    /* 0x50 */ 2, 4, 4, 8, 10, 4, 3, 6, 3, 2, 3, 2, 6, 5, 4, 3,
    /* 0x60 */ 5, 2, 5, 2, 4, -1, 2, 4, 4, 3, 4, 3, 3, 2, 4, 3,
    /* 0x70 */ 3, 3, 2, 6, 6, 4, 4, 4, 6, 6, 4, 4, 6, 4, 2, 3,
    /* 0x80 */ 3, 3, 4, 2, 2, 2,
];

const EXT_OP_LEN_C2_D3: readonly number[] = [
    7, 3, 5, 17, 15, 13, 15, 7, 5, 9, 9, 11, 7, 7, 19, 19, 11, 3,
];

const VARIABLE_PRIMARY_LEN: Readonly<Record<number, (b1: number) => number>> = {
    0x3f: b1 => (b1 === 0 ? 9 : 2),
    0x40: b1 => (b1 === 0 ? 11 : 2),
    0x42: b1 => (b1 === 1 ? 2 : 9),
    0x43: b1 => (b1 === 1 ? 2 : 11),
    0x45: b1 => (b1 === 0 ? 5 : 3),
    0x46: b1 => (b1 === 1 ? 2 : 6),
    0x5b: b1 => ((b1 & 3) === 3 ? 2 : 11),
    0x5c: b1 => ((b1 & 3) === 3 ? 2 : 11),
    0x5d: b1 => (b1 === 0 ? 9 : 2),
    0x5e: b1 => (b1 === 0 ? 4 : 2),
    0x61: b1 => (b1 === 0 ? 5 : 2),
    0x90: b1 => (b1 === 0 ? 4 : 2),
    0xb2: b1 => (b1 === 1 ? 4 : 2),
    0xb9: b1 => (b1 === 0 ? 5 : 3),
    0xba: b1 => (b1 === 0 ? 8 : 2),
    0xbf: b1 => (b1 === 0 ? 3 : 2),
    0xc1: b1 => (b1 === 0 ? 5 : 2),
    0xc6: b1 => (b1 === 0 ? 6 : 10),
    0xdd: b1 => (b1 === 0 ? 4 : 2),
};

function extendedOpLength(sub: number, b2: number): number | null {
    if (sub === 0x45) return b2 === 0 ? 4 : 6;
    if (sub === 0x65) return b2 === 0 ? 5 : 3;
    if (sub <= 0x85) {
        const len = EXT_OP_LEN_00_85[sub];
        return len !== undefined && len > 0 ? len : null;
    }
    if (sub >= 0xc2 && sub <= 0xd3) return EXT_OP_LEN_C2_D3[sub - 0xc2] ?? null;
    return null;
}

/** Exact Field VM instruction byte length at `pc`, or null on unknown extended sub-opcode. */
export function fieldOpLength(code: Uint8Array, pc: number): number | null {
    const op = code[pc];
    if (op === undefined) return null;
    const fixed = PRIMARY_OP_LEN[op];
    if (fixed !== undefined && fixed > 0) return fixed;
    const b1 = code[pc + 1] ?? 0;
    if (op === 0xfe) return extendedOpLength(b1, code[pc + 2] ?? 0);
    const variable = VARIABLE_PRIMARY_LEN[op];
    return variable ? variable(b1) : null;
}

/* The ops that write a variable they name, by the operands their handlers hand the game's "set a variable" */
const WRITERS: WrittenAt = [
    [
        [1],
        [
            0x10, 0x11, 0x12, 0x13, 0x14, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
            0x20, 0x21, 0x22, 0x23, 0x24, 0x49, 0x4c, 0x4d, 0x4e, 0x4f, 0x65, 0x6d, 0x98, 0x99,
            0xd5,
        ],
    ],
    [[2], [0x4a]],
    [[3], [0x6f, 0x70, 0x77, 0xdb]],
    [[1, 3], [0x6e, 0xc3]],
    [[2, 4, 6], [0x48]],
];
/** After `0xFE`. */
const EX_WRITERS: WrittenAt = [
    [[2], [0x28, 0x37, 0x3b, 0x6e, 0x76, 0x82]],
    [[5, 7, 9], [0x48]],
];
const writes = writerOf(WRITERS);
const exWrites = writerOf(EX_WRITERS);
/** The number that stands for whoever runs the script, where an op names an entity. */
const SELF_ENTITY = 0xfb;

const LITERAL_PACKED = 0x80;
/* Ops that go to the address in their last two bytes, or on: what each asks isn't about a flag */
const BRANCHES = new Set([
    0x55, 0x56, 0x57, 0x58, 0x69, 0x6a, 0x6b, 0x79, 0x7a, 0x94, 0x95, 0xb3, 0xb4, 0xbc, 0xcd, 0xce, 0xd0, 0xd8, 0xe5, 0xe6, 0xe8, 0xe9,
]);

/** `0x71` sets, `0x72` clears and `0x73` tests a bit packed in one word with its variable. */
function readPackedOp(op: Uint8Array): ScriptOp {
    const packed = u16At(op, 1);
    if (((op[3] ?? 0) & LITERAL_PACKED) === 0)
        return op[0] === 0x73 ? { kind: 'jump', to: [u16At(op, 4)], falls: true } : { kind: 'writesAny' };
    if (op[0] !== 0x73) return readFlagOp(op[0] === 0x71 ? 'set' : 'clear', packed >>> 4, 1 << (packed & 0x0f));
    return { kind: 'test', word: (packed >>> 4) & ~1, compare: 'anyBit', value: 1 << (packed & 0x0f), to: u16At(op, 4) };
}

function readCcOp(op: Uint8Array): ScriptOp {
    const shared = readSharedOp(op);
    if (shared) return shared;
    const first = op[0] ?? 0;
    switch (first) {
        case 0x15:
        case 0x16:
            if (((op[5] ?? 0) & LITERAL_MODE) === 0) return { kind: 'writes', words: [u16At(op, 1) & ~1] };
            return readFlagOp(first === 0x15 ? 'set' : 'clear', u16At(op, 1), u16At(op, 3) < 16 ? 1 << u16At(op, 3) : 0);
        case 0x71:
        case 0x72:
        case 0x73:
            return readPackedOp(op);
        case 0x36:
            return { kind: op[1] === 0x00 ? 'hide' : 'show', actor: op[2] === SELF_ENTITY ? 'self' : (op[2] ?? 0) };
        case 0xfe:
            return exWrites(op[1] ?? 0, op) ?? OTHER_OP;
        case 0xbb:
            return op[1] === 0x00 ? { kind: 'give' } : OTHER_OP;
        default:
            if (BRANCHES.has(first)) return { kind: 'jump', to: [u16At(op, op.length - 2)], falls: true };
            return writes(first, op) ?? OTHER_OP;
    }
}

export const ccScriptReader: ScriptReader = { lengthAt: fieldOpLength, readOp: (_code, _pc, op) => readCcOp(op) };

const SCRIPT_HEADER_BYTES = 0x84;
const SLOTS = 32;
const MAX_ENTITIES = 128;

/** A room's unpacked script: how many entities, 32 slots each, then the code; `null` when it isn't one. */
export function readFieldScript(script: Uint8Array): FieldScript | null {
    if (script.length < SCRIPT_HEADER_BYTES) return null;
    const view = new DataView(script.buffer, script.byteOffset, script.byteLength);
    const entities = view.getUint32(SCRIPT_HEADER_BYTES - 4, true);
    const codeAt = SCRIPT_HEADER_BYTES + 2 * SLOTS * entities;
    if (entities < 1 || entities > MAX_ENTITIES || codeAt >= script.length) return null;
    const slots = Array.from({ length: entities }, (_, entity) =>
        Array.from({ length: SLOTS }, (__, slot) => slotStart(view.getUint16(SCRIPT_HEADER_BYTES + 2 * (SLOTS * entity + slot), true))),
    );
    return { reader: ccScriptReader, code: script.subarray(codeAt), slots };
}
