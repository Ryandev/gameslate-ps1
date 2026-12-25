/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import type { Vec3 } from '../topdown.js';
import { VS_EXE_ZONE_MAP_FILE_OFFSET } from './addresses.js';
import { SHAPE_FULL, vsGround, type VsGround } from './ground.js';
import { decodeVsString } from './items.js';
import { vsEffectiveSceneId } from './places.js';

/*
 * Vagrant Story (`SLUS-01040`) `MAP/MAP000.MPD`..`MAP511.MPD`, `SMALL/SCEN001..030.ARM`, and
 * `MENU/MENU5.PRG` walkmesh, room-title, doorway, lock-requirement, and treasure-chest parser:
 * - 48-byte `.MPD` top-level header (`roomSectionOffset = 0x30`), followed by 24 u32 sub-lengths.
 * - Sub-section 1 (`collisionMapSection`): `width x height` 128x128-unit tiles + 4x4 sub-cell void mask.
 * - Sub-section 2 (`tileMap`): per-tile shape (`(word >> 10) & 7`, 5 = blocked obstacle).
 * - Sub-section 3 (`doorSection`): 12-byte `vs_Warp` trigger tiles & destination `(zndId, mpdIndex)`.
 * - Sub-section 10 (`sectionB`): `+0x30` `isWorkshop`, `+0x50` `s16 sceneId` (1..30 Lea Monde area).
 * - Sub-section 14 (`sectionF`): embedded `scene_arm` (`rooms[0].points[warp.doorId]` lock & exit IDs).
 * - Header files 4 (`MpdEnemy[]`) and 5 (`vs_Loot`): what the room's foes and chest hold.
 * - Sub-section 18 (`section13`): 564-byte treasure chest placements + `chestFlagIndex` (`0..63`).
 */

const TILE_UNITS = 128;
const HALF_TILE = 64;
const MPD_HEADER_BYTES = 0x30;
const ROOM_SUBHEADER_COUNT = 24;
const ROOM_SUBHEADER_BYTES = ROOM_SUBHEADER_COUNT * 4;
const DOOR_WARP_BYTES = 12;
const CHEST_RECORD_BYTES = 0x234;
/* the MPD header's fifth and sixth files: who stands in the room, and its chest's loot */
const HEADER_ENEMIES = 0x20;
const HEADER_LOOT = 0x28;
const ENEMY_BYTES = 0x28; // sizeof(MpdEnemy)
const ENEMY_ITEMS = 0x1a; // MpdEnemy.itemId, item2Id, item3Id
const ENEMY_ITEM3_RATE = 0x22; // MpdEnemy.item3Count, a chance in 255
const LOOT_MISC = 0x214; // vs_Loot.misc[3], { u16 id; u8 difficultyFlags; u8 count }
const LOOT_BYTES = 0x220; // sizeof(vs_Loot)
const SURE_DROP_RATE = 255;
const SHAPE_BLOCKED = 5;

const MENU5_CONNECTING_MAPS_OFFSET = 0x5e30;
const MENU5_DOORS_OFFSET = 0x60b0;
const ARM_POINT_CROSS_AREA_FLAG = 0x04;

export interface VsMenu5DoorTables {
    readonly connectingAreas: readonly string[];
    readonly doorLocks: readonly string[];
}

export interface VsDoorExit {
    readonly destMpdId: number | null;
    readonly position: Vec3;
    readonly connectingLabel?: string;
    readonly lockLabel?: string;
}

export interface VsChestPin {
    readonly chestFlagIndex: number;
    readonly position: Vec3;
}

/** A thing (`ITEMNAME.BIN` id) a room holds: in its chest, or carried by a foe there. */
export interface VsRoomItem {
    readonly itemId: number;
    readonly from: 'chest' | 'foe' | 'foe-sometimes';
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
    /** The same floor's ground with its heights, y up (`ground.ts`): worked out when asked for,
     * since every part of the maps reads every room. */
    readonly ground: () => VsGround;
    readonly doors: readonly VsDoorExit[];
    readonly chests: readonly VsChestPin[];
    readonly items: readonly VsRoomItem[];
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
        /* `znd === 0` entries are non-room cutscene/dummy sentinels (`ZONE000.ZND`) */
        if (znd === 0) continue;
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

function readVsWordOffsetStringTable(bytes: Uint8Array, baseOffset: number): string[] {
    if (baseOffset + 2 > bytes.length) return [];
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint16(baseOffset, true);
    if (count < 1 || count > 256 || baseOffset + 2 * count > bytes.length) return [];
    return Array.from({ length: count }, (_, i) => {
        const wordOff = view.getUint16(baseOffset + 2 * i, true);
        const strOff = baseOffset + wordOff * 2;
        return strOff < bytes.length ? decodeVsString(bytes, strOff, 48) : '';
    });
}

/** Reads `connectingMaps` (`0x5E30`) and `doors` (`0x60B0`) lock names from `MENU/MENU5.PRG`. */
export function parseVsMenu5DoorTables(menu5Bytes: Uint8Array): VsMenu5DoorTables {
    return {
        connectingAreas: readVsWordOffsetStringTable(menu5Bytes, MENU5_CONNECTING_MAPS_OFFSET),
        doorLocks: readVsWordOffsetStringTable(menu5Bytes, MENU5_DOORS_OFFSET),
    };
}

/** Reads official English room titles (`mpdId -> title`) from `SMALL/SCEN001..030.ARM`. */
export function parseVsArmRoomTitles(
    armBytes: Uint8Array,
    lookup: VsZoneMapLookup,
    into = new Map<number, string>(),
): Map<number, string> {
    if (armBytes.length < 4) return into;
    const view = new DataView(armBytes.buffer, armBytes.byteOffset, armBytes.byteLength);
    const numRooms = view.getUint32(0, true);
    if (numRooms < 1 || numRooms > 128 || 4 + 12 * numRooms > armBytes.length) return into;

    const headers: Array<{ gfxLen: number; zndId: number; map1Based: number }> = [];
    let gfxTotal = 0;
    for (let r = 0; r < numRooms; r++) {
        const off = 4 + 12 * r;
        const gfxLen = view.getUint32(off + 4, true);
        const zndId = view.getUint16(off + 8, true);
        const map1Based = view.getUint16(off + 10, true);
        headers.push({ gfxLen, zndId, map1Based });
        gfxTotal += gfxLen;
    }

    const infoBase = 4 + 12 * numRooms + gfxTotal;
    if (infoBase + 36 * numRooms > armBytes.length) return into;

    headers.forEach((hdr, r) => {
        if (hdr.map1Based === 0) return;
        const mpdId = lookup.resolveMpdId(hdr.zndId, hdr.map1Based - 1);
        if (mpdId === null) return;
        const title = decodeVsString(armBytes, infoBase + 36 * r, 32);
        if (title.length > 0) into.set(mpdId, title);
    });
    return into;
}

interface ArmDoorPoint {
    readonly pointId: number;
    readonly flags: number;
    readonly lock: number;
}

function parseSectionFRoom0Points(secF: Uint8Array): ArmDoorPoint[] {
    if (secF.length < 16) return [];
    const view = new DataView(secF.buffer, secF.byteOffset, secF.byteLength);
    const numRooms = view.getUint32(0, true);
    if (numRooms < 1 || numRooms > 64 || 4 + 12 * numRooms > secF.length) return [];
    const gfx0Len = view.getUint32(8, true);
    const gfx0Start = 4 + 12 * numRooms;
    if (gfx0Start + gfx0Len > secF.length || gfx0Len < 24) return [];

    let pos = gfx0Start;
    const end = gfx0Start + gfx0Len;
    const nv = view.getUint32(pos, true);
    pos += 4 + 8 * nv;
    for (let block = 0; block < 4; block++) {
        if (pos + 4 > end) return [];
        const count = view.getUint32(pos, true);
        pos += 4 + 4 * count;
    }
    if (pos + 4 > end) return [];
    const numPoints = view.getUint32(pos, true);
    pos += 4;
    if (pos + 4 * numPoints > end) return [];

    return Array.from({ length: numPoints }, (_, i): ArmDoorPoint => {
        const pOff = pos + 4 * i;
        return {
            pointId: secF[pOff + 1] ?? 0,
            flags: secF[pOff + 2] ?? 0,
            lock: secF[pOff + 3] ?? 0,
        };
    });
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
    ground: () => VsGround;
} {
    if (colSec.length < 8) {
        throw new Error(`Vagrant Story MPD collisionMapSection truncated (${colSec.length} < 8 B)`);
    }
    const colView = new DataView(colSec.buffer, colSec.byteOffset, colSec.byteLength);
    const width = colView.getInt16(0, true);
    const height = colView.getInt16(2, true);
    const numBlocks = colView.getInt16(6, true);
    if (width <= 0 || height <= 0 || width > 64 || height > 64) {
        throw new Error(`Vagrant Story MPD invalid tile dimensions ${width}x${height}`);
    }

    const tileView = new DataView(tileSec.buffer, tileSec.byteOffset, tileSec.byteLength);
    const layerStride = width * height * 4;
    const tileLayers = layerStride > 0 ? Math.floor(tileSec.length / layerStride) : 0;

    /* a tile the map has no shape for is a whole one */
    const shapeOf = (layer: 0 | 1, tx: number, tz: number): number => {
        const off = (layer * width * height + tz * width + tx) * 4;
        return layer < tileLayers && off + 4 <= tileSec.length
            ? (tileView.getUint32(off, true) >>> 10) & 0x07
            : 0;
    };

    const isWalkable = (layer: 0 | 1, tx: number, tz: number): boolean => {
        if (!tileHasFloor(colSec, colView, width, height, numBlocks, layer, tx, tz)) return false;
        return shapeOf(layer, tx, tz) !== SHAPE_BLOCKED;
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

    /* nearly every upper tile is a doorway: blocked on the floor's layer, and walked through on the way out */
    const doorways = new Set(upperTiles.map(([tx, tz]) => `${tx},${tz}`));
    const ground = () =>
        vsGround(colSec, (tx, tz) => (doorways.has(`${tx},${tz}`) ? SHAPE_FULL : shapeOf(0, tx, tz)));
    return { width, height, lowerTiles, upperTiles, wallSegments, ground };
}

function cleanMenu5Label(raw: string | undefined): string | undefined {
    if (!raw || raw.length === 0 || raw === 'Unknown') return undefined;
    return raw === 'Oneway' ? 'One-way' : raw;
}

function parseDoors(
    doorSec: Uint8Array,
    secF: Uint8Array,
    lookup: VsZoneMapLookup,
    menu5?: VsMenu5DoorTables,
): VsDoorExit[] {
    const view = new DataView(doorSec.buffer, doorSec.byteOffset, doorSec.byteLength);
    const count = Math.floor(doorSec.length / DOOR_WARP_BYTES);
    const points = parseSectionFRoom0Points(secF);
    const grouped = new Map<
        string,
        {
            destMpdId: number | null;
            doorId: number;
            xs: number[];
            zs: number[];
        }
    >();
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
            doorId,
            xs: [],
            zs: [],
        };
        existing.xs.push(tileX * TILE_UNITS + HALF_TILE);
        existing.zs.push(tileZ * TILE_UNITS + HALF_TILE);
        grouped.set(key, existing);
    }
    return [...grouped.values()].map((g): VsDoorExit => {
        const pt = points[g.doorId];
        const connectingLabel =
            pt && (pt.flags & ARM_POINT_CROSS_AREA_FLAG) !== 0
                ? cleanMenu5Label(menu5?.connectingAreas[pt.pointId])
                : undefined;
        const lockLabel =
            pt && pt.lock > 0 ? cleanMenu5Label(menu5?.doorLocks[pt.lock - 1]) : undefined;
        return {
            destMpdId: g.destMpdId,
            position: [
                Math.round(g.xs.reduce((a, b) => a + b, 0) / g.xs.length),
                0,
                Math.round(g.zs.reduce((a, b) => a + b, 0) / g.zs.length),
            ],
            ...(connectingLabel ? { connectingLabel } : {}),
            ...(lockLabel ? { lockLabel } : {}),
        };
    });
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

function headerFile(mpdBytes: Uint8Array, at: number): Uint8Array {
    const view = new DataView(mpdBytes.buffer, mpdBytes.byteOffset, mpdBytes.byteLength);
    const offset = view.getUint32(at, true);
    const length = view.getUint32(at + 4, true);
    if (offset + length > mpdBytes.length) {
        throw new RangeError(`Vagrant Story MPD file at header 0x${at.toString(16)} runs past its end`);
    }
    return mpdBytes.subarray(offset, offset + length);
}

/** The consumables, keys and grimoires in the room's chest and on its foes (`dropMisc`, `dropMiscRand`). */
function parseRoomItems(mpdBytes: Uint8Array): VsRoomItem[] {
    const items: VsRoomItem[] = [];
    const loot = headerFile(mpdBytes, HEADER_LOOT);
    if (loot.length > 0) {
        if (loot.length < LOOT_BYTES) throw new RangeError(`Vagrant Story MPD loot is ${loot.length} bytes`);
        const view = new DataView(loot.buffer, loot.byteOffset, loot.byteLength);
        for (let off = LOOT_MISC; off < LOOT_BYTES; off += 4) {
            const itemId = view.getUint16(off, true);
            const held = view.getUint8(off + 2) !== 0 && view.getUint8(off + 3) !== 0;
            if (itemId !== 0 && held) items.push({ itemId, from: 'chest' });
        }
    }
    const foes = headerFile(mpdBytes, HEADER_ENEMIES);
    const view = new DataView(foes.buffer, foes.byteOffset, foes.byteLength);
    for (let off = 0; off + ENEMY_BYTES <= foes.length; off += ENEMY_BYTES) {
        /* MpdEnemy.type 0 is a foe; the others are objects laid out differently */
        if (view.getUint8(off) !== 0) continue;
        for (const slot of [0, 1, 2]) {
            const itemId = view.getUint16(off + ENEMY_ITEMS + 2 * slot, true);
            if (itemId === 0) continue;
            const sure = slot < 2 || view.getUint8(off + ENEMY_ITEM3_RATE) >= SURE_DROP_RATE;
            items.push({ itemId, from: sure ? 'foe' : 'foe-sometimes' });
        }
    }
    return items;
}

/** Parses one `MAP/MAPxxx.MPD` file into its walkmesh floorplan, doorways, and chests. */
export function parseVsMpdRoom(
    mpdId: number,
    mpdBytes: Uint8Array,
    lookup: VsZoneMapLookup,
    menu5?: VsMenu5DoorTables,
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
    const sceneId = vsEffectiveSceneId(secBView.getInt16(0x50, true), mpdId);

    const { width, height, lowerTiles, upperTiles, wallSegments, ground } = extractWalkableTiles(
        /* copies: the ground is worked out later, and a view would keep the whole file until then */
        subfiles[1]?.slice() ?? new Uint8Array(0),
        subfiles[2]?.slice() ?? new Uint8Array(0),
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
        ground,
        doors: parseDoors(
            subfiles[3] ?? new Uint8Array(0),
            subfiles[14] ?? new Uint8Array(0),
            lookup,
            menu5,
        ),
        chests: parseChests(subfiles[18] ?? new Uint8Array(0)),
        items: parseRoomItems(mpdBytes),
    };
}
