import type { PsxDisc } from '../psx-iso.js';
import {
    FFT_WLDCORE_LOAD_ADDR,
    FFT_WLDCORE_LOC_DOTS_OFF,
    FFT_WLDCORE_ROUTE_PTRS_OFF,
} from './addresses.js';

/*
 * Uncompressed on-disc binary parsers for Final Fantasy Tactics (`SCUS-94221`):
 * - Custom FFT font string decoder (`EVENT/WORLD.LZW` & RAM unit/job names).
 * - `MAP/MAP001..119.GNS` -> primary mesh (`0x2e` / `0x2f` / `0x30`) -> `chunk_offsets[0x1a]`
 *   (`+0x68`) -> `map_terrain_resource_t` (`4,098` B: `width`, `depth`, `tiles[2][256]`).
 * - `WORLD/WLDCORE.BIN` 43 Ivalice location coordinates (`0x2ddfc`) and 48 multi-waypoint road
 *   polylines (`0x2e008`).
 */

export type FftTileKind = 'low' | 'mid' | 'high' | 'water' | 'lava' | 'bridge' | 'blocked';

export interface FftTacticalTile {
    readonly x: number;
    readonly y: number;
    readonly height: number;
    readonly kind: FftTileKind;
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

export function findFftPrimaryMeshRecord(
    gns: Uint8Array,
    gnsName = 'GNS',
): { meshLba: number; meshLen: number } {
    const gnsView = new DataView(gns.buffer, gns.byteOffset, gns.byteLength);
    for (let off = 0; off + 20 <= gns.length; off += 20) {
        const rtype = gns[off + 5] ?? 0;
        if (rtype === 0x80 || rtype === 0) break;
        const len = gnsView.getUint32(off + 12, true);
        if ((rtype === 0x2e || rtype === 0x2f || rtype === 0x30) && len >= 4300) {
            const meshLba = gnsView.getUint32(off + 8, true);
            if (meshLba > 0) return { meshLba, meshLen: len };
        }
    }
    throw new Error(`${gnsName} contains no primary mesh record`);
}

export function parseFftTerrainResourceBytes(
    mapId: number,
    title: string,
    terrain: Uint8Array,
    gnsName = 'GNS',
): FftTacticalGrid {
    if (terrain.length < 4098) {
        throw new Error(`${gnsName} terrain resource truncated (${terrain.length} < 4098)`);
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
            const o1 = 2 + (256 + idx0) * 8;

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
    const gnsName = `MAP/MAP${mapId.toString().padStart(3, '0')}.GNS`;
    const gnsEntry = disc.findFile(gnsName);
    if (!gnsEntry || gnsEntry.size <= 0) {
        throw new Error(`${gnsName} missing on Final Fantasy Tactics disc`);
    }
    const gns = disc.readRange(gnsEntry.lba, gnsEntry.size);
    const { meshLba, meshLen } = findFftPrimaryMeshRecord(gns, gnsName);

    const meshHdr = disc.readRange(meshLba, 0x70);
    const hdrView = new DataView(meshHdr.buffer, meshHdr.byteOffset, meshHdr.byteLength);
    const terrainOff = hdrView.getUint32(0x68, true);
    if (terrainOff <= 0 || terrainOff + 4098 > meshLen) {
        throw new Error(`${gnsName} mesh terrain offset 0x${terrainOff.toString(16)} out of bounds`);
    }

    const terrain = disc.readRange(meshLba, 4098, terrainOff);
    const title = mapTitles.get(mapId) ?? `Battlefield MAP${mapId.toString().padStart(3, '0')}`;
    return parseFftTerrainResourceBytes(mapId, title, terrain, gnsName);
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
