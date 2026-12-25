import type { PsxDisc } from '../psx-iso.js';
import {
    FFT_WLDCORE_LOAD_ADDR,
    FFT_WLDCORE_LOC_DOTS_OFF,
    FFT_WLDCORE_ROUTE_PTRS_OFF,
} from './addresses.js';
import { readFftMapFiles, SLOT } from './gns.js';

/*
 * Uncompressed on-disc binary parsers for Final Fantasy Tactics (`SCUS-94221`):
 * - Custom FFT font string decoder (`EVENT/WORLD.LZW` & RAM unit/job names).
 * - `MAP/MAP001..115.GNS` -> the mesh of the map as it starts (`gns.ts`) -> its terrain
 *   (`map_terrain_resource_t`, `4,098` B: `width`, `depth`, `tiles[2][256]`).
 * - `WORLD/WLDCORE.BIN` 43 Ivalice location coordinates (`0x2ddfc`) and 48 multi-waypoint road
 *   polylines (`0x2e008`).
 */

export type FftTileKind = 'low' | 'mid' | 'high' | 'water' | 'lava' | 'bridge' | 'blocked';

export interface FftTacticalTile {
    readonly x: number;
    readonly y: number;
    readonly height: number;
    readonly kind: FftTileKind;
    /** Where a unit can stand, the ground before what is over it; none on a tile no unit can be on. */
    readonly floors: readonly FftFloor[];
}

/** A tile's level as a unit stands on it, in the game's steps of height ("h"). */
export interface FftFloor {
    /** in its middle, as the game says it: half its rise up a slope */
    readonly height: number;
    /** south west, south east, north east, north west */
    readonly corners: readonly [number, number, number, number];
    /** the water over it */
    readonly depth: number;
}

export interface FftTacticalGrid {
    readonly mapId: number;
    readonly title: string;
    readonly width: number;
    readonly depth: number;
    readonly tiles: readonly FftTacticalTile[];
}

export interface FftIvaliceWorldGraph {
    readonly nodes: ReadonlyArray<{ readonly nodeId: number; readonly x: number; readonly y: number }>;
    readonly routes: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
}

const WATER_SURFACES = new Set([0x09, 0x0a, 0x0b, 0x0e, 0x0f, 0x10, 0x11, 0x24, 0x2d]);
const LAVA_SURFACE = 0x12;
const SKIP_OPERAND_CODES = new Set([0xe2, 0xe3, 0xe6, 0xe7, 0xe8, 0xec, 0xf5, 0xf6]);

/** Decodes a `0xfe`/`0xff`-terminated Final Fantasy Tactics text buffer to plain ASCII. */
export function decodeFftText(bytes: Uint8Array, startOffset = 0, maxBytes = bytes.length): string {
    const chars: string[] = [];
    const limit = Math.min(bytes.length, startOffset + maxBytes);
    let p = startOffset;
    while (p < limit) {
        const b = bytes[p] ?? 0xfe;
        p++;
        if (b === 0xfe || b === 0xff) break;
        if (b <= 0x09) chars.push(String.fromCharCode(0x30 + b));
        else if (b >= 0x0a && b <= 0x23) chars.push(String.fromCharCode(0x41 + (b - 0x0a)));
        else if (b >= 0x24 && b <= 0x3d) chars.push(String.fromCharCode(0x61 + (b - 0x24)));
        else if (b === 0x3e) chars.push('!');
        else if (b === 0x40) chars.push('?');
        else if (b === 0x41) chars.push('%');
        else if (b === 0x42) chars.push('+');
        else if (b === 0x44) chars.push('/');
        else if (b === 0x46) chars.push(':');
        else if (b === 0x5f) chars.push('.');
        else if (b === 0x8b) chars.push(',');
        else if (b === 0x8d) chars.push('(');
        else if (b === 0x8e) chars.push(')');
        else if (b === 0x91) chars.push('"');
        else if (b === 0x93) chars.push("'");
        else if (b === 0xfa || b === 0xf8) chars.push(' ');
        else if (b >= 0xd0 && b <= 0xdf) {
            const b2 = bytes[p] ?? 0;
            p++;
            if (b === 0xd1 && b2 === 0x17) chars.push('-');
            else if (b === 0xd1 && b2 === 0x19) chars.push(',');
            else if (b === 0xd1 && b2 === 0x1a) chars.push('!');
            else if (b === 0xd1 && b2 === 0x1b) chars.push('...');
            else if (b === 0xd1 && b2 === 0x1c) chars.push('.');
            else if (b === 0xd1 && b2 === 0x1d) chars.push('-');
            else if (b === 0xd9 && b2 === 0xb6) chars.push('.');
            else if (b === 0xd9 && b2 === 0xbc) chars.push(' - ');
            else if (b === 0xd9 && b2 === 0xbd) chars.push(':');
            else if (b === 0xd9 && b2 === 0xbe) chars.push('(');
            else if (b === 0xd9 && b2 === 0xbf) chars.push(')');
            else if (b === 0xd9 && b2 === 0xc0) chars.push('"');
            else if (b === 0xd9 && b2 === 0xc1) chars.push("'");
            else if (b === 0xd9 && b2 === 0xc6) chars.push('/');
            else if (b === 0xda && b2 === 0x73) chars.push(' ');
            else if (b === 0xda && b2 === 0x74) chars.push(',');
            else if (b === 0xda && b2 === 0x76) chars.push("'");
            else if (b === 0xda && b2 === 0x77) chars.push('"');
        } else if (SKIP_OPERAND_CODES.has(b)) {
            p++;
        }
    }
    return chars.join('').replace(/\s+/g, ' ').trim();
}

const BATTLE_MAP_TITLES_SECTION = 21;

/** The first `count` strings of a text section, in the game's order ('' for an empty one). */
export function readFftTextSection(disc: PsxDisc, section: number, count: number): string[] {
    const entry = disc.findFile('EVENT/WORLD.LZW');
    if (!entry || entry.size < 0x80) {
        throw new Error('EVENT/WORLD.LZW missing or truncated on Final Fantasy Tactics disc');
    }
    const buf = disc.readRange(entry.lba, entry.size);
    if (buf.length < 0x80) {
        throw new Error('EVENT/WORLD.LZW read truncated before pointer table');
    }
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let p = 0x80 + view.getUint32(section * 4, true);
    if (p >= buf.length) {
        throw new Error(`EVENT/WORLD.LZW section ${section} pointer out of bounds`);
    }
    const texts: string[] = [];
    while (texts.length < count && p < buf.length) {
        const start = p;
        while (p < buf.length && buf[p] !== 0xfe && buf[p] !== 0xff) {
            const b = buf[p] ?? 0;
            p++;
            if ((b >= 0xd0 && b <= 0xdf) || SKIP_OPERAND_CODES.has(b)) p++;
        }
        const end = p;
        if (p < buf.length) p++;
        texts.push(decodeFftText(buf, start, end - start));
    }
    return texts;
}

export function readFftBattleMapTitles(disc: PsxDisc): ReadonlyMap<number, string> {
    return new Map(
        readFftTextSection(disc, BATTLE_MAP_TITLES_SECTION, 119)
            .map((title, i): [number, string] => [i + 1, title])
            .filter(([, title]) => title.length > 0),
    );
}

const TERRAIN_BYTES = 4098;
const TILE_BYTES = 8;
/** Where a tile's upper level is, after its ground. */
const UPPER_TILES = 256;
/** A slope's sides, two bits each from the lowest: 0 low, 1 sloping, 2 high. */
const SIDES = { east: 0, west: 2, south: 4, north: 6 } as const;
type Side = keyof typeof SIDES;
const OPPOSITE = { east: 'west', west: 'east', south: 'north', north: 'south' } as const;

/**
 * One level of a tile as the game stores it (8 bytes: the surface, the height in steps, how much a
 * slope rises and how deep the water is, the slope's sides, and whether a unit can be there).
 */
function readFloor(terrain: Uint8Array, at: number): FftFloor | null {
    if (((terrain[at + 6] ?? 0) & 3) !== 0) return null;
    const [low, rise, slope] = [terrain[at + 2] ?? 0, (terrain[at + 3] ?? 0) & 31, terrain[at + 4] ?? 0];
    const is = (side: Side): number => (slope >> SIDES[side]) & 3;
    /* a corner is up where one of its sides is; between two sloping sides, where the sides across are down */
    const corner = (a: Side, b: Side): number => {
        const up = is(a) === 2 || is(b) === 2 || (is(a) === 1 && is(b) === 1 && is(OPPOSITE[a]) === 0);
        return up ? low + rise : low;
    };
    return {
        height: fftStepsUp(low, rise),
        corners: [corner('south', 'west'), corner('south', 'east'), corner('north', 'east'), corner('north', 'west')],
        depth: (terrain[at + 3] ?? 0) >> 5,
    };
}

/** How high a tile is in its middle, in steps, from its height byte and its slope's: the number the game shows before its "h". */
export const fftStepsUp = (height: number, slope: number): number => height + (slope & 31) / 2;

export function parseFftTerrainResourceBytes(
    mapId: number,
    title: string,
    terrain: Uint8Array,
    gnsName = 'GNS',
): FftTacticalGrid {
    if (terrain.length < TERRAIN_BYTES) {
        throw new Error(`${gnsName} terrain resource truncated (${terrain.length} < ${TERRAIN_BYTES})`);
    }
    const width = terrain[0] ?? 0;
    const depth = terrain[1] ?? 0;
    if (width <= 0 || width > 24 || depth <= 0 || depth > 24) {
        throw new Error(`${gnsName} invalid terrain dimensions ${width}x${depth}`);
    }

    /* Compute walkable height range for relative low/mid/high elevation shading */
    const heights: number[] = [];
    for (let y = 0; y < depth; y++) {
        for (let x = 0; x < width; x++) {
            const o0 = 2 + (y * width + x) * 8;
            const flags0 = terrain[o0 + 6] ?? 0;
            if ((flags0 & 0x03) === 0) {
                heights.push(terrain[o0 + 2] ?? 0);
            }
        }
    }
    let minH = 0;
    let maxH = 8;
    if (heights.length > 0) {
        minH = heights[0] ?? 0;
        maxH = minH;
        for (const h of heights) {
            if (h < minH) minH = h;
            if (h > maxH) maxH = h;
        }
    }
    const spanH = Math.max(3, maxH - minH);

    const tiles: FftTacticalTile[] = [];
    for (let y = 0; y < depth; y++) {
        for (let x = 0; x < width; x++) {
            const idx0 = y * width + x;
            const o0 = 2 + idx0 * 8;
            const o1 = 2 + (UPPER_TILES + idx0) * TILE_BYTES;

            const surface0 = (terrain[o0] ?? 0) & 0x3f;
            const h0 = terrain[o0 + 2] ?? 0;
            const waterDepth0 = (terrain[o0 + 3] ?? 0) >>> 5;
            const blocked0 = (terrain[o0 + 6] ?? 0) & 0x03;

            const h1 = terrain[o1 + 2] ?? 0;
            const blocked1 = (terrain[o1 + 6] ?? 0) & 0x03;
            const hasUpperBridge = blocked1 === 0 && h1 > h0;

            let kind: FftTileKind;
            if (hasUpperBridge) {
                kind = 'bridge';
            } else if (blocked0 !== 0) {
                kind = 'blocked';
            } else if (surface0 === LAVA_SURFACE) {
                kind = 'lava';
            } else if (waterDepth0 > 0 || WATER_SURFACES.has(surface0)) {
                kind = 'water';
            } else {
                const rel = (h0 - minH) / spanH;
                kind = rel >= 0.66 ? 'high' : rel >= 0.33 ? 'mid' : 'low';
            }

            tiles.push({
                x,
                y,
                height: hasUpperBridge ? h1 : h0,
                kind,
                floors: [readFloor(terrain, o0), hasUpperBridge ? readFloor(terrain, o1) : null].filter(f => f !== null),
            });
        }
    }

    return {
        mapId,
        title,
        width,
        depth,
        tiles,
    };
}

export function parseFftTacticalGrid(
    disc: PsxDisc,
    mapId: number,
    mapTitles: ReadonlyMap<number, string>,
): FftTacticalGrid {
    const files = readFftMapFiles(disc, mapId);
    const terrain = files.get(SLOT.terrain, TERRAIN_BYTES);
    const title = mapTitles.get(mapId) ?? `Battlefield MAP${mapId.toString().padStart(3, '0')}`;
    return parseFftTerrainResourceBytes(mapId, title, terrain, files.name);
}

export function parseFftIvaliceWorldGraph(disc: PsxDisc): FftIvaliceWorldGraph {
    const entry = disc.findFile('WORLD/WLDCORE.BIN');
    if (!entry || entry.size <= FFT_WLDCORE_ROUTE_PTRS_OFF + 48 * 4) {
        throw new Error('WORLD/WLDCORE.BIN missing or truncated on Final Fantasy Tactics disc');
    }
    const buf = disc.readRange(entry.lba, entry.size);
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

    const nodes: Array<{ nodeId: number; x: number; y: number }> = [];
    for (let id = 0; id < 43; id++) {
        const off = FFT_WLDCORE_LOC_DOTS_OFF + id * 8;
        nodes.push({
            nodeId: id,
            x: view.getInt16(off, true),
            y: view.getInt16(off + 4, true),
        });
    }

    const routes: Array<Array<readonly [number, number]>> = [];
    for (let r = 0; r < 48; r++) {
        const ptr = view.getUint32(FFT_WLDCORE_ROUTE_PTRS_OFF + r * 4, true);
        const recOff = ptr - FFT_WLDCORE_LOAD_ADDR;
        if (recOff < 0 || recOff + 4 > buf.length) continue;
        const pointCount = buf[recOff] ?? 0;
        if (pointCount < 2 || recOff + 4 + pointCount * 12 > buf.length) continue;
        const pts: Array<readonly [number, number]> = [];
        for (let i = 0; i < pointCount; i++) {
            const wo = recOff + 4 + i * 12;
            pts.push([view.getInt16(wo, true), view.getInt16(wo + 2, true)]);
        }
        routes.push(pts);
    }

    return { nodes, routes };
}
