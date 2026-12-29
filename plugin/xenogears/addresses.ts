/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import type { PsxDisc } from '../psx-iso.js';

/*
 * Xenogears (US Disc 1 SLUS-00664 & US Disc 2 SLUS-00669) unified PS1 KSEG0 RAM map,
 * hidden LBA 0x18/0x28 filesystem, LZSS decompressor, and disc text decoders.
 *
 * `SLUS_006.64` and `SLUS_006.69` are bit-identical across `0x80018080..0x800597FF` and across all
 * runtime overlays (`0x8006FAF0+`), differing only in their boot FAT cache (`0x80010004..0x8001807B`)
 * and `discNumber` (`u16` at `0x8001807C`: `1` = CD1, `2` = CD2).
 */

export const XG_GAME_ID = 'xenogears';
export const XG_US_CD1_BUILD = 'SLUS-00664.25adc86e';
export const XG_US_CD2_BUILD = 'SLUS-00669.f566b6af';
export const XG_US_BUILDS: ReadonlySet<string> = new Set([XG_US_CD1_BUILD, XG_US_CD2_BUILD]);

export const XG_EXE_LOAD_ADDR = 0x80010000;
export const XG_EXE_TEXT_SIZE = 0x49800;

/** Resident PS-X EXE signature words verified before trusting live overlay / sGameState RAM. */
export const XG_SIG = {
    discNumberAddr: 0x8001807c, // u16 LE: 1 on CD1, 2 on CD2
    overlayLoadPtrAddr: 0x80018084, // u32 LE == 0x8006FAF0
    overlayLoadExpected: 0x8006faf0,
    pc0Addr: 0x80019524, // u32 LE == 0x3C088006 (`lui $t0, 0x8006`)
    pc0Word0Expected: 0x3c088006,
    pc0Word1Expected: 0x250892b8, // `addiu $t0, $t0, -0x6D48`
} as const;

/** Active primary overlay magic word at `*(u32*)0x8006FAF0`. */
export const XG_OVERLAY = {
    field: 4,
    worldmap: 5,
    battle: 6,
    battling: 7,
    movie: 8,
} as const;

/*
 * Sources: `yaz0r/Noah`'s structs and the retail overlays' disassembly, which are leads, not
 * evidence (memory-offsets.md, "The route without a usable decomp"). The run that confirmed an
 * address is named in the README's Verification; `evidence.ts` keeps every other address's
 * values out of the state until its run is recorded.
 */
export const XG_RAM = {
    /* Kernel & resident globals */
    fieldMapNumber: 0x8004f34c, // s32 LE (`0..729`, `490` = Title Screen)
    movieNumber: 0x8004fe45, // u8 active STR FMV index when overlay == 8
    inMenuCleared: 0x80059178, // u8 (`0` while secondary menu overlay at 0x801C5000 is open; `1` otherwise)
    isWorldMapLoaded: 0x800591ae, // u8 (`1` when worldmap.ovl has initialized)
    /* The clock since power-on: loading a save leaves it running, so it isn't the play time */
    timeVsyncMod60: 0x80059370, // u8 (`0..59`)
    sinceBootSeconds: 0x80059418, // u8 (`0..59`)
    sinceBootMinutes: 0x80059420, // u8 (`0..59`)
    menuToEnter: 0x80059460, // u8 (`0`=Main, `1`=Party, `2`=Save/Load, `3`=Rename, `4`=ItemShop, `5`=GearShop, `6`=CD)
    sinceBootHours: 0x80059484, // u8 (`0..255`)
    playTimeInVsync: 0x80059488, // u32 LE play time in 1/60 s, saved and loaded with the game (seqlock anchor)
    menuOverlayGuard: 0x800625a0, // u32 LE (`!= 0` while in-game menu overlay is active)

    /* Persistent `sGameState` (`0x8006D634`, size `0x2358` B) */
    gameStateBase: 0x8006d634,
    customNamesBase: 0x8006d634, // 31 slots * 20 B (`0..10` characters, `11..30` Gears; first 10 B NUL-terminated text)
    customNameStride: 20,
    charactersBase: 0x8006d8a0, // 11 slots * 0xA4 B
    characterCount: 11,
    characterStride: 0xa4,
    gearsBase: 0x8006dfac, // 20 slots * 0xA4 B
    gearCount: 20,
    gearStride: 0xa4,
    deathblowsBase: 0x8006ecf4, // 11 slots * 0x20 B (`+0x00 u16` learned bitmask, the first in the top bit, `+0x17 u8` max AP)
    deathblowStride: 0x20,
    worldmapSavedPos: 0x8006ee54, // s16[3]: `[x, z, yaw4096]` (`yaw` at `0x8006EE58`)
    gold: 0x8006ef58, // u32 LE (`G`)
    fieldVarsBackup: 0x8006ef64, // u16[512] (`1024` B persistent scenario variables & chest/event flags)
    fieldVarsBytes: 1024,
    partyMemberBits: 0x8006f364, // u16 bitmask of unlocked roster slots (`0..10`)
    partyFrameMask: 0x8006f366, // u16 bitmask of character slots (`0..10`) whose Gear is in the hangar
    currentParty: 0x8006f368, // u8[3] active party character IDs (`0xFF` = empty)

    /* 5 Inventory tables (`qty[]` followed by `id[]`) */
    charWeaponQtys: 0x8006f36c, // u8[100]
    charWeaponIds: 0x8006f3d0, // u8[100]
    charWeaponSlots: 100,
    charAccQtys: 0x8006f434, // u8[200]
    charAccIds: 0x8006f4fc, // u8[200]
    charAccSlots: 200,
    itemQtys: 0x8006f5c4, // u8[150] (consumables `1..75` + Key Items `0x4C..0x6C`)
    itemIds: 0x8006f65a, // u8[150]
    itemSlots: 150,
    gearWeaponQtys: 0x8006f6f0, // u8[100]
    gearWeaponIds: 0x8006f754, // u8[100]
    gearWeaponSlots: 100,
    gearPartQtys: 0x8006f7b8, // u8[150]
    gearPartIds: 0x8006f84e, // u8[150]
    gearPartSlots: 150,

    isOnGear: 0x8006f8e5, // u8[3] (`1` when active party slot `0..2` is mounted in their Gear)
    savedFieldId: 0x8006f94e, // u16 (`0` when saved on World Map)
    worldmapMode: 0x8006f954, // u16 (`0..8`)

    /* Overlay slot (`0x8006FAF0+`) */
    activeOverlay: 0x8006faf0, // u32 LE (`XG_OVERLAY.*`)

    /* `worldmap.ovl` (`activeOverlay === 5`) */
    worldmapGearMode: 0x8009be10, // s32 (`1`=Foot, `2`=Gear, `4/5`=Yggdrasil surface, `7`=Yggdrasil air)
    worldmapRadarVx: 0x8009d55c, // s32 (`wx = (vx >> 12) & 0x7fff`, East `+X` `0..32767`)
    worldmapRadarVy: 0x8009d560, // s32
    worldmapRadarVz: 0x8009d564, // s32 (`wz = (vz >> 12) & 0x7fff`, South `+Z` `0..32767`)

    /* `field.ovl` (`activeOverlay === 4`) */
    fieldTransitionDone: 0x800adb04, // u8 (`0` while loading room assets, `!= 0` once ready)
    fieldTotalActors: 0x800afb0c, // s32 (`0..64`)
    fieldActorArrayPtr: 0x800afb10, // u32 KSEG0 ptr to `sFieldEntity[]` (stride `0x5C`)
    fieldMenuDisabled: 0x800b21d0, // u8 (`1` during cutscenes/dialogs, `0` during free player control)
    fieldCompassDisabled: 0x800b21d1, // u8 (`1` during cinematics, `0` during gameplay)
    fieldPlayerActorIdx: 0x800b226c, // s32 index into `actorArray`
    fieldVarsLive: 0x800c3a68, // u16[512] (`1024` B live copy, ONLY valid when `activeOverlay === 4`)

    /* `battle.ovl` (`activeOverlay === 6`) */
    battlePartyWipeFlag: 0x800c48ea, // u8 (`0x81` when party is wiped -> Game Over!)
} as const;

/**
 * The state's flag set for opened chests: the save's own field variables from this byte on. The
 * bytes before it are the game's clock, compass and scratch, which change every frame; the first
 * chest's bit is in byte 152.
 */
export const XG_CHESTS_SET = 'chestFlags';
export const XG_CHEST_FLAGS_START = 128;

export const XG_CHAR_OFF = {
    nextLevelExp: 0x44, // u32 LE, the menu's Next LV: counts down to the next level, 0 at 99 (the total is at 0x40)
    hp: 0x4c, // s16 LE
    maxHp: 0x4e, // s16 LE
    ep: 0x50, // s16 LE
    maxEp: 0x52, // s16 LE
    atk: 0x58, // u8
    def: 0x59, // u8
    agi: 0x5a, // u8
    eth: 0x5b, // u8
    ethDef: 0x5c, // u8
    hit: 0x5e, // u8
    eva: 0x5f, // u8
    level: 0x62, // u8
    weaponId: 0x6a, // u8
    armorIds: 0x70, // u8[4]
    accIds: 0x74, // u8[3]
    gearNum: 0xa0, // s8 (`-1` if none, `0..19` Gear slot)
} as const;

export const XG_GEAR_OFF = {
    frameId: 0x02, // u8
    engineId: 0x03, // u8
    armorId: 0x08, // u8
    partIds: 0x09, // u8[3]
    weaponId: 0x0c, // u8
    fuel: 0x38, // u16 LE
    maxFuel: 0x3a, // u16 LE
    hp: 0x60, // s32 LE
    maxHp: 0x64, // s32 LE
} as const;

export const XG_FIELD_ENTITY = {
    stride: 0x5c,
    scriptPtrOff: 0x4c, // u32 KSEG0 ptr to `sFieldScriptEntity` (`0x138` B)
    flagsOff: 0x58, // u16 (`0x40` = 2D sprite entity)
    scriptSize: 0x138,
    walkmeshIdOff: 0x10, // u16 (`0..3`)
    posVxOff: 0x20, // s32 16.16 fixed-point X (`vx >> 16`)
    posVyOff: 0x24, // s32 16.16 fixed-point Y (`vy >> 16`)
    posVzOff: 0x28, // s32 16.16 fixed-point Z (`vz >> 16`)
    rot3dOff: 0x70, // u16 (`0..4095` 3D model yaw)
    rotSpriteOff: 0x108, // u16 (`0..4095` 2D sprite yaw: `0`=E 90°, `1024`=S 180°, `2048`=W 270°, `3072`=N 0°)
    pcCharIdOff: 0xe4, // u8 (`0..10` for playable characters, `0xFF` for NPCs/objects)
} as const;

export const XG_TITLE_FIELD_ID = 490;

/* Hidden Xenogears LBA 0x18 / 0x28 CD-ROM filesystem */
export const XG_FAT_LBA = 0x18;
export const XG_FAT_BYTES = 0x8000;
export const XG_DIR_TABLE_LBA = 0x28;
export const XG_DIR_TABLE_BYTES = 0x7a;

export const XG_DISC_DIRS = {
    field: 0x04,
    menuUi: 0x10,
    textTables: 0x11,
    worldmap: 0x24,
    gears: 0x29,
} as const;

export interface XgFatEntry {
    readonly startLba: number;
    readonly size: number;
}

export interface XgDiscFs {
    readonly discNumber: 1 | 2;
    readonly fatCount: number;
    fileEntry(dir: number, fileIndex: number): XgFatEntry | null;
    fileSize(dir: number, fileIndex: number): number;
    readFile(dir: number, fileIndex: number): Uint8Array | null;
}

export function openXgDiscFs(disc: PsxDisc): XgDiscFs {
    const fatBytes = disc.readRange(XG_FAT_LBA, XG_FAT_BYTES);
    const dirBytes = disc.readRange(XG_DIR_TABLE_LBA, XG_DIR_TABLE_BYTES);
    const fatView = new DataView(fatBytes.buffer, fatBytes.byteOffset, fatBytes.byteLength);
    const dirView = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);

    const fatCount = Math.floor(XG_FAT_BYTES / 7);
    const fat: XgFatEntry[] = new Array<XgFatEntry>(fatCount);
    for (let i = 0; i < fatCount; i++) {
        const off = i * 7;
        const startLba =
            (fatBytes[off] ?? 0) |
            ((fatBytes[off + 1] ?? 0) << 8) |
            ((fatBytes[off + 2] ?? 0) << 16);
        const size = fatView.getInt32(off + 3, true);
        fat[i] = { startLba, size };
    }

    const dirFirst: number[] = [];
    for (let d = 0; d < 60; d++) {
        dirFirst.push(dirView.getInt16(d * 2, true));
    }
    const rawDiscNo = dirView.getUint16(0x78, true);
    const discNumber: 1 | 2 = rawDiscNo === 2 || disc.serial === 'SLUS-00669' ? 2 : 1;

    const fileEntry = (dir: number, fileIndex: number): XgFatEntry | null => {
        if (dir < 0 || dir >= dirFirst.length || fileIndex < 1) return null;
        const first = dirFirst[dir] ?? -1;
        if (first < 0) return null;
        const idx = first + fileIndex - 2;
        if (idx < 0 || idx >= fat.length) return null;
        return fat[idx] ?? null;
    };

    const fileSize = (dir: number, fileIndex: number): number => {
        const entry = fileEntry(dir, fileIndex);
        return entry && entry.size > 0 ? entry.size : 0;
    };

    const readFile = (dir: number, fileIndex: number): Uint8Array | null => {
        const entry = fileEntry(dir, fileIndex);
        if (!entry || entry.size <= 0 || entry.startLba <= 0) return null;
        if (entry.startLba >= disc.sectorCount) return null;
        return disc.readRange(entry.startLba, entry.size);
    };

    return { discNumber, fatCount, fileEntry, fileSize, readFile };
}

/**
 * Decompresses a Xenogears LZSS stream (`u32 LE` uncompressed length at `+0`, LSB-first 8-bit
 * control byte at `+4`: `0` = literal byte, `1` = `b1, b0` with `offset = ((b0 & 0xF) << 8) | b1`
 * and `length = (b0 >> 4) + 3`).
 */
export function decompressXgLzss(input: Uint8Array, maxOutputBytes = 4 * 1024 * 1024): Uint8Array {
    if (input.byteLength < 4) return new Uint8Array(0);
    const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
    const totalSize = view.getUint32(0, true);
    if (totalSize === 0 || totalSize > maxOutputBytes) return new Uint8Array(0);
    const out = new Uint8Array(totalSize + 32);
    let sp = 4;
    let dp = 0;
    while (dp < totalSize && sp < input.byteLength) {
        let ctrl = input[sp++] ?? 0;
        for (let b = 0; b < 8 && dp < totalSize && sp < input.byteLength; b++) {
            const isRef = (ctrl & 1) !== 0;
            ctrl >>>= 1;
            if (!isRef) {
                out[dp++] = input[sp++] ?? 0;
            } else {
                if (sp + 1 >= input.byteLength) return out.subarray(0, totalSize);
                const b1 = input[sp++] ?? 0;
                const b0 = input[sp++] ?? 0;
                const offset = ((b0 & 0x0f) << 8) | b1;
                const length = (b0 >>> 4) + 3;
                let rp = dp - offset;
                for (let i = 0; i < length; i++) {
                    out[dp++] = rp >= 0 ? (out[rp] ?? 0) : 0;
                    rp++;
                }
            }
        }
    }
    return out.subarray(0, totalSize);
}

/** Splits a standard Xenogears sub-file bundle (`u32 count` at `+0`, `u32 offsets[count]` at `+4`). */
export function splitXgArchive(bundle: Uint8Array): Uint8Array[] {
    if (bundle.byteLength < 8) return [];
    const view = new DataView(bundle.buffer, bundle.byteOffset, bundle.byteLength);
    const count = view.getUint32(0, true);
    if (count === 0 || count > 512 || 4 + count * 4 > bundle.byteLength) return [];
    const slices: Uint8Array[] = [];
    for (let i = 0; i < count; i++) {
        const start = view.getUint32(4 + i * 4, true);
        const end = i + 1 < count ? view.getUint32(4 + (i + 1) * 4, true) : bundle.byteLength;
        if (start > bundle.byteLength || end < start || end > bundle.byteLength) {
            slices.push(new Uint8Array(0));
        } else {
            slices.push(bundle.subarray(start, end));
        }
    }
    return slices;
}

const XG_CHAR_BY_BYTE: Readonly<Record<number, string>> = {
    0x10: ' ',
    0x11: '+',
    0x12: ',',
    0x13: '-',
    0x14: '.',
    0x15: '/',
    0x3a: '[',
    0x3b: '!',
    0x3c: ']',
    0x57: '{',
    0x58: '|',
    0x59: '}',
    0x5a: '(',
    0x5b: '&',
    0x5c: "'",
    0x5d: '(',
    0x5e: ')',
    0x5f: ':',
    0x63: ' ',
    0x67: "'",
    0x68: '"',
};

/**
 * Decodes a 1-byte Xenogears menu/dialog/custom-name string (`0x16..0x1F = '0'..'9'`,
 * `0x20..0x39 = 'A'..'Z'`, `0x3D..0x56 = 'a'..'z'`, terminated by `0x00`/`0x01`/`0x02`).
 */
export function decodeXgText(bytes: Uint8Array, offset = 0, maxBytes = 64): string {
    let out = '';
    const limit = Math.min(bytes.byteLength, offset + maxBytes);
    for (let i = offset; i < limit; i++) {
        const b = bytes[i] ?? 0;
        if (b === 0x00 || b === 0x01 || b === 0x02) break;
        if (b === 0x0f) {
            i++;
            continue;
        }
        if (b >= 0x16 && b <= 0x1f) {
            out += String.fromCharCode(0x30 + (b - 0x16));
        } else if (b >= 0x20 && b <= 0x39) {
            out += String.fromCharCode(0x41 + (b - 0x20));
        } else if (b >= 0x3d && b <= 0x56) {
            out += String.fromCharCode(0x61 + (b - 0x3d));
        } else {
            const mapped = XG_CHAR_BY_BYTE[b];
            if (mapped !== undefined) out += mapped;
        }
    }
    return out.replace(/\s+/g, ' ').trim();
}

/** Encodes an ASCII string into a 10-byte NUL-terminated Xenogears custom character/Gear name buffer. */
export function encodeXgCustomName(name: string, byteLength = 10): Uint8Array {
    const out = new Uint8Array(byteLength);
    const maxChars = Math.max(0, byteLength - 1);
    let wp = 0;
    for (let i = 0; i < name.length && wp < maxChars; i++) {
        const code = name.charCodeAt(i);
        if (code >= 0x30 && code <= 0x39) out[wp++] = 0x16 + (code - 0x30);
        else if (code >= 0x41 && code <= 0x5a) out[wp++] = 0x20 + (code - 0x41);
        else if (code >= 0x61 && code <= 0x7a) out[wp++] = 0x3d + (code - 0x61);
        else if (code === 0x20) out[wp++] = 0x10;
        else if (code === 0x2d) out[wp++] = 0x13;
        else if (code === 0x2e) out[wp++] = 0x14;
        else if (code === 0x27) out[wp++] = 0x5c;
    }
    return out;
}

/** Parses a Xenogears indexed string table (`u32` last index at `+0`, a `u16` offset each at `+4`). */
export function parseXgStringTable(tableBytes: Uint8Array): string[] {
    if (tableBytes.byteLength < 6) return [];
    const view = new DataView(tableBytes.buffer, tableBytes.byteOffset, tableBytes.byteLength);
    const lastIndex = view.getUint32(0, true);
    const count = lastIndex + 1;
    if (lastIndex === 0 || count > 1024 || 4 + count * 2 > tableBytes.byteLength) return [];
    const out: string[] = new Array<string>(count);
    for (let i = 0; i < count; i++) {
        const rel = view.getUint16(4 + i * 2, true);
        out[i] = rel < tableBytes.byteLength ? decodeXgText(tableBytes, rel, 64) : '';
    }
    return out;
}

export interface XgChapterRun {
    readonly index: number;
    readonly startProgress: number;
    readonly endProgress: number;
    readonly title: string;
}

function decodeXgSjisLine(line: Uint8Array): string {
    let out = '';
    for (let i = 0; i + 1 < line.byteLength; i += 2) {
        const hi = line[i] ?? 0;
        const lo = line[i + 1] ?? 0;
        if (hi === 0x81) {
            if (lo === 0x40) out += ' ';
            else if (lo === 0x43) out += ',';
            else if (lo === 0x44) out += '.';
            else if (lo === 0x46) out += ':';
            else if (lo === 0x48) out += '?';
            else if (lo === 0x49) out += '!';
            else if (lo === 0x5b || lo === 0x7c) out += '-';
            else if (lo === 0x5e) out += '/';
            else if (lo === 0x66) out += "'";
            else if (lo === 0x68) out += '"';
            else if (lo === 0x69) out += '(';
            else if (lo === 0x6a) out += ')';
            else if (lo === 0x95) out += '&';
        } else if (hi === 0x82) {
            if (lo >= 0x4f && lo <= 0x58) out += String.fromCharCode(0x30 + (lo - 0x4f));
            else if (lo >= 0x60 && lo <= 0x79) out += String.fromCharCode(0x41 + (lo - 0x60));
            else if (lo >= 0x81 && lo <= 0x9a) out += String.fromCharCode(0x61 + (lo - 0x81));
        }
    }
    return out.replace(/\s+/g, ' ').trim();
}

/**
 * Decodes `Dir 0x11 File 1` (`354` CRLF-delimited Full-Width Shift-JIS save-block chapter strings
 * for `storyProgress = 0..353`) and collapses consecutive identical titles into the `68` distinct
 * storyline chapter runs.
 */
export function parseXgChapterRuns(fileBytes: Uint8Array): XgChapterRun[] {
    const rawLines: string[] = [];
    let lineStart = 0;
    for (let i = 0; i + 1 < fileBytes.byteLength; i++) {
        if (fileBytes[i] === 0x0d && fileBytes[i + 1] === 0x0a) {
            rawLines.push(decodeXgSjisLine(fileBytes.subarray(lineStart, i)));
            lineStart = i + 2;
            i++;
        }
    }
    const runs: XgChapterRun[] = [];
    for (let prog = 0; prog < rawLines.length; prog++) {
        const title = rawLines[prog] ?? '';
        const prev = runs[runs.length - 1];
        if (prev && prev.title === title) {
            runs[runs.length - 1] = { ...prev, endProgress: prog };
        } else {
            runs.push({
                index: runs.length,
                startProgress: prog,
                endProgress: prog,
                title,
            });
        }
    }
    return runs;
}
