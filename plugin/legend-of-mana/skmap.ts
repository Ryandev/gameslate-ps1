/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import type { MissionLabels } from '@gameslate/sdk';
import type { PsxDisc } from '../psx-iso.js';
import type { Vec3 } from '../topdown.js';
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

/*
 * Legend of Mana (`SLUS-01013`) on-disc `"SKmapDat"` room walkmesh, `.IMG` `event_scripts`
 * doorway (`0x85` `change_scene`), `FieldLayoutRecord` chest, and `BIN/MENU.BIN` event title
 * extractors. Derived from `celophi/lom-decomp` (MIT License, credited in THIRD_PARTY_NOTICES.md).
 */

const SKMAP_MAGIC = 'SKmapDat';
const SKMAP_LOAD_BASE = 0x80180000;
const MAX_SCENE_ID = 935;
const MENU_EVENT_TITLES_OFF = 0x1df9c;

export const LOM_WORLD_MAP_TARGET = 0xffff;

/* 24-byte bytecode signature of `COMMON_CHEST_INITIALIZER` inside `.IMG` `event_scripts` */
const COMMON_CHEST_SIGNATURE: readonly number[] = [
    0x40, 0x84, 0x20, 0xc0, 0x0c, 0x01, 0x02, 0xff,
    0x10, 0x00, 0x08, 0x40, 0x40, 0xe0, 0x0c, 0x01,
    0x02, 0xff, 0x10, 0x00, 0x09, 0x40, 0x50, 0xe0,
];

export interface LomWalkmeshPolygon {
    readonly solid: boolean;
    readonly slope: boolean;
    readonly height0: number;
    readonly height1: number;
    readonly points: ReadonlyArray<readonly [number, number]>;
}

export interface LomRoomExit {
    readonly position: Vec3;
    readonly targetSceneId: number; // 0..934 or 0xFFFF for Fa'Diel World Map
}

export interface LomRoomChest {
    readonly position: Vec3;
}

export interface LomRoomFloorplan {
    readonly sceneId: number;
    readonly sceneCode: string;
    readonly roomLabel: string;
    readonly landLocationId: string;
    readonly mapId: number;
    readonly width: number;
    readonly depth: number;
    readonly polygons: readonly LomWalkmeshPolygon[];
    readonly exits: readonly LomRoomExit[];
    readonly chests: readonly LomRoomChest[];
    readonly spawns: readonly Vec3[];
}

/**
 * The disc's field scenes, each read only when it's asked for: unpacking them all takes the sandbox
 * half a minute, and a land's map needs its own rooms and those its doorways lead to (LOM-05).
 */
export interface LomDiscIndex {
    /** a land's rooms, by scene id */
    readonly landRooms: (landId: string) => readonly LomRoomFloorplan[];
    /** a scene's room, if it draws one */
    readonly findRoom: (sceneId: number) => LomRoomFloorplan | undefined;
}

const ROOM_SUFFIX_LABELS: Readonly<Record<string, string>> = {
    ALL0: 'Town Overview',
    BZR0: 'Marketplace',
    CHR0: 'Church',
    CHR1: 'Sanctuary',
    PRK0: 'Park',
    FRM0: 'Inn',
    RM00: 'House Interior',
    RM01: 'Upstairs Study',
    OS00: 'Outskirts',
    OS01: 'Workshops',
    PET0: 'Monster Corral',
    GDN0: 'Orchard Entrance',
    GDN1: 'Orchard',
    GDN2: 'Orchard Grove',
    GAT0: 'Gate',
    VLLG: 'Village',
    DK00: 'Main Deck',
    EN1F: 'Entrance Hall',
};

function formatSceneRoomLabel(code: string): string {
    const parts = code.toUpperCase().split('_');
    const suffix = parts.slice(1).join('_');
    const known = ROOM_SUFFIX_LABELS[suffix];
    return known ? `${known} (${code})` : code;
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

/*
 * Decodes immediate operands of `event_scripts` opcode `0x85` (`change_scene`) at `pos`:
 * 2 descriptor bytes pack 4 4-bit type nibbles for `(scene_id, object_id, audio, spawn_id)`.
 */
function decodeChangeSceneAt(evView: DataView, evBytes: Uint8Array, pos: number): number | null {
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
    if (rawScene === LOM_WORLD_MAP_TARGET) return LOM_WORLD_MAP_TARGET;
    const cleanScene = rawScene & 0x7fff;
    if (rawScene >= 0 && cleanScene < MAX_SCENE_ID) return cleanScene;
    return null;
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
        const dest = decodeChangeSceneAt(evView, evBytes, p);
        if (dest !== null && !targets.includes(dest)) {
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
            const dest = decodeChangeSceneAt(evView, evBytes, sp);
            if (dest !== null) {
                if (!targets.includes(dest)) targets.push(dest);
                break;
            }
        }
    }
    return targets;
}

export function parseLomSceneFloorplan(
    sceneId: number,
    sceneCode: string,
    landLocationId: string,
    imgBytes: Uint8Array,
    cdIndex: LomCdIndex,
    mapCache: Map<number, Uint8Array>,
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

    let skmap = mapCache.get(mapId);
    if (!skmap) {
        const rawMap = cdIndex.readResource(CD_RES_FIELD_MAP_BASE + mapId);
        if (!rawMap) return null;
        skmap = decompressLomStream(rawMap);
        mapCache.set(mapId, skmap);
    }
    if (skmap.byteLength < 0x24 || !hasMagic(skmap, SKMAP_MAGIC)) return null;

    const skView = new DataView(skmap.buffer, skmap.byteOffset, skmap.byteLength);
    const pointsOff = skmapOffset(skView.getUint32(0x1c, true), skmap.byteLength);
    const objectsOff = skmapOffset(skView.getUint32(0x20, true), skmap.byteLength);
    if (pointsOff === null || objectsOff === null || objectsOff + 4 > skmap.byteLength) return null;

    const obj0Off = skmapOffset(skView.getUint32(objectsOff, true), skmap.byteLength);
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
            polygons.push({ solid, slope, height0, height1, points: pts });
        }
    }

    /* 2. Prepare `.IMG` `event_scripts` view for doorway & chest resolution */
    const evBytes = imgBytes.subarray(eventOff, Math.min(stringsOff, imgBytes.byteLength));
    const evView = new DataView(evBytes.buffer, evBytes.byteOffset, evBytes.byteLength);
    const scriptCount = evBytes.byteLength >= 2 ? Math.floor(evView.getUint16(0, true) / 2) : 0;

    /* 3. Parallelogram doorway markers (`FieldMarkerDef` linked list at `+0x0C`) */
    const exits: LomRoomExit[] = [];
    const seenExitKeys = new Set<string>();
    const addExit = (wx: number, wz: number, targetSceneId: number): void => {
        if (targetSceneId === sceneId) return;
        const key = `${Math.round(wx / 16)}:${Math.round(wz / 16)}:${targetSceneId}`;
        if (seenExitKeys.has(key)) return;
        seenExitKeys.add(key);
        exits.push({ position: [wx, 0, wz], targetSceneId });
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
            addExit(cx, cz, firstTarget);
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
    if (layoutOff + 4 <= eventOff) {
        const recordCount = imgView.getUint32(layoutOff, true);
        for (let i = 0; i < recordCount; i++) {
            const rOff = layoutOff + 4 + i * 48;
            if (rOff + 48 > eventOff || rOff + 48 > imgBytes.byteLength) break;
            const control = imgBytes[rOff + 6] ?? 0;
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
                        chests.push({ position: [wx, 0, wz] });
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
                    addExit(wx, wz, firstTarget);
                }
            }
        }
    }

    return {
        sceneId,
        sceneCode,
        roomLabel: formatSceneRoomLabel(sceneCode),
        landLocationId,
        mapId,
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

    /* each scene once read, `undefined` where it draws no room */
    const rooms = new Map<number, LomRoomFloorplan | undefined>();
    const mapCache = new Map<number, Uint8Array>();
    const findRoom = (sceneId: number): LomRoomFloorplan | undefined => {
        const scene = scenes.get(sceneId);
        if (!scene || rooms.has(sceneId)) return rooms.get(sceneId);
        const img = disc.readRange(scene.lba, scene.size);
        const room = parseLomSceneFloorplan(sceneId, scene.code, scene.landId, img, cdIndex, mapCache) ?? undefined;
        rooms.set(sceneId, room);
        return room;
    };
    const landRooms = (landId: string): LomRoomFloorplan[] =>
        [...scenes].flatMap(([sceneId, scene]) => {
            const room = scene.landId === landId ? findRoom(sceneId) : undefined;
            return room ? [room] : [];
        });
    return { landRooms, findRoom };
}

export function extractLomEventLabels(disc: PsxDisc): MissionLabels {
    const entry = disc.findFile('BIN/MENU.BIN');
    if (!entry || entry.size <= 0) {
        throw new Error('BIN/MENU.BIN missing on Legend of Mana disc');
    }
    const menu = decompressLomStream(disc.readRange(entry.lba, entry.size));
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
