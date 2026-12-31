/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import { guard, guardNotNull } from '@mabelguide/sdk';
import { suikodenColours, type SuikodenPicture } from '../suikoden/paint.js';
import type { Suikoden2Area, Suikoden2Ground } from './area.js';
import { floorFrom } from './ground.js';
import { blended } from './paint.js';
import type { SuikodenGround, Spot } from '../suikoden/ground.js';

/*
 * A part of the World Map: a place like any other to the game, with one screen, but its tiles are half as wide and of
 * sixteen colours, so a tile is a step.
 */
const [TILE, SHEET_TILES, SHEET_BYTES, SHEET_ROW_BYTES, COLOURS, SEE_THROUGH, NO_BLEND] = [8, 256, 8192, 64, 16, 0x8000, 4];
const UNSEEN = 0xf000;
/** Behind the water's own tiles the game draws a light that goes from 255 at the top of the TV to 32 at its foot: this is the middle.
 * Seen so beside the lake in a run, 2026-12-31. */
const LIGHT_ON_WATER = 0xff8f8f8f;

export interface Suikoden2World {
    /** In steps. */
    readonly width: number;
    readonly height: number;
    readonly ground: Suikoden2Ground;
    readonly tiles: Uint16Array;
}

export function readSuikoden2World(area: Suikoden2Area): Suikoden2World {
    const ground = area.ground(0);
    guardNotNull(ground, () => `${area.file.name}: no World Map`);
    const { file, at } = ground;
    const [width, height] = [file.u16(at) / TILE, file.u16(at + 2) / TILE];
    guard(ground.layerCount === 1, () => `${file.name}: ${ground.layerCount} layers`);
    const packed = file.unpack(file.pointer(file.pointer(at + 24)), width * height * 2);
    return { width, height, ground, tiles: Uint16Array.from({ length: width * height }, (_, i) => (packed[2 * i] ?? 0) | ((packed[2 * i + 1] ?? 0) << 8)) };
}

/** Where one can walk of it, from where a place is left to it. */
export function worldFloor({ width, height, ground, tiles }: Suikoden2World, starts: readonly Spot[]): SuikodenGround {
    const { file, at, sheetCount } = ground;
    const walls = file.pointer(at + 40);
    const blocked = Uint8Array.from(tiles, tile => {
        const wall = file.findPointer(walls + 4 * ((tile & UNSEEN) !== 0 ? sheetCount : tile >> 8));
        return wall === null ? 0 : (file.u8(wall + ((tile & 255) >> 2)) >> (6 - (tile & 3) * 2)) & 1;
    });
    return floorFrom(blocked, width, height, starts);
}

export function paintSuikoden2World({ width, height, ground, tiles }: Suikoden2World): SuikodenPicture {
    const { file, at, sheetCount, paletteCount } = ground;
    const pointers = (from: number, count: number): number[] => Array.from({ length: count }, (_, i) => file.pointer(file.pointer(at + from) + 4 * i));
    const sheets = pointers(20, sheetCount).map(sheet => file.unpack(sheet, SHEET_BYTES));
    const choices = pointers(36, sheetCount).map(choice => file.take(choice, SHEET_TILES));
    const palettes = pointers(32, paletteCount).map(palette => {
        const words = Uint16Array.from({ length: COLOURS }, (_, i) => file.u16(palette + 2 * i));
        return { words, colours: suikodenColours(words) };
    });
    const out = new Uint32Array(width * height * TILE * TILE).fill(LIGHT_ON_WATER);
    for (const [i, tile] of tiles.entries()) {
        const [number, place] = [tile >> 8, tile & 255];
        const [sheet, palette] = [sheets[number], palettes[choices[number]?.[place] ?? -1]];
        if (sheet === undefined || palette === undefined || (tile & UNSEEN) !== 0) continue;
        const [left, top, blend] = [(i % width) * TILE, Math.floor(i / width) * TILE, ground.blend(number)];
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
            const [column, row] = [(place & 15) * TILE + x, (place >> 4) * TILE + y];
            const two = sheet[row * SHEET_ROW_BYTES + (column >> 1)] ?? 0;
            const index = (column & 1) === 0 ? two & 15 : two >> 4;
            const colour = palette.colours[index] ?? 0;
            const to = (top + y) * width * TILE + left + x;
            if (index !== 0 && colour !== 0) out[to] = blend < NO_BLEND && ((palette.words[index] ?? 0) & SEE_THROUGH) !== 0 ? blended(colour, out[to] ?? 0, blend) : colour;
        }
    }
    return { width: width * TILE, height: height * TILE, pixels: new Uint8Array(out.buffer) };
}
