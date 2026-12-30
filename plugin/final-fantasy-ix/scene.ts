import { extent, guard } from '@mabelguide/sdk';
import { psxBlend } from '../psx-gpu.js';
import { emptyVram, loadVramBlock, putColour, VRAM } from '../psx-vram.js';
import { FF9_PART, type Ff9Part } from './archive.js';

/*
 * A field's painted picture and the cameras it was painted from. It is a stack of sheets, each of tiles 16
 * pixels square, each sheet and tile so far back; a script shows and hides whole sheets.
 */
const TILE = 16;
const [SHEET_BYTES, FILM_BYTES, CAMERA_BYTES] = [0x38, 0x10, 0x34];
const SHOWN = 0x02;
const ONE = 4096;
const TIM = 0x10;

export interface Ff9Tile {
    readonly x: number;
    readonly y: number;
    readonly depth: number;
    readonly texture: number;
    readonly more: number;
}
export interface Ff9Sheet {
    readonly isShown: boolean;
    readonly camera: number;
    readonly tiles: readonly Ff9Tile[];
}
export type Ff9Row = readonly [number, number, number, number];
export interface Ff9Camera {
    /** How many pixels across for a step to the side as long as the way to the picture. */
    readonly zoom: number;
    /** Each row turns a place, then moves it: to the right, down, and away. */
    readonly rows: readonly [Ff9Row, Ff9Row, Ff9Row];
    /** The pixel straight ahead. */
    readonly middle: readonly [number, number];
}
export interface Ff9Scene {
    readonly sheets: readonly Ff9Sheet[];
    /** The sheets that take turns, as water does: one shows at a time. */
    readonly films: ReadonlyArray<readonly number[]>;
    readonly cameras: readonly Ff9Camera[];
}
export interface Ff9Frame {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

export function readFf9Scene(bytes: Uint8Array): Ff9Scene {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [u16, s16, u32] = [(at: number) => view.getUint16(at, true), (at: number) => view.getInt16(at, true), (at: number) => view.getUint32(at, true)];
    const list = <T>(count: number, from: number, size: number, read: (at: number) => T): T[] => {
        guard(from + count * size <= bytes.length, () => `a scene’s list of ${count} runs past its ${bytes.length} bytes`);
        return Array.from({ length: count }, (_, i) => read(from + i * size));
    };
    const [left, top, back] = [s16(0x24), s16(0x26), s16(0x1e)];
    const sheet = (at: number): Ff9Sheet => {
        const [flags, count, places, textures] = [u32(at), u16(at + 0x26), u32(at + 0x28), u32(at + 0x2c)];
        guard(textures + 8 * count <= bytes.length, () => `a sheet’s ${count} tiles run past the scene`);
        const [x, y, depth] = [left + s16(at + 0x0c), top + s16(at + 0x0e), back + ((flags >>> 8) & 0xfff)];
        const tiles = list(count, places, 4, u32).map((place, i): Ff9Tile => ({
            x: x + (place >>> 22), y: y + ((place >>> 12) & 0x3ff), depth: depth + (place & 0xfff), texture: u32(textures + 8 * i), more: u32(textures + 8 * i + 4),
        }));
        return { isShown: (flags & SHOWN) !== 0, camera: view.getUint8(at + 0x24), tiles };
    };
    const camera = (at: number): Ff9Camera => {
        const row = (r: number): Ff9Row => [s16(at + 2 + 6 * r) / ONE, s16(at + 4 + 6 * r) / ONE, s16(at + 6 + 6 * r) / ONE, view.getInt32(at + 0x14 + 4 * r, true)];
        return { zoom: u16(at), rows: [row(0), row(1), row(2)], middle: [(s16(at + 0x24) >> 1) + s16(at + 0x20), (s16(at + 0x26) >> 1) + s16(at + 0x22)] };
    };
    const film = (at: number): number[] => list(u32(at) >>> 8, u32(at + 0x0c), 2, frame => view.getUint8(frame));
    return { sheets: list(u16(6), u32(0x10), SHEET_BYTES, sheet), films: list(u16(4), u32(0x0c), FILM_BYTES, film), cameras: list(u16(0x0a), u32(0x18), CAMERA_BYTES, camera) };
}

/** A camera's tiles as the field opens, the furthest first. `turned` is what the field's script does to its sheets at once. */
export function ff9TilesOf({ sheets, films }: Ff9Scene, camera: number, turned: ReadonlyMap<number, boolean> = new Map()): Ff9Tile[] {
    const later = new Set(films.flatMap(film => film.slice(1).filter(n => n !== film[0])));
    const shown = sheets.filter((s, i) => s.camera === camera && (turned.get(i) ?? s.isShown) && !later.has(i));
    return shown.flatMap(s => s.tiles).sort((a, b) => b.depth - a.depth);
}

/** The whole picture's box, which holds every tile. */
export function ff9FrameOf(tiles: readonly Ff9Tile[]): Ff9Frame {
    const [x, y] = [extent(tiles.map(t => t.x), 'a picture’s tiles'), extent(tiles.map(t => t.y), 'a picture’s tiles')];
    return { left: x.min, top: y.min, width: x.max + TILE - x.min, height: y.max + TILE - y.min };
}

/** A place's pictures, put where the console's video memory has them. */
export function ff9Video(parts: readonly Ff9Part[]): Uint16Array {
    const words = emptyVram();
    for (const { bytes } of parts.filter(p => p.kind === FF9_PART.pictures).flatMap(p => p.things)) {
        guard(bytes[0] === TIM, `a picture begins with ${bytes[0]}`);
        const image = ((bytes[4] ?? 0) & 8) === 0 ? 8 : loadVramBlock(words, bytes, 8).end;
        loadVramBlock(words, bytes, image);
    }
    return words;
}

/** One pixel to one of the game's; what no tile covers is left clear. */
export function paintFf9Tiles(tiles: readonly Ff9Tile[], frame: Ff9Frame, video: Uint16Array): Uint8Array {
    const pixels = new Uint8Array(4 * frame.width * frame.height);
    for (const { x, y, texture, more } of tiles) {
        const colours = (texture & 0x1ff) * VRAM.width + ((texture >>> 9) & 0x3f) * 16;
        const depth = (texture >>> 20) & 3;
        guard(depth < 2, () => `a tile has pixels of a kind no source describes (${depth})`);
        const [perWord, bits] = depth === 1 ? [1, 8] : [2, 4];
        const mix = (more & (1 << 28)) === 0 ? null : (texture >>> 22) & 3;
        for (let row = 0; row < TILE; row++) {
            const words = (((texture >>> 15) & 1) * 256 + (texture >>> 24) + row) * VRAM.width + ((texture >>> 16) & 0xf) * 64;
            let at = 4 * ((y - frame.top + row) * frame.width + x - frame.left);
            for (let u = more & 0xff, end = u + TILE; u < end; u++, at += 4) {
                const index = ((video[words + (u >> perWord)] ?? 0) >> (bits * (u & ((1 << perWord) - 1)))) & ((1 << bits) - 1);
                const colour = video[colours + index] ?? 0;
                if (colour === 0) continue;
                if (mix === null || (colour & 0x8000) === 0 || pixels[at + 3] === 0) { putColour(pixels, at, colour); continue; }
                for (let c = 0; c < 3; c++) pixels[at + c] = Math.max(0, Math.min(255, psxBlend(mix, pixels[at + c] ?? 0, 8.226 * ((colour >> (5 * c)) & 31))));
            }
        }
    }
    return pixels;
}
