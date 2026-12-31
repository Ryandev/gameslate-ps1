/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guard } from '@mabelguide/sdk';
import { openSuikoden2Overlay, type Suikoden2Overlay } from './overlay.js';

/*
 * One of the second game's places: its screens, the grounds they stand on, and what stands there. A ground is some
 * layers of tiles, the nearest first, and people walk on one of them. A tile is 16 pixels; steps are in halves of one.
 */
export const TILE_PIXELS = 16;
export const HALF_PIXELS = 8;
export const SHEET_PIXELS = 128;
const [SCREEN_BYTES, GROUND_BYTES, THING_BYTES, LOOK_BYTES, PIECE_BYTES, PALETTE_COLOURS] = [24, 64, 10, 20, 12, 256];
const [MOST_SCREENS, MOST_LAYERS, MOST_SHEETS, MOST_THINGS, MOST_TILES] = [64, 16, 256, 1024, 256];
const ROW_BYTES = 8;
const TILES_A_SHEET = 64;
/** A tile with one of these is not drawn: it only says where one can't walk. */
const UNSEEN_TILE = 0xf000;

export interface Suikoden2Layer {
    readonly width: number;
    readonly height: number;
    /** 0 moves with the ground; the others are a sky or a distance that moves by its own rule. */
    readonly mode: number;
    readonly tiles: Uint16Array;
}

/** A thing that stands on a layer: a crate, a fire, a lit window. */
export interface Suikoden2Thing {
    /** In pixels. */
    readonly x: number;
    readonly y: number;
    readonly kind: number;
    /** On the people's layer: 0 before or behind them by where it stands, 1 before them all, others behind. */
    readonly place: number;
    /** How it mixes with what is under it; 4 not at all. */
    readonly blend: number;
    /** Whether the ground's shade falls on it. */
    readonly isShaded: boolean;
    readonly layer: number;
}

export interface Suikoden2Piece {
    readonly left: number;
    readonly top: number;
    readonly u: number;
    readonly v: number;
    readonly width: number;
    readonly height: number;
    readonly sheet: number;
    readonly palette: number;
    readonly flipX: boolean;
    readonly flipY: boolean;
}

/** Which halves of a tile a thing stands on, a row at a time from the lowest: 1 for one that is in the way. */
export interface Suikoden2Block {
    readonly width: number;
    readonly height: number;
    readonly cells: Uint8Array;
}

export class Suikoden2Ground {
    /** In tiles. */
    readonly width: number;
    readonly height: number;
    readonly layerCount: number;
    /** The layer people walk on, by its place in the list. Those before it hang over them. */
    readonly walkedOn: number;
    /** How many of those before it are only just over people. */
    readonly low: number;
    readonly shade: number;
    readonly sheetCount: number;
    readonly paletteCount: number;
    private readonly sheets = new Map<number, Uint8Array>();
    private readonly walls: readonly (number | null)[];

    constructor(readonly file: Suikoden2Overlay, readonly at: number) {
        file.take(at, GROUND_BYTES);
        const [width, height] = [file.u16(at), file.u16(at + 2)];
        guard(width % TILE_PIXELS === 0 && height % TILE_PIXELS === 0, () => `${file.name}: a ground of ${width} by ${height} pixels`);
        [this.width, this.height] = [width / TILE_PIXELS, height / TILE_PIXELS];
        guard(this.width > 0 && this.width <= MOST_TILES && this.height > 0 && this.height <= MOST_TILES, () => `${file.name}: a ground of ${this.width} by ${this.height} tiles`);
        [this.layerCount, this.walkedOn, this.low, this.shade] = [file.u8(at + 4), file.u8(at + 5) - 1, file.u8(at + 6), file.u8(at + 7)];
        [this.sheetCount, this.paletteCount] = [file.u32(at + 12), file.u32(at + 28)];
        guard(this.layerCount > 0 && this.layerCount <= MOST_LAYERS && this.walkedOn >= 0 && this.walkedOn < this.layerCount, () => `${file.name}: ${this.layerCount} layers, walked on ${this.walkedOn}`);
        guard(this.sheetCount > 0 && this.sheetCount <= MOST_SHEETS && this.paletteCount <= MOST_SHEETS, () => `${file.name}: ${this.sheetCount} sheets, ${this.paletteCount} palettes`);
        /* one more than the sheets: the last is for the tiles that aren't drawn */
        const from = file.findPointer(at + 40);
        this.walls = from === null ? [] : Array.from({ length: this.sheetCount + 1 }, (_, i) => file.findPointer(from + 4 * i));
    }

    layer(number: number): Suikoden2Layer {
        const { file, at } = this;
        const about = file.pointer(file.pointer(at + 8) + 4 * number);
        const [width, height] = [file.u16(about + 4) / TILE_PIXELS, file.u16(about + 6) / TILE_PIXELS];
        guard(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0, () => `${file.name}: a layer of ${width} by ${height} tiles`);
        guard(file.u8(about + 8) === 0, () => `${file.name}: a layer of small tiles`);
        const packed = file.unpack(file.pointer(file.pointer(at + 24) + 4 * number), width * height * 2);
        return { width, height, mode: file.u8(about + 9), tiles: Uint16Array.from({ length: width * height }, (_, i) => (packed[2 * i] ?? 0) | ((packed[2 * i + 1] ?? 0) << 8)) };
    }

    /** A sheet of 64 tiles, a byte a pixel. */
    sheet(number: number): Uint8Array | null {
        if (number >= this.sheetCount) return null;
        const known = this.sheets.get(number);
        if (known) return known;
        const sheet = this.file.unpack(this.file.pointer(this.file.pointer(this.at + 20) + 4 * number), SHEET_PIXELS * SHEET_PIXELS);
        this.sheets.set(number, sheet);
        return sheet;
    }

    /** How a sheet's see-through colours mix with what is under them. */
    blend(sheet: number): number {
        return this.file.u8(this.file.pointer(this.at + 16) + sheet);
    }

    /** Which palette each of a sheet's tiles is in. */
    tilePalettes(sheet: number): Uint8Array {
        return this.file.take(this.file.pointer(this.file.pointer(this.at + 36) + 4 * sheet), TILES_A_SHEET);
    }

    palette(number: number): Uint16Array | null {
        if (number >= this.paletteCount) return null;
        const from = this.file.pointer(this.file.pointer(this.at + 32) + 4 * number);
        return Uint16Array.from({ length: PALETTE_COLOURS }, (_, i) => this.file.u16(from + 2 * i));
    }

    /** What a half of a tile says: 1 in the way, 2 in the shade. */
    markOf(tile: number, halfX: number, halfY: number): number {
        const [sheet, place] = (tile & UNSEEN_TILE) !== 0 ? [this.sheetCount, tile & 63] : [tile >> 6, tile & 63];
        const wall = this.walls[sheet] ?? null;
        if (wall === null) return 0;
        const [x, y] = [(place & 7) * 2 + halfX, (place >> 3) * 2 + halfY];
        return (this.file.u8(wall + y * 4 + (x >> 2)) >> (6 - (x & 3) * 2)) & 3;
    }

    things(): Suikoden2Thing[] {
        const { file, at } = this;
        const [count, from] = [file.u32(at + 56), file.findPointer(at + 60)];
        if (count === 0 || from === null) return [];
        guard(count <= MOST_THINGS, () => `${file.name}: ${count} things on one ground`);
        return Array.from({ length: count }, (_, i) => {
            const thing = from + THING_BYTES * i;
            return {
                x: file.u16(thing) * HALF_PIXELS, y: file.u16(thing + 2) * HALF_PIXELS, kind: file.u8(thing + 4), place: file.u8(thing + 5),
                blend: file.u8(thing + 6), isShaded: file.u8(thing + 7) === 0, layer: file.u8(thing + 8) - 1,
            };
        });
    }

    /** The picture a kind of thing has as the screen opens, the first of its row; null for one with none. */
    private findLook(kind: number): number | null {
        const { file } = this;
        const set = file.pointer(this.at + 52);
        const row = file.pointer(set + 28) + ROW_BYTES * kind;
        return kind >= file.u16(set + 2) || file.u16(row) === 0 ? null : file.pointer(set + 24) + LOOK_BYTES * file.u8(file.pointer(row + 4));
    }

    look(kind: number): Suikoden2Piece[] {
        const { file } = this;
        const look = this.findLook(kind);
        if (look === null) return [];
        const [count, from] = [file.u16(look), file.findPointer(look + 8)];
        if (count === 0 || from === null) return [];
        return Array.from({ length: count }, (_, i) => {
            const piece = from + PIECE_BYTES * i;
            const turned = file.u8(piece + 10);
            return {
                left: signed(file.u16(piece)), top: signed(file.u16(piece + 2)), u: file.u8(piece + 4), v: file.u8(piece + 5),
                width: file.u8(piece + 6) + 1, height: file.u8(piece + 7) + 1, sheet: file.u8(piece + 8), palette: file.u8(piece + 9),
                flipX: (turned & 2) !== 0, flipY: (turned & 1) !== 0,
            };
        });
    }

    /** What of a kind of thing is in the way; null when none of it is. */
    block(kind: number): Suikoden2Block | null {
        const { file } = this;
        const look = this.findLook(kind);
        const from = look === null ? null : file.findPointer(look + 16);
        if (look === null || from === null) return null;
        const [width, height] = [file.u16(look + 2) >> 3, file.u16(look + 4) >> 3];
        return { width, height, cells: Uint8Array.from({ length: width * height }, (_, i) => (file.u8(from + (i >> 3)) >> (7 - (i & 7))) & 1) };
    }
}
const signed = (word: number): number => (word & 0x8000 ? word - 0x10000 : word);

export const isSeen = (tile: number): boolean => tile !== 0 && (tile & UNSEEN_TILE) === 0;

export interface Suikoden2Screen {
    readonly number: number;
    /** Where the screen's own record is. */
    readonly at: number;
    readonly ground: Suikoden2Ground;
}

export class Suikoden2Area {
    readonly file: Suikoden2Overlay;
    private readonly root: number;
    private readonly grounds = new Map<number, Suikoden2Ground | null>();

    constructor(name: string, bytes: Uint8Array) {
        this.file = openSuikoden2Overlay(name, bytes);
        this.root = this.file.pointer(0);
        guard(this.screenCount > 0 && this.screenCount <= MOST_SCREENS, () => `${name}: ${this.screenCount} screens`);
    }

    get screenCount(): number {
        return this.file.u32(this.root + 4);
    }

    /** The tables of what is said: a list of lists. */
    get textTables(): number {
        return this.file.pointer(this.file.pointer(this.root) + 4);
    }

    /** A ground by its number; null for one that isn't there. */
    ground(number: number): Suikoden2Ground | null {
        const known = this.grounds.get(number);
        if (known !== undefined) return known;
        const at = this.file.findPointer(this.file.pointer(this.root + 8) + 4 * number);
        const ground = at === null ? null : new Suikoden2Ground(this.file, at);
        this.grounds.set(number, ground);
        return ground;
    }

    /** Every screen with a ground. Several can be on the same one, for another time or another floor of it. */
    screens(): Suikoden2Screen[] {
        const table = this.file.pointer(this.file.pointer(this.root));
        return Array.from({ length: this.screenCount }, (_, number) => number).flatMap(number => {
            const at = table + SCREEN_BYTES * number;
            const ground = this.ground(this.file.u8(at));
            return ground === null ? [] : [{ number, at, ground }];
        });
    }
}
