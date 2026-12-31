import type { TilePicture } from '../tile-map.js';
import { FFIV_ROM } from './addresses.js';
import type { FfivCartridge } from './cartridge.js';
import { FFIV_SIZE, type FfivField } from './field.js';

/*
 * A map's squares as the game puts them on the screen: two layers, each quarter of a square in front or behind by its
 * own bit, and on some maps the back one mixed with what is under it. What moves is drawn as its first picture.
 */
export const FFIV_SQUARE_PX = 16;
const SMALL_PX = 8;
const PIXELS = FFIV_SQUARE_PX * FFIV_SQUARE_PX;
const SMALL_PIXELS = SMALL_PX * SMALL_PX;
const SQUARES = 128;
/** Two of the sets have four bits to a pixel, and fewer small tiles. */
const RICH_SETS: ReadonlySet<number> = new Set([0, 15]);
const [RICH_TILES, PLAIN_TILES] = [288, 384];
const MOVING = { first: 0x120, groups: 4, each: 4, pictures: 4, setBytes: 0x180 } as const;
const IN_FRONT = 0x80;
const CHANNEL_MAX = 31;

/** The colour number of each pixel of a small tile, whose bits lie in planes. */
function smallTile(bytes: Uint8Array, planes: 3 | 4): Uint8Array {
    const out = new Uint8Array(SMALL_PIXELS);
    for (let i = 0; i < SMALL_PIXELS; i++) {
        const [y, bit] = [i >> 3, 7 - (i & 7)];
        const rows = planes === 3 ? [2 * y, 2 * y + 1, 16 + y] : [2 * y, 2 * y + 1, 16 + 2 * y, 17 + 2 * y];
        out[i] = rows.reduce((sum, row, plane) => sum | ((((bytes[row] ?? 0) >> bit) & 1) << plane), 0);
    }
    return out;
}

function smallTilesOf(cartridge: FfivCartridge, set: number): (Uint8Array | undefined)[] {
    const bank = cartridge.byte(FFIV_ROM.graphicsBanks + set);
    const from = bank * 0x8000 + cartridge.word(FFIV_ROM.graphics + 2 * set) - 0x8000;
    const isRich = RICH_SETS.has(set);
    const [planes, count] = isRich ? ([4, RICH_TILES] as const) : ([3, PLAIN_TILES] as const);
    const end = FFIV_ROM.graphics + 0x10000;
    const tiles = Array.from({ length: count }, (_, i) => {
        const at = from + i * planes * SMALL_PX;
        /* one set's list is longer than what it has: nothing is drawn with the rest */
        return at + planes * SMALL_PX > end ? undefined : smallTile(cartridge.part(at, planes * SMALL_PX), planes);
    });
    const moving = FFIV_ROM.moving + MOVING.setBytes * cartridge.byte(FFIV_ROM.movingSets + set);
    for (let i = 0; i < MOVING.groups * MOVING.each; i++) {
        const picture = Math.floor(i / MOVING.each) * MOVING.pictures * MOVING.each + (i % MOVING.each);
        tiles[MOVING.first + i] = smallTile(cartridge.part(moving + picture * 3 * SMALL_PX, 3 * SMALL_PX), 3);
    }
    return tiles;
}

/** A colour as the app wants it, red in the lowest byte. */
export function ffivColour(word: number): number {
    const channel = (c: number): number => Math.round((((word >> (5 * c)) & CHANNEL_MAX) * 255) / CHANNEL_MAX) << (8 * c);
    return (0xff000000 | channel(0) | channel(1) | channel(2)) >>> 0;
}
function coloursOf(cartridge: FfivCartridge, colours: number): Uint32Array {
    const words = Array.from({ length: 16 }, (_, i) => cartridge.word(FFIV_ROM.windowColours + 2 * i));
    /* each row of sixteen is eight of this set's and eight of the next one's */
    for (let row = 0; row < 7; row++)
        for (const set of [colours, colours + 1]) for (let i = 0; i < 8; i++) words.push(cartridge.word(FFIV_ROM.colours + 0x80 * set + 16 * row + 2 * i));
    return Uint32Array.from(words, ffivColour);
}
const half = (a: number, b: number): number => {
    const channel = (c: number): number => ((((a >>> (8 * c)) & 0xff) + ((b >>> (8 * c)) & 0xff)) >> 1) << (8 * c);
    return (0xff000000 | channel(0) | channel(1) | channel(2)) >>> 0;
};

export class FfivPainter {
    private readonly small: readonly (Uint8Array | undefined)[];
    private readonly colours: Uint32Array;
    private readonly squares = new Map<number, Uint8Array>();
    private readonly whole = new Map<number, Uint32Array>();

    constructor(private readonly cartridge: FfivCartridge, private readonly field: FfivField) {
        this.small = smallTilesOf(cartridge, field.set);
        this.colours = coloursOf(cartridge, field.colours);
    }

    /** One square of one layer: for each pixel its colour's number, 0 where it is seen through, and a bit more where it is in front. */
    private square(square: number): Uint8Array {
        const known = this.squares.get(square);
        if (known) return known;
        const out = new Uint8Array(PIXELS);
        for (let quarter = 0; quarter < 4; quarter++) {
            const word = this.cartridge.word(FFIV_ROM.squares + 0x400 * this.field.set + 2 * SQUARES * quarter + 2 * square);
            const tile = this.small[word & 0x3ff];
            const colours = ((word >> 10) & 7) << 4;
            const front = (word & 0x2000) !== 0 ? IN_FRONT : 0;
            const turn = ((word & 0x4000) !== 0 ? 7 : 0) | ((word & 0x8000) !== 0 ? 56 : 0);
            const corner = (quarter & 1) * SMALL_PX + (quarter >> 1) * SMALL_PX * FFIV_SQUARE_PX;
            for (let i = 0; i < SMALL_PIXELS; i++) {
                const colour = tile?.[i ^ turn] ?? 0;
                if (colour !== 0) out[corner + (i >> 3) * FFIV_SQUARE_PX + (i & 7)] = colours | colour | front;
            }
        }
        this.squares.set(square, out);
        return out;
    }

    /** What is seen of two squares that lie on each other. */
    private both(front: number, back: number): Uint32Array {
        const key = front | (back << 8);
        const known = this.whole.get(key);
        if (known) return known;
        const [a, b] = [this.square(front), this.square(back)];
        const colour = (n: number): number => this.colours[n & ~IN_FRONT] ?? 0;
        const out = Uint32Array.from({ length: PIXELS }, (_, i) => {
            const [one, two] = [a[i] ?? 0, b[i] ?? 0];
            if (one !== 0 && (two === 0 || (one & IN_FRONT) >= (two & IN_FRONT))) return colour(one);
            if (two === 0) return colour(0);
            return this.field.isBlended && one !== 0 ? half(colour(two), colour(one)) : colour(two);
        });
        this.whole.set(key, out);
        return out;
    }

    /** A part of the map, in squares. */
    paint({ left, top, across, down }: FfivFrame): TilePicture {
        const width = across * FFIV_SQUARE_PX;
        const whole = new Uint32Array(width * down * FFIV_SQUARE_PX);
        for (let i = 0; i < across * down; i++) {
            const [x, y] = [i % across, Math.floor(i / across)];
            const at = (top + y) * FFIV_SIZE + left + x;
            const square = this.both(this.field.front[at] ?? 0, this.field.back[at] ?? 0);
            for (let line = 0; line < FFIV_SQUARE_PX; line++)
                whole.set(square.subarray(line * FFIV_SQUARE_PX, (line + 1) * FFIV_SQUARE_PX), (y * FFIV_SQUARE_PX + line) * width + x * FFIV_SQUARE_PX);
        }
        return { width, height: down * FFIV_SQUARE_PX, pixels: new Uint8Array(whole.buffer) };
    }
}

export interface FfivFrame {
    readonly left: number;
    readonly top: number;
    readonly across: number;
    readonly down: number;
}
/** The part of a map that has anything on it: its rim is mostly one square over and over, and rows and columns of nothing else are left off but for one. */
export function ffivFrame({ front, back }: Pick<FfivField, 'front' | 'back'>): FfivFrame {
    const keyAt = (x: number, y: number): number => (front[y * FFIV_SIZE + x] ?? 0) | ((back[y * FFIV_SIZE + x] ?? 0) << 8);
    const line = Array.from({ length: FFIV_SIZE }, (_, i) => i);
    const last = FFIV_SIZE - 1;
    const counts = new Map<number, number>();
    for (const key of line.flatMap(i => [keyAt(i, 0), keyAt(i, last), keyAt(0, i), keyAt(last, i)])) counts.set(key, (counts.get(key) ?? 0) + 1);
    const [nothing] = [...counts].sort(([, a], [, b]) => b - a)[0] ?? [];
    const rows = line.filter(y => line.some(x => keyAt(x, y) !== nothing));
    const columns = line.filter(x => line.some(y => keyAt(x, y) !== nothing));
    const [top, bottom, left, right] = [rows[0], rows.at(-1), columns[0], columns.at(-1)];
    if (top === undefined || bottom === undefined || left === undefined || right === undefined) return { left: 0, top: 0, across: FFIV_SIZE, down: FFIV_SIZE };
    const [x, y] = [Math.max(0, left - 1), Math.max(0, top - 1)];
    return { left: x, top: y, across: Math.min(last, right + 1) - x + 1, down: Math.min(last, bottom + 1) - y + 1 };
}
