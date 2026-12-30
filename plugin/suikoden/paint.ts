/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guardNotNull } from '@mabelguide/sdk';
import { HALF_PIXELS, SHEET_PIXELS, TILE_PIXELS, type SuikodenArea, type SuikodenLook, type SuikodenPiece, type SuikodenScreen, type SuikodenSection, type SuikodenThing } from './area.js';

/*
 * A screen as the game draws it when it opens, whole: its ground, what stands on it and what hangs over it, pixel
 * for pixel. People aren't drawn.
 */
const OPAQUE = 0xff000000;
const [SHEETS_PER_PAGE, SHEETS_ACROSS] = [20, 5];

export interface SuikodenPicture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

/** What is seen first and what over it: the game's own numbers, the highest first. */
const DEPTH = { behind: 0x1ff, ground: 0x1fe, middle: 0x100, high: 0xff, top: 0x0a } as const;
const overDepth = ({ flags: { high } }: SuikodenScreen): number => ((high & 0x80) !== 0 ? DEPTH.middle : (high & 8) !== 0 ? DEPTH.behind : DEPTH.top);
const thingDepth = ({ order }: SuikodenThing, { flags: { low } }: SuikodenScreen): number =>
    order === 0 ? ((low & 8) !== 0 ? DEPTH.ground : DEPTH.behind) : order === 1 ? DEPTH.high : order;

const widen = (five: number): number => (five << 3) | (five >> 2);
/** A palette as the picture's own words (red first), 0 for a colour that isn't drawn. */
export const suikodenColours = (words: Uint16Array): Uint32Array =>
    Uint32Array.from(words, w => (w === 0 ? 0 : (OPAQUE | (widen((w >> 10) & 31) << 16) | (widen((w >> 5) & 31) << 8) | widen(w & 31)) >>> 0));

/** Half of each, for the glass and the shadows the console mixes with what is under them. */
export const mixed = (over: number, under: number): number => (OPAQUE | (((over >>> 1) & 0x7f7f7f) + ((under >>> 1) & 0x7f7f7f))) >>> 0;

interface Colours {
    readonly colours: Uint32Array;
    /** Which of them are see-through where a thing is. */
    readonly words: Uint16Array;
}

class Painter {
    readonly out: Uint32Array;
    private readonly palettes = new Map<number, Colours>();

    constructor(private readonly section: SuikodenSection, readonly width: number, readonly height: number) {
        this.out = new Uint32Array(width * height);
    }

    private paletteAt(at: number): Colours {
        const known = this.palettes.get(at);
        if (known) return known;
        const words = this.section.colours(at);
        const palette = { words, colours: suikodenColours(words) };
        this.palettes.set(at, palette);
        return palette;
    }

    private put(at: number, { colours, words }: Colours, index: number, isGlassy: boolean): void {
        const colour = colours[index] ?? 0;
        if (colour === 0) return;
        this.out[at] = isGlassy && ((words[index] ?? 0) & 0x8000) !== 0 ? mixed(colour, this.out[at] ?? 0) : colour;
    }

    tiles(tiles: Uint16Array, { width, height }: { width: number; height: number }, isGlassy: boolean): void {
        const across = Math.min(width, this.width / TILE_PIXELS);
        const down = Math.min(height, this.height / TILE_PIXELS);
        for (let row = 0; row < down; row++) for (let column = 0; column < across; column++) this.tile(tiles[row * width + column] ?? 0, column * TILE_PIXELS, row * TILE_PIXELS, isGlassy);
    }

    private tile(code: number, left: number, top: number, isGlassy: boolean): void {
        const { section } = this;
        const [number, tile] = [code >> 6, code & 63];
        const sheet = section.groundSheet(number);
        if (sheet === null) return;
        const at = section.groundPalette(section.tilePalettes(number)[tile] ?? 0);
        guardNotNull(at, () => `${section.file.name}: a tile with no colours`);
        const palette = this.paletteAt(at);
        const from = (tile >> 3) * TILE_PIXELS * SHEET_PIXELS + (tile & 7) * TILE_PIXELS;
        for (let y = 0; y < TILE_PIXELS; y++) {
            const [line, spot] = [from + y * SHEET_PIXELS, (top + y) * this.width + left];
            for (let x = 0; x < TILE_PIXELS; x++) this.put(spot + x, palette, sheet[line + x] ?? 0, isGlassy);
        }
    }

    thing({ x, y }: SuikodenThing, { pieces, anchorX, anchorY, isGlassy }: SuikodenLook): void {
        for (const piece of pieces) this.piece(piece, x * HALF_PIXELS + piece.left - anchorX, y * HALF_PIXELS + piece.top - anchorY, isGlassy);
    }

    /** A piece can run on from its sheet into the one that lies beside or below it in the console's picture memory. */
    private piece(piece: SuikodenPiece, left: number, top: number, isGlassy: boolean): void {
        const { section } = this;
        const own = section.thingPalette(piece.palette);
        if (own === null) return;
        const palette = this.paletteAt(own);
        const slot = section.sheetCount + piece.sheet;
        const [page, place] = [Math.floor(slot / SHEETS_PER_PAGE), slot % SHEETS_PER_PAGE];
        const [column, row] = [page * SHEETS_ACROSS + (place % SHEETS_ACROSS), Math.floor(place / SHEETS_ACROSS)];
        const sheetWith = (u: number, v: number): Uint8Array | null => {
            const [c, r] = [column + (u >> 7), (row & 2) + (((row & 1) + (v >> 7)) & 1)];
            return section.thingSheet(Math.floor(c / SHEETS_ACROSS) * SHEETS_PER_PAGE + r * SHEETS_ACROSS + (c % SHEETS_ACROSS) - section.sheetCount);
        };
        for (let y = 0; y < piece.height; y++) {
            const to = top + y;
            if (to < 0 || to >= this.height) continue;
            const v = (piece.v + (piece.flipY ? piece.height - 1 - y : y)) & 255;
            const sheets = [sheetWith(0, v), piece.u + piece.width > SHEET_PIXELS ? sheetWith(SHEET_PIXELS, v) : null];
            const line = (v & 127) * SHEET_PIXELS;
            for (let x = Math.max(0, 0 - left); x < piece.width && left + x < this.width; x++) {
                const u = (piece.u + (piece.flipX ? piece.width - 1 - x : x)) & 255;
                this.put(to * this.width + left + x, palette, sheets[u >> 7]?.[line + (u & 127)] ?? 0, isGlassy);
            }
        }
    }
}

export function paintSuikodenScreen(area: SuikodenArea, screen: SuikodenScreen): SuikodenPicture {
    const { section } = screen;
    const painter = new Painter(section, section.width * TILE_PIXELS, section.height * TILE_PIXELS);
    const layers: { depth: number; paint: () => void }[] = [];
    const ground = section.tiles('ground');
    if (ground) layers.push({ depth: DEPTH.ground, paint: () => painter.tiles(ground, section, false) });
    const size = area.overSize(screen);
    const over = section.tiles('over', size);
    if (over) layers.push({ depth: overDepth(screen), paint: () => painter.tiles(over, size, true) });
    for (const thing of section.things()) layers.push({ depth: thingDepth(thing, screen), paint: () => painter.thing(thing, section.look(thing.kind)) });
    for (const { paint } of layers.sort((a, b) => b.depth - a.depth)) paint();
    return { width: painter.width, height: painter.height, pixels: new Uint8Array(painter.out.buffer) };
}
