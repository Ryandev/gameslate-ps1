/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import { guard, type MissionLabels } from '@gameslate/sdk';
import type { PsxDisc } from '../psx-iso.js';
import type { Vec3 } from '../topdown.js';
import { LOM_CHEST_FLAGS } from './addresses.js';
import {
    CD_RES_FIELD_MAP_BASE,
    CD_RES_FIELD_SCENE_BASE,
    decodeLomText,
    decompressLomStream,
    openLomCdIndex,
    type LomCdIndex,
} from './decompress.js';
import { LOM_EVENTS } from './items.js';
import { lomLandBySceneCode } from './places.js';
import { drawLomRoom, type LomPicture } from './scene-picture.js';
import { SKMAP_LOAD_BASE } from './skmap-base.js';

/*
 * Legend of Mana (`SLUS-01013`) on-disc `"SKmapDat"` room walkmesh, `.IMG` `event_scripts`
 * doorway (`0x85` `change_scene`), `FieldLayoutRecord` chest, and `BIN/MENU.BIN` event title
 * extractors. Derived from `celophi/lom-decomp` (MIT License, credited in THIRD_PARTY_NOTICES.md).
 */

const SKMAP_MAGIC = 'SKmapDat';
const MAX_SCENE_ID = 935;
const MENU_EVENT_TITLES_OFF = 0x1df9c;
/* the names of the 256 things a bag holds: a `u16` from here to each, then the names (the same list as `BIN/FIELD.BIN`'s) */
const MENU_ITEM_NAMES_OFF = 0x17f58;
const ITEM_NAMES = 256;
const ITEM_NAME_MAX_BYTES = 48;
/* a map holds up to four rooms */
const MAX_ROOMS_OF_MAP = 4;

export const LOM_WORLD_MAP_TARGET = 0xffff;

/* 24-byte bytecode signature of `COMMON_CHEST_INITIALIZER` inside `.IMG` `event_scripts` */
const COMMON_CHEST_SIGNATURE: readonly number[] = [
    0x40, 0x84, 0x20, 0xc0, 0x0c, 0x01, 0x02, 0xff,
    0x10, 0x00, 0x08, 0x40, 0x40, 0xe0, 0x0c, 0x01,
    0x02, 0xff, 0x10, 0x00, 0x09, 0x40, 0x50, 0xe0,
];

/*
 * Where a chest's script hands over what its record holds (slot 4 of the 16): these bytes, then the
 * opcode, then `ENDS_GIVE`. Two are on the disc: an item by its number, and an amount of Lucre.
 */
const GIVES_SLOT = 4;
const BEFORE_GIVE: readonly number[] = [0x44, 0x00, 0x4a, 0x1e, 0x44, 0x30];
const AFTER_GIVE: readonly number[] = [0x40, 0xe0];
const GIVE_ITEM = 0x13;
const GIVE_LUCRE = 0x39;
/* the longest of them gives 190 bytes in; past its own end is another script or the scene's text */
const CHEST_SCRIPT_BYTES = 400;

type Point = readonly [x: number, z: number];

export interface LomWalkmeshPolygon {
    readonly solid: boolean;
    readonly slope: boolean;
    readonly height0: number;
    readonly height1: number;
    readonly points: ReadonlyArray<readonly [number, number]>;
    /** a slope's corners: it stands at `height0` along the line through the first and at `height1` through
     * the second, both running as the second to the third do; null on the level */
    readonly corners: readonly [Point, Point, Point] | null;
}

export interface LomRoomExit {
    /** x, the height above the ground (up) and z */
    readonly position: Vec3;
    readonly targetSceneId: number; // 0..934 or 0xFFFF for Fa'Diel World Map
}

export interface LomRoomChest {
    /** Which of its scene's chests it is on the disc, any that isn't drawn counted too: a player's own tick is kept by it. */
    readonly number: number;
    readonly position: Vec3;
    /** The bit of `LOM_CHEST_FLAGS` its own script sets as it opens. */
    readonly opened: { readonly index: number; readonly mask: number };
    readonly gives: { readonly item: number } | { readonly lucre: number };
}

export interface LomRoomFloorplan {
    readonly sceneId: number;
    readonly sceneCode: string;
    readonly landLocationId: string;
    readonly mapId: number;
    /** which of its map's rooms is drawn */
    readonly roomOfMap: number;
    readonly width: number;
    readonly depth: number;
    readonly polygons: readonly LomWalkmeshPolygon[];
    readonly exits: readonly LomRoomExit[];
    readonly chests: readonly LomRoomChest[];
    readonly spawns: readonly Vec3[];
}

/**
 * The disc's field scenes, each read only when it's asked for: unpacking them all takes the sandbox
 * half a minute, and a land's map needs its own rooms and the lands its doorways lead to (LOM-05).
 */
export interface LomDiscIndex {
    /** a land's rooms, by scene id */
    readonly landRooms: (landId: string) => readonly LomRoomFloorplan[];
    /** the land a scene is in, without reading it */
    readonly findLand: (sceneId: number) => string | undefined;
    /** what the game calls one of the 256 things a bag holds */
    readonly itemName: (item: number) => string;
    /** a room as the game paints it */
    readonly picture: (room: Pick<LomRoomFloorplan, 'mapId' | 'roomOfMap'>) => LomPicture;
}

function skmapOffset(ptr: number, byteLength: number): number | null {
    if (ptr < SKMAP_LOAD_BASE) return null;
    const off = ptr - SKMAP_LOAD_BASE;
    return off >= 0 && off < byteLength ? off : null;
}

function hasMagic(bytes: Uint8Array, magic: string): boolean {
    if (bytes.length < magic.length) return false;
    for (let i = 0; i < magic.length; i++) {
        if (bytes[i] !== magic.charCodeAt(i)) return false;
    }
    return true;
}

function matchesSignature(bytes: Uint8Array, offset: number, sig: readonly number[]): boolean {
    if (offset < 0 || offset + sig.length > bytes.length) return false;
    for (let i = 0; i < sig.length; i++) {
        if (bytes[offset + i] !== sig[i]) return false;
    }
    return true;
}

interface LomSceneChange {
    readonly sceneId: number;
    /** which of its map's rooms the scene is (`object_id`) */
    readonly roomOfMap: number;
    readonly audio: number;
}

/*
 * Decodes immediate operands of `event_scripts` opcode `0x85` (`change_scene`) at `pos`:
 * 2 descriptor bytes pack 4 4-bit type nibbles for `(scene_id, object_id, audio, spawn_id)`.
 */
function decodeChangeSceneAt(evView: DataView, evBytes: Uint8Array, pos: number): LomSceneChange | null {
    if (pos < 0 || pos + 3 > evBytes.length || evBytes[pos] !== 0x85) return null;
    const d0 = evBytes[pos + 1] ?? 0;
    const d1 = evBytes[pos + 2] ?? 0;
    if (d0 === 0 && d1 === 0) return null;
    const nibbles = [d0 & 0x0f, d0 >>> 4, d1 & 0x0f, d1 >>> 4];
    let p = pos + 3;
    const vals: number[] = [];

    for (const k of nibbles) {
        if (k === 0) {
            if (p + 1 > evBytes.length) return null;
            vals.push(evBytes[p] ?? 0);
            p += 1;
        } else if (k === 1 || k === 4) {
            if (p + 2 > evBytes.length) return null;
            vals.push(evView.getUint16(p, true));
            p += 2;
        } else if (k === 2) {
            if (p + 4 > evBytes.length) return null;
            vals.push(evView.getInt32(p, true));
            p += 4;
        } else if (k === 3) {
            if (p + 2 > evBytes.length) return null;
            vals.push(-1);
            p += 2;
        } else if (k === 5) {
            if (p + 2 > evBytes.length) return null;
            vals.push(evView.getUint16(p, true) + 0x10000);
            p += 2;
        } else if (k === 6 || k === 7) {
            vals.push(-2);
        } else if (k === 8) {
            vals.push(0);
        } else if (k === 9) {
            vals.push(1);
        } else if (k === 10) {
            vals.push(LOM_WORLD_MAP_TARGET);
        } else {
            return null;
        }
    }

    if (p >= evBytes.length) return null;
    const rawScene = vals[0] ?? -1;
    const objIdx = vals[1] ?? -99;
    const spawnIdx = vals[3] ?? -99;
    if (objIdx < -2 || objIdx > 32 || spawnIdx < -2 || spawnIdx > 64) return null;
    const to = { roomOfMap: objIdx, audio: vals[2] ?? -1 };
    if (rawScene === LOM_WORLD_MAP_TARGET) return { sceneId: LOM_WORLD_MAP_TARGET, ...to };
    const cleanScene = rawScene & 0x7fff;
    if (rawScene >= 0 && cleanScene < MAX_SCENE_ID) return { sceneId: cleanScene, ...to };
    return null;
}

/* The event scripts of a scene's `.IMG`, empty where the file is cut short. */
function eventScriptsOf(imgBytes: Uint8Array): Uint8Array {
    if (imgBytes.byteLength < 40) return new Uint8Array(0);
    const view = new DataView(imgBytes.buffer, imgBytes.byteOffset, imgBytes.byteLength);
    return imgBytes.subarray(view.getUint32(0x04, true), view.getUint32(0x08, true));
}

/**
 * Which of its map's rooms each scene is: the doors into a scene name it, and no two differ. A map
 * file holds up to four rooms and several scenes share it, so its first room is often another scene's.
 */
export function lomRoomsOfMaps(imgs: Iterable<Uint8Array>): Map<number, number> {
    const rooms = new Map<number, number>();
    for (const img of imgs) {
        const bytes = eventScriptsOf(img);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        for (let p = bytes.indexOf(0x85); p >= 0; p = bytes.indexOf(0x85, p + 1)) {
            const door = decodeChangeSceneAt(view, bytes, p);
            /* a door that keeps no second song (0xff) is really one: 0x85 is also a plain byte */
            if (!door || door.audio >>> 16 !== 0xff || door.roomOfMap < 0 || door.roomOfMap >= MAX_ROOMS_OF_MAP) continue;
            const known = rooms.get(door.sceneId);
            guard(
                known === undefined || known === door.roomOfMap || door.sceneId === LOM_WORLD_MAP_TARGET,
                () => `scene ${door.sceneId}: doors name both room ${known} and ${door.roomOfMap} of its map`,
            );
            rooms.set(door.sceneId, door.roomOfMap);
        }
    }
    return rooms;
}

/**
 * Which room a scene no door leads to is, by its code: `B042` is a version of the room `BF04`, and
 * the last but one digit of a Tower of Leires room is its room of the map. Undefined where the code
 * doesn't say. Every scene whose doors do say agrees (`chests.test.ts`).
 */
export function lomRoomByCode(code: string, roomOf: (code: string) => number | undefined): number | undefined {
    const version = /^(\w+_)B(\d\d)\d$/.exec(code);
    if (version) return roomOf(`${version[1]}BF${version[2]}`);
    const tower = /^TWR_[IR]\w([0-3])0$/.exec(code);
    return tower ? Number(tower[1]) : undefined;
}

/**
 * The bit a treasure chest's script sets as it opens. The game itself places the chest only while
 * that bit is 0, so its record names the bit twice; null for the one that doesn't, which an Event places.
 */
function chestOpenedBit(img: DataView, record: number): LomRoomChest['opened'] | null {
    const flag = img.getUint16(record + 16 + 5 * 2, true) & 0x7fff;
    const placedWhile = { flag: img.getUint16(record + 4, true), atMost: img.getUint8(record + 7) };
    const index = (flag >>> 3) - LOM_CHEST_FLAGS.start;
    if (placedWhile.flag !== flag || placedWhile.atMost !== 0) return null;
    guard(
        index >= 0 && index < LOM_CHEST_FLAGS.end - LOM_CHEST_FLAGS.start,
        () => `a chest's flag 0x${flag.toString(16)} is outside the chests' bytes`,
    );
    return { index, mask: 1 << (flag & 7) };
}

/** What a treasure chest gives, by the script its record runs when it's opened (slot 0). */
function chestGives(img: DataView, record: number, evBytes: Uint8Array): LomRoomChest['gives'] {
    const events = new DataView(evBytes.buffer, evBytes.byteOffset, evBytes.byteLength);
    const start = events.getUint16((img.getUint16(record + 16, true) & 0x7fff) * 2, true);
    const amount = img.getUint16(record + 16 + GIVES_SLOT * 2, true);
    const end = Math.min(evBytes.length, start + CHEST_SCRIPT_BYTES);
    for (let p = start; p < end; p++) {
        const op = p + BEFORE_GIVE.length;
        if (!matchesSignature(evBytes, p, BEFORE_GIVE) || !matchesSignature(evBytes, op + 1, AFTER_GIVE)) continue;
        if (evBytes[op] === GIVE_LUCRE) return { lucre: amount };
        guard(evBytes[op] === GIVE_ITEM && amount < ITEM_NAMES, () => `a chest gives ${amount} by the unknown opcode 0x${evBytes[op]?.toString(16)}`);
        return { item: amount };
    }
    throw new Error('a treasure chest whose script gives nothing');
}

function resolveEventScriptTargets(
    evView: DataView,
    evBytes: Uint8Array,
    scriptCount: number,
    scriptIndex: number,
): number[] {
    if (scriptIndex < 0 || scriptIndex >= scriptCount) return [];
    const start = evView.getUint16(scriptIndex * 2, true);
    const end =
        scriptIndex + 1 < scriptCount
            ? evView.getUint16((scriptIndex + 1) * 2, true)
            : evBytes.length;
    if (start < scriptCount * 2 || start >= evBytes.length || end <= start) return [];

    const targets: number[] = [];
    const scanLimit = Math.min(end, evBytes.length);
    for (let p = start; p < scanLimit; p++) {
        const dest = decodeChangeSceneAt(evView, evBytes, p)?.sceneId;
        if (dest !== undefined && !targets.includes(dest)) {
            targets.push(dest);
        }
    }
    if (targets.length > 0) return targets;

    /* World Map exit scripts (`label = 0`) call a shared subroutine via `0x02 <s16 delta>` */
    const tableFloor = scriptCount * 2;
    for (let p = start; p + 2 < scanLimit; p++) {
        if (evBytes[p] !== 0x02) continue;
        const delta = evView.getInt16(p + 1, true);
        const subStart = p + 3 + delta;
        if (subStart < tableFloor || subStart >= evBytes.length) continue;
        const subEnd = Math.min(evBytes.length, subStart + 80);
        for (let sp = subStart; sp < subEnd; sp++) {
            const dest = decodeChangeSceneAt(evView, evBytes, sp)?.sceneId;
            if (dest !== undefined) {
                if (!targets.includes(dest)) targets.push(dest);
                break;
            }
        }
    }
    return targets;
}

/* a map file unpacked, once for all the rooms it holds */
function readMap(cdIndex: LomCdIndex, mapCache: Map<number, Uint8Array>, mapId: number): Uint8Array | null {
    const known = mapCache.get(mapId);
    if (known) return known;
    const raw = cdIndex.readResource(CD_RES_FIELD_MAP_BASE + mapId);
    if (!raw) return null;
    const skmap = decompressLomStream(raw);
    mapCache.set(mapId, skmap);
    return skmap;
}

/** How high a piece of floor stands at a point, as the game works it out (`field_collision_slope_height`). */
export function lomFloorHeight({ height0, height1, corners }: LomWalkmeshPolygon, [x, z]: Point): number {
    if (corners === null) return height0;
    const [[cx, cz], [bx, bz], [ax, az]] = corners;
    const [low, high] = [Math.max(0, height0), Math.max(0, height1)];
    const across = (px: number, pz: number): number => px * (az - bz) - pz * (ax - bx);
    const whole = across(bx - cx, bz - cz);
    guard(whole !== 0, 'a slope whose corners lie on one line');
    const along = Math.max(0, Math.min(1, across(x - cx, z - cz) / whole));
    return low + (high - low) * along;
}

function isInside(points: readonly Point[], [x, z]: Point): boolean {
    let inside = false;
    let from = points[points.length - 1];
    for (const to of points) {
        if (from && to[1] > z !== from[1] > z && x < ((from[0] - to[0]) * (z - to[1])) / (from[1] - to[1]) + to[0]) inside = !inside;
        from = to;
    }
    return inside;
}

/* the highest floor under a point: what the scene's records place there stands on it */
function floorUnder(polygons: readonly LomWalkmeshPolygon[], at: Point): number {
    let highest = 0;
    for (const p of polygons) if (!p.solid && isInside(p.points, at)) highest = Math.max(highest, lomFloorHeight(p, at));
    return highest;
}

export function parseLomSceneFloorplan(
    sceneId: number,
    sceneCode: string,
    landLocationId: string,
    imgBytes: Uint8Array,
    cdIndex: LomCdIndex,
    mapCache: Map<number, Uint8Array>,
    roomOfMap: number,
): LomRoomFloorplan | null {
    if (imgBytes.byteLength < 40) return null;
    const imgView = new DataView(imgBytes.buffer, imgBytes.byteOffset, imgBytes.byteLength);
    const layoutOff = imgView.getUint32(0x00, true);
    const eventOff = imgView.getUint32(0x04, true);
    const stringsOff = imgView.getUint32(0x08, true);
    const actorsOff = imgView.getUint32(0x14, true);
    if (
        layoutOff < 40 ||
        eventOff < layoutOff ||
        stringsOff < eventOff ||
        actorsOff + 8 > imgBytes.byteLength
    ) {
        return null;
    }

    const mapWord = imgView.getUint16(actorsOff + 4, true);
    const mapId = mapWord & 0x7fff;

    const skmap = readMap(cdIndex, mapCache, mapId);
    if (skmap === null || skmap.byteLength < 0x24 || !hasMagic(skmap, SKMAP_MAGIC)) return null;

    const skView = new DataView(skmap.buffer, skmap.byteOffset, skmap.byteLength);
    const pointsOff = skmapOffset(skView.getUint32(0x1c, true), skmap.byteLength);
    const objectsOff = skmapOffset(skView.getUint32(0x20, true), skmap.byteLength);
    if (pointsOff === null || objectsOff === null || objectsOff + (roomOfMap + 1) * 4 > skmap.byteLength) return null;

    const obj0Off = skmapOffset(skView.getUint32(objectsOff + roomOfMap * 4, true), skmap.byteLength);
    if (obj0Off === null || obj0Off + 0x34 > skmap.byteLength) return null;

    const width = skView.getUint16(obj0Off + 0x30, true);
    const depth = skView.getUint16(obj0Off + 0x32, true);
    if (width === 0 || depth === 0) return null;

    /* 1. Walkmesh collision & platform polygons (`FieldNodeDef` linked list at `+0x08`) */
    const polygons: LomWalkmeshPolygon[] = [];
    let nodePtr = skView.getUint32(obj0Off + 0x08, true);
    let guard = 0;
    while (nodePtr !== 0 && guard < 512) {
        guard += 1;
        const nOff = skmapOffset(nodePtr, skmap.byteLength);
        if (nOff === null || nOff + 0x1c > skmap.byteLength) break;
        nodePtr = skView.getUint32(nOff, true);
        const flags = skView.getInt32(nOff + 0x04, true);
        if ((flags & 0x80) === 0) continue; // inactive surface
        const solid = (flags & 0x04) !== 0;
        const slope = !solid && (flags & 0x03) === 1;
        const height0 = skView.getInt16(nOff + 0x10, true);
        const height1 = skView.getInt16(nOff + 0x12, true);

        const pts: Array<readonly [number, number]> = [];
        let runOff = nOff + 0x18;
        while (runOff + 4 <= skmap.byteLength && pts.length < 128) {
            const countRaw = skView.getUint16(runOff, true);
            const firstIdx = skView.getUint16(runOff + 2, true);
            runOff += 4;
            const count = countRaw & 0x7fff;
            if (count === 0) break;
            for (let i = 0; i < count; i++) {
                const pOff = pointsOff + (firstIdx + i) * 4;
                if (pOff + 4 > skmap.byteLength) break;
                const wx = skView.getInt16(pOff, true);
                const wz = skView.getInt16(pOff + 2, true);
                pts.push([wx, wz]);
            }
            if ((countRaw & 0x8000) !== 0) break;
        }
        if (pts.length >= 3) {
            const corner = (at: number): Point => {
                const pOff = pointsOff + skView.getUint16(nOff + at, true) * 4;
                return [skView.getInt16(pOff, true), skView.getInt16(pOff + 2, true)];
            };
            polygons.push({
                solid,
                slope,
                height0,
                height1,
                points: pts,
                corners: slope && height0 !== height1 ? [corner(0x0a), corner(0x0c), corner(0x0e)] : null,
            });
        }
    }

    /* 2. Prepare `.IMG` `event_scripts` view for doorway & chest resolution */
    const evBytes = imgBytes.subarray(eventOff, Math.min(stringsOff, imgBytes.byteLength));
    const evView = new DataView(evBytes.buffer, evBytes.byteOffset, evBytes.byteLength);
    const scriptCount = evBytes.byteLength >= 2 ? Math.floor(evView.getUint16(0, true) / 2) : 0;

    /* 3. Parallelogram doorway markers (`FieldMarkerDef` linked list at `+0x0C`) */
    const exits: LomRoomExit[] = [];
    const seenExitKeys = new Set<string>();
    const addExit = ([wx, height, wz]: Vec3, targetSceneId: number): void => {
        if (targetSceneId === sceneId) return;
        const key = `${Math.round(wx / 16)}:${Math.round(wz / 16)}:${targetSceneId}`;
        if (seenExitKeys.has(key)) return;
        seenExitKeys.add(key);
        exits.push({ position: [wx, height, wz], targetSceneId });
    };

    let edgePtr = skView.getUint32(obj0Off + 0x0c, true);
    guard = 0;
    while (edgePtr !== 0 && guard < 256) {
        guard += 1;
        const eOff = skmapOffset(edgePtr, skmap.byteLength);
        if (eOff === null || eOff + 22 > skmap.byteLength) break;
        edgePtr = skView.getUint32(eOff, true);
        const x0 = skView.getInt16(eOff + 4, true);
        const z0 = skView.getInt16(eOff + 6, true);
        const x1 = skView.getInt16(eOff + 8, true);
        const z1 = skView.getInt16(eOff + 10, true);
        const ox = skView.getInt16(eOff + 12, true);
        const oz = skView.getInt16(eOff + 14, true);
        const label = skView.getUint16(eOff + 20, true);
        const cx = Math.round((x0 + x1 + ox) / 2);
        const cz = Math.round((z0 + z1 + oz) / 2);
        const targets = resolveEventScriptTargets(evView, evBytes, scriptCount, label);
        const firstTarget = targets[0];
        if (firstTarget !== undefined) {
            /* a door's own height, down from the ground */
            addExit([cx, -skView.getInt16(eOff + 16, true) || 0, cz], firstTarget);
        }
    }

    /* 4. Entrance spawns (`FieldHeaderRec` linked list at `+0x10`) */
    const spawns: Vec3[] = [];
    let spawnPtr = skView.getUint32(obj0Off + 0x10, true);
    guard = 0;
    while (spawnPtr !== 0 && guard < 128) {
        guard += 1;
        const sOff = skmapOffset(spawnPtr, skmap.byteLength);
        if (sOff === null || sOff + 12 > skmap.byteLength) break;
        spawnPtr = skView.getUint32(sOff, true);
        const sx = skView.getInt16(sOff + 4, true);
        const sy = skView.getInt16(sOff + 6, true);
        const sz = skView.getInt16(sOff + 8, true);
        spawns.push([sx, -sy, sz]);
    }

    /* 5. `FieldLayoutRecord` chests & actor-triggered cave/fork doorways (`48` B each) */
    const chests: LomRoomChest[] = [];
    let chestsOnDisc = 0;
    if (layoutOff + 4 <= eventOff) {
        const recordCount = imgView.getUint32(layoutOff, true);
        for (let i = 0; i < recordCount; i++) {
            const rOff = layoutOff + 4 + i * 48;
            if (rOff + 48 > eventOff || rOff + 48 > imgBytes.byteLength) break;
            const control = imgBytes[rOff] ?? 0;
            const posWord = imgView.getUint32(rOff + 8, true);
            const source = imgBytes[rOff + 12] ?? 0;
            const wx = posWord & 0xffff;
            const wz = (posWord >>> 16) & 0x7ff;
            if (wx > width + 64 || wz > depth + 64) continue;

            const ctrlKind = (control >>> 4) & 0x0f;
            const initScript = imgView.getUint16(rOff + 16 + 15 * 2, true);
            if (
                (ctrlKind === 0 || ctrlKind === 7) &&
                (source & 0x07) === 5 &&
                (initScript & 0x8000) !== 0
            ) {
                const sIdx = initScript & 0x7fff;
                if (sIdx < scriptCount) {
                    const sOff = evView.getUint16(sIdx * 2, true);
                    if (matchesSignature(evBytes, sOff, COMMON_CHEST_SIGNATURE)) {
                        const number = chestsOnDisc++;
                        const opened = chestOpenedBit(imgView, rOff);
                        /* LOM-08: the Event's own chest can never tick, so it isn't drawn */
                        if (opened) chests.push({ number, position: [wx, floorUnder(polygons, [wx, wz]), wz], opened, gives: chestGives(imgView, rOff, evBytes) });
                        continue;
                    }
                }
            }

            for (let slot = 0; slot <= 1; slot++) {
                const scr = imgView.getUint16(rOff + 16 + slot * 2, true);
                if ((scr & 0x8000) === 0) continue;
                const targets = resolveEventScriptTargets(
                    evView,
                    evBytes,
                    scriptCount,
                    scr & 0x7fff,
                );
                const firstTarget = targets[0];
                if (firstTarget !== undefined) {
                    addExit([wx, floorUnder(polygons, [wx, wz]), wz], firstTarget);
                }
            }
        }
    }

    return {
        sceneId,
        sceneCode,
        landLocationId,
        mapId,
        roomOfMap,
        width,
        depth,
        polygons,
        exits,
        chests,
        spawns,
    };
}

export function indexLomDiscScenes(disc: PsxDisc): LomDiscIndex {
    const cdIndex = openLomCdIndex(disc);
    if (!cdIndex) {
        throw new Error('SKCDPOSE.DAT missing on Legend of Mana disc');
    }

    /* Map LBA -> `.IMG` scene code across all `ANA/` scene directories on the ISO-9660 volume */
    const lbaToCode = new Map<number, string>();
    for (const anaEntry of disc.listDir('ANA')) {
        if (!anaEntry.isDirectory) continue;
        for (const sub of disc.listDir(`ANA/${anaEntry.name}`)) {
            const upper = sub.name.toUpperCase();
            if (!sub.isDirectory && upper.endsWith('.IMG')) {
                lbaToCode.set(sub.lba, upper.slice(0, upper.length - 4));
            }
        }
    }

    const scenes = new Map<number, { code: string; landId: string; lba: number; size: number }>();
    for (let sceneId = 0; sceneId < MAX_SCENE_ID; sceneId++) {
        const entry = cdIndex.getEntry(CD_RES_FIELD_SCENE_BASE + sceneId);
        if (!entry) continue;
        const code = lbaToCode.get(entry.lba);
        if (!code) continue;
        const land = lomLandBySceneCode(code);
        if (land) scenes.set(sceneId, { code, landId: land.id, lba: entry.lba, size: entry.size });
    }

    /* each land's rooms once read, and the unpacked map files of the last one read */
    const lands = new Map<string, readonly LomRoomFloorplan[]>();
    const mapCache = new Map<number, Uint8Array>();
    const readLand = (landId: string): LomRoomFloorplan[] => {
        mapCache.clear();
        const land = [...scenes].flatMap(([sceneId, scene]) =>
            scene.landId === landId ? [{ sceneId, code: scene.code, img: disc.readRange(scene.lba, scene.size) }] : [],
        );
        const roomsOfMaps = lomRoomsOfMaps(land.map(s => s.img));
        const sceneOfCode = new Map(land.map(s => [s.code, roomsOfMaps.get(s.sceneId)]));
        return land.flatMap(({ sceneId, code, img }) => {
            /* with no door and nothing in its code, a scene is assumed to be its map's first room */
            const roomOfMap = roomsOfMaps.get(sceneId) ?? lomRoomByCode(code, c => sceneOfCode.get(c)) ?? 0;
            return parseLomSceneFloorplan(sceneId, code, landId, img, cdIndex, mapCache, roomOfMap) ?? [];
        });
    };
    let itemNames: readonly string[] | undefined;
    return {
        itemName(item) {
            itemNames ??= readLomItemNames(disc);
            const name = itemNames[item];
            guard(name !== undefined && name !== '', () => `the disc names no item ${item}`);
            return name;
        },
        landRooms(landId) {
            const rooms = lands.get(landId) ?? readLand(landId);
            lands.set(landId, rooms);
            return rooms;
        },
        findLand: sceneId => scenes.get(sceneId)?.landId,
        picture({ mapId, roomOfMap }) {
            const skmap = readMap(cdIndex, mapCache, mapId);
            guard(skmap !== null, () => `map file ${mapId} is missing from the disc`);
            return drawLomRoom(skmap, roomOfMap);
        },
    };
}

function readMenu(disc: PsxDisc): Uint8Array {
    const entry = disc.findFile('BIN/MENU.BIN');
    if (!entry || entry.size <= 0) {
        throw new Error('BIN/MENU.BIN missing on Legend of Mana disc');
    }
    return decompressLomStream(disc.readRange(entry.lba, entry.size));
}

export function readLomItemNames(disc: PsxDisc): string[] {
    const menu = readMenu(disc);
    const view = new DataView(menu.buffer, menu.byteOffset, menu.byteLength);
    guard(MENU_ITEM_NAMES_OFF + ITEM_NAMES * 2 <= menu.byteLength, 'BIN/MENU.BIN ends before its item names (0x17F58)');
    return Array.from({ length: ITEM_NAMES }, (_, i) =>
        decodeLomText(menu, MENU_ITEM_NAMES_OFF + view.getUint16(MENU_ITEM_NAMES_OFF + i * 2, true), ITEM_NAME_MAX_BYTES),
    );
}

export function extractLomEventLabels(disc: PsxDisc): MissionLabels {
    const menu = readMenu(disc);
    if (MENU_EVENT_TITLES_OFF + 156 > menu.byteLength) {
        throw new Error('BIN/MENU.BIN truncated before Event title table (0x1DF9C)');
    }
    const view = new DataView(menu.buffer, menu.byteOffset, menu.byteLength);
    const labels: MissionLabels = {};

    for (const ev of LOM_EVENTS) {
        const rel = view.getUint16(MENU_EVENT_TITLES_OFF + ev.eventId * 2, true);
        const strOff = MENU_EVENT_TITLES_OFF + rel;
        if (strOff >= menu.byteLength) continue;
        const title = decodeLomText(menu, strOff, 64);
        if (title.length > 0) {
            labels[ev.id] = title;
        }
    }
    return labels;
}
