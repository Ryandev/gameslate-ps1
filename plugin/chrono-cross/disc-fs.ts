import { Bytes } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { maybeDecompressSszl } from './sszl.js';

/*
 * Chrono Cross (SLUS-01041 / SLUS-01080) hidden LBA file system, CPT offset-table containers,
 * DRP named-chunk archives, and US glyph string tables.
 */

const MASTER_TABLE_LBA = 24;
const MASTER_TABLE_SECTORS = 12;
const DISC_ID_LBA = 37;
const SECTOR_BYTES = 2048;
const LBA_MASK = 0x007fffff;
const EMPTY_RECORD_BIT = 0x00800000;
const ROOM_BASE_RECORD = 368;
const ROOM_RECORD_STRIDE = 3;
const DUMMY_PREFIX = "It's";

/* SLUS_010.41 / SLUS_010.80 master string tables at RAM 0x8005783C = EXE file offset 0x4803C */
const EXE_HEADER_BYTES = 0x800;
const EXE_LOAD_ADDR = 0x80010000;
const STRING_TABLES_RAM = 0x8005783c;
export const EXE_STRING_TABLES_OFFSET =
    EXE_HEADER_BYTES + (STRING_TABLES_RAM - EXE_LOAD_ADDR);

export const MENU_PRD_RECORD = 42;

export interface CcFileEntry {
    readonly index: number;
    readonly startLba: number;
    readonly byteLength: number;
}

export interface CcDiscFs {
    readonly discNumber: 1 | 2;
    readonly entries: readonly CcFileEntry[];
    readRecord(index: number): Uint8Array | null;
    readRoomBin(roomId: number): Uint8Array | null;
    /** Whether this disc holds the room, from the first bytes of its file: a build asks it of every room. */
    hasRoom(roomId: number): boolean;
}

export const isDummyPayload = (bytes: Uint8Array): boolean =>
    bytes.length >= 4 && new Bytes(bytes).toString('ascii', 0, 4) === DUMMY_PREFIX;

export const roomBinRecordIndex = (roomId: number): number =>
    ROOM_BASE_RECORD + ROOM_RECORD_STRIDE * roomId;

function parseMasterTable(tableBytes: Uint8Array, totalSectors: number): CcFileEntry[] {
    const view = new DataView(tableBytes.buffer, tableBytes.byteOffset, tableBytes.byteLength);
    const words: number[] = [];
    for (let off = 0; off + 4 <= tableBytes.length; off += 4) {
        const w = view.getUint32(off, true);
        if (w === 0) break;
        words.push(w);
    }
    if (words.length === 0) {
        throw new Error('Chrono Cross master LBA file table at LBA 24 is empty');
    }
    return words.map((word, index): CcFileEntry => {
        const startLba = word & LBA_MASK;
        const isEmpty = (word & EMPTY_RECORD_BIT) !== 0;
        const nextWord = words[index + 1];
        const nextLba = nextWord !== undefined ? nextWord & LBA_MASK : totalSectors;
        if (isEmpty || nextLba <= startLba) {
            return { index, startLba, byteLength: 0 };
        }
        const allocated = (nextLba - startLba) * SECTOR_BYTES;
        const trailingUnused = (word >>> 24) * 8;
        if (allocated < trailingUnused) {
            throw new Error(
                `Chrono Cross LBA record ${index} trailing pad ${trailingUnused} exceeds ${allocated}`,
            );
        }
        return { index, startLba, byteLength: allocated - trailingUnused };
    });
}

export function openCcDiscFs(disc: PsxDisc): CcDiscFs {
    const idSector = disc.readRange(DISC_ID_LBA, 34);
    const idView = new DataView(idSector.buffer, idSector.byteOffset, idSector.byteLength);
    const rawDisc = idView.getUint16(0, true);
    if (rawDisc !== 1 && rawDisc !== 2) {
        throw new Error(`unexpected Chrono Cross physical disc number ${rawDisc} at LBA 37`);
    }
    const tableBytes = disc.readRange(MASTER_TABLE_LBA, MASTER_TABLE_SECTORS * SECTOR_BYTES);
    const entries = parseMasterTable(tableBytes, disc.sectorCount);

    const readRecord = (index: number): Uint8Array | null => {
        const entry = entries[index];
        if (!entry || entry.byteLength === 0) return null;
        /* peek first 4 bytes when tiny, or read full record */
        const data = disc.readRange(entry.startLba, entry.byteLength);
        return isDummyPayload(data) ? null : data;
    };

    return {
        discNumber: rawDisc,
        entries,
        readRecord,
        readRoomBin: (roomId: number) => readRecord(roomBinRecordIndex(roomId)),
        hasRoom: (roomId: number) => {
            const entry = entries[roomBinRecordIndex(roomId)];
            if (!entry || entry.byteLength === 0) return false;
            return !isDummyPayload(disc.readRange(entry.startLba, Math.min(entry.byteLength, DUMMY_PREFIX.length)));
        },
    };
}

/** The file of a room's pictures, the third of its three. */
export const roomPicturesRecordIndex = (roomId: number): number => roomBinRecordIndex(roomId) + 2;

/** Unpacks a Chrono Cross CPT offset-table container (`<room>.bin`, `<room>.ctd`, `.dat`). */
export function parseCpt(container: Uint8Array): Uint8Array[] {
    if (container.length < 8) {
        throw new Error(`CPT container too short (${container.length} bytes)`);
    }
    const view = new DataView(container.buffer, container.byteOffset, container.byteLength);
    const count = view.getUint32(0, true);
    if (count < 1 || 4 + 4 * count > container.length) {
        throw new Error(`invalid CPT subfile count ${count} for ${container.length}-byte buffer`);
    }
    const offsets = Array.from({ length: count }, (_, i) => view.getUint32(4 + 4 * i, true));
    const first = offsets[0] ?? 0;
    let endOffset: number;
    if (first === 8 + 4 * count) {
        if (8 + 4 * count > container.length) {
            throw new Error('CPT explicit end offset truncated');
        }
        endOffset = view.getUint32(4 + 4 * count, true);
    } else if (first === 4 + 4 * count) {
        endOffset = container.length;
    } else {
        throw new Error(`unrecognised CPT header: count=${count}, offset[0]=${first}`);
    }
    if (endOffset > container.length) {
        throw new Error(`CPT end offset ${endOffset} exceeds container size ${container.length}`);
    }
    return offsets.map((start, i) => {
        const end = offsets[i + 1] ?? endOffset;
        if (end < start) {
            throw new Error(`CPT offsets out of order at subfile ${i}: ${start} > ${end}`);
        }
        return container.subarray(start, end);
    });
}

export interface DrpEntry {
    readonly tag: string;
    readonly type: number;
    readonly payload: Uint8Array;
}

/** Unpacks a Chrono Cross `"drp\0"` named-chunk archive (`<room>.prd`, `menu/menutest.prd`). */
export function parseDrp(archive: Uint8Array): DrpEntry[] {
    if (archive.length < 12 || new Bytes(archive).toString('ascii', 0, 4) !== 'drp\0') {
        throw new Error('expected 12-byte "drp\\0" archive header');
    }
    const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
    const entryCount = view.getUint32(8, true) >>> 6;
    if (12 + 4 * entryCount > archive.length) {
        throw new Error(`DRP entry table (${entryCount}) exceeds ${archive.length}-byte archive`);
    }
    const out: DrpEntry[] = [];
    for (let i = 0; i < entryCount; i++) {
        const off = view.getUint32(12 + 4 * i, true);
        if (off === 0) continue;
        if (off + 12 > archive.length) {
            throw new Error(`DRP entry ${i} header at ${off} exceeds archive length`);
        }
        const rawTag = new Bytes(archive).toString('ascii', off + 4, off + 8);
        const tag = rawTag.replace(/\0+$/, '');
        const type = archive[off + 8] ?? 0;
        const raw24 =
            (archive[off + 9] ?? 0) |
            ((archive[off + 10] ?? 0) << 8) |
            ((archive[off + 11] ?? 0) << 16);
        const payloadLength = raw24 >>> 4;
        if (off + 12 + payloadLength > archive.length) {
            throw new Error(`DRP entry "${tag}" payload (${payloadLength} B) exceeds archive`);
        }
        out.push({
            tag,
            type,
            payload: maybeDecompressSszl(archive.subarray(off + 12, off + 12 + payloadLength)),
        });
    }
    return out;
}

const GLYPH_OVERRIDES: Readonly<Record<number, string>> = {
    0x20: ' ',
    0x21: '(',
    0x22: ')',
    0x23: '-',
    0x24: ',',
    0x25: '+',
    0x26: '.',
    0x27: '/',
    0x66: '=',
    0x67: '!',
    0x68: '"',
    0x69: '$',
    0x6a: '%',
    0x6b: '&',
    0x6c: '*',
    0x6d: ':',
    0x6e: '?',
    0x6f: '-',
    0x70: '[',
    0x71: ']',
    0x73: "'",
    0x74: '#',
    0x75: ' ',
    0xa8: 'M',
    0xa9: 'W',
    0xaa: 'm',
    0xab: 'w',
    0xb6: 'x',
    0xb7: '&',
    0xbe: '~',
    0xbf: '...',
    0xc0: '?',
    0xc1: '!',
    0xc5: '#',
    0xc6: '-',
    0xc7: '/',
    0xcd: "'",
    0xce: ':',
    0xcf: '-',
    0xda: '%',
    0xdb: ',',
    0xdc: ';',
    0xff: '',
};

const TWO_BYTE_CONTROLS = new Set([
    0x05, 0x06, 0x07, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x10, 0x11, 0x12, 0x14,
]);

function glyphChar(code: number, stripIcons: boolean): string {
    if (code >= 0x28 && code <= 0x31) return String.fromCharCode(0x30 + (code - 0x28));
    if (code >= 0x32 && code <= 0x4b) return String.fromCharCode(0x41 + (code - 0x32));
    if (code >= 0x4c && code <= 0x65) return String.fromCharCode(0x61 + (code - 0x4c));
    if (code >= 0xd0 && code <= 0xd9) return String.fromCharCode(0x30 + (code - 0xd0));
    if (code >= 0x80 && code <= 0x83) return stripIcons ? '' : '';
    if (code >= 0xad && code <= 0xb3) return '';
    return GLYPH_OVERRIDES[code] ?? '';
}

/** Decodes a NUL-terminated Chrono Cross US font glyph string (`UsaGlyphs`). */
export function decodeUsaGlyphs(
    bytes: Uint8Array,
    startOffset = 0,
    opts?: { maxBytes?: number; stripIcons?: boolean },
): string {
    const end = Math.min(
        bytes.length,
        opts?.maxBytes !== undefined ? startOffset + opts.maxBytes : bytes.length,
    );
    const stripIcons = opts?.stripIcons ?? true;
    const parts: string[] = [];
    let pos = startOffset;
    while (pos < end) {
        const b = bytes[pos] ?? 0;
        if (b === 0x00) break;
        if (b === 0x01 || b === 0x02 || b === 0x03) {
            parts.push(' ');
            pos += 1;
            continue;
        }
        if (TWO_BYTE_CONTROLS.has(b)) {
            pos += 2;
            continue;
        }
        if (b < 0x20) {
            pos += 1;
            continue;
        }
        parts.push(glyphChar(b, stripIcons));
        pos += 1;
    }
    return parts.join('').replace(/\s+/g, ' ').trim();
}

/** Reads one of the 55 embedded `UsaGlyphs` string tables at `0x8005783C` in `SLUS_010.41`. */
export function readExeStringTable(exeBytes: Uint8Array, tableIndex: number): string[] {
    if (EXE_STRING_TABLES_OFFSET + 4 > exeBytes.length) {
        throw new Error('PS-X EXE too small to contain Chrono Cross string tables');
    }
    const view = new DataView(exeBytes.buffer, exeBytes.byteOffset, exeBytes.byteLength);
    const tableCount = view.getUint32(EXE_STRING_TABLES_OFFSET, true);
    if (tableIndex < 0 || tableIndex >= tableCount) {
        throw new Error(`string table index ${tableIndex} outside 0..${tableCount - 1}`);
    }
    const tableRel = view.getUint32(EXE_STRING_TABLES_OFFSET + 4 + 4 * tableIndex, true);
    const base = EXE_STRING_TABLES_OFFSET + tableRel;
    if (base + 2 > exeBytes.length) {
        throw new Error(`string table ${tableIndex} offset ${base} out of range`);
    }
    const firstRel = view.getUint16(base, true);
    const offsetCount = Math.floor(firstRel / 2);
    if (offsetCount < 2 || base + 2 * offsetCount > exeBytes.length) {
        throw new Error(`invalid string table ${tableIndex} header (firstRel=${firstRel})`);
    }
    const count = offsetCount - 1;
    return Array.from({ length: count }, (_, i) => {
        const rel = view.getUint16(base + 2 * i, true);
        return decodeUsaGlyphs(exeBytes, base + rel, { stripIcons: true });
    });
}

export interface StblChapterEntry {
    readonly scenario: number;
    readonly title: string;
}

/** Reads the `"stbl"` save-chapter table from `menu/menutest.prd` (disc record 42). */
export function readStblChapters(stblBytes: Uint8Array): StblChapterEntry[] {
    if (stblBytes.length < 4) {
        throw new Error('stbl chapter table too short');
    }
    const view = new DataView(stblBytes.buffer, stblBytes.byteOffset, stblBytes.byteLength);
    const firstOffset = view.getUint32(0, true);
    const count = Math.floor(firstOffset / 4);
    if (count < 1 || 4 * count > stblBytes.length) {
        throw new Error(`invalid stbl chapter count ${count}`);
    }
    return Array.from({ length: count }, (_, i) => {
        const off = view.getUint32(4 * i, true);
        if (off + 2 > stblBytes.length) {
            throw new Error(`stbl chapter ${i} offset ${off} out of bounds`);
        }
        const scenario = stblBytes[off] ?? 0;
        let end = off + 1;
        while (end < stblBytes.length && stblBytes[end] !== 0) end += 1;
        const raw = new Bytes(stblBytes).toString('ascii', off + 1, end);
        const lines = raw
            .split(/[\r\n]+/)
            .map(l => l.replace(/\s+/g, ' ').trim())
            .filter(l => l.length > 0)
            /* the game ends the first line with its own dash */
            .map((l, n) => (n === 0 ? l.replace(/ -$/, '') : l));
        return { scenario, title: lines.join(' — ') };
    });
}
