import type { PsxDisc } from '../psx-iso.js';
import {
    SOTN_DRA_ROOM_TELEPORTS_OFF,
    SOTN_RELIC_CONTAINER,
    SOTN_STAGE_LAYOUT_TABLE_OFF,
    SOTN_STAGE_OVERLAY_ADDR,
} from './addresses.js';
import { SOTN_ZONES, sotnZoneForStageId, type SotnZoneSpec } from './places.js';

/*
 * Parses Castlevania: Symphony of the Night (`SLUS-00067`) uncompressed disc map geometry:
 * - `F_MAP.BIN` (`256x256` 4bpp, `64x64` Castle grid @ 4px stride, 5x5 block per cell with shared
 *   1px perimeter walls and open doorways; cell types: 1/2 = room, 4 = Save Room, 5 = Warp Room).
 * - `DRA.BIN` `RoomTeleport[]` (`0x245C`, 131 * 10 B) for inter-zone exit targets.
 * - `ST/<STAGE>/<STAGE>.BIN` overlays (loaded at `0x80180000`):
 *   - `Overlay + 0x10` -> `RoomHeader[]` (`{ left, top, right, bottom, tileLayoutId, tilesetId,
 *     objGfxId, objLayoutId }`, terminated by `left === 0x40`).
 *   - `Overlay + 0x1C` -> `objLayoutHorizontal` (`LayoutEntity**`, `{ s16 px, s16 py, u16 eid,
 *     u16 roomFlagIdx, u16 params }` for static Relic Orbs `eid & 0x3ff === 0x0b`, and the
 *     Alchemy Laboratory's relic cases); NULL in some stages, which read their own table
 *     (`SOTN_STAGE_LAYOUT_TABLE_OFF`).
 *   - `Overlay + 0x20` -> `RoomDef[]` (`{ LayerDef* fg, LayerDef* bg }`) with uncompressed 16x16
 *     `u16` foreground tile indices and `TileDefinition.collision` byte tables.
 */

export const SOTN_CELL_PX = 256;
export const SOTN_TILE_PX = 16;
const FMAP_SIZE_BYTES = 0x8000;
const FMAP_ROW_BYTES = 128; // 256 px @ 4bpp

export interface SotnMergedSpan {
    readonly x0: number; // castlePxX
    readonly y0: number; // castlePxY
    readonly x1: number;
    readonly y1: number;
}

/**
 * A room's tile layer as its `LayerDef` gives it (sotn-decomp `game.h`: `{ u16* layout;
 * TileDefinition* tileDef; LayoutRect rect; u16 zPriority; u16 flags }`), as offsets into its
 * stage's overlay. The renderer reads the tiles through it (`render.ts`).
 */
export interface SotnLayerRef {
    readonly layoutOff: number;
    readonly tileDefOff: number;
    /** the layout's own rect, in cells: a foreground layout may span more than its room */
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    /** `LayoutRect.params`: a background's scroll kind */
    readonly params: number;
    readonly zPriority: number;
    readonly flags: number;
}

export interface SotnParsedRoom {
    readonly roomIndex: number;
    /** the `ST/<dir>` overlay the room's header and layers are read from */
    readonly stageDir: string;
    readonly fg: SotnLayerRef | null;
    readonly bg: SotnLayerRef | null;
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly isSaveRoom: boolean;
    readonly isTransitionRoom: boolean;
    readonly isHiddenRoom: boolean;
    readonly isWarpRoom: boolean;
    /** no way in that the game gives, but for the last fight's arena: a map's secret (`sealed-rooms.ts` tells); parsed as false */
    readonly isSealed: boolean;
    /** the castle's map draws none of it, so the game never records it entered (`sealed-rooms.ts`); parsed as false */
    readonly isOffMap: boolean;
    /** the cells of it that map doesn't draw, by `castleCellId`: rock, which nobody enters (SOTN-97) */
    readonly offMapCells: ReadonlySet<string>;
    readonly solidSpans: readonly SotnMergedSpan[];
    readonly platformSpans: readonly SotnMergedSpan[];
    readonly waterSpans: readonly SotnMergedSpan[];
    readonly hazardSpans: readonly SotnMergedSpan[];
}

/**
 * A room's name among its zone's: its place in its stage's room list, which two stages of one zone
 * (`NP3` and `NO3`) both count from 0.
 */
export const roomTag = (zone: { readonly spec: SotnZoneSpec }, room: Pick<SotnParsedRoom, 'stageDir' | 'roomIndex'>): string =>
    room.stageDir === zone.spec.stageDir ? `r${room.roomIndex}` : `${room.stageDir.toLowerCase()}-r${room.roomIndex}`;

export interface SotnZoneExit {
    readonly castleX: number;
    readonly castleY: number;
    readonly destZoneId: string;
    readonly destZoneName: string;
}

export interface SotnRelicPlacement {
    readonly relicIndex: number;
    readonly castleX: number;
    readonly castleY: number;
}

export interface SotnParsedZone {
    readonly spec: SotnZoneSpec;
    /** each `ST/<dir>/<dir>.BIN` the zone's rooms came from, by dir */
    readonly stageBins: ReadonlyMap<string, Uint8Array>;
    readonly rooms: readonly SotnParsedRoom[];
    readonly exits: readonly SotnZoneExit[];
    readonly relics: readonly SotnRelicPlacement[];
}

export interface SotnCastleBlueprintCell {
    readonly tileX: number;
    readonly tileY: number;
    /** 1 = standard/secret room, 4 = Save Room, 5 = Warp Room */
    readonly kind: 1 | 4 | 5;
    readonly openTop: boolean;
    readonly openBottom: boolean;
    readonly openLeft: boolean;
    readonly openRight: boolean;
    /** a stage's room has it and the game's map doesn't: nothing would ever show it explored */
    readonly isOffMap?: true;
}

function fmapPixel(fmap: Uint8Array, px: number, py: number): number {
    if (px < 0 || px >= 256 || py < 0 || py >= 256) return 0;
    const b = fmap[py * FMAP_ROW_BYTES + (px >>> 1)] ?? 0;
    return (px & 1) === 0 ? b & 0x0f : (b >>> 4) & 0x0f;
}

export function parseSotnCastleBlueprint(
    fmap: Uint8Array,
    inverted: boolean,
    extraRoomCells: ReadonlyArray<{ readonly tileX: number; readonly tileY: number }> = [],
): SotnCastleBlueprintCell[] {
    if (fmap.length < FMAP_SIZE_BYTES) {
        throw new Error(`F_MAP.BIN truncated (${fmap.length} < ${FMAP_SIZE_BYTES})`);
    }
    const extraSet = new Set(extraRoomCells.map(c => `${c.tileX},${c.tileY}`));
    const cells: SotnCastleBlueprintCell[] = [];

    for (let ty = 0; ty < 64; ty++) {
        for (let tx = 0; tx < 64; tx++) {
            const sample = (lx: number, ly: number): number => {
                if (!inverted) {
                    return fmapPixel(fmap, tx * 4 + lx, ty * 4 + ly);
                }
                return fmapPixel(fmap, (63 - tx) * 4 + (4 - lx), (63 - ty) * 4 + (4 - ly));
            };

            const center = sample(2, 2);
            const isExtra = extraSet.has(`${tx},${ty}`);
            if (center === 0 && !isExtra) continue;

            const kind: 1 | 4 | 5 = center === 4 ? 4 : center === 5 ? 5 : 1;
            cells.push({
                tileX: tx,
                tileY: ty,
                kind,
                openTop: sample(2, 0) !== 0,
                openBottom: sample(2, 4) !== 0,
                openLeft: sample(0, 2) !== 0,
                openRight: sample(4, 2) !== 0,
                ...(center === 0 ? { isOffMap: true as const } : {}),
            });
        }
    }
    return cells;
}

export type SotnTileClass = 0 | 1 | 2 | 3 | 4; // 0=air, 1=solid/slope, 2=one-way platform, 3=water, 4=spike/grate

export function classifyCollisionByte(colType: number): SotnTileClass {
    if ((colType & 0x80) === 0) {
        return (colType & 0x03) !== 0 ? 1 : 0;
    }
    const s = colType & 0x7f;
    if (s <= 0x27) return 1; // slopes & slope supports
    if (s >= 0x65 && s <= 0x68) return 2; // jump-through / drop-through platforms
    if (s === 0x6a || s === 0x6d || s === 0x79) return 3; // water
    if (s >= 0x74 && s <= 0x78) return 4; // spikes (0x74..0x77) & mist grate (0x78)
    if ((s >= 0x6e && s <= 0x73) || (s >= 0x7c && s <= 0x7f)) return 1; // half/full solid blocks
    return 0;
}

function readTeleportDestStage(draView: DataView, teleIdx: number, inverted: boolean): number | null {
    const off = SOTN_DRA_ROOM_TELEPORTS_OFF + teleIdx * 10;
    if (teleIdx < 0 || teleIdx >= 131 || off + 10 > draView.byteLength) return null;
    const rawStage = draView.getUint16(off + 8, true);
    return inverted && rawStage < 0x20 ? rawStage | 0x20 : rawStage;
}

/* `LayerDef` at `off`, or null for a null pointer or a layer with no tiles (`tileDef == 0`) */
const RELIC_ORB_ENTITY = 0x0b;

/* The relic a placed entity gives: a Relic Orb's own, or the one a stage's glass case breaks into */
function relicOfEntity(stageDir: string, eid: number, params: number, view: DataView): number | null {
    if (eid === RELIC_ORB_ENTITY) return params & 0xff;
    const c = SOTN_RELIC_CONTAINER;
    if (stageDir !== c.stageDir || eid !== c.entityId || params < c.firstRelicParams) return null;
    /* params past the table would read past it: a misread, not a case */
    if (params >= c.entries) throw new RangeError(`${stageDir} relic case params ${params} past its ${c.entries}-entry table`);
    return view.getUint16(c.relicTableOff + params * 2, true);
}

function readLayerRef(view: DataView, ptr: number): SotnLayerRef | null {
    if (ptr === 0) return null;
    const off = ptr - SOTN_STAGE_OVERLAY_ADDR;
    if (off < 0 || off + 16 > view.byteLength) throw new RangeError(`LayerDef 0x${ptr.toString(16)} outside the overlay`);
    const layout = view.getUint32(off, true);
    const tileDef = view.getUint32(off + 4, true);
    if (tileDef === 0 || layout === 0) return null;
    const rect = view.getUint32(off + 8, true);
    return {
        layoutOff: layout - SOTN_STAGE_OVERLAY_ADDR,
        tileDefOff: tileDef - SOTN_STAGE_OVERLAY_ADDR,
        left: rect & 0x3f,
        top: (rect >>> 6) & 0x3f,
        right: (rect >>> 12) & 0x3f,
        bottom: (rect >>> 18) & 0x3f,
        params: rect >>> 24,
        zPriority: view.getUint16(off + 12, true),
        flags: view.getUint16(off + 14, true),
    };
}

function parseStageBinaryInto(
    spec: SotnZoneSpec,
    stageDir: string,
    stagePath: string,
    buf: Uint8Array,
    draView: DataView,
    seenRoomKeys: Set<string>,
    roomsOut: SotnParsedRoom[],
    exitsOut: SotnZoneExit[],
    relicsOut: SotnRelicPlacement[],
): void {
    if (buf.length < 0x2c) {
        throw new Error(`${stagePath} truncated (${buf.length} < 0x2c)`);
    }
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const toOff = (ptr: number): number => ptr - SOTN_STAGE_OVERLAY_ADDR;

    const roomsOff = toOff(view.getUint32(0x10, true));
    const objHorizPtr = view.getUint32(0x1c, true);
    /* a NULL header pointer: the stage reads its own table (SOTN_STAGE_LAYOUT_TABLE_OFF) */
    const objHorizOff = objHorizPtr !== 0 ? toOff(objHorizPtr) : (SOTN_STAGE_LAYOUT_TABLE_OFF[stageDir] ?? null);
    const tileLayersOff = toOff(view.getUint32(0x20, true));
    if (roomsOff < 0 || roomsOff >= buf.length || tileLayersOff < 0 || tileLayersOff >= buf.length) {
        throw new Error(`${stagePath} invalid overlay header pointers`);
    }

    const seenExitKeys = new Set(exitsOut.map(e => `${e.destZoneId}:${e.castleX},${e.castleY}`));
    const seenRelics = new Set(relicsOut.map(r => r.relicIndex));

    for (let rIdx = 0; roomsOff + rIdx * 8 + 8 <= buf.length; rIdx++) {
        const ro = roomsOff + rIdx * 8;
        const left = buf[ro] ?? 0x40;
        if (left === 0x40) break;
        const top = buf[ro + 1] ?? 0;
        const right = buf[ro + 2] ?? left;
        const bottom = buf[ro + 3] ?? top;
        const tileLayoutId = buf[ro + 4] ?? 0;
        const tilesetId = buf[ro + 5] ?? 0xff;
        const objLayoutId = buf[ro + 7] ?? 0xff;

        /* Inter-stage transition portal entry */
        if (tilesetId === 0xff) {
            const destStage = readTeleportDestStage(draView, tileLayoutId, spec.inverted);
            const destZone = destStage !== null ? sotnZoneForStageId(destStage) : null;
            if (destZone && destZone.id !== spec.id) {
                const cx = Math.round(((left + right + 1) * SOTN_CELL_PX) / 2);
                const cy = Math.round(((top + bottom + 1) * SOTN_CELL_PX) / 2);
                const key = `${destZone.id}:${cx},${cy}`;
                if (!seenExitKeys.has(key)) {
                    seenExitKeys.add(key);
                    exitsOut.push({
                        castleX: cx,
                        castleY: cy,
                        destZoneId: destZone.id,
                        destZoneName: destZone.name,
                    });
                }
            }
            continue;
        }

        const roomKey = `${left},${top},${right},${bottom}`;
        if (seenRoomKeys.has(roomKey)) continue;

        /* Resolve foreground LayerDef */
        let resolvedLayoutId = tileLayoutId;
        let rectU32 = 0;
        let fgOff = -1;
        for (let hop = 0; hop < 2; hop++) {
            const rdOff = tileLayersOff + resolvedLayoutId * 8;
            if (rdOff < 0 || rdOff + 8 > buf.length) break;
            const fgPtr = view.getUint32(rdOff, true);
            const candidate = toOff(fgPtr);
            if (candidate < 0 || candidate + 16 > buf.length) break;
            const ru = view.getUint32(candidate + 8, true);
            const params = (ru >>> 24) & 0xff;
            if ((params & 0x80) !== 0 && hop === 0) {
                const redirectRoomIdx = params & 0x7f;
                const redirOff = roomsOff + redirectRoomIdx * 8;
                if (redirOff + 8 <= buf.length && (buf[redirOff] ?? 0x40) < 0x40) {
                    resolvedLayoutId = buf[redirOff + 4] ?? resolvedLayoutId;
                    continue;
                }
            }
            fgOff = candidate;
            rectU32 = ru;
            break;
        }

        const params = fgOff >= 0 ? (rectU32 >>> 24) & 0xff : 0;
        const isSaveRoom = (params & 0x20) !== 0;
        const isTransitionRoom = (params & 0x40) !== 0;
        const isHiddenRoom = (params & 0x10) !== 0;
        const isWarpRoom =
            (spec.stageDir === 'WRP' || spec.stageDir === 'RWRP') && !isTransitionRoom;

        const solidSpans: SotnMergedSpan[] = [];
        const platformSpans: SotnMergedSpan[] = [];
        const waterSpans: SotnMergedSpan[] = [];
        const hazardSpans: SotnMergedSpan[] = [];

        if (fgOff >= 0) {
            const layoutOff = toOff(view.getUint32(fgOff, true));
            const tileDefOff = toOff(view.getUint32(fgOff + 4, true));
            const rLeft = rectU32 & 0x3f;
            const rTop = (rectU32 >>> 6) & 0x3f;
            const rRight = (rectU32 >>> 12) & 0x3f;
            const rBottom = (rectU32 >>> 18) & 0x3f;
            const cellsW = Math.max(1, rRight - rLeft + 1);
            const cellsH = Math.max(1, rBottom - rTop + 1);
            const tileW = cellsW * 16;
            const tileH = cellsH * 16;

            if (
                layoutOff >= 0 &&
                layoutOff + tileW * tileH * 2 <= buf.length &&
                tileDefOff >= 0 &&
                tileDefOff + 16 <= buf.length
            ) {
                const collisionOff = toOff(view.getUint32(tileDefOff + 12, true));
                if (collisionOff >= 0 && collisionOff < buf.length) {
                    const basePxX = left * SOTN_CELL_PX;
                    const basePxY = top * SOTN_CELL_PX;
                    /* The layout lies at its own rect, as the game sets `g_Tilemap.left/top`
                     * from it (`SetRoomForegroundLayer`): read this RoomHeader's cells of it, and
                     * none where the two don't overlap (the rendered rooms do the same) */
                    const subOffTilesX = (left - rLeft) * 16;
                    const subOffTilesY = (top - rTop) * 16;
                    const roomTilesW = (right - left + 1) * 16;
                    const roomTilesH = (bottom - top + 1) * 16;

                    for (let ty = 0; ty < roomTilesH; ty++) {
                        const ly = subOffTilesY + ty;
                        if (ly < 0 || ly >= tileH) continue;
                        let runKind: SotnTileClass = 0;
                        let runStart = 0;
                        const flush = (endTx: number) => {
                            if (runKind === 0 || endTx <= runStart) return;
                            const span: SotnMergedSpan = {
                                x0: basePxX + runStart * SOTN_TILE_PX,
                                y0: basePxY + ty * SOTN_TILE_PX,
                                x1: basePxX + endTx * SOTN_TILE_PX,
                                y1: basePxY + (ty + 1) * SOTN_TILE_PX,
                            };
                            if (runKind === 1) solidSpans.push(span);
                            else if (runKind === 2) platformSpans.push(span);
                            else if (runKind === 3) waterSpans.push(span);
                            else hazardSpans.push(span);
                        };

                        for (let tx = 0; tx < roomTilesW; tx++) {
                            const lx = subOffTilesX + tx;
                            const tileIdx =
                                lx < 0 || lx >= tileW
                                    ? 0
                                    : view.getUint16(layoutOff + (ly * tileW + lx) * 2, true);
                            const colByte =
                                tileIdx === 0 || collisionOff + tileIdx >= buf.length
                                    ? 0
                                    : (buf[collisionOff + tileIdx] ?? 0);
                            const cls = tileIdx === 0 ? 0 : classifyCollisionByte(colByte);
                            if (cls !== runKind) {
                                flush(tx);
                                runKind = cls;
                                runStart = tx;
                            }
                        }
                        flush(roomTilesW);
                    }
                }
            }
        }

        /* a stage whose rooms place entities, and no table found for them, would lose its orbs */
        if (objLayoutId !== 0xff && objHorizOff === null)
            throw new Error(`${stagePath}: no entity layout table (header NULL, none pinned for ${stageDir})`);
        /* Static Relic Orbs in `objLayoutHorizontal` (`eid & 0x3ff === 0x0b`, `params < 30`) */
        if (objLayoutId !== 0xff && objHorizOff !== null && objHorizOff >= 0 && objHorizOff + objLayoutId * 4 + 4 <= buf.length) {
            const listOff = toOff(view.getUint32(objHorizOff + objLayoutId * 4, true));
            if (listOff >= 0 && listOff + 10 <= buf.length && view.getInt16(listOff, true) === -2) {
                for (let e = 1; listOff + e * 10 + 10 <= buf.length; e++) {
                    const eo = listOff + e * 10;
                    const px = view.getInt16(eo, true);
                    if (px === -1) break;
                    const py = view.getInt16(eo + 2, true);
                    const eid = view.getUint16(eo + 4, true) & 0x3ff;
                    const params = view.getUint16(eo + 8, true);
                    const relicId = relicOfEntity(stageDir, eid, params, view);
                    if (relicId !== null && relicId < 30 && !seenRelics.has(relicId)) {
                        seenRelics.add(relicId);
                        relicsOut.push({
                            relicIndex: relicId,
                            castleX: left * SOTN_CELL_PX + px,
                            castleY: top * SOTN_CELL_PX + py,
                        });
                    }
                }
            }
        }

        const rdOff = tileLayersOff + resolvedLayoutId * 8;
        const fg = fgOff >= 0 ? readLayerRef(view, view.getUint32(rdOff, true)) : null;
        const bg = fgOff >= 0 ? readLayerRef(view, view.getUint32(rdOff + 4, true)) : null;

        seenRoomKeys.add(roomKey);
        roomsOut.push({
            roomIndex: rIdx,
            stageDir,
            fg,
            bg,
            left,
            top,
            right,
            bottom,
            isSaveRoom,
            isTransitionRoom,
            isHiddenRoom,
            isWarpRoom,
            isSealed: false,
            isOffMap: false,
            offMapCells: new Set(),
            solidSpans,
            platformSpans,
            waterSpans,
            hazardSpans,
        });
    }
}

export function parseSotnZone(
    disc: PsxDisc,
    draBytes: Uint8Array,
    spec: SotnZoneSpec,
): SotnParsedZone {
    const draView = new DataView(draBytes.buffer, draBytes.byteOffset, draBytes.byteLength);
    const dirs = [spec.stageDir, ...(spec.extraStageDirs ?? [])];
    const seenRoomKeys = new Set<string>();
    const rooms: SotnParsedRoom[] = [];
    const exits: SotnZoneExit[] = [];
    const relics: SotnRelicPlacement[] = [];
    const stageBins = new Map<string, Uint8Array>();

    for (const dir of dirs) {
        const path = `ST/${dir}/${dir}.BIN`;
        const entry = disc.findFile(path);
        if (!entry || entry.size <= 0) {
            throw new Error(`${path} missing on Castlevania: Symphony of the Night disc`);
        }
        const buf = disc.readRange(entry.lba, entry.size);
        stageBins.set(dir, buf);
        parseStageBinaryInto(spec, dir, path, buf, draView, seenRoomKeys, rooms, exits, relics);
    }

    if (rooms.length === 0) {
        throw new Error(`${spec.id} (${spec.stageDir}): no playable rooms found on disc`);
    }

    return { spec, stageBins, rooms, exits, relics };
}

export function parseAllSotnZones(
    disc: PsxDisc,
    draBytes: Uint8Array,
): ReadonlyMap<string, SotnParsedZone> {
    const out = new Map<string, SotnParsedZone>();
    for (const spec of SOTN_ZONES) {
        out.set(spec.id, parseSotnZone(disc, draBytes, spec));
    }
    return out;
}
