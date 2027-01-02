import { join, u16, u32 } from './field.fixtures.js';

/* A made-up enemy's shape, in the layout of the disc's: nothing of the game's is here. */

/** One of the console's colours, in its fifths: red, green, blue. */
const fives = (red: number, green: number, blue: number): number => red | (green << 5) | (blue << 10);
export const MADE_RED = 0xff0000ff;
/** The row of colours the faces ask for: 480 down, and the first of it. */
const COLOURS = 480 << 6;
/** Four dots a word: the first is clear, and every other is red. */
const PICTURE = join(
    u32(0x10, 8),
    u32(12 + 2 * 16), u16(0, 480, 16, 1, 0, ...Array.from({ length: 15 }, () => fives(31, 0, 0))),
    u32(12 + 2 * 16), u16(320, 0, 1, 16, ...Array.from({ length: 16 }, () => 0x1110)),
);

function bitsOf(values: readonly (readonly [value: number, bits: number])[]): Uint8Array {
    const bits = values.flatMap(([value, count]) => Array.from({ length: count }, (_, i) => (value >> (count - 1 - i)) & 1));
    return Uint8Array.from({ length: Math.ceil(bits.length / 8) }, (_, i) => bits.slice(8 * i, 8 * i + 8).reduce((byte, bit, n) => byte | (bit << (7 - n)), 0));
}

export type Turn = readonly [x: number, y: number, z: number];
type Corner = readonly [x: number, y: number, z: number];
/** What hangs on a bone: a face of each kind, by the places of its corners. */
export interface MadePart {
    readonly corners: readonly Corner[];
    readonly pictured?: readonly number[];
    readonly coloured?: readonly number[];
}
export interface MadeBone {
    readonly parent: number;
    readonly length: number;
    readonly turn: Turn;
    readonly part?: MadePart;
}

/** The places of up to four corners, as their distance into the part's list. */
const refs = (face: readonly number[]): Uint8Array => u16(...Array.from({ length: 4 }, (_, i) => 8 * (face[i] ?? 0)));
const list = (faces: readonly Uint8Array[]): Uint8Array => join(u16(faces.length, 0), ...faces);

function partBytes({ corners, pictured, coloured }: MadePart): Uint8Array {
    const of = (face: readonly number[] | undefined, count: number): readonly (readonly number[])[] => (face?.length === count ? [face] : []);
    const withPicture = (face: readonly number[]): Uint8Array => join(refs(face), Uint8Array.of(1, 1), u16(COLOURS), Uint8Array.of(1, 1, 1, 1), ...(face.length === 4 ? [Uint8Array.of(1, 1, 0, 0)] : []));
    const withColours = (face: readonly number[]): Uint8Array => join(refs(face), ...face.map((_, i) => Uint8Array.of(10 * (i + 1), 0, 0, 0)));
    return join(
        u32(8 * corners.length), ...corners.map(corner => u16(...corner, 0)),
        list(of(pictured, 3).map(withPicture)), list(of(pictured, 4).map(withPicture)), list(of(coloured, 3).map(withColours)), list(of(coloured, 4).map(withColours)),
    );
}

/** `key` is how many of the lowest bits of each turn the file leaves out. */
export function madeFigure(bones: readonly MadeBone[], { key = 0, cutMotion = 0, hasPicture = true } = {}): Uint8Array {
    const head = 4 + 8 * bones.length;
    const parts = bones.map(({ part }) => (part === undefined ? new Uint8Array(0) : partBytes(part)));
    const startOf = (i: number): number => parts.slice(0, i).reduce((at, part) => at + part.length, head);
    const skeleton = join(u32(bones.length - 1), ...bones.flatMap(({ parent, length, part }, i) => [u16(parent, length), u32(part === undefined ? 0 : startOf(i))]), ...parts);
    const motion = join(u16(1, 0), Uint8Array.of(key), bitsOf([...[500, -500, 0].map((v): [number, number] => [v, 16]), ...bones.flatMap(({ turn }) => turn.map((v): [number, number] => [v >> key, 12 - key]))]));
    const picture = hasPicture ? PICTURE : join(PICTURE.subarray(0, 8 + 12 + 32), u32(12), u16(0, 0, 0, 0));
    /* one that ends too soon has its motion last */
    const sections = cutMotion > 0 ? [skeleton, u32(0), motion.subarray(0, motion.length - cutMotion)] : [skeleton, u32(0), motion, u32(0), picture];
    if (cutMotion > 0) {
        const at = (i: number): number => 24 + picture.length + sections.slice(0, i).reduce((sum, s) => sum + s.length, 0);
        return join(u32(5, at(0), at(1), at(2), 0, 24), picture, ...sections);
    }
    const at = (i: number): number => 24 + sections.slice(0, i).reduce((sum, s) => sum + s.length, 0);
    return join(u32(5, at(0), at(1), at(2), at(3), at(4)), ...sections);
}

/** One bone with a square on it. */
export const MADE_FIGURE = madeFigure([{ parent: 0, length: 0, turn: [0, 0, 0], part: { corners: [[0, 0, 0], [100, 0, 0], [0, 100, 0], [100, 100, 0]], pictured: [0, 1, 2, 3], coloured: [0, 1, 2] } }]);
