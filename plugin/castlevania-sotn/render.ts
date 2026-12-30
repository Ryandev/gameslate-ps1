import { extent } from '@mabelguide/sdk';
import { VIEW_WIDTH } from '../topdown.js';
import { SOTN_STAGE_OVERLAY_ADDR } from './addresses.js';
import { psxBlend, PsxGpu, PsxGpuError, VRAM_H, VRAM_W, type PsxVram } from '../psx-gpu.js';
import type { SotnFit } from './map.js';
import { SOTN_CAMERA_DOWN, SOTN_ORDER_SLOTS, SOTN_SCREEN_ROWS, type SotnObjectScreen, type SotnRoomObjects, type SotnStageObjects } from './objects.js';
import { SOTN_CELL_PX, SOTN_TILE_PX, type SotnLayerRef, type SotnParsedRoom, type SotnParsedZone } from './stage.js';

/*
 * A zone's rooms drawn as the game draws them, from the player's disc: each room's background
 * and foreground tile layers (sotn-decomp `dra/4CE2C.c`, read for the formats only), laid on the
 * castle's pixel grid so the picture lines up with the zone's floorplan, its pins and the player.
 *
 * - The tiles' pixels and colour tables are where the game puts them in video memory: a stage's
 *   `F_<STAGE>.BIN` fills x 0x200..0x3FF, y 0..0xFF in 32 strips of 32x128 halfwords (the CD
 *   loader's strip table, `cd.c` `D_800AC998`), its colour tables at y 0xF0..0xFF among them;
 *   `BIN/F_GAME.BIN` fills the same columns at y 0x100..0x1FF (save rooms' and passages' shared
 *   tiles) and its 33rd strip the colour tables at x 0, y 0xF0 (`D_800AC958`).
 * - A tile `t` of a layer is drawn from texture page `gfxPage[t] + 8`, at u = gfxIndex[t] << 4,
 *   v = gfxIndex[t] & 0xF0, in colour table `clut[t]` (+ 0x100 when the layer's flags carry
 *   `LAYER_CLUT_ALT`); tile 0 and colour 0x0000 are empty.
 * - The inverted castle's stages are their own files, their layouts and tile pictures already
 *   turned over, so they're drawn the same way (RNZ0 room 16 is NZ0 room 16 rotated half a turn).
 * - A background scrolls slower than the room in play; on the map it's laid from the room's
 *   corner, repeated to fill the room. One the game holds still on the screen (a sky) need not join
 *   its own next copy: where it doesn't, every other copy is turned left to right, and up the Castle
 *   Entrance's tall rooms upside down, so they meet.
 * - Doors, candles, lifts and other objects aren't tiles: `objects.ts` has the game's own code
 *   draw them, and they're laid among the tiles as the game orders them.
 */

const STRIP_BYTES = 0x2000;
const STRIP_W = 0x20;
const STRIP_H = 0x80;
/* `cd.c` `D_800AC998` and `D_800AC958`: the same x for each strip of a 0x40000-byte chunk */
const STRIP_X = [
    0x200, 0x220, 0x200, 0x220, 0x240, 0x260, 0x240, 0x260, 0x280, 0x2a0, 0x280, 0x2a0, 0x2c0,
    0x2e0, 0x2c0, 0x2e0, 0x300, 0x320, 0x300, 0x320, 0x340, 0x360, 0x340, 0x360, 0x380, 0x3a0,
    0x380, 0x3a0, 0x3c0, 0x3e0, 0x3c0, 0x3e0,
] as const;
const STAGE_STRIPS = STRIP_X.length;
/* F_GAME.BIN: strip 0x1A is loaded a row lower and a row shorter; strip 0x20 is colour tables */
const GAME_SHORT_STRIP = 0x1a;
const GAME_CLUT_STRIP = 0x20;
const GAME_Y = 0x100;
const CLUT_ROW = 0xf0;
const STAGE_CLUT_X = 0x200;

const LAYER_SHOW = 0x1;
const LAYER_TPAGE_ID = 0x60;
const LAYER_SEMI_TRANS = 0x80;
const LAYER_TPAGE_ALT = 0x100;
const LAYER_CLUT_ALT = 0x200;
const TPAGE_BASE = 8;
const CELL_TILES = SOTN_CELL_PX / SOTN_TILE_PX;

/** Halfwords of the PlayStation's video memory, 1024 x 512, as a stage loads it. */
export type SotnVram = PsxVram;

function loadRect(vram: SotnVram, src: Uint8Array, at: number, x: number, y: number, w: number, h: number): void {
    if (at + w * h * 2 > src.length) throw new RangeError(`video memory strip at 0x${at.toString(16)} past the file's end`);
    for (let r = 0; r < h; r++) {
        const row = (y + r) * VRAM_W + x;
        const from = at + r * w * 2;
        for (let c = 0; c < w; c++) vram[row + c] = (src[from + c * 2] ?? 0) | ((src[from + c * 2 + 1] ?? 0) << 8);
    }
}

const stripY = (n: number): number => ((n << 6) & 0x80);

/** Video memory as the game holds it in a stage: `F_GAME.BIN`, then the stage's `F_<STAGE>.BIN`. */
export function sotnStageVram(stageChr: Uint8Array, gameChr: Uint8Array): SotnVram {
    if (stageChr.length < STAGE_STRIPS * STRIP_BYTES) throw new RangeError(`stage tiles are ${stageChr.length} bytes, not ${STAGE_STRIPS * STRIP_BYTES}`);
    const vram = sotnGameVram(gameChr);
    loadChrStrips(vram, stageChr);
    return vram;
}

/** Video memory holding `F_GAME.BIN` alone: the HUD, shared tiles and their colour tables. */
export function sotnGameVram(gameChr: Uint8Array): SotnVram {
    if (gameChr.length < (GAME_CLUT_STRIP + 1) * STRIP_BYTES) throw new RangeError(`F_GAME.BIN is ${gameChr.length} bytes, short of its colour tables`);
    const vram = new Uint16Array(VRAM_W * VRAM_H);
    STRIP_X.forEach((x, n) => {
        const at = n * STRIP_BYTES;
        if (n === GAME_SHORT_STRIP) loadRect(vram, gameChr, at, x, GAME_Y + stripY(n) + 1, STRIP_W, STRIP_H - 1);
        else loadRect(vram, gameChr, at, x, GAME_Y + stripY(n), STRIP_W, STRIP_H);
    });
    loadRect(vram, gameChr, GAME_CLUT_STRIP * STRIP_BYTES, 0, CLUT_ROW, 0x100, 0x10);
    return vram;
}

function loadChrStrips(vram: SotnVram, chr: Uint8Array): void {
    STRIP_X.forEach((x, n) => loadRect(vram, chr, n * STRIP_BYTES, x, stripY(n), STRIP_W, STRIP_H));
}

/** Video memory holding one 0x40000-byte chunk of 32 strips, as `cd.c` loads a stage's or the title's. */
export function sotnChrVram(chr: Uint8Array): SotnVram {
    if (chr.length < STAGE_STRIPS * STRIP_BYTES) throw new RangeError(`tiles are ${chr.length} bytes, not ${STAGE_STRIPS * STRIP_BYTES}`);
    const vram = new Uint16Array(VRAM_W * VRAM_H);
    loadChrStrips(vram, chr);
    return vram;
}

/** The halfword at (`x`, `y`) of video memory. */
export function sotnVramWord(vram: SotnVram, x: number, y: number): number {
    const word = x >= 0 && x < VRAM_W && y >= 0 && y < VRAM_H ? vram[y * VRAM_W + x] : undefined;
    if (word === undefined) throw new RangeError(`(0x${x.toString(16)}, 0x${y.toString(16)}) is outside video memory`);
    return word;
}

/** A picture of `width` x `height` RGBA pixels. */
export interface SotnImage {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

/* One tile layer's tables, read from its stage's overlay. */
interface LayerTables {
    readonly ref: SotnLayerRef;
    readonly bin: Uint8Array;
    readonly view: DataView;
    readonly page: number;
    readonly index: number;
    readonly clut: number;
    readonly tilesW: number;
    readonly tilesH: number;
}

function layerTables(bin: Uint8Array, ref: SotnLayerRef): LayerTables {
    const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    const ptr = (at: number): number => {
        if (at < 0 || at + 4 > bin.length) throw new RangeError(`tile definition at 0x${at.toString(16)} outside the overlay`);
        return view.getUint32(at, true) - SOTN_STAGE_OVERLAY_ADDR;
    };
    const tilesW = (ref.right - ref.left + 1) * 16;
    const tilesH = (ref.bottom - ref.top + 1) * 16;
    if (ref.layoutOff < 0 || ref.layoutOff + tilesW * tilesH * 2 > bin.length) throw new RangeError(`layout at 0x${ref.layoutOff.toString(16)} outside the overlay`);
    return {
        ref,
        bin,
        view,
        page: ptr(ref.tileDefOff),
        index: ptr(ref.tileDefOff + 4),
        clut: ptr(ref.tileDefOff + 8),
        tilesW,
        tilesH,
    };
}

function tableByte(t: LayerTables, table: number, tile: number): number {
    const b = t.bin[table + tile];
    if (b === undefined) throw new RangeError(`tile ${tile}'s entry past the overlay's end`);
    return b;
}

/* a part of a room, in tiles from its corner: the right and bottom ones outside it */
interface TileBox {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}

interface TilePlace {
    readonly tile: number;
    /** in tiles from the room's corner */
    readonly x: number;
    readonly y: number;
    /** drawn turned left to right */
    readonly flipped: boolean;
    /** drawn turned upside down */
    readonly upended: boolean;
}

/*
 * How a layer fills its room: laid once where it lies, repeated, or repeated with every other copy
 * turned; up a tall room too, from the end that is whole, when the picture is cut off at the other.
 */
type LayerFill = 'once' | 'repeated' | 'mirrored' | 'mirrored from below' | 'mirrored from above';

/* the row of a layer that a row of its room shows; `fromEnd` counts from the end the first copy lies at */
function foldedRow(fill: LayerFill, y: number, rows: { readonly room: number; readonly layer: number }): { row: number; upended: boolean } {
    if (fill !== 'mirrored from below' && fill !== 'mirrored from above') return { row: y % rows.layer, upended: false };
    /* the blank row past the cut is in none of the copies */
    const kept = rows.layer - 1;
    const below = fill === 'mirrored from below';
    const fromEnd = below ? rows.room - 1 - y : y;
    const upended = Math.floor(fromEnd / kept) % 2 === 1;
    const along = upended ? kept - 1 - (fromEnd % kept) : fromEnd % kept;
    return { row: below ? rows.layer - 1 - along : along, upended };
}

/** The tiles of a layer that lie in `box`, each at its place in the room. */
function layerTiles(room: SotnParsedRoom, t: LayerTables, fill: LayerFill, box: TileBox): TilePlace[] {
    const { flags } = t.ref;
    if ((flags & LAYER_SHOW) === 0) return [];
    /* 8-bit texture pages: no layer on the US disc has them, so none is drawn as 4-bit by mistake */
    if ((flags & LAYER_TPAGE_ALT) !== 0) throw new Error(`room ${room.roomIndex}: a layer of 8-bit tiles (flags 0x${flags.toString(16)})`);
    /* A foreground layout lies at its own rect (the game sets `g_Tilemap.left/top` from it), which
     * may span more cells than its room, or, in the US disc's two castle entrances' first rooms,
     * fewer: the room's cells outside it have no tiles (the floorplan reads them alike, stage.ts) */
    const repeat = fill !== 'once';
    const subX = repeat ? 0 : (room.left - t.ref.left) * CELL_TILES;
    const subY = repeat ? 0 : (room.top - t.ref.top) * CELL_TILES;
    const rows = { room: (room.bottom - room.top + 1) * CELL_TILES, layer: t.tilesH };
    const out: TilePlace[] = [];
    for (let y = box.top; y < box.bottom; y++) {
        const { row: ly, upended } = repeat ? foldedRow(fill, y, rows) : { row: subY + y, upended: false };
        for (let x = box.left; x < box.right; x++) {
            const flipped = repeat && fill !== 'repeated' && Math.floor(x / t.tilesW) % 2 === 1;
            const across = repeat ? x % t.tilesW : subX + x;
            const lx = flipped ? t.tilesW - 1 - across : across;
            if (lx < 0 || ly < 0 || lx >= t.tilesW || ly >= t.tilesH) continue;
            const tile = t.view.getUint16(t.ref.layoutOff + (ly * t.tilesW + lx) * 2, true);
            if (tile !== 0) out.push({ tile, x, y, flipped, upended });
        }
    }
    return out;
}

/* where a colour table lies in video memory: where the disc's are loaded, or where an object moved it */
function clutPlace(clut: number, moved: Uint16Array | null): number {
    const id = moved?.[clut];
    if (id !== undefined) return ((id >> 6) & 511) * VRAM_W + (id & 63) * 16;
    return (CLUT_ROW + ((clut & 0xff) >> 4)) * VRAM_W + ((clut & 0x100) !== 0 ? 0 : STAGE_CLUT_X) + (clut & 15) * 16;
}

/** Draws one tile of a layer on a room's picture. */
function drawTile(out: SotnImage, t: LayerTables, vram: SotnVram, { tile, x, y, flipped, upended }: TilePlace, cluts: Uint16Array | null = null): void {
    const { flags } = t.ref;
    const { pixels } = out;
    const semi = (flags & LAYER_SEMI_TRANS) !== 0;
    const mode = (flags & LAYER_TPAGE_ID) >> 5;
    const tpage = tableByte(t, t.page, tile) + TPAGE_BASE;
    const gfx = tableByte(t, t.index, tile);
    const clut = tableByte(t, t.clut, tile) + ((flags & LAYER_CLUT_ALT) !== 0 ? 0x100 : 0);
    const u0 = (gfx << 4) & 0xff;
    const texelRow = ((tpage & 16) !== 0 ? 256 : 0) + (gfx & 0xf0);
    const pageX = (tpage & 15) * 64;
    const clutAt = clutPlace(clut, cluts);
    for (let py = 0; py < SOTN_TILE_PX; py++) {
        const rowAt = (texelRow + (upended ? SOTN_TILE_PX - 1 - py : py)) * VRAM_W + pageX;
        let o = ((y * SOTN_TILE_PX + py) * out.width + x * SOTN_TILE_PX) * 4;
        for (let px = 0; px < SOTN_TILE_PX; px++, o += 4) {
            const u = u0 + (flipped ? SOTN_TILE_PX - 1 - px : px);
            const word = vram[rowAt + (u >> 2)] ?? 0;
            const colour = vram[clutAt + ((word >> ((u & 3) * 4)) & 15)] ?? 0;
            if (colour === 0) continue;
            const r = (colour & 31) << 3;
            const g = ((colour >> 5) & 31) << 3;
            const b = ((colour >> 10) & 31) << 3;
            if (semi && (colour & 0x8000) !== 0) {
                pixels[o] = psxBlend(mode, pixels[o] ?? 0, r);
                pixels[o + 1] = psxBlend(mode, pixels[o + 1] ?? 0, g);
                pixels[o + 2] = psxBlend(mode, pixels[o + 2] ?? 0, b);
            } else {
                pixels[o] = r;
                pixels[o + 1] = g;
                pixels[o + 2] = b;
            }
        }
    }
}

/* `ref.params` of a background the game holds still on the screen (`func_800F0940`, dra/5087C.c) */
const SCROLL_NONE = 0;

/** How far apart two pixels are, by where they start: their colours' differences, added up. */
function pixelsApart(a: Uint8Array, atA: number, b: Uint8Array, atB: number): number {
    let sum = 0;
    for (let c = 0; c < 3; c++) sum += Math.abs((a[atA + c] ?? 0) - (b[atB + c] ?? 0));
    return sum;
}

function columnsApart({ width, height, pixels }: SotnImage, a: number, b: number): number {
    let sum = 0;
    for (let row = 0; row < height; row++) sum += pixelsApart(pixels, (row * width + a) * 4, pixels, (row * width + b) * 4);
    return sum;
}

/*
 * The Castle Entrance's clouds, cut off flat behind one edge of the game's screen: the end of its tall
 * rooms, where the ground is, that the first copy lies at, the cut away from it. Olrox's Quarters' sky is
 * cut too, but its clouds make a pattern turned upside down, so it's named here for neither castle.
 */
const SKY_WHOLE_AT: Readonly<Record<string, 'below' | 'above'>> = { NP3: 'below', RNO3: 'above' };

/*
 * A background is turned every other copy when the game never shows two side by side (one screen wide,
 * and still) and its own edges are further apart than any two columns within it.
 */
function backgroundFill(room: SotnParsedRoom, ref: SotnLayerRef, bin: Uint8Array, vram: SotnVram): LayerFill {
    const t = layerTables(bin, ref);
    const whole = room.bottom > room.top ? SKY_WHOLE_AT[room.stageDir] : undefined;
    if (ref.params !== SCROLL_NONE || t.tilesW !== CELL_TILES || (room.right === room.left && !whole)) return 'repeated';
    const one = blackRoom({ left: 0, right: 0, top: 0, bottom: ref.bottom - ref.top });
    for (const place of layerTiles(room, t, 'repeated', { left: 0, top: 0, right: t.tilesW, bottom: t.tilesH })) drawTile(one, t, vram, place);
    const seam = columnsApart(one, one.width - 1, 0);
    for (let x = 1; x < one.width; x++) if (columnsApart(one, x - 1, x) >= seam) return 'repeated';
    return whole ? `mirrored from ${whole}` : 'mirrored';
}

/* a room's picture before anything is drawn: black, as the game's screen is */
function blackRoom(room: Pick<SotnParsedRoom, 'left' | 'top' | 'right' | 'bottom'>): SotnImage {
    const width = (room.right - room.left + 1) * SOTN_CELL_PX;
    const height = (room.bottom - room.top + 1) * SOTN_CELL_PX;
    const pixels = new Uint8Array(width * height * 4);
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
    return { width, height, pixels };
}

/**
 * A room as the game draws it, at one pixel a castle pixel: black where nothing is, as the game's
 * screen is, then its layers from the back (lowest `zPriority`) forward, and, with `objects`, what
 * the game places in it among them (objects.ts).
 */
export function renderSotnRoom(
    room: SotnParsedRoom,
    bin: Uint8Array,
    vram: SotnVram,
    objects?: SotnRoomObjects,
): SotnImage {
    /* every room on the US disc has a foreground: one without is a misread, not an empty room */
    if (!room.fg) throw new Error(`room ${room.roomIndex} (${room.stageDir}) has no foreground layer`);
    const out = blackRoom(room);
    const bgFill = room.bg ? backgroundFill(room, room.bg, bin, vram) : 'repeated';
    if (objects) {
        drawScreens(out, room, objects, bgFill);
        return out;
    }
    const whole = { left: 0, top: 0, right: out.width / SOTN_TILE_PX, bottom: out.height / SOTN_TILE_PX };
    const layers: Array<{ ref: SotnLayerRef; fill: LayerFill }> = [...(room.bg ? [{ ref: room.bg, fill: bgFill }] : []), { ref: room.fg, fill: 'once' }];
    layers.sort((a, b) => a.ref.zPriority - b.ref.zPriority);
    for (const { ref, fill } of layers) {
        const t = layerTables(bin, ref);
        for (const place of layerTiles(room, t, fill, whole)) drawTile(out, t, vram, place);
    }
    return out;
}

/** What an object sets for its whole room once met: the colour behind it, and the tiles' colour tables. */
type RoomLook = Pick<SotnObjectScreen, 'clear' | 'cluts'>;

/*
 * Every screen of a room. An object that sets the room's look (Olrox's Quarters' night, the Castle
 * Entrance's stormy sky) stands on some screens only, so those drawn before it are drawn again.
 */
function drawScreens(out: SotnImage, room: SotnParsedRoom, objects: SotnRoomObjects, bgFill: LayerFill): void {
    let look: RoomLook = { clear: null, cluts: null };
    const drawn: Array<{ corner: { x: number; y: number }; look: RoomLook }> = [];
    for (let y = 0; y < out.height; y += SOTN_CELL_PX)
        for (let x = 0; x < out.width; x += SOTN_CELL_PX) {
            const screen = objects.screen(x, y);
            if ((!look.clear && screen.clear) || (!look.cluts && screen.cluts))
                look = { clear: look.clear ?? screen.clear, cluts: look.cluts ?? screen.cluts };
            drawCell(out, room, screen, { x, y }, look, bgFill);
            drawn.push({ corner: { x, y }, look });
        }
    for (const { corner, look: had } of drawn)
        if (had !== look) drawCell(out, room, objects.screen(corner.x, corner.y), corner, look, bgFill);
    drawBetweenScreens(out, room, objects, look, bgFill);
}

/*
 * The game's screen is shorter than a map square, so what an object draws a screen at a time (a
 * waterfall, a glow) stops short of the next one down. Those rows are taken from the screen half way
 * between the two, as the game shows them on the way past, where they join what's
 * above and below clearly better: a far treeline stands elsewhere on that screen, and doesn't.
 */
function drawBetweenScreens(out: SotnImage, room: SotnParsedRoom, objects: SotnRoomObjects, look: RoomLook, bgFill: LayerFill): void {
    if (out.height === SOTN_CELL_PX) return;
    const between = blackRoom(room);
    for (let next = SOTN_CELL_PX; next < out.height; next += SOTN_CELL_PX) {
        const y = next - SOTN_CELL_PX / 2;
        for (let x = 0; x < out.width; x += SOTN_CELL_PX) drawCell(between, room, objects.screen(x, y), { x, y }, look, bgFill);
        const from = next - SOTN_CELL_PX + SOTN_CAMERA_DOWN + SOTN_SCREEN_ROWS;
        const to = next + SOTN_CAMERA_DOWN;
        for (let x = 0; x < out.width; x += SOTN_CELL_PX) {
            const own = rowsApart(out, out, x, from) + rowsApart(out, out, x, next) + rowsApart(out, out, x, to);
            const other = rowsApart(out, between, x, from) + rowsApart(between, between, x, next) + rowsApart(between, out, x, to);
            if (other * CLEARLY_BETTER >= own) continue;
            for (let row = from; row < to; row++) {
                const at = (row * out.width + x) * 4;
                out.pixels.set(between.pixels.subarray(at, at + SOTN_CELL_PX * 4), at);
            }
        }
    }
}

const CLEARLY_BETTER = 2;

/* how badly a screen's width of `above`, down to `row`, meets `below` from there on */
function rowsApart(above: SotnImage, below: SotnImage, x: number, row: number): number {
    let sum = 0;
    for (let px = x; px < x + SOTN_CELL_PX; px++)
        sum += pixelsApart(above.pixels, ((row - 1) * above.width + px) * 4, below.pixels, (row * below.width + px) * 4);
    return sum;
}

const CMD_DRAWING_AREA = 0xe3;

function tryDraw(gpu: PsxGpu, words: readonly number[], screen: SotnObjectScreen): void {
    try {
        gpu.draw(words);
    } catch (err) {
        /* recovers: the room is drawn without this shape, which the build's note names */
        if (!(err instanceof PsxGpuError)) throw err;
        screen.failed(err.message);
    }
}

/*
 * One screen of a room, its objects' commands and its tiles in the game's own order: a tile lies
 * in the ordering table at its layer's place plus its texture page (`RenderTilemap`), and within a
 * slot the objects come first, then the background's tiles, then the foreground's.
 */
function drawCell(
    out: SotnImage,
    room: SotnParsedRoom,
    screen: SotnObjectScreen,
    { x, y }: { readonly x: number; readonly y: number },
    look: RoomLook,
    bgFill: LayerFill,
): void {
    const colour = look.clear ?? [0, 0, 0];
    for (let row = y; row < y + SOTN_CELL_PX; row++)
        for (let o = (row * out.width + x) * 4, end = o + SOTN_CELL_PX * 4; o < end; o += 4) out.pixels.set(colour, o);
    const left = x / SOTN_TILE_PX;
    const top = y / SOTN_TILE_PX;
    const box = { left, top, right: left + CELL_TILES, bottom: top + CELL_TILES };
    const slots = new Map<number, Array<() => void>>();
    for (const [ref, live, fill] of [[room.bg, screen.bg, bgFill], [room.fg, screen.fg, 'once']] as const) {
        if (!ref) continue;
        const t = layerTables(screen.overlay, { ...ref, ...live });
        for (const place of layerTiles(room, t, fill, box)) {
            const slot = live.zPriority + tableByte(t, t.page, place.tile);
            const draws = slots.get(slot) ?? [];
            draws.push(() => drawTile(out, t, screen.vram, place, look.cluts));
            slots.set(slot, draws);
        }
    }
    /* what the game draws as a texture is used the frame after: here, before the rest is drawn */
    const packets = [...screen.slots].sort(([a], [b]) => a - b).flatMap(([, list]) => list);
    if (packets.some(words => ((words[0] ?? 0) >>> 24) === CMD_DRAWING_AREA)) {
        const textures = new PsxGpu(out, screen.vram, [0, 0, 0, 0]);
        for (const words of packets) tryDraw(textures, words, screen);
    }
    const gpu = new PsxGpu(out, screen.vram, [x, y, x + SOTN_CELL_PX, y + SOTN_CELL_PX]);
    gpu.offsetX = x;
    gpu.offsetY = y + SOTN_CAMERA_DOWN;
    for (let slot = 0; slot < SOTN_ORDER_SLOTS; slot++) {
        for (const words of screen.slots.get(slot) ?? []) tryDraw(gpu, words, screen);
        for (const draw of slots.get(slot) ?? []) draw();
    }
}

/** The largest side of a zone's picture, in pixels: a phone decodes it whole. */
export const SOTN_RENDER_MAX_PX = 3072;

/**
 * The picture's side: one pixel a castle pixel where that fits under `SOTN_RENDER_MAX_PX`, so the
 * picture is never drawn larger than the game draws it.
 */
export function sotnRenderSize(fit: SotnFit): number {
    return Math.min(SOTN_RENDER_MAX_PX, Math.floor(VIEW_WIDTH / fit.scale));
}

/** What a picture's rooms are drawn from, by their stage's folder on the disc. */
export interface SotnDrawnFrom {
    readonly vramFor: (stageDir: string) => SotnVram;
    /** the stage's objects; without it the rooms are their tiles alone */
    readonly objectsFor?: (stageDir: string) => SotnStageObjects;
    /** told, once a room, why a room is drawn without its objects */
    readonly withoutObjects?: (why: string) => void;
}

/* A room with its objects, or, when they can't be set up, its tiles alone rather than no picture */
function drawRoom({ room, bin }: SotnRoomToDraw, from: SotnDrawnFrom): SotnImage {
    if (from.objectsFor) {
        try {
            return renderSotnRoom(room, bin, from.vramFor(room.stageDir), from.objectsFor(room.stageDir).enterRoom(room.roomIndex));
        } catch (err) {
            /* recovers: the tiles need none of the game's code, and the build's note says why */
            from.withoutObjects?.(`${room.stageDir} room ${room.roomIndex}: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    return renderSotnRoom(room, bin, from.vramFor(room.stageDir));
}

/** A room and the stage overlay its layers are read from. */
export interface SotnRoomToDraw {
    readonly room: SotnParsedRoom;
    readonly bin: Uint8Array;
}

const roomsOf = (zone: SotnParsedZone): SotnRoomToDraw[] =>
    zone.rooms.map(room => {
        const bin = zone.stageBins.get(room.stageDir);
        if (!bin) throw new Error(`${zone.spec.id} room ${room.roomIndex}: no ${room.stageDir}.BIN`);
        return { room, bin };
    });

/**
 * The zone's picture framed as its floorplan is (`fit`, a `VIEW_WIDTH` square), each room's
 * castle pixels averaged into the picture's; clear outside the rooms, so the page shows through
 * (MAP-08).
 */
export function renderSotnZone(
    zone: SotnParsedZone,
    fit: SotnFit,
    from: SotnDrawnFrom,
): SotnImage {
    return renderSotnRooms(zone.spec.id, roomsOf(zone), fit, from, 'fails');
}

/**
 * A castle's picture, every room of `zones` framed as the castle's whole map is (SOTN-18). A
 * passage two zones both list is drawn once. The frame is the game's map's, and some rooms reach
 * past it (the Outer Wall's outside, the road up to the Castle Entrance): those are cut at it.
 */
export function renderSotnCastle(
    name: string,
    zones: readonly SotnParsedZone[],
    fit: SotnFit,
    from: SotnDrawnFrom,
): SotnImage {
    const seen = new Set<string>();
    const rooms = zones.flatMap(roomsOf).filter(({ room: r }) => {
        const key = `${r.left},${r.top},${r.right},${r.bottom}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    return renderSotnRooms(name, rooms, fit, from, 'cut');
}

/**
 * Rooms laid on the castle's pixel grid, framed by `fit`, as one picture named `name` in errors.
 * A room past the frame fails it, or, for a castle (`'cut'`), is cut at the frame.
 */
function renderSotnRooms(
    name: string,
    rooms: readonly SotnRoomToDraw[],
    fit: SotnFit,
    from: SotnDrawnFrom,
    outside: 'fails' | 'cut',
): SotnImage {
    const size = sotnRenderSize(fit);
    const toPx = size / VIEW_WIDTH;
    /* at most this many castle pixels fall in one picture pixel: their sums fit 16 bits */
    const perPx = Math.ceil(1 / (fit.scale * toPx) + 1) ** 2;
    if (perPx > 0xff) throw new RangeError(`${name}: ${perPx} castle pixels a picture pixel`);
    const pxX = (cx: number): number => Math.floor((cx * fit.scale + fit.dx) * toPx);
    const pxY = (cy: number): number => Math.floor((cy * fit.scale + fit.dz) * toPx);
    /* the sums cover the rooms' box, not the whole square */
    const xs = extent(rooms.flatMap(({ room: r }) => [pxX(r.left * SOTN_CELL_PX), pxX((r.right + 1) * SOTN_CELL_PX) + 1]), `${name} picture columns`);
    const ys = extent(rooms.flatMap(({ room: r }) => [pxY(r.top * SOTN_CELL_PX), pxY((r.bottom + 1) * SOTN_CELL_PX) + 1]), `${name} picture rows`);
    /* a zone's fit frames its rooms: one outside the picture means the fit is wrong, not the room */
    if (outside === 'fails' && (xs.min < 0 || ys.min < 0 || xs.max > size + 1 || ys.max > size + 1))
        throw new RangeError(`${name}: rooms span picture pixels ${xs.min}..${xs.max} x ${ys.min}..${ys.max}, outside ${size}`);
    /* a castle cuts a room reaching past its map, but one with nothing inside means a wrong fit */
    for (const { room: r } of rooms) {
        const x0 = pxX(r.left * SOTN_CELL_PX);
        const x1 = pxX((r.right + 1) * SOTN_CELL_PX);
        const y0 = pxY(r.top * SOTN_CELL_PX);
        const y1 = pxY((r.bottom + 1) * SOTN_CELL_PX);
        if (x1 <= 0 || y1 <= 0 || x0 >= size || y0 >= size)
            throw new RangeError(`${name}: ${r.stageDir} room ${r.roomIndex} lies wholly outside the picture (${x0}..${x1} x ${y0}..${y1} of ${size})`);
    }
    const bx0 = Math.max(0, xs.min);
    const by0 = Math.max(0, ys.min);
    const bw = Math.min(size, xs.max) - bx0;
    const bh = Math.min(size, ys.max) - by0;
    const sums = new Uint16Array(bw * bh * 3);
    const counts = new Uint8Array(bw * bh);
    for (const drawn of rooms) {
        const { room } = drawn;
        const pic = drawRoom(drawn, from);
        const x0 = room.left * SOTN_CELL_PX;
        const y0 = room.top * SOTN_CELL_PX;
        const cols = new Int32Array(pic.width);
        for (let x = 0; x < pic.width; x++) {
            const ix = pxX(x0 + x);
            cols[x] = ix >= bx0 && ix - bx0 < bw ? ix - bx0 : -1;
        }
        const src = pic.pixels;
        for (let y = 0; y < pic.height; y++) {
            const iy = pxY(y0 + y) - by0;
            if (iy < 0 || iy >= bh) continue;
            const rowAt = iy * bw;
            for (let x = 0, o = y * pic.width * 4; x < pic.width; x++, o += 4) {
                const ix = cols[x] ?? -1;
                if (ix < 0) continue;
                const k = rowAt + ix;
                /* two rooms overlapping in the castle would add up past the counts' 8 bits */
                if ((counts[k] ?? 0) === 0xff) throw new RangeError(`${name}: rooms overlap at picture pixel ${ix + bx0},${iy + by0}`);
                const s = k * 3;
                sums[s] = (sums[s] ?? 0) + (src[o] ?? 0);
                sums[s + 1] = (sums[s + 1] ?? 0) + (src[o + 1] ?? 0);
                sums[s + 2] = (sums[s + 2] ?? 0) + (src[o + 2] ?? 0);
                counts[k] = (counts[k] ?? 0) + 1;
            }
        }
    }
    const pixels = new Uint8Array(size * size * 4);
    for (let iy = 0; iy < bh; iy++) {
        for (let ix = 0; ix < bw; ix++) {
            const k = iy * bw + ix;
            const n = counts[k] ?? 0;
            if (n === 0) continue;
            const o = ((iy + by0) * size + ix + bx0) * 4;
            pixels[o] = Math.round((sums[k * 3] ?? 0) / n);
            pixels[o + 1] = Math.round((sums[k * 3 + 1] ?? 0) / n);
            pixels[o + 2] = Math.round((sums[k * 3 + 2] ?? 0) / n);
            pixels[o + 3] = 255;
        }
    }
    return { width: size, height: size, pixels };
}
