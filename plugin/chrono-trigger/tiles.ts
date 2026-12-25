/*
 * The Super Nintendo's picture, which the PlayStation release keeps as it was: 8x8 tiles in bit
 * planes, 16x16 blocks of four of them, 15-bit colours, and up to three layers put over each other
 * by the console's own rules (the public SNES hardware notes: `$2105`, `$212C`, `$2131`). A field
 * room and an era's world are both drawn from these.
 */

export const BLOCK_PX = 16;
const BLOCK_AREA = BLOCK_PX * BLOCK_PX;
const TILE_PX = 8;
const BLOCK_BYTES = 8;
const TILE_BYTES_4BPP = 32;
const TILE_BYTES_2BPP = 16;

/* a tile's place in a block's list: 10 bits of number, 3 of palette, then the flags */
const TILE_NUMBER = 0x3ff;
const FLIP_X = 0x4000;
const FLIP_Y = 0x8000;
const PRIORITY = 0x2000;

/* a drawn pixel: its colour, with these above it; 0 is one nothing draws */
const SOLID = 0x10000;
const FRONT = 0x8000;
const COLOUR = 0x7fff;

/** Which layers a picture is made of, a bit each: layer 1 is bit 0. */
export const LAYER_BITS = [1, 2, 4] as const;
const BACKDROP_BIT = 0x20;
const MATH_HALF = 0x40;
const MATH_SUBTRACT = 0x80;

/** One layer's blocks: `tiles` holds the pictures its block list names. */
export interface CtBlockSet {
    readonly blocks: Uint8Array;
    readonly tiles: Uint8Array;
    readonly planes: 2 | 4;
    /** colours, 15 bits each, by palette row then number */
    readonly colours: Uint16Array;
}

/** How the console puts the layers together. */
export interface CtScreenRules {
    /** the layers of the picture itself */
    readonly main: number;
    /** the layers behind it that its colours are added to */
    readonly sub: number;
    /** `$2131`: which layers are blended, by half or not, added or taken away */
    readonly math: number;
}

function tilePixel(set: CtBlockSet, tile: number, x: number, y: number): number {
    const bit = 7 - x;
    const plane = (at: number): number => ((set.tiles[at] ?? 0) >>> bit) & 1;
    if (set.planes === 2) {
        const at = tile * TILE_BYTES_2BPP + y * 2;
        return plane(at) | (plane(at + 1) << 1);
    }
    const at = tile * TILE_BYTES_4BPP + y * 2;
    return plane(at) | (plane(at + 1) << 1) | (plane(at + 16) << 2) | (plane(at + 17) << 3);
}

/** One 16x16 block's pixels, as `SOLID | FRONT? | colour`, 0 where it's clear. */
export function ctBlockPixels(set: CtBlockSet, block: number): Uint32Array {
    const out = new Uint32Array(BLOCK_AREA);
    const rowColours = 1 << set.planes;
    for (let quarter = 0; quarter < 4; quarter++) {
        const at = block * BLOCK_BYTES + quarter * 2;
        if (at + 1 >= set.blocks.length) throw new RangeError(`block ${block} is past the block list`);
        const entry = (set.blocks[at] ?? 0) | ((set.blocks[at + 1] ?? 0) << 8);
        const colourRow = ((entry >>> 10) & 7) * rowColours;
        const front = entry & PRIORITY ? FRONT : 0;
        const originX = (quarter & 1) * TILE_PX;
        const originY = (quarter >>> 1) * TILE_PX;
        for (let y = 0; y < TILE_PX; y++) {
            const row = entry & FLIP_Y ? TILE_PX - 1 - y : y;
            for (let x = 0; x < TILE_PX; x++) {
                const c = tilePixel(set, entry & TILE_NUMBER, entry & FLIP_X ? TILE_PX - 1 - x : x, row);
                if (c === 0) continue;
                const colour = (set.colours[colourRow + c] ?? 0) & COLOUR;
                out[(originY + y) * BLOCK_PX + originX + x] = SOLID | front | colour;
            }
        }
    }
    return out;
}

const NONE = new Uint32Array(BLOCK_AREA);

/*
 * The order the console looks for a pixel in, nearest first (mode 1, layer 3's front tiles over
 * everything), as [layer, front?].
 */
const ORDER = [
    [2, true],
    [0, true],
    [1, true],
    [0, false],
    [1, false],
    [2, false],
] as const;

/* the nearest pixel of the layers asked for: its layer's bit and its colour, or the backdrop */
function nearest(px: readonly [number, number, number], layers: number): { bit: number; colour: number } {
    for (const [layer, front] of ORDER) {
        const p = px[layer];
        if ((layers & LAYER_BITS[layer]) === 0 || p === 0) continue;
        if (((p & FRONT) !== 0) === front) return { bit: LAYER_BITS[layer], colour: p & COLOUR };
    }
    return { bit: BACKDROP_BIT, colour: 0 };
}

function blendChannel(a: number, b: number, math: number, half: boolean): number {
    const v = math & MATH_SUBTRACT ? Math.max(0, a - b) : a + b;
    return Math.min(31, half ? v >>> 1 : v);
}

function blend(over: number, under: number, math: number, half: boolean): number {
    let out = 0;
    for (const shift of [0, 5, 10])
        out |= blendChannel((over >>> shift) & 31, (under >>> shift) & 31, math, half) << shift;
    return out;
}

/** The colour the console shows for one pixel of each layer. */
export function ctScreenColour(px: readonly [number, number, number], rules: CtScreenRules): number {
    const over = nearest(px, rules.main);
    if ((rules.math & over.bit) === 0) return over.colour;
    const under = nearest(px, rules.sub);
    /* the console never halves over an empty sub-screen */
    const half = (rules.math & MATH_HALF) !== 0 && under.bit !== BACKDROP_BIT;
    return blend(over.colour, under.colour, rules.math, half);
}

const to8 = (c: number): number => (c << 3) | (c >>> 2);
const toRgba = (c: number): number =>
    ((255 << 24) | (to8((c >>> 10) & 31) << 16) | (to8((c >>> 5) & 31) << 8) | to8(c & 31)) >>> 0;

export interface CtPictureLayer {
    readonly set: CtBlockSet;
    /** the block at a place, in blocks from the picture's top left, or -1 for none */
    blockAt(this: void, x: number, y: number): number;
}

export interface CtPicture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

/**
 * A square picture, `sizePx` a side and clear, with `cols` x `rows` blocks drawn from
 * (`leftPx`, `topPx`). The same blocks over each other are worked out once.
 */
export function ctPicture(
    layers: readonly [CtPictureLayer | null, CtPictureLayer | null, CtPictureLayer | null],
    rules: CtScreenRules,
    frame: { sizePx: number; leftPx: number; topPx: number; cols: number; rows: number },
): CtPicture {
    const size = frame.sizePx;
    const pixels = new Uint32Array(size * size);
    const drawn = new Map<number, Uint32Array>();
    const decoded = layers.map(() => new Map<number, Uint32Array>());
    const pixelsOf = (layer: number, block: number): Uint32Array => {
        const from = layers[layer];
        if (!from || block < 0) return NONE;
        const known = decoded[layer]?.get(block);
        if (known) return known;
        const made = ctBlockPixels(from.set, block);
        decoded[layer]?.set(block, made);
        return made;
    };
    const blockOf = (a: number, b: number, c: number): Uint32Array => {
        /* each is -1 to 511 */
        const key = (a + 1) * 0x100000 + (b + 1) * 0x400 + (c + 1);
        const known = drawn.get(key);
        if (known) return known;
        const [one, two, three] = [pixelsOf(0, a), pixelsOf(1, b), pixelsOf(2, c)];
        const made = new Uint32Array(BLOCK_AREA);
        for (let i = 0; i < BLOCK_AREA; i++)
            made[i] = toRgba(ctScreenColour([one[i] ?? 0, two[i] ?? 0, three[i] ?? 0], rules));
        drawn.set(key, made);
        return made;
    };
    for (let y = 0; y < frame.rows; y++) {
        for (let x = 0; x < frame.cols; x++) {
            const block = blockOf(
                layers[0]?.blockAt(x, y) ?? -1,
                layers[1]?.blockAt(x, y) ?? -1,
                layers[2]?.blockAt(x, y) ?? -1,
            );
            const at = (frame.topPx + y * BLOCK_PX) * size + frame.leftPx + x * BLOCK_PX;
            for (let row = 0; row < BLOCK_PX; row++)
                pixels.set(block.subarray(row * BLOCK_PX, (row + 1) * BLOCK_PX), at + row * size);
        }
    }
    return { width: size, height: size, pixels: new Uint8Array(pixels.buffer) };
}

/** A small picture is enlarged to about this many pixels a side: a screen would blur it otherwise. */
const ENLARGED_PX = 1100;

/** A square picture, each pixel made a square of as many whole pixels as fit `ENLARGED_PX`. */
export function enlarged(picture: CtPicture): CtPicture {
    const times = Math.max(1, Math.floor(ENLARGED_PX / picture.width));
    if (times === 1) return picture;
    const from = new Uint32Array(picture.pixels.buffer);
    const size = picture.width * times;
    const to = new Uint32Array(size * size);
    for (let y = 0; y < picture.height; y++) {
        const row = y * times * size;
        for (let x = 0; x < picture.width; x++)
            to.fill(from[y * picture.width + x] ?? 0, row + x * times, row + (x + 1) * times);
        for (let copy = 1; copy < times; copy++) to.copyWithin(row + copy * size, row, row + size);
    }
    return { width: size, height: size, pixels: new Uint8Array(to.buffer) };
}
