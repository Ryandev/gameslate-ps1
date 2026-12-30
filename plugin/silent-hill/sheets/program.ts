import { Bytes, guard, guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../../psx-iso.js';
import { findShFile, listShFiles, readShFile } from './disc-files.js';

/*
 * The game's main program, which holds the sheets' tables and the numbers of the player's arrow. On the
 * disc it is scrambled; in the console's memory it lies plain at the same addresses, so what reads it
 * here takes either.
 */
export const SH_PROGRAM_PATH = '1ST/BODYPROG.BIN';
/** Where the boot program loads it: the word at 0x80010004. */
export const SH_PROGRAM_BASE = 0x80024b60;
/** The running key's two numbers, from the boot program's loop at 0x80010ae0. */
const KEY_STEP = 0x01309125;
const KEY_TIMES = 0x03a452f7;

/** Bytes of the main program by the address the game knows them by. A read outside it fails. */
export interface ShProgram {
    readonly u8: (address: number) => number;
    readonly s8: (address: number) => number;
    readonly s16: (address: number) => number;
    readonly u32: (address: number) => number;
}

/** Each word is turned over by a key that is stepped and multiplied before every word. Its own undoing. */
export function unscrambleShProgram(scrambled: Uint8Array): Uint8Array {
    const plain = scrambled.slice();
    const view = new DataView(plain.buffer, plain.byteOffset, plain.byteLength);
    let key = 0;
    for (let at = 0; at + 4 <= plain.length; at += 4) {
        key = Math.imul(key + KEY_STEP, KEY_TIMES);
        view.setInt32(at, view.getInt32(at, true) ^ key, true);
    }
    return plain;
}

/** Bytes of the program, from an address on. */
export interface ShProgramPart {
    readonly address: number;
    readonly bytes: Uint8Array;
}

/** The program as far as `parts` go: the whole file, or only what `SH_SHEET_PARTS` names. */
export function shProgram(parts: readonly ShProgramPart[]): ShProgram {
    const held = parts.map(({ address, bytes }) => ({ address, data: new Bytes(bytes) }));
    const at = (address: number, length: number): { data: Bytes; offset: number } => {
        const part = held.find(p => address >= p.address && address + length <= p.address + p.data.length);
        guardNotNull(part, () => `0x${(address >>> 0).toString(16)} isn't in what was read of Silent Hill's main program`);
        return { data: part.data, offset: address - part.address };
    };
    return {
        u8: address => { const { data, offset } = at(address, 1); return data.readUInt8(offset); },
        s8: address => { const { data, offset } = at(address, 1); return data.readInt8(offset); },
        u32: address => { const { data, offset } = at(address, 4); return data.readUInt32LE(offset); },
        s16: address => { const { data, offset } = at(address, 2); return data.readInt16LE(offset); },
    };
}

/**
 * All that the sheets, their marks and the arrow are read from. The game keeps its main program in
 * memory, so a reader of the running game can take these once and needs nothing from the disc.
 */
export const SH_SHEET_PARTS: readonly { readonly address: number; readonly length: number }[] = [
    /* the two file numbers the map screen counts its pictures from */
    { address: 0x80066fb0, length: 4 },
    { address: 0x800676ec, length: 4 },
    /* the routine that draws the arrow */
    { address: 0x80067914, length: 0xf9c },
    /* which picture and which marks each sheet has */
    { address: 0x800a99b4, length: 48 },
    /* where a room of the school and the hospital is on its sheet, then the marks */
    { address: 0x800ae774, length: 0x768 },
];

const MASK = 0x3f;
const OP = { special: 0, addiu: 9, slti: 10, sltiu: 11, ori: 13, lui: 15 } as const;
const SHIFTS_RIGHT: readonly number[] = [2, 3];

const refuse = (address: number): string => `the instruction at 0x${(address >>> 0).toString(16)} isn't the one Silent Hill 1.1 has there`;

/** The number an instruction carries: what it adds, loads or compares with. */
export function numberAt(program: ShProgram, address: number): number {
    const word = program.u32(address);
    const op = word >>> 26;
    guard(op === OP.addiu || op === OP.slti || op === OP.sltiu, () => refuse(address));
    return (word << 16) >> 16;
}

/** The places an instruction shifts to the right by. */
export function shiftAt(program: ShProgram, address: number): number {
    const word = program.u32(address);
    guard(word >>> 26 === OP.special && SHIFTS_RIGHT.includes(word & MASK), () => refuse(address));
    return (word >>> 6) & 0x1f;
}

/** The 32-bit number two instructions put together, its upper half first. */
export function wideAt(program: ShProgram, upper: number, lower: number): number {
    const [high, low] = [program.u32(upper), program.u32(lower)];
    guard(high >>> 26 === OP.lui, () => refuse(upper));
    guard(low >>> 26 === OP.ori, () => refuse(lower));
    return (((high & 0xffff) << 16) | (low & 0xffff)) >>> 0;
}

export function readShProgram(disc: Pick<PsxDisc, 'exe' | 'readRange' | 'sectorCount'>): ShProgram {
    const bytes = unscrambleShProgram(readShFile(disc, findShFile(listShFiles(disc), SH_PROGRAM_PATH)));
    return shProgram([{ address: SH_PROGRAM_BASE, bytes }]);
}
