/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { suikodenColours, type SuikodenPicture } from '../suikoden/paint.js';
import { isSeen, SHEET_PIXELS, TILE_PIXELS, type Suikoden2Ground, type Suikoden2Layer, type Suikoden2Piece, type Suikoden2Thing } from './area.js';

/*
 * A ground as the game draws it when the screen opens, whole, pixel for pixel. People aren't drawn. What is over what
 * is the game's own number for it, the highest first.
 */
const OPAQUE = 0xff000000;
const SEE_THROUGH = 0x8000;
const NO_BLEND = 4;
/** A colour as it is; the console makes one lighter or darker by its share of this. */
const FULL = 0x80;
const DEPTH = { above: 100, justAbove: 160, inFront: 180, nearest: 190, behind: 480, farthest: 470, under: 500 } as const;

const layerDepth = ({ walkedOn, low }: Suikoden2Ground, layer: number): number =>
    layer >= walkedOn ? DEPTH.under + layer : (low !== 0 && layer >= walkedOn - low ? DEPTH.justAbove : DEPTH.above) + layer;

/** A thing on the people's layer is before or behind them by where it stands; any other is on top of its own. */
function thingDepth(ground: Suikoden2Ground, { layer, place, y }: Suikoden2Thing): number {
    if (layer !== ground.walkedOn) return layerDepth(ground, layer);
    if (place === 1) return DEPTH.inFront;
    if (place !== 0) return DEPTH.behind;
    return DEPTH.farthest - ((DEPTH.farthest - DEPTH.nearest) * y) / (ground.height * TILE_PIXELS + 1);
}

/** The console's four ways to mix a colour with the one under it. */
export function blended(over: number, under: number, how: number): number {
    const mix = (shift: number): number => {
        const [o, u] = [(over >>> shift) & 255, (under >>> shift) & 255];
        const sum = how === 0 ? (o + u) >> 1 : how === 1 ? u + o : how === 2 ? u - o : u + (o >> 2);
        return Math.min(255, Math.max(0, sum)) << shift;
    };
    return (OPAQUE | mix(0) | mix(8) | mix(16)) >>> 0;
}
const lit = (colour: number, share: number): number => {
    const part = (shift: number): number => Math.min(255, (((colour >>> shift) & 255) * share) >> 7) << shift;
    return (OPAQUE | part(0) | part(8) | part(16)) >>> 0;
};

interface Colours {
    readonly words: Uint16Array;
    readonly colours: Uint32Array;
}

class Painter {
    readonly out: Uint32Array;
    readonly width: number;
    readonly height: number;
    private readonly palettes = new Map<number, Colours | null>();

    constructor(private readonly ground: Suikoden2Ground) {
        [this.width, this.height] = [ground.width * TILE_PIXELS, ground.height * TILE_PIXELS];
        this.out = new Uint32Array(this.width * this.height);
    }

    private palette(number: number): Colours | null {
        const known = this.palettes.get(number);
        if (known !== undefined) return known;
        const words = this.ground.palette(number);
        const palette = words && { words, colours: suikodenColours(words) };
        this.palettes.set(number, palette);
        return palette;
    }

    private put(at: number, { words, colours }: Colours, index: number, blend: number, share: number): void {
        const colour = colours[index] ?? 0;
        if (index === 0 || colour === 0) return;
        const seen = share === FULL ? colour : lit(colour, share);
        this.out[at] = blend < NO_BLEND && ((words[index] ?? 0) & SEE_THROUGH) !== 0 ? blended(seen, this.out[at] ?? 0, blend) : seen;
    }

    /** One that is smaller than the ground, a sky, is laid over all of it again and again. */
    layer({ width, height, tiles, mode }: Suikoden2Layer): void {
        const { ground } = this;
        for (let row = 0; row < ground.height; row++) for (let column = 0; column < ground.width; column++) {
            if (mode === 0 && (row >= height || column >= width)) continue;
            const tile = tiles[(row % height) * width + (column % width)] ?? 0;
            if (isSeen(tile)) this.tile(tile, column * TILE_PIXELS, row * TILE_PIXELS);
        }
    }

    private tile(code: number, left: number, top: number): void {
        const [number, tile] = [code >> 6, code & 63];
        const sheet = this.ground.sheet(number);
        const palette = sheet && this.palette(this.ground.tilePalettes(number)[tile] ?? 0);
        if (!palette) return;
        const blend = this.ground.blend(number);
        const from = (tile >> 3) * TILE_PIXELS * SHEET_PIXELS + (tile & 7) * TILE_PIXELS;
        for (let y = 0; y < TILE_PIXELS; y++) for (let x = 0; x < TILE_PIXELS; x++) this.put((top + y) * this.width + left + x, palette, sheet[from + y * SHEET_PIXELS + x] ?? 0, blend, FULL);
    }

    thing({ x, y, blend }: Suikoden2Thing, pieces: readonly Suikoden2Piece[], share: number): void {
        /* the game puts each of a thing's pieces before the last, so the first is seen whole */
        for (const piece of [...pieces].reverse()) this.piece(piece, x + piece.left, y + piece.top, blend, share);
    }

    private piece({ width, height, u, v, sheet: number, palette: colours, flipX, flipY }: Suikoden2Piece, left: number, top: number, blend: number, share: number): void {
        const [sheet, palette] = [this.ground.sheet(number), this.palette(colours)];
        if (!sheet || !palette) return;
        for (let row = Math.max(0, 0 - top); row < height && top + row < this.height; row++) {
            const line = (v + (flipY ? height - 1 - row : row)) * SHEET_PIXELS;
            for (let column = Math.max(0, 0 - left); column < width && left + column < this.width; column++) {
                this.put((top + row) * this.width + left + column, palette, sheet[line + u + (flipX ? width - 1 - column : column)] ?? 0, blend, share);
            }
        }
    }
}

/** How light it is where a thing stands: the ground's shade falls on it, or its light. */
function shareAt(ground: Suikoden2Ground, layers: readonly Suikoden2Layer[], { x, y, isShaded }: Suikoden2Thing): number {
    if (!isShaded) return FULL;
    const [halfX, halfY] = [x >> 3, y >> 3];
    const isInShade = layers.some(({ mode, width, height, tiles }, i) => {
        const [column, row] = [halfX >> 1, halfY >> 1];
        return mode === 0 && i >= ground.walkedOn && column < width && row < height && ground.markOf(tiles[row * width + column] ?? 0, halfX & 1, halfY & 1) === 2;
    });
    return isInShade ? (FULL - ground.shade) & 255 : FULL;
}

/**
 * Whether a thing is only kept somewhere until a scene wants it: nothing is drawn under it, or beside it. A screen
 * with a sky behind it has things that hang in the air.
 */
function isPutAway(layers: readonly Suikoden2Layer[], { x, y }: Suikoden2Thing, pieces: readonly Suikoden2Piece[]): boolean {
    if (layers.some(({ mode }) => mode !== 0)) return false;
    const around = (at: number): number => Math.floor(at / TILE_PIXELS);
    return !pieces.some(({ left, top, width, height }) => {
        for (let row = around(y + top) - 1; row <= around(y + top + height - 1) + 1; row++) for (let column = around(x + left) - 1; column <= around(x + left + width - 1) + 1; column++) {
            if (layers.some(l => row >= 0 && column >= 0 && row < l.height && column < l.width && isSeen(l.tiles[row * l.width + column] ?? 0))) return true;
        }
        return false;
    });
}

export function paintSuikoden2Ground(ground: Suikoden2Ground): SuikodenPicture {
    const painter = new Painter(ground);
    const layers = Array.from({ length: ground.layerCount }, (_, i) => ground.layer(i));
    const steps = [
        ...layers.map((layer, i) => ({ depth: layerDepth(ground, i), paint: () => painter.layer(layer) })),
        ...ground.things().map(thing => ({ thing, pieces: ground.look(thing.kind) })).filter(({ thing, pieces }) => !isPutAway(layers, thing, pieces))
            .map(({ thing, pieces }) => ({ depth: thingDepth(ground, thing), paint: () => painter.thing(thing, pieces, shareAt(ground, layers, thing)) })),
    ];
    for (const { paint } of steps.sort((a, b) => b.depth - a.depth)) paint();
    return { width: painter.width, height: painter.height, pixels: new Uint8Array(painter.out.buffer) };
}
