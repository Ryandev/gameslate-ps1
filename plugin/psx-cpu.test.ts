import { describe, expect, it } from 'vitest';
import { createPsxCpu, PsxCpuError, type PsxCpu, type PsxHook } from './psx-cpu.js';

/* a few instructions of the processor's own, written out by hand: no game's code is here */
const CODE = 0x80010000;
const DATA = 0x80020000;
const [ZERO, V0, A0, A1, T0, T1, SP, RA] = [0, 2, 4, 5, 8, 9, 29, 31] as const;
const immediate = (op: number, rs: number, rt: number, imm: number): number => ((op << 26) | (rs << 21) | (rt << 16) | (imm & 0xffff)) >>> 0;
const register = (funct: number, rs: number, rt: number, rd: number, shift = 0): number =>
    ((rs << 21) | (rt << 16) | (rd << 11) | (shift << 6) | funct) >>> 0;
const addiu = (rt: number, rs: number, imm: number): number => immediate(0x09, rs, rt, imm);
const lui = (rt: number, imm: number): number => immediate(0x0f, 0, rt, imm);
const jal = (to: number): number => ((0x03 << 26) | ((to >>> 2) & 0x3ffffff)) >>> 0;
const jr = (rs: number): number => register(0x08, rs, 0, 0);
const NOP = 0;

function load(program: readonly number[], hooks: ReadonlyMap<number, PsxHook> = new Map()): PsxCpu {
    const cpu = createPsxCpu({ stackTop: 0x801ff000, hooks });
    program.forEach((w, i) => { cpu.s32[(cpu.at(CODE) >> 2) + i] = w; });
    return cpu;
}

describe('SOTN-51: a routine of the disc run on memory of our own', () => {
    it('passes arguments, runs the slot after a jump and gives the result', () => {
        const cpu = load([
            register(0x21, A0, A1, V0),
            jr(RA),
            addiu(V0, V0, 1),
        ]);
        expect(cpu.call(CODE, [40, 1])).toBe(42);
    });

    it('takes a branch only on its condition, its slot run either way', () => {
        /* counts a0 down to 0, adding 3 each time */
        const cpu = load([
            addiu(V0, ZERO, 0),
            addiu(A0, A0, -1),
            immediate(0x05, A0, ZERO, -2),
            addiu(V0, V0, 3),
            jr(RA),
            NOP,
        ]);
        expect(cpu.call(CODE, [5])).toBe(15);
    });

    it('stores and loads each width, signed and not', () => {
        const cpu = load([
            lui(T0, DATA >>> 16),
            immediate(0x2b, T0, A0, 0),
            immediate(0x20, T0, T1, 0),
            immediate(0x25, T0, V0, 2),
            register(0x21, V0, T1, V0),
            jr(RA),
            NOP,
        ]);
        /* the low byte 0x80 is -128; the high half 0xfffe stays 65534 */
        expect(cpu.call(CODE, [0xfffe0080 | 0])).toBe(65534 - 128);
        expect(cpu.s32[cpu.at(DATA) >> 2]).toBe(0xfffe0080 | 0);
    });

    it('multiplies to 64 bits and divides as the processor does', () => {
        const high = load([register(0x18, A0, A1, 0), register(0x10, 0, 0, V0), jr(RA), NOP]);
        expect(high.call(CODE, [-0x40000000, 8])).toBe(-2);
        const rest = load([register(0x1a, A0, A1, 0), register(0x10, 0, 0, V0), jr(RA), NOP]);
        expect(rest.call(CODE, [-7, 2])).toBe(-1);
    });

    it('answers a hooked routine in place of its code', () => {
        const LIBRARY = 0x80011000;
        const cpu = load(
            [addiu(SP, SP, -8), immediate(0x2b, SP, RA, 0), jal(LIBRARY), addiu(A0, A0, 1), immediate(0x23, SP, RA, 0), NOP, jr(RA), addiu(SP, SP, 8)],
            new Map([[LIBRARY, a0 => a0 * 10]]),
        );
        expect(cpu.call(CODE, [6])).toBe(70);
    });

    it('stops a routine that never returns, reaches outside memory or holds no instruction', () => {
        const forever = load([immediate(0x04, ZERO, ZERO, -1), NOP]);
        expect(() => forever.call(CODE, [], 1000)).toThrow(PsxCpuError);
        const hardware = load([lui(T0, 0x1f80), immediate(0x23, T0, V0, 0x1810), jr(RA), NOP]);
        expect(() => hardware.call(CODE)).toThrow('no memory at 0x1f801810');
        const nonsense = load([0xfc000000]);
        expect(() => nonsense.call(CODE)).toThrow(PsxCpuError);
        /* and one stopped leaves the next call sound */
        const cpu = load([immediate(0x04, ZERO, A0, 3), addiu(V0, ZERO, 7), immediate(0x04, ZERO, ZERO, -1), NOP, jr(RA), NOP]);
        expect(() => cpu.call(CODE, [1], 1000)).toThrow(PsxCpuError);
        expect(cpu.call(CODE, [0])).toBe(7);
    });
});
