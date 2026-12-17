import { SOTN_STAGE_OVERLAY_ADDR } from './addresses.js';

/* Nothing here comes from the game. */

/* A made-up overlay: rooms at 0x100, the layout table at 0x200, one layout list at 0x240. */
const ROOMS_AT = 0x100;
const TABLE_AT = 0x200;
export const LIST_AT = 0x240;

export interface Entry {
    px: number;
    py: number;
    entityId: number;
    params: number;
}

/** A made-up stage overlay: its first room at `room` (cells), a passage beside it, and one layout. */
export function stageOverlay(
    opts: { header?: boolean; marker?: number; entries?: Entry[]; end?: boolean; room?: [number, number, number, number] } = {},
): Uint8Array {
    const buf = new Uint8Array(0x400);
    const view = new DataView(buf.buffer);
    view.setUint32(0x10, SOTN_STAGE_OVERLAY_ADDR + ROOMS_AT, true);
    if (opts.header !== false) view.setUint32(0x1c, SOTN_STAGE_OVERLAY_ADDR + TABLE_AT, true);
    /* room 0 with layout 0; room 1 a passage; then the end */
    const [left, top, right, bottom] = opts.room ?? [2, 3, 3, 3];
    buf.set([left, top, right, bottom, 0, 1, 0, 0], ROOMS_AT);
    buf.set([right + 1, top, right + 1, top, 0, 0xff, 0, 0], ROOMS_AT + 8);
    buf[ROOMS_AT + 16] = 0x40;
    view.setUint32(TABLE_AT, SOTN_STAGE_OVERLAY_ADDR + LIST_AT, true);
    view.setInt16(LIST_AT, opts.marker ?? -2, true);
    let at = LIST_AT + 10;
    for (const e of opts.entries ?? []) {
        view.setInt16(at, e.px, true);
        view.setInt16(at + 2, e.py, true);
        view.setUint16(at + 4, e.entityId, true);
        view.setUint16(at + 8, e.params, true);
        at += 10;
    }
    if (opts.end !== false) view.setInt16(at, -1, true);
    else for (; at + 2 <= buf.length; at += 2) view.setInt16(at, 5, true);
    return buf;
}

