import { extent, guard } from '@mabelguide/sdk';
import type { PaintedFrame } from '../painted-room.js';
import { psxBlend } from '../psx-gpu.js';
import { emptyVram, putColour, VRAM } from '../psx-vram.js';
import type { Ff8Reach } from './field-file.js';
import { ff8Opening } from './script-run.js';
import { OP, type Ff8Thing } from './script.js';

/*
 * A field's painted picture: 16x16 tiles, listed in its data file and cut out of its pixels. Where the pixels go in
 * the console's memory is ff8-decomp's (CC0); a tile's layout is its and the FF8 Modding Wiki's.
 *
 * The picture is the field as it opens: of what a script switches (a door, a lamp, a screen), the state the script
 * itself starts with when nothing has been done in the game yet. What no script has switched on isn't drawn, unless
 * the picture would have a hole there.
 *
 * A sky is its own layer, no larger than the screen may need, and slides behind the rest as the screen goes over the
 * picture. It lies here as it does at the middle, and beyond its edge as it does at the picture's ends.
 */
const TILE = 16;
const TILE_BYTES = 16;
const LAST = 0x7fff;
/** The pixels' file: a short header, the colour tables, then the pixels in strips one under the other. */
const PIXELS = { header: 12, tablesAt: 232, tableRows: 24, tableWidth: 256, from: 256, width: 832, height: 256 } as const;
const ALWAYS = 255;
const SOLID = 4;
const MIXES = 0x8000;
/** What the console shows at once. */
const SCREEN = { width: 320, height: 224 } as const;
/** How far a layer goes with the screen: this much is all the way. */
const WITH_SCREEN = 256;
const [DEPTH_4BIT, DEPTH_8BIT, DEPTH_16BIT] = [0, 1, 2];

export type Ff8Shade = readonly [number, number, number];
const AS_PAINTED = 128;

export interface Ff8Tile {
    /** On the picture, whose middle is (0, 0). */
    readonly x: number;
    readonly y: number;
    /** How far back it is, the higher the further. */
    readonly depth: number;
    readonly page: number;
    readonly table: number;
    readonly u: number;
    readonly v: number;
    /** 0 is the picture itself; the others slide over or behind it. */
    readonly layer: number;
    /** How it is laid over what is behind: 0 to 3 mix, 4 covers. */
    readonly blend: number;
    /** Which of the script's switched parts it belongs to, or 255 for none, and in which of its states it shows. */
    readonly part: number;
    readonly state: number;
    /** How bright its script has it, red, green and blue: 128 is as painted, and so is one without. */
    readonly shade?: Ff8Shade;
}
/** Where the picture lies, from the spot the camera looks at. */
export type Ff8Frame = PaintedFrame;

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

export function readFf8Tiles(bytes: Uint8Array): Ff8Tile[] {
    const view = viewOf(bytes);
    const tiles: Ff8Tile[] = [];
    for (let at = 0; ; at += TILE_BYTES) {
        guard(at + 2 <= bytes.length, () => `a field's list of tiles has no end, ${tiles.length} tiles in`);
        if (view.getUint16(at, true) === LAST) return tiles;
        guard(at + TILE_BYTES <= bytes.length, 'a list of tiles ends inside a tile');
        tiles.push({
            x: view.getInt16(at, true), y: view.getInt16(at + 2, true), depth: view.getUint16(at + 4, true), page: view.getUint16(at + 6, true), table: view.getUint16(at + 8, true),
            u: view.getUint8(at + 10), v: view.getUint8(at + 11), layer: view.getUint8(at + 12) >> 1, blend: view.getUint8(at + 13), part: view.getUint8(at + 14), state: view.getUint8(at + 15),
        });
    }
}

/** The state each switched part is in as the field opens; null while it isn't drawn, as none is until its script says so. */
export function ff8OpeningStates(things: readonly Ff8Thing[], variables?: ReadonlyMap<number, number>): Map<number, number | null> {
    const states = new Map<number, number | null>();
    for (const thing of things) {
        if (thing.kind !== 'background') continue;
        let state: number | null = null;
        for (const { op, stack } of ff8Opening(thing, variables)) {
            if (op === OP.backgroundDraw) state = stack.at(-1) ?? 0;
            else if (op === OP.backgroundOff) state = null;
            else if (op === OP.backgroundLoop) state = stack.at(-2) ?? 0;
            else if (op === OP.backgroundOnce || op === OP.backgroundOnceMore) state = stack.at(-1) ?? 0;
        }
        states.set(thing.index, state);
    }
    return states;
}

/** How bright each switched part is once its script has set it. One that goes on between two is drawn at the first. */
export function ff8OpeningShades(things: readonly Ff8Thing[]): Map<number, Ff8Shade> {
    const shades = new Map<number, Ff8Shade>();
    for (const thing of things) {
        if (thing.kind !== 'background') continue;
        for (const { op, stack } of ff8Opening(thing)) {
            const [r, g, b] = op === OP.shade ? stack.slice(-3) : op === OP.shadeLoop ? stack.slice(-8) : [];
            if (r !== undefined && g !== undefined && b !== undefined) shades.set(thing.index, [r, g, b]);
        }
    }
    return shades;
}

const isCovering = (tile: Ff8Tile): boolean => tile.blend >= SOLID;
/** Of two as far back, the one listed first is in front: the console draws a depth's last tile first. */
const furthestFirst = (a: Ff8Tile, b: Ff8Tile): number => b.depth - a.depth;

export interface Ff8Shown {
    /** In the order they are laid down: the furthest first. */
    readonly tiles: readonly Ff8Tile[];
    /** What stands in a hole of those: the first state of whatever ever does, last. */
    readonly spare: readonly Ff8Tile[];
}

/**
 * Some fields are two whole pictures, one for each camera, and open with neither: a scene puts one up. This is the first of
 * them, or null for a field that isn't so made. The other's doors and people have no place on it.
 */
function unopenedView(tiles: readonly Ff8Tile[], drawn: number): { readonly part: number; readonly state: number } | null {
    const pictures = new Map<string, { part: number; state: number; count: number }>();
    for (const { part, state, blend } of tiles) {
        if (part === ALWAYS || blend < SOLID) continue;
        const key = `${part} ${state}`;
        const picture = pictures.get(key) ?? { part, state, count: 0 };
        picture.count++;
        pictures.set(key, picture);
    }
    const all = [...pictures.values()];
    const isWhole = ({ count }: { readonly count: number }): boolean => count > 2 * drawn;
    const most = all.reduce((n, p) => Math.max(n, p.count), 0);
    const views = all.filter(p => isWhole(p) && 3 * p.count > most).sort((a, b) => a.state - b.state);
    return views.find(v => views.some(w => w.part === v.part && w.state !== v.state)) ?? null;
}

export function ff8TilesShown(listed: readonly Ff8Tile[], states: ReadonlyMap<number, number | null>, shades: ReadonlyMap<number, Ff8Shade> = new Map()): Ff8Shown {
    const all = [...listed].reverse();
    const isOpen = (t: Ff8Tile): boolean => t.part === ALWAYS || (states.get(t.part) ?? null) === t.state;
    const view = unopenedView(all, all.filter(t => isOpen(t) && isCovering(t)).length);
    const isShown = (t: Ff8Tile): boolean => isOpen(t) || (view !== null && t.part === view.part && t.state === view.state);
    return {
        tiles: all.filter(isShown).map(t => { const shade = shades.get(t.part); return shade ? { ...t, shade } : t; }).sort(furthestFirst),
        spare: all.filter(t => !isShown(t) && isCovering(t)).sort((a, b) => b.state - a.state || furthestFirst(a, b)),
    };
}

/** How a layer slides: where it is with the screen at the middle, and how far it goes along, of 256. */
export interface Ff8Slide {
    readonly offset: readonly [number, number];
    readonly along: readonly [number, number];
}

export function ff8Slides(things: readonly Ff8Thing[]): Map<number, Ff8Slide> {
    const slides = new Map<number, Ff8Slide>();
    for (const { op, stack } of things.flatMap(thing => ff8Opening(thing))) {
        const [layer = 0, x = 0, y = 0, alongX = 0, alongY = 0] = op === OP.scrollMode ? stack.slice(-5) : [stack.at(-3), 0, 0, stack.at(-2), stack.at(-1)];
        if (op === OP.scrollMode || op === OP.scrollRatio) slides.set(layer, { offset: [x, y], along: [alongX, alongY] });
    }
    return slides;
}

/** Where the screen's middle can be between two sides, a screen apart, and the middle itself last. */
function stops(low: number, high: number, screen: number): number[] {
    const [first, last] = [Math.min(0, low + screen / 2), Math.max(0, high - screen / 2)];
    const between = Array.from({ length: Math.ceil((last - first) / screen) }, (_, i) => first + i * screen);
    return [...new Set([...between, last, 0])];
}

/** The tiles as they lie on the whole picture: a layer that slides is put where it is with the screen at the middle, and a sky is laid at every stop before that. */
export function ff8Laid(tiles: readonly Ff8Tile[], reach: Ff8Reach, slides: ReadonlyMap<number, Ff8Slide>): Ff8Tile[] {
    const furthest = tiles.reduce((most, t) => Math.max(most, t.depth), 0);
    const [across, down] = [stops(reach.left, reach.right, SCREEN.width), stops(reach.top, reach.bottom, SCREEN.height)];
    const isSky = (t: Ff8Tile): boolean => isCovering(t) && t.depth === furthest && slides.has(t.layer);
    const at = (tile: Ff8Tile, x: number, y: number): Ff8Tile => {
        const slide = slides.get(tile.layer);
        if (!slide) return tile;
        const [left, up] = slide.along.map(along => 1 - along / WITH_SCREEN);
        return { ...tile, x: Math.round(tile.x + x * (left ?? 0) + slide.offset[0]), y: Math.round(tile.y + y * (up ?? 0) + slide.offset[1]) };
    };
    const sky = tiles.filter(isSky);
    return [...down.flatMap(y => across.flatMap(x => sky.map(t => at(t, x, y)))), ...tiles.filter(t => !isSky(t)).map(t => at(t, 0, 0))];
}

/** Where the picture lies: what the screen can come to show of it, where there are tiles. Mist and light that slide over it reach further. */
export function ff8FrameOf(tiles: readonly Ff8Tile[], reach: Ff8Reach): Ff8Frame {
    guard(tiles.length > 0, 'a field has no picture');
    const [x, y] = [extent(tiles.map(t => t.x), 'a picture’s tiles across'), extent(tiles.map(t => t.y), 'a picture’s tiles down')];
    const [left, top] = [Math.max(reach.left, x.min), Math.max(reach.top, y.min)];
    const [width, height] = [Math.min(reach.right, x.max + TILE) - left, Math.min(reach.bottom, y.max + TILE) - top];
    guard(width > 0 && height > 0, () => `a field's picture is ${width}x${height}`);
    return { left, top, width, height };
}

/** A field's unpacked pixels, laid out as in the console's memory. */
export function readFf8Pixels(file: Uint8Array): Uint16Array {
    const tables = PIXELS.header;
    const pixels = tables + 2 * PIXELS.tableRows * PIXELS.tableWidth;
    guard(file.length >= pixels + 2 * PIXELS.width * PIXELS.height, `a field's pixels take ${file.length} bytes`);
    const [view, words] = [viewOf(file), emptyVram()];
    const lay = (from: number, top: number, width: number, height: number): void => {
        for (let i = 0; i < width * height; i++) words[(top + Math.floor(i / width)) * VRAM.width + (i % width)] = view.getUint16(from + 2 * i, true);
    };
    lay(tables, PIXELS.tablesAt, PIXELS.tableWidth, PIXELS.tableRows);
    lay(pixels, PIXELS.from, PIXELS.width, PIXELS.height);
    return words;
}

/** A tile's colour at one of its pixels, as the console holds it; 0 is nothing there. */
function colourOf(words: Uint16Array, { page, table, u, v }: Ff8Tile, x: number, y: number): number {
    const depth = (page >> 7) & 3;
    const row = ((page >> 4) & 1) * 256 + v + y;
    const word = (column: number): number => words[row * VRAM.width + (page & 0xf) * 64 + column] ?? 0;
    const column = u + x;
    if (depth === DEPTH_16BIT) return word(column);
    guard(depth === DEPTH_8BIT || depth === DEPTH_4BIT, () => `a field's tile has pixels of a kind no source describes (${depth})`);
    const index = depth === DEPTH_8BIT ? (word(column >> 1) >> (8 * (column & 1))) & 0xff : (word(column >> 2) >> (4 * (column & 3))) & 0xf;
    return words[(table >> 6) * VRAM.width + (table & 0x3f) * 16 + index] ?? 0;
}

/** A colour as its script has it: each of the three times its brightness. The top bit, whether it mixes, stays. */
const shaded = (colour: number, shade: Ff8Shade): number =>
    shade.reduce((word, bright, i) => word | (Math.min(31, Math.floor((((colour >> (5 * i)) & 31) * bright) / AS_PAINTED)) << (5 * i)), colour & MIXES);

/** The picture, one pixel to one of the game's. Where nothing ever is, the game's screen is black. */
export function paintFf8Field({ tiles, spare }: Ff8Shown, frame: Ff8Frame, words: Uint16Array): Uint8Array {
    const pixels = new Uint8Array(4 * frame.width * frame.height);
    const over = new Uint8Array(4);
    const paint = (tile: Ff8Tile, x: number, y: number, isFree: (at: number) => boolean): void => {
        const [right, down] = [tile.x - frame.left + x, tile.y - frame.top + y];
        if (right < 0 || down < 0 || right >= frame.width || down >= frame.height) return;
        const at = 4 * (down * frame.width + right);
        const painted = colourOf(words, tile, x, y);
        if (painted === 0 || !isFree(at)) return;
        const colour = tile.shade ? shaded(painted, tile.shade) : painted;
        if (isCovering(tile) || (colour & MIXES) === 0) return putColour(pixels, at, colour);
        putColour(over, 0, colour);
        for (let i = 0; i < 3; i++) pixels[at + i] = psxBlend(tile.blend, pixels[at + i] ?? 0, over[i] ?? 0);
    };
    const lay = (list: readonly Ff8Tile[], isFree: (at: number) => boolean): void => {
        for (const tile of list) for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) paint(tile, x, y, isFree);
    };
    lay(tiles, () => true);
    const isPainted = pixels.filter((_, i) => i % 4 === 3);
    lay(spare, at => isPainted[at / 4] === 0);
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
    return pixels;
}
