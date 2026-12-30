import { guard } from '@mabelguide/sdk';
import { OFFSETS } from './decomp-addresses.js';
import { emptyVram, hasVramBlock, loadVramBlock, putColour, VRAM } from '../psx-vram.js';

/*
 * A field's painted picture: 16x16 tiles, listed in the DAT file (`Ff7Field.tiles`) and cut out of
 * the MIM file's pixels. Both layouts are the Final Fantasy Inside wiki's ("Background tile map",
 * "MIM file structure"); a texture page's and a colour table's bits are the console's own.
 *
 * The picture is the field as it opens, from its first three layers: the ground, what stands in
 * front of people, and the sky behind. Left out: most tiles a script switches (a door that opens, a
 * lamp that blinks), light laid over the picture, and the fourth layer, snow and mist that drift
 * before it.
 */
const TILE = 16;
const TABLE_COLOURS = 256;
const LAYER_1_TILE = 8;
const LAYER_2_TILE = 14;
const LAYER_3_TILE = 10;
const SKY_TILE = 32;
const MOST_OF_IT = 0.6;
/** Follows the runs it speaks of. */
const PAGE_OF_RUNS = 0x7ffe;
const LAYER_END = 0x7fff;
const RECORD = 6;
const GROUP_MASK = 0xfff;
const GROUND_DEPTH = GROUP_MASK + 1;
const SKY_DEPTH = GROUND_DEPTH + 1;
const DEPTH_4BIT = 0;
const DEPTH_8BIT = 1;
const DEPTH_16BIT = 2;

export interface Ff7Tile {
    /** On the picture, whose middle is (0, 0). */
    readonly x: number;
    readonly y: number;
    readonly u: number;
    readonly v: number;
    readonly table: number;
    readonly page: number;
    /** How far back it is drawn, the higher the further; the ground is behind them all. */
    readonly depth: number;
    /** Pixels along each side. */
    readonly size: number;
}

export interface Ff7Picture {
    /** Where the picture's top left is, from the spot the camera looks at. */
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

interface Video {
    readonly words: Uint16Array;
    readonly tables: { readonly x: number; readonly y: number; readonly count: number };
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The unpacked MIM file laid out as the console's video memory: colour tables, then one or two blocks. */
export function readFf7Mim(mim: Uint8Array): Video {
    const words = emptyVram();
    const tables = loadVramBlock(words, mim, 0);
    guard(tables.width === TABLE_COLOURS, `a field's colour tables are ${tables.width} wide, not ${TABLE_COLOURS}`);
    let at = tables.end;
    /* one field's last block ends short on the disc: what isn't there stays clear */
    do at = loadVramBlock(words, mim, at, { mayEndShort: true }).end;
    while (hasVramBlock(mim, at));
    return { words, tables: { x: tables.x, y: tables.y, count: tables.height } };
}

interface Tilemap {
    readonly view: DataView;
    readonly layer1: number;
    readonly pages: number;
    readonly layer2: number;
    readonly layer3: number;
}

function openTilemap(bytes: Uint8Array): Tilemap {
    const start = OFFSETS['FieldTilemap.data'];
    guard(bytes.length >= start, `a field's tiles take ${bytes.length} bytes`);
    const view = viewOf(bytes);
    const layer1 = view.getUint32(OFFSETS['FieldTilemap.layer1Offset'], true);
    const pages = view.getUint32(OFFSETS['FieldTilemap.texturePageOffset'], true);
    const layer2 = view.getUint32(OFFSETS['FieldTilemap.layer2Offset'], true);
    const layer3 = view.getUint32(OFFSETS['FieldTilemap.layer3Offset'], true);
    guard(start <= layer1 && layer1 <= pages && pages <= layer2 && layer2 <= layer3 && layer3 <= bytes.length, `a field's tiles lie at ${[layer1, pages, layer2, layer3].join(', ')} of ${bytes.length}`);
    return { view, layer1, pages, layer2, layer3 };
}

/** x, y, u, v and the colour table: how every layer's tile begins. */
const tileAt = (view: DataView, at: number): Omit<Ff7Tile, 'page' | 'depth' | 'size'> => ({
    x: view.getInt16(at, true),
    y: view.getInt16(at + 2, true),
    u: view.getUint8(at + 4),
    v: view.getUint8(at + 5),
    table: (view.getUint16(at + 6, true) >> 6) & 0xf,
});

interface Run {
    readonly first: number;
    readonly length: number;
    readonly page: number;
}

/**
 * One layer's list of runs, from `start`: which tiles come next, each group of runs closed with the
 * number of the texture page they are cut from. The standing layer's tiles carry their own page, so
 * its list closes no group and gives no run.
 */
function runsAt({ view, layer1, pages, layer2 }: Tilemap, start: number): { readonly runs: Run[]; readonly end: number } {
    const runs: Run[] = [];
    let group: Omit<Run, 'page'>[] = [];
    for (let at = start; ; at += RECORD) {
        guard(at + 2 <= layer1, `a list of tiles has no end, ${runs.length} runs in`);
        const kind = view.getUint16(at, true);
        if (kind === LAYER_END) return { runs, end: at + 2 };
        guard(at + RECORD <= layer1, 'a list of tiles ends inside a run');
        const [first, length] = [view.getUint16(at + 2, true), view.getUint16(at + 4, true)];
        if (kind !== PAGE_OF_RUNS) {
            group.push({ first, length });
            continue;
        }
        guard(pages + 2 * first + 2 <= layer2, `tiles are cut from page ${first} of ${(layer2 - pages) / 2}`);
        const page = view.getUint16(pages + 2 * first, true);
        for (const run of group) runs.push({ ...run, page });
        group = [];
    }
}

/** The ground's tiles. The runs must name every one once and in order, or the list was read wrong. */
function groundTiles({ view, layer1, pages }: Tilemap, runs: readonly Run[]): Ff7Tile[] {
    const count = Math.floor((pages - layer1) / LAYER_1_TILE);
    const tiles: Ff7Tile[] = [];
    for (const { first, length, page } of runs) {
        guard(first === tiles.length && first + length <= count, `the ground's tiles run ${first} to ${first + length}, after ${tiles.length} of ${count}`);
        for (let i = first; i < first + length; i++) tiles.push({ ...tileAt(view, layer1 + i * LAYER_1_TILE), page, depth: GROUND_DEPTH, size: TILE });
    }
    guard(tiles.length === count, `the ground's list gives a page to ${tiles.length} of its ${count} tiles`);
    return tiles;
}

interface Choice {
    readonly tile: Ff7Tile;
    /** The script's switch for it, or 0: always there. */
    readonly switchedBy: number;
    readonly choice: number;
}

const spotOf = ({ x, y }: Ff7Tile): string => `${x},${y}`;

/** Set beside the switch's number on a tile that is light laid over the picture. */
const LIGHT = 0x80;

/**
 * A layer's tiles as a field opens. One a script switches is left out where the picture has
 * something else; where it has nothing, or only the flat colour its painters filled the gap with,
 * the first of the script's choices stands, or there would be a hole.
 */
function asItOpens(all: readonly Choice[], under: readonly Ff7Tile[], isFiller: (tile: Ff7Tile) => boolean = () => false): Ff7Tile[] {
    const always = all.filter(t => t.switchedBy === 0).map(t => t.tile);
    const filler = new Set(under.filter(isFiller).map(spotOf));
    const painted = new Set([...under, ...always].map(spotOf));
    const stands = (t: Choice): boolean => (filler.has(spotOf(t.tile)) ? (t.switchedBy & LIGHT) === 0 : !painted.has(spotOf(t.tile)));
    const bare = all.filter(t => t.switchedBy !== 0 && stands(t));
    const keyOf = (t: Choice): string => `${spotOf(t.tile)} ${t.switchedBy}`;
    const first = new Map<string, number>();
    for (const t of bare) first.set(keyOf(t), Math.min(t.choice, first.get(keyOf(t)) ?? t.choice));
    return [...always, ...bare.filter(t => t.choice === first.get(keyOf(t))).map(t => t.tile)];
}

/** The sky behind the ground, where a field has one, as it lies when the field opens. */
function skyTiles({ view, layer1, pages, layer2, layer3 }: Tilemap, runs: readonly Run[]): Ff7Tile[] {
    /* tiles are numbered through all the layers */
    const before = Math.floor((pages - layer1) / LAYER_1_TILE) + Math.floor((layer3 - layer2) / LAYER_2_TILE);
    const all = runs.flatMap(({ first, length, page }) =>
        Array.from({ length }, (_, i): Choice => {
            const at = layer3 + (first + i - before) * LAYER_3_TILE;
            guard(at >= layer3 && at + LAYER_3_TILE <= view.byteLength, () => `a sky's tile lies at ${at} of ${view.byteLength}`);
            return { tile: { ...tileAt(view, at), page, depth: SKY_DEPTH, size: SKY_TILE }, switchedBy: view.getUint8(at + 8), choice: view.getUint8(at + 9) };
        }),
    );
    return asItOpens(all, []);
}

/** What stands in front of people. */
function standingTiles({ view, layer2, layer3 }: Tilemap, ground: readonly Ff7Tile[], isFiller: (tile: Ff7Tile) => boolean): Ff7Tile[] {
    const all = Array.from({ length: Math.floor((layer3 - layer2) / LAYER_2_TILE) }, (_, i): Choice => {
        const at = layer2 + i * LAYER_2_TILE;
        const tile = { ...tileAt(view, at), page: view.getUint16(at + 8, true), depth: view.getUint16(at + 10, true) & GROUP_MASK, size: TILE };
        return { tile, switchedBy: view.getUint8(at + 12), choice: view.getUint8(at + 13) };
    });
    return asItOpens(all, ground, isFiller);
}

const areaOf = (tiles: readonly Ff7Tile[]): number => {
    const { width, height } = frameOfFf7Tiles(tiles);
    return width * height;
};

/** Whether a sky is as large as the picture, or nearly. A smaller one slides over it as the screen does, and would hang in it as a patch. */
const covers = (sky: readonly Ff7Tile[], picture: readonly Ff7Tile[]): boolean => sky.length > 0 && picture.length > 0 && areaOf(sky) >= MOST_OF_IT * areaOf(picture);

/** The tiles to lay down, the furthest first. `isFiller` tells a tile painted only to fill a gap: it needs the pixels, and changes no frame. */
export function readFf7Tiles(bytes: Uint8Array, isFiller: (tile: Ff7Tile) => boolean = () => false): Ff7Tile[] {
    const map = openTilemap(bytes);
    const forGround = runsAt(map, OFFSETS['FieldTilemap.data']);
    const forStanding = runsAt(map, forGround.end);
    const ground = groundTiles(map, forGround.runs);
    const standing = standingTiles(map, ground, isFiller);
    /* a field with no ground has one tile for it, anywhere */
    const picture = [...(ground.length === 1 && standing.length > 0 ? [] : ground), ...standing];
    const sky = skyTiles(map, runsAt(map, forStanding.end).runs);
    return [...(covers(sky, picture) ? sky : []), ...picture].sort((a, b) => b.depth - a.depth);
}

/** A tile's colour at one of its pixels, as the console holds it; 0 is nothing there. */
function colourOf({ words, tables }: Video, tile: Ff7Tile, x: number, y: number): number {
    const depth = (tile.page >> 7) & 3;
    const row = ((tile.page >> 4) & 1) * 256 + tile.v + y;
    const start = (tile.page & 0xf) * 64;
    const word = (column: number): number => words[row * VRAM.width + start + column] ?? 0;
    if (depth === DEPTH_16BIT) return word(tile.u + x);
    guard(depth === DEPTH_8BIT || depth === DEPTH_4BIT, () => `a field's tile has pixels of a kind no source describes (${depth})`);
    guard(tile.table < tables.count, () => `a field's tile names colour table ${tile.table} of ${tables.count}`);
    const column = tile.u + x;
    const index = depth === DEPTH_8BIT ? (word(column >> 1) >> (8 * (column & 1))) & 0xff : (word(column >> 2) >> (4 * (column & 3))) & 0xf;
    return words[(tables.y + tile.table) * VRAM.width + tables.x + index] ?? 0;
}

const FULL = 31;
/** This many pixels of a flat colour on a tile are a filled gap; fewer are a lamp or a sign. */
const FILLER_PIXELS = 24;

/** A colour no painter mixes: each of red, green and blue full or as good as none, and not black or white. */
function isFlat(colour: number): boolean {
    const parts = [colour & FULL, (colour >> 5) & FULL, (colour >> 10) & FULL];
    return parts.every(p => p <= 1 || p === FULL) && new Set(parts.map(p => p === FULL)).size === 2;
}

function isFillerIn(video: Video, tile: Ff7Tile): boolean {
    let flat = 0;
    for (let y = 0; y < tile.size; y++) for (let x = 0; x < tile.size; x++) if (isFlat(colourOf(video, tile, x, y))) flat++;
    return flat >= FILLER_PIXELS;
}

export type Ff7Frame = Omit<Ff7Picture, 'pixels'>;

/** Where the picture lies: from its tiles alone, so an outline can be framed without the pixels. */
export function frameOfFf7Tiles(all: readonly Ff7Tile[]): Ff7Frame {
    /* a sky reaches past the picture, for it slides */
    const picture = all.filter(t => t.depth !== SKY_DEPTH);
    const tiles = picture.length > 0 ? picture : all;
    const [any] = tiles;
    guard(any !== undefined, 'a field has no picture');
    const edges = tiles.reduce(
        (e, t) => ({ left: Math.min(e.left, t.x), top: Math.min(e.top, t.y), right: Math.max(e.right, t.x + t.size), bottom: Math.max(e.bottom, t.y + t.size) }),
        { left: any.x, top: any.y, right: any.x + any.size, bottom: any.y + any.size },
    );
    return { left: edges.left, top: edges.top, width: edges.right - edges.left, height: edges.bottom - edges.top };
}

/** The picture, one pixel to one of the game's; what no tile covers is left clear. */
export function paintFf7Field(tileList: Uint8Array, mim: Uint8Array): Ff7Picture {
    const video = readFf7Mim(mim);
    const tiles = readFf7Tiles(tileList, tile => isFillerIn(video, tile));
    const frame = frameOfFf7Tiles(tiles);
    const pixels = new Uint8Array(4 * frame.width * frame.height);
    const paint = (tile: Ff7Tile, x: number, y: number): void => {
        const [right, down] = [tile.x - frame.left + x, tile.y - frame.top + y];
        if (right < 0 || down < 0 || right >= frame.width || down >= frame.height) return;
        const at = 4 * (down * frame.width + right);
        const colour = colourOf(video, tile, x, y);
        if (colour !== 0) putColour(pixels, at, colour);
        /* nothing here on any tile so far: the game's screen is black behind them */
        else pixels[at + 3] = 255;
    };
    for (const tile of tiles) for (let y = 0; y < tile.size; y++) for (let x = 0; x < tile.size; x++) paint(tile, x, y);
    return { ...frame, pixels };
}
