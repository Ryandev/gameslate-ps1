/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guard } from '@mabelguide/sdk';
import { Overlay } from './overlay.js';

/*
 * One of the game's places as it lies on the disc: a file with its screens, the ground each stands on, what stands
 * on it and the scripts. Every number here is in the file's own terms: a tile is 16 pixels, and the game counts
 * steps in halves of one.
 */
const AREA_BASE = 0x80010000;
export const TILE_PIXELS = 16;
export const HALF_PIXELS = 8;
export const SHEET_PIXELS = 128;
const [SCREEN_BYTES, THING_BYTES, PIECE_BYTES, PALETTE_BYTES] = [16, 5, 8, 512];
const [MOST_SCREENS, MOST_THINGS, MOST_KINDS, MOST_TILES] = [256, 1024, 32, 256];

export interface SuikodenScreen {
    readonly number: number;
    /** Where the screen's own record is; its things' scripts start from it. */
    readonly at: number;
    readonly section: SuikodenSection;
    readonly flags: { readonly low: number; readonly high: number };
}

/** A thing that stands on the ground: a house, a tree, a chest. */
export interface SuikodenThing {
    readonly number: number;
    readonly x: number;
    readonly y: number;
    readonly kind: number;
    /** What it is drawn over or under. */
    readonly order: number;
    /** 0 on the ground; more on a bridge or a stair. */
    readonly level: number;
}

/** One of the pieces a thing is put together from. */
export interface SuikodenPiece {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
    readonly sheet: number;
    readonly u: number;
    readonly v: number;
    readonly palette: number;
    readonly flipX: boolean;
    readonly flipY: boolean;
}

export interface SuikodenLook {
    readonly pieces: readonly SuikodenPiece[];
    readonly anchorX: number;
    readonly anchorY: number;
    readonly isGlassy: boolean;
    /** In halves of a tile. */
    readonly width: number;
    readonly height: number;
    /** For each half: 1 it stands in the way, 2 it can be walked on. */
    readonly mask: Uint8Array;
}

export class SuikodenSection {
    readonly width: number;
    readonly height: number;
    readonly sheetCount: number;
    readonly paletteCount: number;
    private readonly sheets = new Map<number, Uint8Array>();
    private readonly looks = new Map<number, SuikodenLook>();
    private away: ReadonlySet<number> = new Set();

    constructor(readonly file: Overlay, readonly at: number) {
        [this.width, this.height] = [file.u16(at), file.u16(at + 2)];
        [this.sheetCount, this.paletteCount] = [file.u8(at + 4), file.u8(at + 5)];
        guard(this.width > 0 && this.width <= MOST_TILES && this.height > 0 && this.height <= MOST_TILES, () => `${file.name}: a screen of ${this.width} by ${this.height} tiles`);
    }

    private sheetAt(from: number | null): Uint8Array | null {
        if (from === null) return null;
        const known = this.sheets.get(from);
        if (known) return known;
        const sheet = this.file.unpack(from, SHEET_PIXELS * SHEET_PIXELS);
        this.sheets.set(from, sheet);
        return sheet;
    }

    /** One of the ground's sheets of 64 tiles, a byte a pixel. */
    groundSheet(number: number): Uint8Array | null {
        return number < this.sheetCount ? this.sheetAt(this.file.findPointer(this.file.pointer(this.at + 8) + 4 * number)) : null;
    }

    groundPalette(number: number): number | null {
        return number < this.paletteCount ? this.file.findPointer(this.file.pointer(this.at + 0xc) + 4 * number) : null;
    }

    /** Which palette each of a sheet's 64 tiles is in. */
    tilePalettes(sheet: number): Uint8Array {
        return this.file.take(this.file.pointer(this.file.pointer(this.at + 0x10) + 4 * sheet), 64);
    }

    /** The ground's tiles, a row at a time; the second is what is drawn over it. */
    tiles(layer: 'ground' | 'over', { width, height }: { width: number; height: number } = this): Uint16Array | null {
        const from = this.file.findPointer(this.at + (layer === 'ground' ? 0x14 : 0x18));
        if (from === null) return null;
        return Uint16Array.from({ length: width * height }, (_, i) => this.file.u16(from + 2 * i));
    }

    /** Whether a half of a tile can't be stood on. */
    isSolid(tile: number, halfX: number, halfY: number): boolean {
        const pair = this.file.u8(this.file.pointer(this.at + 0x30) + (tile >> 1));
        return (((tile & 1) === 0 ? pair >> 4 : pair & 0xf) >> ((halfY & 1) * 2 + (halfX & 1)) & 1) === 1;
    }

    /** Things that aren't there when somebody comes: they are neither drawn nor in the way. */
    takeAway(numbers: ReadonlySet<number>): void {
        this.away = numbers;
    }

    things(): SuikodenThing[] {
        const { file } = this;
        const [count, from] = [file.u16(this.at + 0x24), file.findPointer(this.at + 0x28)];
        if (count === 0 || from === null) return [];
        guard(count <= MOST_THINGS, () => `${file.name}: ${count} things on one screen`);
        return Array.from({ length: count }, (_, number) => {
            const at = from + THING_BYTES * number;
            return { number, x: file.u8(at), y: file.u8(at + 1), kind: file.u8(at + 2), order: file.u8(at + 3), level: file.u8(at + 4) };
        }).filter(thing => !this.away.has(thing.number));
    }

    /** The sets of pictures for what stands on the ground; people have others, of 32 colours. */
    private sets(): number[] {
        const [count, from] = [this.file.u32(this.at + 0x1c), this.file.findPointer(this.at + 0x20)];
        guard(count <= MOST_KINDS, () => `${this.file.name}: ${count} sets of pictures`);
        if (from === null) return [];
        return Array.from({ length: count }, (_, i) => this.file.findPointer(from + 4 * i)).filter(at => at !== null);
    }

    private ofThings<T>(count: 4 | 5, table: 8 | 0xc, number: number, read: (at: number) => T): T | null {
        const { file } = this;
        for (const set of this.sets().filter(at => (file.u8(at + 5) & 0xc0) === 0).reverse()) {
            if (number >= file.u8(set + count)) continue;
            const list = file.findPointer(set + table);
            const at = list === null ? null : file.findPointer(list + 4 * number);
            if (at !== null) return read(at);
        }
        return null;
    }

    thingSheet(number: number): Uint8Array | null {
        return number < 0 ? this.groundSheet(this.sheetCount + number) : this.ofThings(4, 8, number, at => this.sheetAt(at));
    }

    /** Where the colours of a thing's palette are. */
    thingPalette(number: number): number | null {
        return this.ofThings(5, 0xc, number, at => at);
    }

    colours(palette: number): Uint16Array {
        this.file.take(palette, PALETTE_BYTES);
        return Uint16Array.from({ length: PALETTE_BYTES / 2 }, (_, i) => this.file.u16(palette + 2 * i));
    }

    /** How a kind of thing looks as the screen opens. */
    look(kind: number): SuikodenLook {
        const known = this.looks.get(kind);
        if (known) return known;
        const { file } = this;
        const set = this.sets()[0];
        guard(set !== undefined, () => `${file.name}: things with no pictures`);
        const shown = file.pointer(file.pointer(set + 0x14) + 4 * kind);
        const sheet = file.pointer(file.pointer(set + 0x10) + 4 * file.u8(shown + 4));
        const count = file.u8(sheet);
        const [width, height] = [file.u8(sheet + 2) >> 3, file.u8(sheet + 3) >> 3];
        const look: SuikodenLook = {
            pieces: Array.from({ length: count }, (_, i) => {
                const at = sheet + 8 + PIECE_BYTES * i;
                const [spot, turned] = [file.u8(at + 3), file.u8(at + 7)];
                return {
                    left: file.u8(at), top: file.u8(at + 1), sheet: file.u8(at + 2), u: (spot & 15) * 8, v: (spot >> 4) * 8,
                    width: file.u8(at + 4), height: file.u8(at + 5), palette: file.u8(at + 6), flipX: (turned & 2) !== 0, flipY: (turned & 1) !== 0,
                };
            }),
            anchorX: file.u8(sheet + 4),
            anchorY: file.u8(sheet + 5),
            isGlassy: (file.u8(shown + 1) & 4) !== 0,
            width,
            height,
            mask: file.take(sheet + 8 + PIECE_BYTES * count, width * height),
        };
        this.looks.set(kind, look);
        return look;
    }
}

export class SuikodenArea {
    readonly file: Overlay;
    private readonly root: number;
    private readonly sections = new Map<number, SuikodenSection | null>();

    constructor(name: string, bytes: Uint8Array) {
        this.file = new Overlay(name, bytes, AREA_BASE);
        this.root = this.file.pointer(0);
    }

    get screenTable(): number {
        return this.file.pointer(this.root + 8);
    }

    /** The texts any screen of the place can show. */
    get textTable(): number | null {
        return this.file.findPointer(this.root + 0x14);
    }

    section(number: number): SuikodenSection | null {
        const known = this.sections.get(number);
        if (known !== undefined) return known;
        const at = this.file.findPointer(this.file.pointer(this.root + 4) + 4 * number);
        const section = at === null ? null : new SuikodenSection(this.file, at);
        this.sections.set(number, section);
        return section;
    }

    /**
     * How many screens there are, which the file doesn't say: their table ends where the first thing it points at,
     * or the texts, begin. An empty screen can stand between two others.
     */
    get screenCount(): number {
        const { file, screenTable: from } = this;
        let end = this.textTable !== null && this.textTable > from ? this.textTable : file.bytes.length;
        let count = 0;
        for (let i = 0; i < MOST_SCREENS && from + SCREEN_BYTES * (i + 1) <= end; i++) {
            const at = from + SCREEN_BYTES * i;
            const [things, texts] = [file.findPointer(at), file.findPointer(at + 0xc)];
            if (things !== null) count = i + 1;
            else if (file.u32(at) !== 0 || file.u8(at + 4) !== 0) break;
            for (const pointed of [things, texts]) if (pointed !== null && pointed > from && pointed < end) end = pointed;
        }
        return count;
    }

    /** Every screen with ground of its own. */
    screens(): SuikodenScreen[] {
        const { file, screenTable } = this;
        return Array.from({ length: this.screenCount }, (_, number) => number).flatMap(number => {
            const at = screenTable + SCREEN_BYTES * number;
            if (file.findPointer(at) === null) return [];
            const section = this.section(file.u8(at + 5));
            return section?.tiles('ground') ? [{ number, at, section, flags: { low: file.u8(at + 7), high: file.u8(at + 8) } }] : [];
        });
    }

    /** The size of what is drawn over a screen: it can be another screen's ground, with a size of its own. */
    overSize({ at, section }: SuikodenScreen): { width: number; height: number } {
        const other = this.section(this.file.u8(at + 9));
        const [over, ground] = [this.file.findPointer(section.at + 0x18), other && this.file.findPointer(other.at + 0x14)];
        return other && over !== null && over === ground ? other : section;
    }
}
