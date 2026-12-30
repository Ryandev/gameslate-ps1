/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import { guard } from '@mabelguide/sdk';
import { psxBlend, VRAM_H, VRAM_W } from '../psx-gpu.js';
import { SKMAP_LOAD_BASE } from './skmap-base.js';

/*
 * A scene's painting, as the game's own field engine lays it (`field_load_map`,
 * `field_build_render_records`, `field_draw_scene_objects`, `field_emit_sprite_grid`): the map file
 * holds the texture, each room's colour tables, and objects made of parts, each part a grid of
 * 16 x 16 tiles with a depth at each corner. The still picture is the scene as it opens: every
 * animation on its first frame.
 *
 * The painting looks at the ground at a slant: a pixel right is one unit of x, a pixel up is two
 * units of z or one of height. So a room is `width` x `depth / 2` pixels, which is exactly what the
 * game's camera may show of it.
 */

export const LOM_TILE_PX = 16;
/** Units of z in one pixel up the painting; a unit of height is a whole pixel. */
export const LOM_DEPTH_PER_PX = 2;
const SCREEN_W = 320;
const SCREEN_H = 224;

const TEXTURE_X = 320;
const TEXTURE_Y = 256;
const TEXTURE_CHUNK_W = 16;
const CLUT_Y = 472;
const CLUT_W = 256;
/* texture pages from this slot on are in the upper half of video memory, which no map file fills */
const LOWER_PAGES = 10;

/* offsets in the map file and its records (`FieldMapObject`, `FieldObjDef`, `FieldPartDef`, `FieldAnimDef`) */
const FILE = { textureBytes: 0x0c, texture: 0x14, rooms: 0x20 } as const;
const ROOM = { objects: 0x00, image: 0x04, anims: 0x14, imageSize: 0x28, background: 0x2c, width: 0x30, depth: 0x32 } as const;
const OBJECT = { parts: 0x00, tints: 0x04, flags: 0x0c, tint: 0x10, x: 0x16, y: 0x18, z: 0x1a, scrollX: 0x1c, scrollY: 0x1d } as const;
const PART = { tiles: 0x00, flags: 0x08, cols: 0x0a, rows: 0x0b, x: 0x0c, y: 0x0e, z: 0x10, depths: 0x18 } as const;
const ANIM = { spans: 0x00, start: 0x01, flags: 0x04, last: 0x05, next: 0x08, rect: 0x0c, target: 0x10, data: 0x14 } as const;

const OBJECT_VISIBLE = 0x1;
const OBJECT_SCREEN_FIXED = 0x2;
const OBJECT_WRAP_X = 0x4;
const OBJECT_WRAP_Y = 0x8;
const WRAP_MIN = 0x100;
const PART_VISIBLE = 0x1;
const PART_KIND = 0xe;
/** the kinds of part `field_draw_part` draws: sprites, and four that can turn (a swaying ship), level as the scene opens */
const DRAWN_KINDS: readonly number[] = [0, 2, 3, 4, 5];
const PART_DEPTH_RELATIVE = 0x40;
const PART_UNSHARED = 0x80;
const PART_CELLS = 0xf00;
const PART_ONE_CELL = 0x100;
const DEPTH_MAX = 0x7ff;
const TILE_PRESENT = 0x80;
const TILE_SEMI = 0x4000;
const ANIM_KIND = 0x7;
const ANIM_TIMED = 0x20;
const ANIM_ACTIVE = 0x80;
const ANIM_LISTS = 4;
const TILE_ANIMS = 0;
const EFFECT_ANIMS = 3;
/** kinds of the tile animation list */
const BLIT = 0;
const CEL_CYCLE = 2;
const MOVE_PART = 5;
const MOVE_OBJECT = 6;
/** a keyframe of a move: x, y, z, then whether its target shows */
const MOVE_KEY_BYTES = 8;
/** scroll factors are 4.4 fixed point, bit 7 turning them round */
const SCROLL_ONE = 0x10;
const LIST_MAX = 1024;

export interface LomPicture {
    readonly width: number;
    readonly height: number;
    /** RGBA */
    readonly pixels: Uint8Array;
}

class MapFile {
    readonly view: DataView;
    constructor(readonly bytes: Uint8Array) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    u8 = (at: number): number => this.view.getUint8(at);
    u16 = (at: number): number => this.view.getUint16(at, true);
    s16 = (at: number): number => this.view.getInt16(at, true);
    u32 = (at: number): number => this.view.getUint32(at, true);
    /** where a pointer in the file leads, null for none */
    find(at: number): number | null {
        const ptr = this.u32(at);
        if (ptr === 0) return null;
        const to = ptr - SKMAP_LOAD_BASE;
        guard(to >= 0 && to < this.bytes.length, () => `a pointer at 0x${at.toString(16)} leaves the map file`);
        return to;
    }
    get(at: number): number {
        const to = this.find(at);
        guard(to !== null, () => `an empty pointer at 0x${at.toString(16)} of the map file`);
        return to;
    }
    /** a null-terminated list of pointers */
    list(at: number): number[] {
        const out: number[] = [];
        for (let to = this.find(at); to !== null; to = this.find(at + out.length * 4)) {
            out.push(to);
            guard(out.length < LIST_MAX, 'a list in the map file never ends');
        }
        return out;
    }
}

/* one part of an object, as the scene opens */
interface Part {
    readonly def: number;
    readonly flags: number;
    readonly cols: number;
    readonly rows: number;
    /** its left edge from the map's left, and its bottom edge from the map's bottom, in pixels */
    readonly left: number;
    readonly bottom: number;
    /** nearest first in painter's order last: bottom left, top left, bottom right, top right */
    readonly depths: readonly [number, number, number, number];
    /** each cell's packed tile, 0 where there is none; parts drawing the same tiles hold one */
    readonly cells: Uint32Array;
    readonly tints: Tints;
    visible: boolean;
}

interface SceneObject {
    readonly def: number;
    readonly flags: number;
    readonly scrollX: number;
    readonly scrollY: number;
    readonly parts: Part[];
    visible: boolean;
}

/* an object's colours (0x80 leaves a texel as it is), and the tiles already decoded with them */
interface Tints {
    readonly rgb: Uint8Array;
    readonly decoded: Map<number, Tile>;
}

interface Tile {
    /** RGBA words: 0 for a clear texel */
    readonly texels: Uint32Array;
    /** which texels mix with what's under them, null where none does */
    readonly mixes: Uint8Array | null;
    /** no texel is clear or mixes: its rows are copied whole */
    readonly solid: boolean;
    readonly mode: number;
}

function loadRect(vram: Uint16Array, src: Uint8Array, at: number, x: number, y: number, w: number, h: number): void {
    guard(at + w * h * 2 <= src.length, 'a texture runs past the end of the map file');
    guard(x + w <= VRAM_W && y + h <= VRAM_H, 'a texture runs past the end of video memory');
    for (let r = 0; r < h; r++) {
        const row = (y + r) * VRAM_W + x;
        for (let c = 0, from = at + r * w * 2; c < w; c++, from += 2) vram[row + c] = (src[from] ?? 0) | ((src[from + 1] ?? 0) << 8);
    }
}

/* video memory as the game fills it for a room: the map's texture, then the room's colour tables */
function roomVram(file: MapFile, room: number): Uint16Array {
    const vram = new Uint16Array(VRAM_W * VRAM_H);
    const textureH = VRAM_H - TEXTURE_Y;
    let at = file.get(FILE.texture);
    let left = file.u32(FILE.textureBytes) / (textureH * 2);
    for (let x = TEXTURE_X; left > 0; x += TEXTURE_CHUNK_W, left -= TEXTURE_CHUNK_W) {
        const w = Math.min(left, TEXTURE_CHUNK_W);
        loadRect(vram, file.bytes, at, x, TEXTURE_Y, w, textureH);
        at += w * textureH * 2;
    }
    const image = file.get(room + ROOM.image);
    const size = file.u16(room + ROOM.imageSize);
    const rows = size >>> 8;
    loadRect(vram, file.bytes, image, 0, CLUT_Y, CLUT_W, rows);
    if ((size & 0xff) !== 0) loadRect(vram, file.bytes, image + rows * CLUT_W * 2, 0, CLUT_Y + rows, size & 0xff, 1);
    return vram;
}

/* `field_build_tint_colors`: the object's colours, each scaled by its percentages */
function tintsOf(file: MapFile, object: number): Tints {
    const table = file.get(object + OBJECT.tints);
    const count = file.u16(table);
    const rgb = new Uint8Array(count * 3);
    for (let i = 0; i < count; i++)
        for (let c = 0; c < 3; c++) {
            const scale = Math.floor((file.u16(object + OBJECT.tint + c * 2) << 8) / 100);
            rgb[i * 3 + c] = Math.min(255, (file.u8(table + 4 + i * 4 + c) * scale) >> 8);
        }
    return { rgb, decoded: new Map() };
}

const clampDepth = (n: number): number => Math.max(0, Math.min(DEPTH_MAX, n));

function readObjects(file: MapFile, room: number): SceneObject[] {
    /* the game lets parts with the same tiles and colours share them, so one's animation shows in both */
    const sharedCells = new Map<string, Uint32Array>();
    const sharedTints = new Map<string, Tints>();
    return file.list(file.get(room + ROOM.objects)).map(def => {
        const tintKey = [file.u32(def + OBJECT.tints), ...[0, 2, 4].map(c => file.u16(def + OBJECT.tint + c))].join();
        const tints = sharedTints.get(tintKey) ?? tintsOf(file, def);
        sharedTints.set(tintKey, tints);
        const flags = file.u32(def + OBJECT.flags);
        const parts = file.list(file.get(def + OBJECT.parts)).map((part): Part => {
            const word = file.u32(part + PART.flags);
            const one = (word & PART_CELLS) === PART_ONE_CELL;
            const [cols, rows] = [file.u8(part + PART.cols), file.u8(part + PART.rows)];
            const tiles = file.find(part + PART.tiles);
            const key = `${tiles}:${(word & PART_UNSHARED) !== 0 ? part : tintKey}`;
            const cells = sharedCells.get(key) ?? new Uint32Array(cols * rows);
            if (tiles !== null && !sharedCells.has(key))
                for (let i = 0; i < (one ? 1 : cells.length); i++) cells[i] = tileAt(file, tiles + i * 4);
            sharedCells.set(key, cells);
            const z = file.s16(def + OBJECT.z) + file.s16(part + PART.z);
            const depth = (corner: number): number => {
                const own = file.s16(part + PART.depths + corner * 2);
                return (word & PART_DEPTH_RELATIVE) !== 0 ? clampDepth(own + z) : own;
            };
            return {
                def: part,
                flags: word,
                cols,
                rows,
                left: file.s16(def + OBJECT.x) + file.s16(part + PART.x),
                bottom: Math.trunc(z / LOM_DEPTH_PER_PX) - file.s16(def + OBJECT.y) - file.s16(part + PART.y),
                depths: [depth(0), depth(1), depth(2), depth(3)],
                cells,
                tints,
                visible: (word & PART_VISIBLE) !== 0,
            };
        });
        const fixed = (flags & OBJECT_SCREEN_FIXED) !== 0;
        return {
            def,
            flags,
            scrollX: fixed ? 0 : scrollOf(file.u8(def + OBJECT.scrollX)),
            scrollY: fixed ? 0 : scrollOf(file.u8(def + OBJECT.scrollY)),
            parts,
            visible: (flags & OBJECT_VISIBLE) !== 0,
        };
    });
}

/* a scroll factor as a multiple of the ground's */
const scrollOf = (raw: number): number => ((raw & 0x80) !== 0 ? -(raw & 0x7f) : raw) / SCROLL_ONE;

/* a packed tile with its "there is one" bit, 0 where there is none */
function tileAt(file: MapFile, at: number): number {
    const word = file.u32(at);
    return (word & TILE_PRESENT) !== 0 ? word : 0;
}

/* what the scene's animations show as it opens (`field_build_animation_list`) */
function openAnimations(file: MapFile, room: number, objects: readonly SceneObject[]): void {
    const partsFrom = (grid: number): Part[] => {
        for (const { parts } of objects) {
            const at = parts.findIndex(p => p.def === grid);
            if (at >= 0) return parts.slice(at);
        }
        throw new Error('an animation of a part its room has not got');
    };
    for (let list = 0; list < ANIM_LISTS; list++) {
        if (list !== TILE_ANIMS && list !== EFFECT_ANIMS) continue;
        let count = 0;
        for (let def = file.find(room + ROOM.anims + list * 4); def !== null; def = file.find(def + ANIM.next)) {
            guard(++count < LIST_MAX, 'an animation list in the map file never ends');
            const flags = file.u8(def + ANIM.flags);
            const active = (flags & ANIM_ACTIVE) !== 0 && (file.u8(def + ANIM.spans) & 0x7f) !== 0;
            const start = file.u8(def + ANIM.start);
            const kind = flags & ANIM_KIND;
            if (list === EFFECT_ANIMS ? (flags & ANIM_TIMED) !== 0 : kind === BLIT && active) {
                blitFirstFrame(file, def, partsFrom(file.get(def + ANIM.target))[0]);
            } else if (list === EFFECT_ANIMS) {
                continue;
            } else if (kind === CEL_CYCLE && active) {
                partsFrom(file.get(def + ANIM.target))
                    .slice(0, file.u8(def + ANIM.last) + 1)
                    .forEach((part, i) => (part.visible = i === start));
            } else if (kind === MOVE_PART || kind === MOVE_OBJECT) {
                const target = file.get(def + ANIM.target);
                const moved = kind === MOVE_PART ? partsFrom(target)[0] : objects.find(o => o.def === target);
                guard(moved !== undefined, 'a move of an object its room has not got');
                moved.visible = (file.u16(file.get(def + ANIM.data) + start * MOVE_KEY_BYTES + 6) & 0x8000) !== 0;
            }
        }
    }
}

function blitFirstFrame(file: MapFile, def: number, part: Part | undefined): void {
    guard(part !== undefined, 'an animation without a part');
    const rect = def + ANIM.rect;
    const [x, y, w, h] = [file.u8(rect), file.u8(rect + 1), file.u8(rect + 2), file.u8(rect + 3)];
    const data = file.get(def + ANIM.data);
    for (let r = 0; r < h && y + r < part.rows; r++)
        for (let c = 0; c < w && x + c < part.cols; c++)
            part.cells[(y + r) * part.cols + x + c] = tileAt(file, data + (r * w + c) * 4);
}

/* where a tile's texture and colours are (`field_build_sprite_tile_record`, `_quad_tile_record`) */
function decodeTile(vram: Uint16Array, word: number, bits: number, tints: Tints): Tile {
    const clut = word & 0x1f;
    const slot = (word >>> 8) & 0xf;
    const uv = (word >>> 16) & 0xff;
    const tint = (word >>> 24) * 3;
    guard(bits <= 2, 'a tile of no known colour depth');
    guard(slot < LOWER_PAGES, 'a tile from the half of video memory its map leaves empty');
    guard(tint + 2 < tints.rgb.length, 'a tile of a colour its object has not got');
    const [tr, tg, tb] = [tints.rgb[tint] ?? 0, tints.rgb[tint + 1] ?? 0, tints.rgb[tint + 2] ?? 0];
    const clutAt = bits === 0 ? (CLUT_Y + (clut >> 4)) * VRAM_W + (clut & 15) * 16 : (CLUT_Y + clut) * VRAM_W;
    const perWord = 4 >> bits;
    const uOfTile = (uv & 15) * LOM_TILE_PX;
    guard(TEXTURE_X + slot * 64 + (uOfTile + LOM_TILE_PX) / perWord <= VRAM_W, 'a tile past the end of video memory');
    const semi = (word & TILE_SEMI) !== 0;
    const texels = new Uint32Array(LOM_TILE_PX * LOM_TILE_PX);
    const mixes = new Uint8Array(texels.length);
    let clear = 0;
    let mixed = 0;
    for (let y = 0, o = 0; y < LOM_TILE_PX; y++) {
        const from = (TEXTURE_Y + (uv & 0xf0) + y) * VRAM_W + TEXTURE_X + slot * 64;
        for (let x = 0; x < LOM_TILE_PX; x++, o++) {
            const u = uOfTile + x;
            const packed = vram[from + Math.floor(u / perWord)] ?? 0;
            const colour = bits === 2 ? packed : (vram[clutAt + (bits === 0 ? (packed >> ((u & 3) * 4)) & 15 : (packed >> ((u & 1) * 8)) & 0xff)] ?? 0);
            if (colour === 0) {
                clear++;
                continue;
            }
            const r = Math.min(255, ((colour & 31) * tr) >> 4);
            const g = Math.min(255, (((colour >> 5) & 31) * tg) >> 4);
            const b = Math.min(255, (((colour >> 10) & 31) * tb) >> 4);
            texels[o] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
            if (semi && (colour & 0x8000) !== 0) {
                mixes[o] = 1;
                mixed++;
            }
        }
    }
    return { texels, mixes: mixed > 0 ? mixes : null, solid: clear === 0 && mixed === 0, mode: (word >>> 12) & 3 };
}

/* one tile to paint, in the pixels its object scrolls in: from the map's left, and up from its bottom */
interface Dab {
    readonly tile: Tile;
    readonly left: number;
    readonly top: number;
    readonly depth: number;
    /** the run of one depth it was added in: a later run is painted under an earlier one */
    readonly run: number;
    readonly object: SceneObject;
}

/* `field_scene_build`: a part of one cell is the odd kind after its own */
const kindOf = (flags: number): number => (flags & PART_KIND) + ((flags & PART_CELLS) === PART_ONE_CELL ? 1 : 0);

/* a cell's depth between its part's corners, as `field_emit_sprite_grid` works it out */
function cellDepth({ depths: [bl, tl, br, tr], cols, rows }: Part, col: number, row: number): number {
    const down = (top: number, bottom: number): number => (top === bottom ? top : Math.trunc((top * (rows - row) + bottom * row) / rows));
    const l = down(tl, bl);
    const r = down(tr, br);
    if (l === r) return l;
    const at = (c: number): number => Math.trunc((l * (cols - c) + r * c) / cols);
    return Math.max(at(col), at(col + 1));
}

function dabsOf(vram: Uint16Array, objects: readonly SceneObject[]): Dab[] {
    const dabs: Dab[] = [];
    let run = 0;
    for (const object of objects) {
        if (!object.visible) continue;
        for (const part of object.parts) {
            if (!part.visible || !DRAWN_KINDS.includes(kindOf(part.flags))) continue;
            const { decoded } = part.tints;
            let last = NaN;
            for (let i = 0; i < part.cells.length; i++) {
                const word = part.cells[i] ?? 0;
                if (word === 0) continue;
                const row = Math.floor(i / part.cols);
                const col = i % part.cols;
                const depth = cellDepth(part, col, row);
                if (depth !== last) run++;
                last = depth;
                const bits = (part.flags >>> 4) & 3;
                const key = word * 4 + bits;
                let tile = decoded.get(key);
                if (!tile) decoded.set(key, (tile = decodeTile(vram, word, bits, part.tints)));
                dabs.push({ tile, depth, run, object, left: part.left + col * LOM_TILE_PX, top: part.bottom + (part.rows - row) * LOM_TILE_PX });
            }
            run++;
        }
    }
    /* the furthest first; at one depth the game links each run in front of the last, so it's drawn first */
    return dabs.sort((a, b) => b.depth - a.depth || b.run - a.run);
}

/*
 * How a layer that scrolls at its own pace lies over the whole room. The game slides it as the
 * camera moves, so no one place is right for it: here each column is as the game shows it when the
 * camera has gone as far across the room as that column is, which spreads the layer evenly over the
 * room, ends meeting ends, and leaves a layer that moves with the ground where it is.
 */
const spreadOf = (scroll: number, room: number, screen: number): number =>
    room <= screen ? 1 : 1 - ((1 - scroll) * (room - screen)) / room;

interface Canvas {
    readonly width: number;
    readonly height: number;
    readonly words: Uint32Array;
    readonly bytes: Uint8Array;
}

function mixTexel({ bytes, words }: Canvas, at: number, over: number, mode: number): void {
    const o = at * 4;
    const r = psxBlend(mode, bytes[o] ?? 0, over & 0xff);
    const g = psxBlend(mode, bytes[o + 1] ?? 0, (over >>> 8) & 0xff);
    const b = psxBlend(mode, bytes[o + 2] ?? 0, (over >>> 16) & 0xff);
    words[at] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

/* a tile of a layer that moves with the ground: pixel for pixel */
function paintTile(canvas: Canvas, { texels, mixes, solid, mode }: Tile, left: number, top: number): void {
    const { width, height, words } = canvas;
    const x0 = Math.max(0, -left);
    const x1 = Math.min(LOM_TILE_PX, width - left);
    if (x1 <= x0) return;
    for (let y = Math.max(0, -top); y < LOM_TILE_PX && top + y < height; y++) {
        const from = y * LOM_TILE_PX;
        const to = (top + y) * width + left;
        if (solid) {
            words.set(texels.subarray(from + x0, from + x1), to + x0);
            continue;
        }
        for (let x = x0; x < x1; x++) {
            const texel = texels[from + x] ?? 0;
            if (texel === 0) continue;
            if (mixes !== null && mixes[from + x] === 1) mixTexel(canvas, to + x, texel, mode);
            else words[to + x] = texel;
        }
    }
}

interface Spread {
    readonly x: number;
    readonly y: number;
}

/* a tile of a layer spread over the room: each pixel takes the texel that falls on it. Whether one does is
 * asked of the pixel, never worked out from the tile's edges: rounded apart, two tiles leave a gap */
function paintSpread(canvas: Canvas, { texels, mixes, mode }: Tile, left: number, bottom: number, spread: Spread): void {
    const { width, height, words } = canvas;
    const x1 = Math.min(width, Math.ceil((left + LOM_TILE_PX) / spread.x) + 1);
    /* rows count up from the bottom, where the game's camera rests */
    const y1 = Math.min(height, Math.ceil((bottom + LOM_TILE_PX) / spread.y) + 1);
    for (let up = Math.max(0, Math.floor(bottom / spread.y) - 1); up < y1; up++) {
        const row = LOM_TILE_PX - 1 - (Math.floor(up * spread.y) - bottom);
        if (row < 0 || row >= LOM_TILE_PX) continue;
        const to = (height - 1 - up) * width;
        for (let x = Math.max(0, Math.floor(left / spread.x) - 1); x < x1; x++) {
            const col = Math.floor(x * spread.x) - left;
            if (col < 0 || col >= LOM_TILE_PX) continue;
            const at = row * LOM_TILE_PX + col;
            const texel = texels[at] ?? 0;
            if (texel === 0) continue;
            if (mixes !== null && mixes[at] === 1) mixTexel(canvas, to + x, texel, mode);
            else words[to + x] = texel;
        }
    }
}

/* where a repeating layer's tile falls in a span: itself, or every period's copy */
function copies(at: number, period: number | null, end: number): number[] {
    if (period === null) return [at];
    const out: number[] = [];
    for (let x = (((at + LOM_TILE_PX) % period) + period) % period - LOM_TILE_PX; x < end; x += period) out.push(x);
    return out;
}

function paintDab(canvas: Canvas, { tile, left, top, object }: Dab): void {
    const { width, height } = canvas;
    const spread = { x: spreadOf(object.scrollX, width, SCREEN_W), y: spreadOf(object.scrollY, height, SCREEN_H) };
    const periodX = (object.flags & OBJECT_WRAP_X) !== 0 ? WRAP_MIN << ((object.flags >>> 4) & 3) : null;
    const periodY = (object.flags & OBJECT_WRAP_Y) !== 0 ? WRAP_MIN << ((object.flags >>> 6) & 3) : null;
    const isPlain = spread.x === 1 && spread.y === 1;
    for (const bottom of copies(top - LOM_TILE_PX, periodY, height * spread.y))
        for (const x of copies(left, periodX, width * spread.x))
            if (isPlain) paintTile(canvas, tile, x, height - bottom - LOM_TILE_PX);
            else paintSpread(canvas, tile, x, bottom, spread);
}

/** A room of a map file as the game paints it when its scene opens, one pixel a game pixel. */
export function drawLomRoom(skmap: Uint8Array, roomOfMap: number): LomPicture {
    const file = new MapFile(skmap);
    const room = file.get(file.get(FILE.rooms) + roomOfMap * 4);
    const width = file.u16(room + ROOM.width);
    const height = Math.floor(file.u16(room + ROOM.depth) / LOM_DEPTH_PER_PX);
    const words = new Uint32Array(width * height);
    const behind = file.u32(room + ROOM.background);
    words.fill((0xff000000 | ((behind & 1) !== 0 ? behind >>> 8 : 0)) >>> 0);
    const canvas: Canvas = { width, height, words, bytes: new Uint8Array(words.buffer) };
    const objects = readObjects(file, room);
    openAnimations(file, room, objects);
    for (const dab of dabsOf(roomVram(file, room), objects)) paintDab(canvas, dab);
    return { width, height, pixels: canvas.bytes };
}
