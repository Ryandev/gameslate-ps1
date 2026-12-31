/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
import { guard } from '@mabelguide/sdk';
import type { SpyroFormat } from './formats.js';
import { SPYRO_PICTURE_BYTES, spyroSections, spyroView } from './level-file.js';

/*
 * The pictures a level's faces wear. The game has each more than once, for more than one distance: here it is put together from the four
 * quarters it draws close by, 32 dots a side each, that may lie turned or mirrored in the picture memory.
 */
const [QUARTER, QUARTERS] = [32, 2];
export const SPYRO_PICTURE_SIDE = QUARTER * QUARTERS;
const RECORD_BYTES = 8;
/** The level's pictures are the right half of the memory. */
const [LEFT, ROW_WORDS] = [512, 512];
const HOLE = 0;
const MIXED = 0x8000;
const HALF = 0x80000000;
const FULL = 0xff000000;

const fiveToEight = (five: number): number => (five << 3) | (five >> 2);
/** How a see-through picture goes over what is behind it: half and half, or added to it. */
type Mixing = 'none' | 'half' | 'added';
/** What a picture's page says of it: 1 is added. */
const [MIXING_SHIFT, ADDED] = [5, 1];

function colourOf(word: number, mixing: Mixing): number {
    if (word === HOLE) return 0;
    const [red, green, blue] = [fiveToEight(word & 31), fiveToEight((word >> 5) & 31), fiveToEight((word >> 10) & 31)];
    const isMixed = mixing !== 'none' && (word & MIXED) !== 0;
    if (isMixed && mixing === 'added') {
        /* light laid over what is behind: the app can't add, so a dot hides as much as it is bright, and what it gives stays the same */
        const most = Math.max(red, green, blue);
        if (most === 0) return 0;
        const full = (part: number): number => Math.round((part * 255) / most);
        return ((most << 24) | (full(blue) << 16) | (full(green) << 8) | full(red)) >>> 0;
    }
    return ((isMixed ? HALF : FULL) | (blue << 16) | (green << 8) | red) >>> 0;
}

/** Where the dot at a column and row of a quarter lies in it, for each of the eight ways it can be laid. */
const LAID: readonly ((u: number, v: number) => readonly [number, number])[] = [
    (u, v) => [u, v],
    (u, v) => [QUARTER - 1 - v, u],
    (u, v) => [QUARTER - 1 - u, QUARTER - 1 - v],
    (u, v) => [v, QUARTER - 1 - u],
    (u, v) => [v, u],
    (u, v) => [QUARTER - 1 - u, v],
    (u, v) => [QUARTER - 1 - v, QUARTER - 1 - u],
    (u, v) => [u, QUARTER - 1 - v],
];

export interface SpyroPictures {
    readonly count: number;
    /** Red, green, blue, alpha as the bytes of a number, a row after another. */
    readonly picture: (which: number, isSeeThrough: boolean) => Uint32Array;
}

export function spyroPictures(world: Uint8Array, memory: Uint8Array, { picture: own }: Pick<SpyroFormat, 'picture'>): SpyroPictures {
    guard(memory.length === SPYRO_PICTURE_BYTES, () => `a level's pictures are ${memory.length} bytes`);
    const [records, words] = [spyroView(world), spyroView(memory)];
    const [section = 0] = spyroSections(world, 0, 1);
    const count = records.getUint32(section + 4, true);
    const fine = section + 8 + own.before * count;
    guard(fine + own.bytes * count <= world.length, 'the list of pictures is cut short');
    const wordAt = (x: number, y: number): number => words.getUint16(2 * (y * ROW_WORDS + x - LEFT), true);
    const quarter = (at: number, isSeeThrough: boolean, put: (u: number, v: number, colour: number) => void): void => {
        const [u0, v0] = [records.getUint8(at), records.getUint8(at + 1)];
        const [clut, page, laid] = [records.getUint16(at + 2, true), records.getUint16(at + 6, true), (records.getUint8(at + 7) >> 4) & 7];
        const [clutX, clutY] = [(clut & 0x3f) * 16, (clut >> 6) & 0x1ff];
        const [pageX, pageY, depth] = [(page & 15) * 64, page & 0x10 ? 256 : 0, (page >> 7) & 3];
        const mixing = !isSeeThrough ? 'none' : own.lays === 'asItsPageSays' && ((page >> MIXING_SHIFT) & 3) === ADDED ? 'added' : 'half';
        const place = LAID[laid];
        guard(place !== undefined && depth < 2 && pageX >= LEFT && clutX >= LEFT, () => `a picture of the level lies at ${pageX},${pageY}, its colours at ${clutX},${clutY}`);
        for (let v = 0; v < QUARTER; v++)
            for (let u = 0; u < QUARTER; u++) {
                const [across, down] = place(u, v);
                const [x, y] = [u0 + across, pageY + v0 + down];
                const word = wordAt(pageX + (depth === 0 ? x >> 2 : x >> 1), y);
                const dot = depth === 0 ? (word >> (4 * (x & 3))) & 15 : (word >> (8 * (x & 1))) & 255;
                put(u, v, colourOf(wordAt(clutX + dot, clutY), mixing));
            }
    };
    return {
        count,
        picture: (which, isSeeThrough) => {
            guard(which < count, () => `the level has no picture ${which}`);
            const dots = new Uint32Array(SPYRO_PICTURE_SIDE * SPYRO_PICTURE_SIDE);
            for (let i = 0; i < QUARTERS * QUARTERS; i++) {
                const [left, top] = [(i % QUARTERS) * QUARTER, Math.floor(i / QUARTERS) * QUARTER];
                /* before the quarters, a picture has its whole self, small */
                quarter(fine + own.bytes * which + own.quarters + RECORD_BYTES * i, isSeeThrough, (u, v, colour) => { dots[(top + v) * SPYRO_PICTURE_SIDE + left + u] = colour; });
            }
            return dots;
        },
    };
}
