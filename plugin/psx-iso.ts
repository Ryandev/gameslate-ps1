import { Bytes, type InputFile } from '@gameslate/sdk';

/*
 * Reading a PlayStation (PSX) disc image inside the asset sandbox: either a raw 2352-byte-per-sector
 * dump (.bin / .img, CD-ROM XA Mode 2 Form 1 with 24-byte header, or Mode 1 with 16-byte header)
 * or a cooked 2048-byte-per-sector .iso. Geometry is detected from sector 16's ISO 9660 Primary
 * Volume Descriptor ("\x01CD001"), never from the file extension.
 */

export const ISO_SECTOR_BYTES = 2048;
export const RAW_SECTOR_BYTES = 2352;
const MODE2_FORM1_DATA_OFFSET = 24;
const MODE1_DATA_OFFSET = 16;
const PVD_LBA = 16;
const PVD_MAGIC = '\x01CD001';
const PSX_EXE_MAGIC = 'PS-X EXE';
const PSX_EXE_HEADER_BYTES = 0x800;
const MAX_EXE_BYTES = 4 * 1024 * 1024;
/* chunk multi-sector reads at 8 MiB of raw disc bytes so host crossings stay few and bounded */
const MAX_BATCH_SECTORS = 3400;

interface SectorGeometry {
    stride: number;
    dataOffset: number;
}

const GEOMETRIES: readonly SectorGeometry[] = [
    { stride: RAW_SECTOR_BYTES, dataOffset: MODE2_FORM1_DATA_OFFSET },
    { stride: RAW_SECTOR_BYTES, dataOffset: MODE1_DATA_OFFSET },
    { stride: ISO_SECTOR_BYTES, dataOffset: 0 },
];

const CRC32_TABLE = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});

/** IEEE CRC-32, formatted or numeric, matching `@gameslate/sources`. */
export function crc32(bytes: Uint8Array): number {
    let c = 0xffffffff;
    for (const b of bytes) c = (CRC32_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

export const crc32Hex = (bytes: Uint8Array): string => crc32(bytes).toString(16).padStart(8, '0');

/** Canonical disc serial from a `SYSTEM.CNF` BOOT path (`cdrom:\SLUS_010.41;1` -> `SLUS-01041`). */
export function bootPathToSerial(bootPath: string): string {
    const clean = bootPath.trim().replace(/;.*$/, '');
    const base = clean.split(/[\\/]/).pop() ?? clean;
    const m = /^([A-Za-z]{4})[_-]?(\d{3})\.?(\d{2})$/.exec(base);
    if (m?.[1] && m[2] && m[3]) return `${m[1].toUpperCase()}-${m[2]}${m[3]}`;
    return base.replace(/[^A-Za-z0-9._-]/g, '-');
}

/** Parses the `BOOT = cdrom:\...` path out of `SYSTEM.CNF` text; null when absent. */
export function parseSystemCnfBoot(text: string): string | null {
    const m = /(?:^|\r|\n)\s*BOOT\s*=\s*cdrom\d*:\s*[\\/]*([^\r\n;]+)/i.exec(text);
    return m?.[1]?.trim() ?? null;
}

/** A PSX build id: `<SERIAL>.<8-hex-exe-crc32>` (e.g. `SLUS-01041.a1b2c3d4`). */
export const psxBuildId = (serial: string, exeCrc32: number): string =>
    `${serial}.${(exeCrc32 >>> 0).toString(16).padStart(8, '0')}`;

export interface IsoDirEntry {
    name: string;
    lba: number;
    size: number;
    isDirectory: boolean;
}

export interface PsxExeInfo {
    pc0: number;
    loadAddress: number;
    textSize: number;
    crc32: number;
    bytes: Uint8Array;
}

export interface PsxDisc {
    readonly serial: string;
    readonly buildId: string;
    readonly volumeId: string;
    readonly bootPath: string;
    readonly sectorCount: number;
    readonly exe: PsxExeInfo;
    /** Reads `byteLength` user-data bytes (2048 per sector) starting at `lba` (+ optional byte offset). */
    readRange(lba: number, byteLength: number, byteOffsetInFirstSector?: number): Uint8Array;
    /** Reads one 2048-byte user-data sector at `lba`. */
    readSector(lba: number): Uint8Array;
    /** Finds a file in the ISO 9660 tree by slash/backslash path (case-insensitive). */
    findFile(path: string): IsoDirEntry | null;
    /** Lists the direct entries of an ISO 9660 directory (or root when `path` is `""` or `"/"`). */
    listDir(path: string): IsoDirEntry[];
}

function detectGeometry(file: InputFile): SectorGeometry | null {
    for (const geom of GEOMETRIES) {
        const at = PVD_LBA * geom.stride + geom.dataOffset;
        if (at + ISO_SECTOR_BYTES > file.size) continue;
        const head = new Bytes(file.read(at, 6)).toString('latin1');
        if (head === PVD_MAGIC) return geom;
    }
    return null;
}

function makeRangeReader(file: InputFile, geom: SectorGeometry) {
    const sectorCount = Math.floor(file.size / geom.stride);
    return {
        sectorCount,
        readRange(lba: number, byteLength: number, byteOffset = 0): Uint8Array {
            if (byteLength === 0) return new Uint8Array(0);
            if (lba < 0 || byteLength < 0 || byteOffset < 0)
                throw new RangeError(`invalid PSX disc read at LBA ${lba} (${byteLength} bytes)`);
            const startLba = lba + Math.floor(byteOffset / ISO_SECTOR_BYTES);
            const firstSkip = byteOffset % ISO_SECTOR_BYTES;
            const totalSectors = Math.ceil((firstSkip + byteLength) / ISO_SECTOR_BYTES);
            if (startLba + totalSectors > sectorCount) {
                throw new RangeError(
                    `PSX disc read past end: LBA ${startLba}+${totalSectors} > ${sectorCount}`,
                );
            }
            if (geom.stride === ISO_SECTOR_BYTES && geom.dataOffset === 0) {
                return file.read(startLba * ISO_SECTOR_BYTES + firstSkip, byteLength);
            }
            const out = new Uint8Array(byteLength);
            let written = 0;
            let curLba = startLba;
            let skip = firstSkip;
            let remainingSectors = totalSectors;
            while (remainingSectors > 0) {
                const batch = Math.min(remainingSectors, MAX_BATCH_SECTORS);
                const raw = file.read(curLba * geom.stride, batch * geom.stride);
                for (let s = 0; s < batch && written < byteLength; s++) {
                    const secStart = s * geom.stride + geom.dataOffset + skip;
                    const avail = ISO_SECTOR_BYTES - skip;
                    const take = Math.min(avail, byteLength - written);
                    out.set(raw.subarray(secStart, secStart + take), written);
                    written += take;
                    skip = 0;
                }
                curLba += batch;
                remainingSectors -= batch;
            }
            return out;
        },
    };
}

function parseDirectoryEntries(bytes: Uint8Array): IsoDirEntry[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const entries: IsoDirEntry[] = [];
    let off = 0;
    while (off < bytes.length) {
        const len = bytes[off] ?? 0;
        if (len === 0) {
            /* ISO 9660 pads remaining bytes in a 2048-byte sector with zeros */
            off = (Math.floor(off / ISO_SECTOR_BYTES) + 1) * ISO_SECTOR_BYTES;
            continue;
        }
        if (len < 34 || off + len > bytes.length) break;
        const lba = view.getUint32(off + 2, true);
        const size = view.getUint32(off + 10, true);
        const flags = bytes[off + 25] ?? 0;
        const nameLen = bytes[off + 32] ?? 0;
        if (off + 33 + nameLen > off + len) break;
        const rawName = new Bytes(bytes).toString('ascii', off + 33, off + 33 + nameLen);
        if (rawName !== '\x00' && rawName !== '\x01') {
            entries.push({
                name: rawName.replace(/;\d+$/, ''),
                lba,
                size,
                isDirectory: (flags & 0x02) !== 0,
            });
        }
        off += len;
    }
    return entries;
}

function findInIso(
    readRange: (lba: number, byteLength: number) => Uint8Array,
    rootLba: number,
    rootSize: number,
    targetPath: string,
): IsoDirEntry | null {
    const parts = targetPath
        .replace(/;.*$/, '')
        .split(/[\\/]/)
        .filter(p => p.length > 0);
    if (parts.length === 0) return null;
    let dirLba = rootLba;
    let dirSize = rootSize;
    for (let i = 0; i < parts.length; i++) {
        const want = (parts[i] ?? '').toUpperCase();
        const entries = parseDirectoryEntries(readRange(dirLba, dirSize));
        const hit = entries.find(e => e.name.toUpperCase() === want);
        if (!hit) return null;
        if (i === parts.length - 1) return hit;
        if (!hit.isDirectory) return null;
        dirLba = hit.lba;
        dirSize = hit.size;
    }
    return null;
}

function parsePsxExe(bytes: Uint8Array): PsxExeInfo | null {
    if (bytes.length < PSX_EXE_HEADER_BYTES) return null;
    const magic = new Bytes(bytes).toString('ascii', 0, 8);
    if (magic !== PSX_EXE_MAGIC) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
        pc0: view.getUint32(0x10, true),
        loadAddress: view.getUint32(0x18, true),
        textSize: view.getUint32(0x1c, true),
        crc32: crc32(bytes),
        bytes,
    };
}

function listInIso(
    readRange: (lba: number, byteLength: number) => Uint8Array,
    rootLba: number,
    rootSize: number,
    targetDir: string,
): IsoDirEntry[] {
    const clean = targetDir.replace(/;.*$/, '').replace(/^[\\/]+|[\\/]+$/g, '');
    if (clean.length === 0) {
        return parseDirectoryEntries(readRange(rootLba, rootSize));
    }
    const entry = findInIso(readRange, rootLba, rootSize, clean);
    if (!entry || !entry.isDirectory || entry.size === 0) return [];
    return parseDirectoryEntries(readRange(entry.lba, entry.size));
}

/** Cheap header + boot EXE read for `listAssets`; null when `file` isn't a PlayStation disc. */
export function openPsxDisc(file: InputFile): PsxDisc | null {
    const geom = detectGeometry(file);
    if (!geom) return null;
    const { sectorCount, readRange } = makeRangeReader(file, geom);
    const pvd = readRange(PVD_LBA, ISO_SECTOR_BYTES);
    const pvdView = new DataView(pvd.buffer, pvd.byteOffset, pvd.byteLength);
    const volumeId = new Bytes(pvd).toString('ascii', 40, 72).trim();
    const rootLba = pvdView.getUint32(156 + 2, true);
    const rootSize = pvdView.getUint32(156 + 10, true);
    if (rootLba === 0 || rootSize === 0 || rootLba >= sectorCount) return null;

    const findFile = (p: string) => findInIso(readRange, rootLba, rootSize, p);
    const listDir = (p: string) => listInIso(readRange, rootLba, rootSize, p);
    const sysEntry = findFile('SYSTEM.CNF');
    if (!sysEntry || sysEntry.size === 0 || sysEntry.size > 16384) return null;
    const sysText = new Bytes(readRange(sysEntry.lba, sysEntry.size)).toString('ascii');
    const bootPath = parseSystemCnfBoot(sysText);
    if (!bootPath) return null;

    const exeEntry = findFile(bootPath);
    if (!exeEntry || exeEntry.size < PSX_EXE_HEADER_BYTES || exeEntry.size > MAX_EXE_BYTES)
        return null;
    const exe = parsePsxExe(readRange(exeEntry.lba, exeEntry.size));
    if (!exe) return null;

    const serial = bootPathToSerial(bootPath);
    return {
        serial,
        buildId: psxBuildId(serial, exe.crc32),
        volumeId,
        bootPath,
        sectorCount,
        exe,
        readRange,
        readSector: (lba: number) => readRange(lba, ISO_SECTOR_BYTES),
        findFile,
        listDir,
    };
}

/** The PSX build id (`SLUS-01041.<crc32>`) of an input file, or null when it isn't a PSX disc. */
export function peekPsxBuildId(file: InputFile): string | null {
    return openPsxDisc(file)?.buildId ?? null;
}
