import type { Vec3 } from '../topdown.js';
import { VS_EXE_ZONE_MAP_FILE_OFFSET } from './addresses.js';

/*
 * Vagrant Story (`SLUS-01040`) `MAP/MAP000.MPD`..`MAP511.MPD` walkmesh, doorway, and treasure-chest
 * binary parser:
 * - 48-byte top-level header (`roomSectionOffset = 0x30`), followed by 24 u32 sub-section lengths.
 * - Sub-section 1 (`collisionMapSection`): `width x height` 128x128-unit tiles + 4x4 sub-cell void mask.
 * - Sub-section 2 (`tileMap`): per-tile shape (`(word >> 10) & 7`, 5 = blocked obstacle).
 * - Sub-section 3 (`doorSection`): 12-byte `vs_Warp` trigger tiles & destination `(zndId, mpdIndex)`.
 * - Sub-section 10 (`sectionB`): `+0x30` `isWorkshop`, `+0x50` `s16 sceneId` (1..30 Lea Monde area).
 * - Sub-section 18 (`section13`): 564-byte treasure chest placements + `chestFlagIndex` (`0..63`).
 */

const TILE_UNITS = 128;
const HALF_TILE = 64;
const MPD_HEADER_BYTES = 0x30;
const ROOM_SUBHEADER_COUNT = 24;
const ROOM_SUBHEADER_BYTES = ROOM_SUBHEADER_COUNT * 4;
const DOOR_WARP_BYTES = 12;
const CHEST_RECORD_BYTES = 0x234;
const SHAPE_BLOCKED = 5;

export interface VsDoorExit {
    readonly destMpdId: number | null;
    readonly position: Vec3;
}

export interface VsChestPin {
    readonly chestFlagIndex: number;
    readonly position: Vec3;
}

export interface VsRoomFloorplan {
    readonly mpdId: number;
    readonly sceneId: number;
    readonly isWorkshop: boolean;
    readonly width: number;
    readonly height: number;
    /** Lower-layer walkable tile `[tx, tz]` coordinates (each covers `[tx*128..(tx+1)*128]`). */
    readonly lowerTiles: ReadonlyArray<readonly [number, number]>;
    /** Upper-layer / bridge walkable tile `[tx, tz]` coordinates. */
    readonly upperTiles: ReadonlyArray<readonly [number, number]>;
    /** Walkable perimeter wall segments `[a, b]` in world `(x, 0, z)` units. */
    readonly wallSegments: ReadonlyArray<readonly [Vec3, Vec3]>;
    readonly doors: readonly VsDoorExit[];
    readonly chests: readonly VsChestPin[];
}

export interface VsZoneMapLookup {
    resolveMpdId(zndId: number, mapIndex: number): number | null;
    readonly activeMpdIds: readonly number[];
}

/** Reads `vs_main_locationZoneMapIds` (`u8[1024]` at `SLUS_010.40` offset `0x3F8CC`). */
export function readVsZoneMapLookup(exeBytes: Uint8Array): VsZoneMapLookup {
    if (VS_EXE_ZONE_MAP_FILE_OFFSET + 1024 > exeBytes.length) {
        throw new Error('SLUS_010.40 too short for vs_main_locationZoneMapIds');
    }
    const map = new Map<number, number>();
    const active: number[] = [];
    for (let locId = 0; locId < 512; locId++) {
        const znd = exeBytes[VS_EXE_ZONE_MAP_FILE_OFFSET + 2 * locId] ?? 0;
        const mpd = exeBytes[VS_EXE_ZONE_MAP_FILE_OFFSET + 2 * locId + 1] ?? 0;
        if (znd === 0 && mpd === 0 && locId > 0) continue;
        const key = (znd << 8) | mpd;
        if (!map.has(key)) {
            map.set(key, locId);
            active.push(locId);
        }
    }
    return {
        resolveMpdId: (zndId, mapIndex) => map.get((zndId << 8) | mapIndex) ?? null,
        activeMpdIds: active,
    };
}

function tileHasFloor(
    colBytes: Uint8Array,
    colView: DataView,
    width: number,
    height: number,
    numBlocks: number,
    layer: 0 | 1,
    tx: number,
    tz: number,
): boolean {
    const cellOffset = 8 + (layer * width * height + tz * width + tx) * 2;
    if (cellOffset + 2 > colBytes.length) return false;
    const cell = colView.getUint16(cellOffset, true);
    const blockIdx = cell & 0x07ff;
    if (blockIdx >= numBlocks) return false;
    const poolStart = 8 + width * height * 4 + blockIdx * 16;
    if (poolStart + 16 > colBytes.length) return false;
    for (let i = 0; i < 16; i++) {
        if (((colBytes[poolStart + i] ?? 0x80) & 0x80) === 0) return true;
    }
    return false;
}

function extractWalkableTiles(
    colSec: Uint8Array,
    tileSec: Uint8Array,
): {
    width: number;
    height: number;
    lowerTiles: Array<readonly [number, number]>;
    upperTiles: Array<readonly [number, number]>;
    wallSegments: Array<readonly [Vec3, Vec3]>;
} {
    if (colSec.length < 8) {
        return { width: 0, height: 0, lowerTiles: [], upperTiles: [], wallSegments: [] };
    }
    const colView = new DataView(colSec.buffer, colSec.byteOffset, colSec.byteLength);
    const width = colView.getInt16(0, true);
    const height = colView.getInt16(2, true);
    const numBlocks = colView.getInt16(6, true);
    if (width <= 0 || height <= 0 || width > 64 || height > 64) {
        return { width: 0, height: 0, lowerTiles: [], upperTiles: [], wallSegments: [] };
    }

    const tileView = new DataView(tileSec.buffer, tileSec.byteOffset, tileSec.byteLength);
    const layerStride = width * height * 4;
    const tileLayers = layerStride > 0 ? Math.floor(tileSec.length / layerStride) : 0;

    const isWalkable = (layer: 0 | 1, tx: number, tz: number): boolean => {
        if (!tileHasFloor(colSec, colView, width, height, numBlocks, layer, tx, tz)) return false;
        if (layer < tileLayers) {
            const off = (layer * width * height + tz * width + tx) * 4;
            if (off + 4 <= tileSec.length) {
                const shape = (tileView.getUint32(off, true) >>> 10) & 0x07;
                if (shape === SHAPE_BLOCKED) return false;
            }
        }
        return true;
    };

    const lowerTiles: Array<readonly [number, number]> = [];
    const upperTiles: Array<readonly [number, number]> = [];
    const anyGrid = new Set<string>();
    for (let tz = 0; tz < height; tz++) {
        for (let tx = 0; tx < width; tx++) {
            const lo = isWalkable(0, tx, tz);
            const hi = isWalkable(1, tx, tz);
            if (lo) lowerTiles.push([tx, tz]);
            if (hi && !lo) upperTiles.push([tx, tz]);
            if (lo || hi) anyGrid.add(`${tx},${tz}`);
        }
    }

    const wallSegments: Array<readonly [Vec3, Vec3]> = [];
    for (const [tx, tz] of [...lowerTiles, ...upperTiles]) {
        const x0 = tx * TILE_UNITS;
        const x1 = (tx + 1) * TILE_UNITS;
        const z0 = tz * TILE_UNITS;
        const z1 = (tz + 1) * TILE_UNITS;
        if (!anyGrid.has(`${tx},${tz - 1}`)) wallSegments.push([[x0, 0, z0], [x1, 0, z0]]);
        if (!anyGrid.has(`${tx},${tz + 1}`)) wallSegments.push([[x0, 0, z1], [x1, 0, z1]]);
        if (!anyGrid.has(`${tx - 1},${tz}`)) wallSegments.push([[x0, 0, z0], [x0, 0, z1]]);
        if (!anyGrid.has(`${tx + 1},${tz}`)) wallSegments.push([[x1, 0, z0], [x1, 0, z1]]);
    }

    return { width, height, lowerTiles, upperTiles, wallSegments };
}

function parseDoors(doorSec: Uint8Array, lookup: VsZoneMapLookup): VsDoorExit[] {
    const view = new DataView(doorSec.buffer, doorSec.byteOffset, doorSec.byteLength);
    const count = Math.floor(doorSec.length / DOOR_WARP_BYTES);
    const grouped = new Map<string, { destMpdId: number | null; xs: number[]; zs: number[] }>();
    for (let i = 0; i < count; i++) {
        const off = i * DOOR_WARP_BYTES;
        const destZnd = doorSec[off] ?? 0;
        const destMap = doorSec[off + 1] ?? 0;
        const packed = view.getUint16(off + 2, true);
        const tileX = packed & 0x1f;
        const tileZ = (packed >>> 5) & 0x1f;
        const doorId = doorSec[off + 8] ?? i;
        const key = `${destZnd}:${destMap}:${doorId}`;
        const existing = grouped.get(key) ?? {
            destMpdId: lookup.resolveMpdId(destZnd, destMap),
            xs: [],
            zs: [],
        };
        existing.xs.push(tileX * TILE_UNITS + HALF_TILE);
        existing.zs.push(tileZ * TILE_UNITS + HALF_TILE);
        grouped.set(key, existing);
    }
    return [...grouped.values()].map(g => ({
        destMpdId: g.destMpdId,
        position: [
            Math.round(g.xs.reduce((a, b) => a + b, 0) / g.xs.length),
            0,
            Math.round(g.zs.reduce((a, b) => a + b, 0) / g.zs.length),
        ],
    }));
}

function parseChests(chestSec: Uint8Array): VsChestPin[] {
    const view = new DataView(chestSec.buffer, chestSec.byteOffset, chestSec.byteLength);
    const count = Math.floor(chestSec.length / CHEST_RECORD_BYTES);
    return Array.from({ length: count }, (_, i): VsChestPin => {
        const off = i * CHEST_RECORD_BYTES;
        const tileX = view.getInt16(off, true);
        const tileZ = view.getInt16(off + 2, true);
        const flagIdx = view.getInt16(off + 0x10, true);
        return {
            chestFlagIndex: flagIdx,
            position: [tileX * TILE_UNITS + HALF_TILE, 0, tileZ * TILE_UNITS + HALF_TILE],
        };
    });
}

/** Parses one `MAP/MAPxxx.MPD` file into its walkmesh floorplan, doorways, and chests. */
export function parseVsMpdRoom(
    mpdId: number,
    mpdBytes: Uint8Array,
    lookup: VsZoneMapLookup,
): VsRoomFloorplan | null {
    if (mpdBytes.length < MPD_HEADER_BYTES + ROOM_SUBHEADER_BYTES) return null;
    const view = new DataView(mpdBytes.buffer, mpdBytes.byteOffset, mpdBytes.byteLength);
    const roomOff = view.getUint32(0, true);
    const roomLen = view.getUint32(4, true);
    if (
        roomOff < MPD_HEADER_BYTES ||
        roomOff + ROOM_SUBHEADER_BYTES > mpdBytes.length ||
        roomOff + roomLen > mpdBytes.length
    ) {
        return null;
    }

    const lengths = Array.from({ length: ROOM_SUBHEADER_COUNT }, (_, i) =>
        view.getUint32(roomOff + 4 * i, true),
    );
    const subfiles: Uint8Array[] = [];
    let cursor = roomOff + ROOM_SUBHEADER_BYTES;
    for (const len of lengths) {
        const end = Math.min(mpdBytes.length, cursor + len);
        subfiles.push(mpdBytes.subarray(cursor, end));
        cursor = end;
    }

    const secB = subfiles[10];
    if (!secB || secB.length < 0x52) return null;
    const secBView = new DataView(secB.buffer, secB.byteOffset, secB.byteLength);
    const isWorkshop = (secB[0x30] ?? 0) !== 0;
    const sceneId = secBView.getInt16(0x50, true);

    const { width, height, lowerTiles, upperTiles, wallSegments } = extractWalkableTiles(
        subfiles[1] ?? new Uint8Array(0),
        subfiles[2] ?? new Uint8Array(0),
    );
    if (lowerTiles.length === 0 && upperTiles.length === 0) return null;

    return {
        mpdId,
        sceneId,
        isWorkshop,
        width,
        height,
        lowerTiles,
        upperTiles,
        wallSegments,
        doors: parseDoors(subfiles[3] ?? new Uint8Array(0), lookup),
        chests: parseChests(subfiles[18] ?? new Uint8Array(0)),
    };
}
