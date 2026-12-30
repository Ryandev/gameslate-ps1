import fs from 'node:fs';
import type { InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import {
    bootPathToSerial,
    crc32,
    ISO_SECTOR_BYTES,
    openPsxDisc,
    parseSystemCnfBoot,
    peekPsxBuildId,
    psxBuildId,
    RAW_SECTOR_BYTES,
} from './psx-iso.js';

function syntheticIso(opts: {
    rawMode2?: boolean;
    bootPath?: string;
    volumeId?: string;
    extraFiles?: ReadonlyArray<{ name: string; lba: number; data: Uint8Array }>;
}): { bytes: Uint8Array; file: InputFile; exeBytes: Uint8Array } {
    const stride = opts.rawMode2 ? RAW_SECTOR_BYTES : ISO_SECTOR_BYTES;
    const dataOff = opts.rawMode2 ? 24 : 0;
    const totalSectors = 64;
    const bytes = new Uint8Array(totalSectors * stride);

    const writeSector = (lba: number, payload: Uint8Array) => {
        if (opts.rawMode2) {
            const rawStart = lba * stride;
            bytes[rawStart] = 0x00;
            bytes.fill(0xff, rawStart + 1, rawStart + 11);
            bytes[rawStart + 11] = 0x00;
            bytes[rawStart + 15] = 0x02;
        }
        bytes.set(payload.subarray(0, ISO_SECTOR_BYTES), lba * stride + dataOff);
    };

    const writeBytes = (lba: number, data: Uint8Array) => {
        for (let off = 0, s = 0; off < data.length; off += ISO_SECTOR_BYTES, s++) {
            const sec = new Uint8Array(ISO_SECTOR_BYTES);
            sec.set(data.subarray(off, Math.min(data.length, off + ISO_SECTOR_BYTES)));
            writeSector(lba + s, sec);
        }
    };

    const encodeAscii = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0));

    /* Primary Volume Descriptor at LBA 16 */
    const pvd = new Uint8Array(ISO_SECTOR_BYTES);
    pvd[0] = 1;
    pvd.set(encodeAscii('CD001'), 1);
    pvd[6] = 1;
    pvd.fill(0x20, 40, 72);
    pvd.set(encodeAscii(opts.volumeId ?? 'TESTDISC'), 40);
    const pvdView = new DataView(pvd.buffer);
    pvd[156] = 34;
    pvdView.setUint32(156 + 2, 18, true);
    pvdView.setUint32(156 + 10, ISO_SECTOR_BYTES, true);
    pvd[156 + 25] = 2;
    pvd[156 + 32] = 1;
    writeSector(16, pvd);

    /* SYSTEM.CNF at LBA 20 */
    const boot = opts.bootPath ?? 'SLUS_999.01;1';
    const sysCnf = encodeAscii(`BOOT = cdrom:\\${boot}\r\nTCB = 4\r\nEVENT = 16\r\nSTACK = 801fe000\r\n`);
    writeBytes(20, sysCnf);

    /* PS-X EXE at LBA 22 (header 0x800 + 0x1000 code) */
    const exeBytes = new Uint8Array(0x1800);
    exeBytes.set(encodeAscii('PS-X EXE'), 0);
    const exeView = new DataView(exeBytes.buffer);
    exeView.setUint32(0x10, 0x80010008, true);
    exeView.setUint32(0x18, 0x80010000, true);
    exeView.setUint32(0x1c, 0x1000, true);
    for (let i = 0x800; i < exeBytes.length; i++) exeBytes[i] = (i * 31 + 17) & 0xff;
    writeBytes(22, exeBytes);

    /* Root directory at LBA 18 */
    const root = new Uint8Array(ISO_SECTOR_BYTES);
    const rootView = new DataView(root.buffer);
    let cursor = 0;
    const addEntry = (name: string, lba: number, size: number, isDir = false) => {
        const nameBytes = encodeAscii(name);
        const recLen = 33 + nameBytes.length + ((33 + nameBytes.length) % 2);
        root[cursor] = recLen;
        rootView.setUint32(cursor + 2, lba, true);
        rootView.setUint32(cursor + 10, size, true);
        root[cursor + 25] = isDir ? 2 : 0;
        root[cursor + 32] = nameBytes.length;
        root.set(nameBytes, cursor + 33);
        cursor += recLen;
    };
    addEntry('\x00', 18, ISO_SECTOR_BYTES, true);
    addEntry('\x01', 18, ISO_SECTOR_BYTES, true);
    addEntry('SYSTEM.CNF;1', 20, sysCnf.length);
    addEntry(boot.includes(';') ? boot : `${boot};1`, 22, exeBytes.length);
    for (const extra of opts.extraFiles ?? []) {
        writeBytes(extra.lba, extra.data);
        addEntry(`${extra.name};1`, extra.lba, extra.data.length);
    }
    writeSector(18, root);

    const file: InputFile = {
        name: opts.rawMode2 ? 'disc.bin' : 'disc.iso',
        size: bytes.length,
        read: (offset, length) => bytes.slice(offset, offset + length),
    };
    return { bytes, file, exeBytes };
}

describe('PSX ISO 9660 and raw Mode 2 disc reader', () => {
    it('reads identical serial, buildId, EXE metadata and multi-sector ranges from .iso and raw Mode 2 .bin', () => {
        const payload = new Uint8Array(5000);
        for (let i = 0; i < payload.length; i++) payload[i] = (i * 73 + 5) & 0xff;

        const cooked = syntheticIso({ rawMode2: false, extraFiles: [{ name: 'DATA.BIN', lba: 30, data: payload }] });
        const raw = syntheticIso({ rawMode2: true, extraFiles: [{ name: 'DATA.BIN', lba: 30, data: payload }] });

        const dCooked = openPsxDisc(cooked.file);
        const dRaw = openPsxDisc(raw.file);
        expect(dCooked).not.toBeNull();
        expect(dRaw).not.toBeNull();
        expect(dRaw?.serial).toBe('SLUS-99901');
        expect(dRaw?.volumeId).toBe('TESTDISC');
        expect(dRaw?.buildId).toBe(dCooked?.buildId);
        expect(dRaw?.buildId).toBe(psxBuildId('SLUS-99901', crc32(raw.exeBytes)));
        expect(dRaw?.exe.loadAddress).toBe(0x80010000);
        expect(dRaw?.exe.pc0).toBe(0x80010008);
        expect(dRaw?.exe.textSize).toBe(0x1000);

        /* multi-sector and intra-sector offset reads strip the 2352 sector wrappers cleanly */
        const entry = dRaw?.findFile('data.bin');
        expect(entry).toMatchObject({ name: 'DATA.BIN', lba: 30, size: 5000 });
        expect(dRaw?.readRange(30, 5000)).toEqual(payload);
        expect(dRaw?.readRange(30, 1200, 1900)).toEqual(payload.subarray(1900, 3100));
    });

    it('normalizes SYSTEM.CNF BOOT lines, pins <SERIAL>.<crc32> build-id vectors, and rejects non-PSX files', () => {
        expect(parseSystemCnfBoot('BOOT\t= cdrom:\\SLUS_010.41;1\r\n')).toBe('SLUS_010.41');
        expect(parseSystemCnfBoot('BOOT = cdrom0:SCUS_941.63;1\n')).toBe('SCUS_941.63');
        expect(bootPathToSerial('BIN\\SLPS_023.64;1')).toBe('SLPS-02364');
        /* Pin standard IEEE 802.3 CRC-32 ("123456789" -> 0xCBF43926) and zero-padded 8-hex-digit buildId */
        const checkBytes = Uint8Array.from('123456789', c => c.charCodeAt(0));
        expect(crc32(checkBytes)).toBe(0xcbf43926);
        expect(psxBuildId('SLUS-01041', 0xcbf43926)).toBe('SLUS-01041.cbf43926');
        expect(psxBuildId('SLUS-01040', 0x0041ab09)).toBe('SLUS-01040.0041ab09');
        const junk: InputFile = {
            name: 'notes.txt',
            size: 128,
            read: () => new Uint8Array(128),
        };
        expect(peekPsxBuildId(junk)).toBeNull();
    });

    const ccCd1 = process.env.CC_CD1_ROM;
    describe.runIf(ccCd1)('real Chrono Cross US Disc 1', () => {
        it('identifies SLUS-01041 and its PS-X EXE load address', () => {
            const path = ccCd1 ?? '';
            const stat = fs.statSync(path);
            const fd = fs.openSync(path, 'r');
            try {
                const file: InputFile = {
                    name: 'Chrono.Cross.CD1.English.bin',
                    size: stat.size,
                    read: (offset, length) => {
                        const buf = new Uint8Array(length);
                        fs.readSync(fd, buf, 0, length, offset);
                        return buf;
                    },
                };
                const disc = openPsxDisc(file);
                expect(disc?.serial).toBe('SLUS-01041');
                expect(disc?.volumeId).toBe('CHRONOCROSS');
                expect(disc?.exe.loadAddress).toBe(0x80010000);
                expect(disc?.exe.textSize).toBe(0x93800);
            } finally {
                fs.closeSync(fd);
            }
        });
    });
});
