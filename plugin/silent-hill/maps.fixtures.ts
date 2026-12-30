/*
 * One of the game's map files, made up: a list of points and a list of events in the shape the game keeps them. Every
 * number is written out here, not taken from the code under test, so that a wrong one there is seen.
 */
const BASE = 0x800c9578;
const FILE_BYTES = 0x2000;
const [POINTS_POINTER, EVENTS_POINTER] = [0x20, 0x28];
const [POINTS, EVENTS] = [0x400, 0x1000];
const ROW = 12;

export interface MadePoint {
    readonly x: number;
    readonly z: number;
    readonly sheet?: number;
    /** In 256ths of a turn; every bit set without one. */
    readonly facing?: number;
}
export interface MadeEvent {
    readonly needs?: number;
    readonly sets?: number;
    /** 0 waits for no place, 15 ends the list. */
    readonly trigger?: number;
    readonly point?: number;
    readonly item?: number;
    readonly state?: number;
    readonly param?: number;
    readonly toMap?: number;
}
export const LOADS_MAP = 5;
export const LOADS_ROOM = 6;

export function madeUpMap(points: readonly MadePoint[], events: readonly MadeEvent[], says: { points?: number; events?: number; endless?: boolean; record?: number } = {}): Uint8Array {
    const file = new Uint8Array(FILE_BYTES);
    const view = new DataView(file.buffer);
    view.setUint32(4, says.record ?? 0, true);
    view.setUint32(POINTS_POINTER, says.points ?? BASE + POINTS, true);
    view.setUint32(EVENTS_POINTER, says.events ?? BASE + EVENTS, true);
    points.forEach(({ x, z, sheet = 0, facing = 0xff }, i) => {
        view.setInt32(POINTS + i * ROW, Math.round(x * 4096), true);
        /* every bit beside the sheet's five and the facing's eight is set, so that one read too many shows */
        view.setUint32(POINTS + i * ROW + 4, (0xff00ffe0 | (facing << 16) | sheet) >>> 0, true);
        view.setInt32(POINTS + i * ROW + 8, Math.round(z * 4096), true);
    });
    /* the first row is no event: the game steps past it */
    const rows: readonly MadeEvent[] = [{ sets: 999, point: 0 }, ...events, ...(says.endless ? [] : [{ trigger: 15 }])];
    rows.forEach(({ needs = 0, sets = 0, trigger = 3, point = 0, item = 0, state = 10, param = 0, toMap = 0 }, i) => {
        const at = EVENTS + i * ROW;
        view.setInt16(at, needs, true);
        view.setInt16(at + 2, sets, true);
        view.setUint8(at + 4, 0x20 | trigger);
        view.setUint8(at + 5, point);
        view.setUint8(at + 6, item);
        view.setUint32(at + 8, (state | (param << 5) | (0xfff << 13) | (toMap << 25)) >>> 0, true);
    });
    if (says.endless) for (let at = EVENTS + rows.length * ROW; at + ROW <= FILE_BYTES; at += ROW) view.setUint8(at + 4, 0x23);
    return file;
}
