/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guard } from '@mabelguide/sdk';
import { SHEET_PIXELS, TILE_PIXELS } from './area.js';
import { Overlay } from './overlay.js';
import { suikodenColours, type SuikodenPicture } from './paint.js';

/*
 * The World Map comes in parts, each a file with its own ground of 160 by 120 tiles, and a list in the game's
 * program of where on it each place is gone into.
 */
const WORLD_BASE = 0x80080000;
const PROGRAM_HEADER = 0x800;
export const WORLD_TILES = { across: 160, down: 120 } as const;
const [SHEETS, PALETTE_BYTES, POINT_BYTES, MOST_POINTS] = [5, 512, 14, 64];
/** The party stands this far into the part of the ground that is on the screen. */
export const WORLD_STANDS = { across: 10, down: 8 } as const;

export interface SuikodenWorld {
    readonly file: Overlay;
    readonly tiles: Uint16Array;
    /** Whether a tile is ground to walk on. */
    readonly isLand: (tile: number) => boolean;
    /** The game lays one tile of running water under the whole of it, seen where the ground has nothing. */
    readonly picture: (water: number) => SuikodenPicture;
}

export function readSuikodenWorld(name: string, bytes: Uint8Array): SuikodenWorld {
    const file = new Overlay(name, bytes, WORLD_BASE);
    const about = file.pointer(0);
    const scene = file.pointer(about);
    const { across, down } = WORLD_TILES;
    guard(file.u16(scene) === across && file.u16(scene + 2) === down && file.u8(scene + 4) === SHEETS, () => `${name} is not a World Map`);
    const cells = new Overlay(name, file.unpack(file.pointer(scene + 0x14), 2 * across * down), 0);
    const tiles = Uint16Array.from({ length: across * down }, (_, i) => cells.u16(2 * i));
    const firstLand = file.u16(about + 4);
    return { file, tiles, isLand: tile => tile >= firstLand, picture: water => paint(file, scene, tiles, water) };
}

function paint(file: Overlay, scene: number, tiles: Uint16Array, water: number): SuikodenPicture {
    const [width, height] = [WORLD_TILES.across * TILE_PIXELS, WORLD_TILES.down * TILE_PIXELS];
    const sheets = Array.from({ length: SHEETS }, (_, i) => ({
        pixels: file.unpack(file.pointer(file.pointer(scene + 8) + 4 * i), SHEET_PIXELS * SHEET_PIXELS),
        palettes: file.take(file.pointer(file.pointer(scene + 0x10) + 4 * i), 64),
    }));
    const colours = Array.from({ length: file.u8(scene + 5) }, (_, i) => {
        const at = file.pointer(file.pointer(scene + 0xc) + 4 * i);
        return suikodenColours(Uint16Array.from({ length: PALETTE_BYTES / 2 }, (_unused, c) => file.u16(at + 2 * c)));
    });
    const colourOf = (tile: number, pixel: number): number => {
        const sheet = sheets[tile >> 6];
        const palette = sheet && colours[sheet.palettes[tile & 63] ?? 0];
        guard(sheet !== undefined && palette !== undefined, () => `${file.name}: a tile ${tile} on no sheet`);
        const [x, y] = [(tile & 7) * TILE_PIXELS + (pixel % TILE_PIXELS), ((tile & 63) >> 3) * TILE_PIXELS + Math.floor(pixel / TILE_PIXELS)];
        return palette[sheet.pixels[y * SHEET_PIXELS + x] ?? 0] ?? 0;
    };
    /* each tile is made once: the World Map is 19,200 of some 300 */
    const made = new Map<number, Uint32Array>();
    const madeOf = (tile: number): Uint32Array => {
        const known = made.get(tile) ?? Uint32Array.from({ length: TILE_PIXELS * TILE_PIXELS }, (_, pixel) => colourOf(tile, pixel) || colourOf(water, pixel));
        made.set(tile, known);
        return known;
    };
    const out = new Uint32Array(width * height);
    for (const [i, tile] of tiles.entries()) {
        const pixels = madeOf(tile);
        const to = Math.floor(i / WORLD_TILES.across) * TILE_PIXELS * width + (i % WORLD_TILES.across) * TILE_PIXELS;
        for (let y = 0; y < TILE_PIXELS; y++) out.set(pixels.subarray(y * TILE_PIXELS, (y + 1) * TILE_PIXELS), to + y * width);
    }
    return { width, height, pixels: new Uint8Array(out.buffer) };
}

/** A spot on the World Map that a place is gone into from. */
export interface SuikodenWorldPoint {
    /** The place's number in this part of the world. */
    readonly area: number;
    readonly screen: number;
    /** Where one comes out in it, in halves of a tile. */
    readonly arrives: { readonly x: number; readonly y: number };
    /** The party's tile there; null for a place that is only gone to by the story. */
    readonly tile: { readonly x: number; readonly y: number } | null;
}

/** The game's program as it lies on the disc: a header, then what is loaded. */
export const suikodenProgram = (bytes: Uint8Array, base: number): Overlay => new Overlay('MAIN.EXE', bytes.subarray(PROGRAM_HEADER), base);

export function readSuikodenWorldPoints(program: Overlay, table: number, zone: number): SuikodenWorldPoint[] {
    const from = program.findPointer(table - program.base + 4 * zone);
    if (from === null) return [];
    const points: SuikodenWorldPoint[] = [];
    for (let area = 0; area < MOST_POINTS && program.u8(from + POINT_BYTES * area) !== 8; area++) {
        const at = from + POINT_BYTES * area;
        const [column, row] = [program.u16(at + 2), program.u16(at + 4)];
        points.push({
            area,
            screen: program.u8(at + 1),
            arrives: { x: program.u8(at + 6), y: program.u8(at + 7) },
            tile: column === 0 && row === 0 ? null : { x: column + WORLD_STANDS.across, y: row + WORLD_STANDS.down },
        });
    }
    return points;
}
