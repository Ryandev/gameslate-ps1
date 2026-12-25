import { CT_SCRIPT } from './addresses.js';

/* Made-up room scripts, laid out as the disc lays one out, for tests: nothing in them is the game's. */

export interface ScriptObject {
    readonly setUp: readonly number[];
    readonly examine?: readonly number[];
}

export function roomScript(objects: readonly ScriptObject[]): Uint8Array {
    const entries: number[] = [];
    const code: number[] = [];
    const add = (part: readonly number[]): number => {
        const at = objects.length * CT_SCRIPT.objectBytes + code.length;
        code.push(...part);
        return at;
    };
    for (const { setUp, examine = [0x00] } of objects) {
        const [first, second, rest] = [add(setUp), add(examine), add([0x00])];
        for (let n = 0; n < CT_SCRIPT.objectBytes / 2; n++) {
            const at = n === 0 ? first : n === 1 ? second : rest;
            entries.push(at & 0xff, at >>> 8);
        }
    }
    return Uint8Array.from([objects.length, ...entries, ...code]);
}

/** A flag's number, from its byte and its bit. */
export const flag = (byte: number, bit: number): number => byte * 8 + bit;

const page = (n: number): number => (n >= 0x800 ? 0x80 : 0);
const byteOf = (n: number): number => (n >>> 3) & 0xff;

/* A few instructions, by what they do */
export const does = {
    ends: [0x00, 0xb2],
    loadsSealed: [0x82, CT_SCRIPT.sealedChestThing],
    loadsSparkle: [0x82, CT_SCRIPT.sparkleThing],
    loadsPerson: [0x82, 0x11],
    loadsGuard: [0x83, 0x31, 0x03],
    hides: [0x91],
    showsObject: (object: number) => [0x7c, object * 2],
    onTile: (x: number, y: number) => [0x8b, x, y],
    /** feet at these pixels */
    onPixel: (x: number, y: number) => [0x8d, (x << 4) & 0xff, x >>> 4, (y << 4) & 0xff, y >>> 4],
    gives: (item: number) => [0xca, item],
    sets: (n: number) => [0x65, page(n) | (n & 7), byteOf(n)],
    /** `then` only while the flag is set */
    ifSet: (n: number, then: readonly number[]) => [0x16, byteOf(n), 1 << (n & 7), page(n) | 6, then.length + 1, ...then],
    /** `then` only while it's clear: past it when set */
    ifClear: (n: number, then: readonly number[]) => [
        ...[0x16, byteOf(n), 1 << (n & 7), page(n) | 6, 3],
        ...[0x10, then.length + 1],
        ...then,
    ],
    ifStory: (step: number, then: readonly number[]) => [0x16, 0x00, step, 0x04, then.length + 1, ...then],
    ifYes: (then: readonly number[]) => [0x1a, 0x02, then.length + 1, ...then],
} as const;
