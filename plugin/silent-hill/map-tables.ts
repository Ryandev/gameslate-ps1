import { Bytes, guard, guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { CONSTANTS, OFFSETS, SIZES, SYMBOLS } from './decomp-addresses.js';
import { listShFiles, readShFile, type ShFile } from './sheets/disc-files.js';

/*
 * What each of the game's maps says can happen in it, and where: a list of points, and a list of events that
 * name a point (`s_MapPoint2d`, `s_EventData`, `include/bodyprog/map/map.h`). Each map is one file of the disc, read
 * into memory at one address, so its own pointers say where in the file they lead (`configs/USA/maps/*.yaml`, `vram`).
 */
export const SH_MAP_FILE_BASE = 0x800c9578;
/** The folder of the game's maps, which its list of files has only a number for, and how a map's file is named. */
const MAP_FILE_PATH = /^9\/MAP\d_S\d\d\.BIN$/;
/** The longest list is half of this; one that says more has no end. */
const MAX_EVENTS = 512;
/** Metres, as 4096 to one. */
const ONE = 4096;

/* the bit fields `offsetof` can't name, by the order and the widths `map.h` gives them */
const TRIGGER_BITS = { at: 4, shift: 28 } as const;
const POINT_WORD = { at: 4, sheetMask: 0x1f, facingShift: 16, facingMask: 0xff } as const;
/** A whole turn, in the numbers a point's facing is written in. */
const FACINGS = 256;
const EVENT_WORD = { at: 8, stateMask: 0x1f, paramShift: 5, paramMask: 0xff, mapShift: 25, mapMask: 0x3f } as const;

export interface ShPoint {
    readonly x: number;
    readonly z: number;
    /** The sheet a door that leads here puts on show; 0 leaves the one there is. */
    readonly sheet: number;
    /** Which way he looks when a door has put him here, clockwise from up, in degrees. Any number at a point no door leads to. */
    readonly facingDeg: number;
}

export interface ShMapEvent {
    /** Waits for one of the save's marks to be set: a way the story opens later. */
    readonly isLater: boolean;
    /** The mark it sets, 0 for none. */
    readonly sets: number;
    /** The item it asks for, by the game's number. */
    readonly item: number;
    /** What the game does then: a `SysState_`. */
    readonly state: number;
    /** Where it happens; null for one that waits for no place. */
    readonly at: ShPoint | null;
    /** For a door: the map it leads to, and which point of this map's own list has his place there and the sheet. */
    readonly toMap: number;
    readonly to: ShPoint | null;
}

const DOORS: readonly number[] = [CONSTANTS.SysState_LoadRoom, CONSTANTS.SysState_LoadOverlay];

/** The events of one map's file. A pointer that leads out of it, a point past its end or a list with none fails. */
export function readShMapEvents(contents: Uint8Array): ShMapEvent[] {
    const file = new Bytes(contents);
    const listAt = (field: number): number => {
        const at = file.readUInt32LE(SYMBOLS.g_MapOverlayHdr - SH_MAP_FILE_BASE + field) - SH_MAP_FILE_BASE;
        guard(at > 0 && at < file.length, "a Silent Hill map's list isn't in its own file");
        return at;
    };
    const points = listAt(OFFSETS['s_MapOverlayHdr.mapPoints']);
    const events = listAt(OFFSETS['s_MapOverlayHdr.mapEvents']);
    const pointAt = (number: number): ShPoint => {
        const at = points + number * SIZES.s_MapPoint2d;
        const word = file.readUInt32LE(at + POINT_WORD.at);
        return {
            x: file.readInt32LE(at + OFFSETS['s_MapPoint2d.positionX']) / ONE,
            z: file.readInt32LE(at + OFFSETS['s_MapPoint2d.positionZ']) / ONE,
            sheet: word & POINT_WORD.sheetMask,
            facingDeg: (((word >>> POINT_WORD.facingShift) & POINT_WORD.facingMask) * 360) / FACINGS,
        };
    };
    const found: ShMapEvent[] = [];
    /* the game steps on before it reads, so the first row is never one (`Event_Update`, `src/bodyprog/events/events_main.c`) */
    for (let at = events + SIZES.s_EventData; ; at += SIZES.s_EventData) {
        const trigger = (file.readUInt8(at + TRIGGER_BITS.at) << TRIGGER_BITS.shift) >> TRIGGER_BITS.shift;
        if (trigger === CONSTANTS.EventTriggerType_EndOfArray) return found;
        guard(found.length < MAX_EVENTS, "a Silent Hill map's list of events has no end");
        const word = file.readUInt32LE(at + EVENT_WORD.at);
        const state = word & EVENT_WORD.stateMask;
        found.push({
            isLater: file.readInt16LE(at + OFFSETS['s_EventData.requiredFlag']) > 0,
            sets: file.readInt16LE(at + OFFSETS['s_EventData.completeFlag']),
            item: file.readUInt8(at + OFFSETS['s_EventData.requiredItemId']),
            state,
            at: trigger === CONSTANTS.EventTriggerType_Tick ? null : pointAt(file.readUInt8(at + OFFSETS['s_EventData.mapPointIdx'])),
            toMap: (word >>> EVENT_WORD.mapShift) & EVENT_WORD.mapMask,
            to: DOORS.includes(state) ? pointAt((word >>> EVENT_WORD.paramShift) & EVENT_WORD.paramMask) : null,
        });
    }
}

/** The events of these maps, by the map's number. */
export function readShMaps(disc: Pick<PsxDisc, 'exe' | 'readRange' | 'sectorCount'>, maps: readonly number[]): ReadonlyMap<number, readonly ShMapEvent[]> {
    const files: readonly ShFile[] = listShFiles(disc);
    return new Map(maps.map(map => {
        const file = files[CONSTANTS.FILE_VIN_MAP0_S00_BIN + map];
        guardNotNull(file, () => `Silent Hill has no file for map ${map}`);
        guard(MAP_FILE_PATH.test(file.path), () => `${file.path} is not one of Silent Hill's maps`);
        return [map, readShMapEvents(readShFile(disc, file))];
    }));
}
