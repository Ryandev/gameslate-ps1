import { SOTN_STAGE_OVERLAY_ADDR } from './addresses.js';
import { SOTN_CELL_PX } from './stage.js';

/*
 * The rooms and the entities a stage's (or a boss's) overlay places, read as the game reads them
 * (sotn-decomp `st/create_entity.h` `InitRoomEntities`, read for the formats only):
 * - `Overlay + 0x10` -> `RoomHeader[]` (`{ left, top, right, bottom, tileLayoutId, tilesetId,
 *   objGfxId, objLayoutId }` in castle cells, ended by `left === 0x40`).
 * - `Overlay + 0x1C` -> `objLayoutHorizontal`, one `LayoutEntity*` a layout id; each list starts
 *   with a `-2` marker and ends at `px === -1`, its entries `{ s16 px, s16 py, u16 entityId,
 *   u16 slot, u16 params }` in pixels from the room's corner. An entry's `entityId & 0x3FF` is
 *   its update function's place in the stage's `EntityUpdates[]` plus one (`CreateEntityFromLayout`
 *   calls `PfnEntityUpdates[entityId - 1]`).
 */

const ROOMS_PTR_AT = 0x10;
const LAYOUT_TABLE_PTR_AT = 0x1c;
const ROOM_BYTES = 8;
const ROOMS_END = 0x40;
const LAYOUT_START = -2;
const LAYOUT_END = -1;
const LAYOUT_ENTRY_BYTES = 10;
const ENTITY_ID_MASK = 0x3ff;
const NO_ENTRY = 0xff;
/*
 * A stage whose header has no `objLayoutHorizontal` (NULL in `st/cen/header.c`, `st/rnz0/header.c`
 * and the rest) reads the table by symbol, which the US build's splat config puts at its
 * `gen/e_laydef` (`config/splat.us.st<stage>.yaml`). Where a header has the pointer, it equals that
 * offset on the US disc, for every stage (checked 2026-12-17); the pickups (`pickups.ts`) found in
 * these tables are bits the game names (`include/castle_flags.h`).
 */
const LAYOUT_TABLE_WITHOUT_HEADER: Readonly<Record<string, number>> = {
    CEN: 0x1ec,
    CHI: 0x3b4,
    DRE: 0x220,
    NZ1: 0x820,
    WRP: 0x23c,
    RCEN: 0x2b0,
    RNO4: 0x7b8,
    RNZ0: 0x6f0,
    RNZ1: 0x840,
    RTOP: 0x2fc,
    RWRP: 0x23c,
};

/** A room as its header gives it, in castle cells. */
export interface SotnRoomHeader {
    readonly roomIndex: number;
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    /** `NO_ENTRY`: a passage to another stage, which places nothing */
    readonly tilesetId: number;
    /** `NO_ENTRY`: the room places nothing */
    readonly objLayoutId: number;
}

/** An entity a room's layout places, in castle pixels. */
export interface SotnLayoutEntity {
    readonly roomIndex: number;
    /** its update function's place in the stage's `EntityUpdates[]`, plus one */
    readonly entityId: number;
    readonly params: number;
    readonly castleX: number;
    readonly castleY: number;
}

function viewOf(buf: Uint8Array): DataView {
    return new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
}

function u8(buf: Uint8Array, at: number, what: string): number {
    const b = buf[at];
    if (b === undefined) throw new RangeError(`${what} at 0x${at.toString(16)} past the overlay's end`);
    return b;
}

function pointerAt(view: DataView, at: number, what: string): number {
    if (at < 0 || at + 4 > view.byteLength) throw new RangeError(`${what} at 0x${at.toString(16)} outside the overlay`);
    return view.getUint32(at, true);
}

/** The overlay's rooms, in the order its header lists them. */
export function readSotnRoomHeaders(buf: Uint8Array, name: string): SotnRoomHeader[] {
    const view = viewOf(buf);
    const roomsOff = pointerAt(view, ROOMS_PTR_AT, `${name} rooms pointer`) - SOTN_STAGE_OVERLAY_ADDR;
    const rooms: SotnRoomHeader[] = [];
    for (let roomIndex = 0; ; roomIndex++) {
        const at = roomsOff + roomIndex * ROOM_BYTES;
        const left = u8(buf, at, `${name} room ${roomIndex}`);
        if (left === ROOMS_END) return rooms;
        rooms.push({
            roomIndex,
            left,
            top: u8(buf, at + 1, `${name} room ${roomIndex}`),
            right: u8(buf, at + 2, `${name} room ${roomIndex}`),
            bottom: u8(buf, at + 3, `${name} room ${roomIndex}`),
            tilesetId: u8(buf, at + 5, `${name} room ${roomIndex}`),
            objLayoutId: u8(buf, at + 7, `${name} room ${roomIndex}`),
        });
    }
}

/* where the overlay's layout table starts, or null when it has none */
function layoutTableOff(view: DataView, stageDir: string): number | null {
    const ptr = pointerAt(view, LAYOUT_TABLE_PTR_AT, `${stageDir} layout table pointer`);
    if (ptr !== 0) return ptr - SOTN_STAGE_OVERLAY_ADDR;
    return LAYOUT_TABLE_WITHOUT_HEADER[stageDir] ?? null;
}

/**
 * Every entity the stage's rooms place, as the game's layouts list them. A layout that doesn't
 * start with its marker, or runs past the file, is a misread and throws.
 */
export function readSotnLayoutEntities(buf: Uint8Array, stageDir: string): SotnLayoutEntity[] {
    const view = viewOf(buf);
    const table = layoutTableOff(view, stageDir);
    if (table === null) throw new Error(`${stageDir}: no layout table`);
    const out: SotnLayoutEntity[] = [];
    for (const room of readSotnRoomHeaders(buf, stageDir)) {
        if (room.tilesetId === NO_ENTRY || room.objLayoutId === NO_ENTRY) continue;
        const what = `${stageDir} room ${room.roomIndex} layout`;
        const list = pointerAt(view, table + room.objLayoutId * 4, what) - SOTN_STAGE_OVERLAY_ADDR;
        if (list < 0 || list + 2 > buf.length || view.getInt16(list, true) !== LAYOUT_START)
            throw new RangeError(`${what} at 0x${list.toString(16)} doesn't start with its marker`);
        for (let at = list + LAYOUT_ENTRY_BYTES; ; at += LAYOUT_ENTRY_BYTES) {
            if (at + LAYOUT_ENTRY_BYTES > buf.length) throw new RangeError(`${what} runs past the overlay's end`);
            const px = view.getInt16(at, true);
            if (px === LAYOUT_END) break;
            out.push({
                roomIndex: room.roomIndex,
                entityId: view.getUint16(at + 4, true) & ENTITY_ID_MASK,
                params: view.getUint16(at + 8, true),
                castleX: room.left * SOTN_CELL_PX + px,
                castleY: room.top * SOTN_CELL_PX + view.getInt16(at + 2, true),
            });
        }
    }
    return out;
}
