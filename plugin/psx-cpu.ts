/*
 * The PlayStation's processor (MIPS R3000A), enough of it to run a routine of a game's own program
 * read from the player's disc, on memory of our own: nothing of the console's hardware, BIOS or
 * running game is there. Written from the processor's public instruction set.
 *
 * - Each run of instructions up to a jump becomes a list of closures, kept by its address: the
 *   sandbox interprets, and decoding once is several times faster than decoding every time. So
 *   code must not change under it once run.
 * - `hooks` answer a routine in place of the game's code: the picture uploads, sound, the BIOS.
 * - Anything outside (a hardware register, an unknown instruction, a routine that never returns)
 *   throws a `PsxCpuError` naming the address: the caller drops what it was running.
 */

const RAM_BYTES = 0x200000;
const RAM_MASK = RAM_BYTES - 1;
/* the 2 MB show four times over in the first 8 */
const RAM_MIRROR_END = 0x800000;
const PHYSICAL = 0x1fffffff;
const SCRATCHPAD = 0x1f800000;
const SCRATCHPAD_BYTES = 0x400;
/* where a call returns to: outside memory, so nothing the game holds can be it */
const RETURN_TO = 0x1ffffff0;
const SP = 29;
const RA = 31;
/* the o32 calling convention: four arguments in registers, their room still on the stack */
const ARG_REGISTERS = 4;
const MAX_BLOCK = 64;

export class PsxCpuError extends Error {
    override name = 'PsxCpuError';
}

const hex = (n: number): string => `0x${(n >>> 0).toString(16)}`;

type Op = () => void;
interface Block {
    readonly ops: readonly Op[];
    /** runs the jump and its delay slot, and gives the address to go on from */
    readonly next: () => number;
    readonly length: number;
}

/** Answers a routine: given its arguments, returns its result. */
export type PsxHook = (a0: number, a1: number, a2: number, a3: number) => number;

/** The geometry unit's registers and commands (`psx-gte.ts`); a processor without one refuses them. */
export interface PsxGte {
    readonly data: Int32Array;
    readonly control: Int32Array;
    read(register: number): number;
    write(register: number, value: number): void;
    run(command: number): void;
}

export interface PsxCpu {
    /** RAM, then the 1 KB scratchpad, as bytes, halfwords and words over one buffer */
    readonly u8: Uint8Array;
    readonly u16: Uint16Array;
    readonly s16: Int16Array;
    readonly s32: Int32Array;
    /** where an address sits in `u8` */
    at(this: void, address: number): number;
    /**
     * Runs the routine at `address` to its return and gives its result. Fails past `budget`
     * instructions.
     */
    call(this: void, address: number, args?: readonly number[], budget?: number): number;
    /** instructions run so far */
    executed(this: void): number;
}

const DEFAULT_BUDGET = 2_000_000;

export function createPsxCpu(options: {
    readonly stackTop: number;
    readonly hooks: ReadonlyMap<number, PsxHook>;
    readonly gte?: PsxGte;
}): PsxCpu {
    const { hooks, gte } = options;
    const buffer = new ArrayBuffer(RAM_BYTES + SCRATCHPAD_BYTES);
    const u8 = new Uint8Array(buffer);
    const s8 = new Int8Array(buffer);
    const u16 = new Uint16Array(buffer);
    const s16 = new Int16Array(buffer);
    const s32 = new Int32Array(buffer);
    const r = new Int32Array(32);
    r[SP] = options.stackTop;
    let hi = 0;
    let lo = 0;
    let executed = 0;
    const blocks = new Map<number, Block>();

    const at = (address: number): number => {
        const a = address & PHYSICAL;
        if (a < RAM_MIRROR_END) return a & RAM_MASK;
        const pad = a - SCRATCHPAD;
        if (pad >= 0 && pad < SCRATCHPAD_BYTES) return RAM_BYTES + pad;
        throw new PsxCpuError(`no memory at ${hex(address)}`);
    };
    const reg = (n: number): number => r[n] ?? 0;
    const aligned = (a: number, size: number): number => {
        if ((a & (size - 1)) !== 0) throw new PsxCpuError(`unaligned access at ${hex(a)}`);
        return a;
    };
    const word = (address: number): number => s32[aligned(at(address), 4) >> 2] ?? 0;

    /* one instruction that isn't a jump */
    function decode(w: number, pc: number): Op | null {
        const op = w >>> 26;
        const rs = (w >>> 21) & 31;
        const rt = (w >>> 16) & 31;
        const imm = (w << 16) >> 16;
        const uimm = w & 0xffff;
        switch (op) {
            case 0x00: return decodeSpecial(w, pc);
            case 0x08:
            case 0x09:
                if (rt === 0) return null;
                if (rs === 0) return () => { r[rt] = imm; };
                return () => { r[rt] = (r[rs] ?? 0) + imm; };
            case 0x0a: return rt === 0 ? null : () => { r[rt] = (r[rs] ?? 0) < imm ? 1 : 0; };
            case 0x0b: return rt === 0 ? null : () => { r[rt] = ((r[rs] ?? 0) >>> 0) < (imm >>> 0) ? 1 : 0; };
            case 0x0c: return rt === 0 ? null : () => { r[rt] = (r[rs] ?? 0) & uimm; };
            case 0x0d: return rt === 0 ? null : () => { r[rt] = (r[rs] ?? 0) | uimm; };
            case 0x0e: return rt === 0 ? null : () => { r[rt] = (r[rs] ?? 0) ^ uimm; };
            case 0x0f: { const v = w << 16; return rt === 0 ? null : () => { r[rt] = v; }; }
            case 0x20: return rt === 0 ? null : () => { r[rt] = s8[at((r[rs] ?? 0) + imm)] ?? 0; };
            case 0x24: return rt === 0 ? null : () => { r[rt] = u8[at((r[rs] ?? 0) + imm)] ?? 0; };
            case 0x21: return rt === 0 ? null : () => { r[rt] = s16[aligned(at((r[rs] ?? 0) + imm), 2) >> 1] ?? 0; };
            case 0x25: return rt === 0 ? null : () => { r[rt] = u16[aligned(at((r[rs] ?? 0) + imm), 2) >> 1] ?? 0; };
            case 0x23:
                if (rt === 0) return null;
                return () => {
                    const a = ((r[rs] ?? 0) + imm) & PHYSICAL;
                    r[rt] = a < RAM_BYTES && (a & 3) === 0 ? s32[a >> 2] ?? 0 : word(a);
                };
            case 0x28: return () => { u8[at((r[rs] ?? 0) + imm)] = r[rt] ?? 0; };
            case 0x29: return () => { u16[aligned(at((r[rs] ?? 0) + imm), 2) >> 1] = r[rt] ?? 0; };
            case 0x2b:
                return () => {
                    const a = ((r[rs] ?? 0) + imm) & PHYSICAL;
                    s32[(a < RAM_BYTES && (a & 3) === 0 ? a : aligned(at(a), 4)) >> 2] = r[rt] ?? 0;
                };
            /* unaligned words, a piece from each side */
            case 0x22: return rt === 0 ? null : () => {
                const a = (r[rs] ?? 0) + imm;
                const shift = (a & 3) * 8;
                r[rt] = (reg(rt) & (0x00ffffff >>> shift)) | (word(a & ~3) << (24 - shift));
            };
            case 0x26: return rt === 0 ? null : () => {
                const a = (r[rs] ?? 0) + imm;
                const shift = (a & 3) * 8;
                r[rt] = (reg(rt) & (0xffffff00 << (24 - shift))) | (word(a & ~3) >>> shift);
            };
            case 0x2a: return () => {
                const a = (r[rs] ?? 0) + imm;
                const shift = (a & 3) * 8;
                s32[at(a & ~3) >> 2] = (word(a & ~3) & (0xffffff00 << shift)) | (reg(rt) >>> (24 - shift));
            };
            case 0x2e: return () => {
                const a = (r[rs] ?? 0) + imm;
                const shift = (a & 3) * 8;
                s32[at(a & ~3) >> 2] = (word(a & ~3) & (0x00ffffff >>> (24 - shift))) | (reg(rt) << shift);
            };
            case 0x12: return decodeGte(w, pc);
            case 0x32: { const g = needGte(pc); return () => { g.write(rt, word((r[rs] ?? 0) + imm)); }; }
            case 0x3a: { const g = needGte(pc); return () => { s32[aligned(at((r[rs] ?? 0) + imm), 4) >> 2] = g.read(rt); }; }
            default: throw new PsxCpuError(`instruction ${hex(w)} at ${hex(pc)}`);
        }
    }

    function decodeSpecial(w: number, pc: number): Op | null {
        const rs = (w >>> 21) & 31;
        const rt = (w >>> 16) & 31;
        const rd = (w >>> 11) & 31;
        const sa = (w >>> 6) & 31;
        const fn = w & 63;
        switch (fn) {
            case 0x11: return () => { hi = reg(rs); };
            case 0x13: return () => { lo = reg(rs); };
            case 0x18: return () => {
                const p = BigInt(reg(rs)) * BigInt(reg(rt));
                lo = Math.imul(reg(rs), reg(rt));
                hi = Number(BigInt.asIntN(32, p >> 32n));
            };
            case 0x19: return () => {
                const p = BigInt(reg(rs) >>> 0) * BigInt(reg(rt) >>> 0);
                lo = Math.imul(reg(rs), reg(rt));
                hi = Number(BigInt.asIntN(32, p >> 32n));
            };
            /* division by zero gives what the processor gives: no trap */
            case 0x1a: return () => {
                const n = reg(rs);
                const d = reg(rt);
                lo = d === 0 ? (n < 0 ? 1 : -1) : (n / d) | 0;
                hi = d === 0 ? n : n % d | 0;
            };
            case 0x1b: return () => {
                const n = reg(rs) >>> 0;
                const d = reg(rt) >>> 0;
                lo = d === 0 ? -1 : (n / d) | 0;
                hi = d === 0 ? n | 0 : n % d | 0;
            };
            case 0x0d: throw new PsxCpuError(`break at ${hex(pc)}`);
            case 0x0c: throw new PsxCpuError(`system call at ${hex(pc)}`);
            default:
        }
        if (rd === 0) return null;
        switch (fn) {
            case 0x00: return () => { r[rd] = (r[rt] ?? 0) << sa; };
            case 0x02: return () => { r[rd] = (r[rt] ?? 0) >>> sa; };
            case 0x03: return () => { r[rd] = (r[rt] ?? 0) >> sa; };
            case 0x04: return () => { r[rd] = (r[rt] ?? 0) << (reg(rs) & 31); };
            case 0x06: return () => { r[rd] = (r[rt] ?? 0) >>> (reg(rs) & 31); };
            case 0x07: return () => { r[rd] = (r[rt] ?? 0) >> (reg(rs) & 31); };
            case 0x10: return () => { r[rd] = hi; };
            case 0x12: return () => { r[rd] = lo; };
            case 0x20:
            case 0x21:
                if (rt === 0) return () => { r[rd] = r[rs] ?? 0; };
                return () => { r[rd] = (r[rs] ?? 0) + (r[rt] ?? 0); };
            case 0x22:
            case 0x23: return () => { r[rd] = (r[rs] ?? 0) - (r[rt] ?? 0); };
            case 0x24: return () => { r[rd] = (r[rs] ?? 0) & (r[rt] ?? 0); };
            case 0x25: return () => { r[rd] = (r[rs] ?? 0) | (r[rt] ?? 0); };
            case 0x26: return () => { r[rd] = (r[rs] ?? 0) ^ (r[rt] ?? 0); };
            case 0x27: return () => { r[rd] = ~((r[rs] ?? 0) | (r[rt] ?? 0)); };
            case 0x2a: return () => { r[rd] = (r[rs] ?? 0) < (r[rt] ?? 0) ? 1 : 0; };
            case 0x2b: return () => { r[rd] = ((r[rs] ?? 0) >>> 0) < ((r[rt] ?? 0) >>> 0) ? 1 : 0; };
            default: throw new PsxCpuError(`instruction ${hex(w)} at ${hex(pc)}`);
        }
    }

    function needGte(pc: number): PsxGte {
        if (!gte) throw new PsxCpuError(`geometry instruction at ${hex(pc)}`);
        return gte;
    }

    function decodeGte(w: number, pc: number): Op | null {
        const g = needGte(pc);
        const rt = (w >>> 16) & 31;
        const rd = (w >>> 11) & 31;
        if ((w & 0x02000000) !== 0) return () => { g.run(w); };
        switch ((w >>> 21) & 31) {
            case 0: return rt === 0 ? null : () => { r[rt] = g.read(rd); };
            case 2: return rt === 0 ? null : () => { r[rt] = g.control[rd] ?? 0; };
            case 4: return () => { g.write(rd, reg(rt)); };
            case 6: return () => { g.control[rd] = reg(rt); };
            default: throw new PsxCpuError(`instruction ${hex(w)} at ${hex(pc)}`);
        }
    }

    /* a jump: its test, then its delay slot, then where it goes; null for any other instruction */
    function decodeJump(w: number, pc: number, slot: () => Op | null): (() => number) | null {
        const op = w >>> 26;
        const rs = (w >>> 21) & 31;
        const rt = (w >>> 16) & 31;
        const branchTo = (pc + 4 + (((w << 16) >> 16) << 2)) | 0;
        const after = (pc + 8) | 0;
        const branch = (test: () => boolean): (() => number) => {
            const inSlot = slot();
            if (!inSlot) return () => (test() ? branchTo : after);
            return () => {
                const taken = test();
                inSlot();
                return taken ? branchTo : after;
            };
        };
        switch (op) {
            case 0x00: {
                const fn = w & 63;
                if (fn !== 0x08 && fn !== 0x09) return null;
                const link = fn === 0x09 ? (w >>> 11) & 31 : 0;
                const inSlot = slot();
                return () => {
                    const to = reg(rs);
                    if (link !== 0) r[link] = after;
                    inSlot?.();
                    return to;
                };
            }
            case 0x01: {
                const link = (rt & 0x1e) === 0x10;
                if (!link && rt > 1) throw new PsxCpuError(`instruction ${hex(w)} at ${hex(pc)}`);
                const test = (rt & 1) === 0 ? () => reg(rs) < 0 : () => reg(rs) >= 0;
                if (!link) return branch(test);
                return branch(() => {
                    const taken = test();
                    r[RA] = after;
                    return taken;
                });
            }
            case 0x02:
            case 0x03: {
                const to = ((pc + 4) & 0xf0000000) | ((w & 0x03ffffff) << 2);
                const inSlot = slot();
                if (op === 0x02) return () => { inSlot?.(); return to; };
                return () => { r[RA] = after; inSlot?.(); return to; };
            }
            case 0x04: return branch(rt === 0 ? () => r[rs] === 0 : () => r[rs] === r[rt]);
            case 0x05: return branch(rt === 0 ? () => r[rs] !== 0 : () => r[rs] !== r[rt]);
            case 0x06: return branch(() => reg(rs) <= 0);
            case 0x07: return branch(() => reg(rs) > 0);
            default: return null;
        }
    }

    function compile(pc: number): Block {
        const hook = hooks.get(pc >>> 0);
        if (hook) {
            return {
                ops: [],
                length: 1,
                next: () => {
                    const back = reg(RA);
                    r[2] = hook(reg(4), reg(5), reg(6), reg(7));
                    return back;
                },
            };
        }
        const ops: Op[] = [];
        for (let i = 0; i < MAX_BLOCK; i++) {
            const here = (pc + i * 4) | 0;
            const w = word(here);
            const next = decodeJump(w, here, () => decode(word(here + 4), here + 4));
            if (next) return { ops, next, length: i + 2 };
            const op = decode(w, here);
            if (op) ops.push(op);
        }
        const on = (pc + MAX_BLOCK * 4) | 0;
        return { ops, next: () => on, length: MAX_BLOCK };
    }

    function call(address: number, args: readonly number[] = [], budget = DEFAULT_BUDGET): number {
        const saved = r.slice();
        const sp = (reg(SP) - Math.max(ARG_REGISTERS, args.length) * 4 - 8) & ~7;
        args.forEach((v, i) => {
            if (i < ARG_REGISTERS) r[ARG_REGISTERS + i] = v;
            else s32[at(sp + i * 4) >> 2] = v;
        });
        r[SP] = sp;
        r[RA] = RETURN_TO;
        const end = executed + budget;
        let pc = address | 0;
        try {
            while (pc !== RETURN_TO) {
                let block = blocks.get(pc);
                if (!block) {
                    block = compile(pc);
                    blocks.set(pc, block);
                }
                executed += block.length;
                if (executed > end) throw new PsxCpuError(`${hex(address)} ran past ${budget} instructions (at ${hex(pc)})`);
                for (const op of block.ops) op();
                pc = block.next();
            }
            return reg(2);
        } finally {
            /* a routine that failed part way leaves the registers as its caller had them */
            r.set(saved);
        }
    }

    return { u8, u16, s16, s32, at, call, executed: () => executed };
}
