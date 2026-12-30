import fs from 'node:fs';
import type { InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import {
    XG_DISC_DIRS,
    XG_EXE_LOAD_ADDR,
    XG_EXE_TEXT_SIZE,
    XG_SIG,
    XG_US_CD1_BUILD,
    XG_US_CD2_BUILD,
    decodeXgText,
    decompressXgLzss,
    encodeXgCustomName,
    openXgDiscFs,
    parseXgChapterRuns,
    parseXgStringTable,
    splitXgArchive,
} from './addresses.js';

const CD1_PATH = process.env['XG_CD1_ROM'] ?? '';
const CD2_PATH = process.env['XG_CD2_ROM'] ?? '';
const hasCd1 = CD1_PATH.length > 0 && fs.existsSync(CD1_PATH);
const hasCd2 = CD2_PATH.length > 0 && fs.existsSync(CD2_PATH);

function openInputFile(filePath: string): { fd: number; input: InputFile } {
    const fd = fs.openSync(filePath, 'r');
    const size = fs.fstatSync(fd).size;
    return {
        fd,
        input: {
            name: filePath,
            size,
            read(offset: number, length: number): Uint8Array {
                const buf = new Uint8Array(length);
                const read = fs.readSync(fd, buf, 0, length, offset);
                return read === length ? buf : buf.subarray(0, read);
            },
        },
    };
}

describe('xenogears text & LZSS codecs', () => {
    it('round-trips 10-byte NUL-terminated custom character and Gear names', () => {
        expect(decodeXgText(encodeXgCustomName('Fei'))).toBe('Fei');
        expect(decodeXgText(encodeXgCustomName('Weltall-2'))).toBe('Weltall-2');
        expect(decodeXgText(encodeXgCustomName('Chu-Chu'))).toBe('Chu-Chu');
    });

    it('decompresses literal + back-reference LZSS streams accurately', () => {
        // 8 bytes total ("ABABABAB"): 2 literals ('A','B'), then 1 back-ref (offset=2, len=6 -> (6-3)<<4 | 0 = 0x30, b1=0x02)
        const stream = new Uint8Array([
            8, 0, 0, 0, // totalSize = 8
            0b0000_0100, // bit0=0 ('A'), bit1=0 ('B'), bit2=1 (ref off=2, len=6)
            0x41,
            0x42,
            0x02,
            0x30,
        ]);
        const dec = decompressXgLzss(stream);
        expect(Buffer.from(dec).toString('ascii')).toBe('ABABABAB');
    });
});

describe.skipIf(!hasCd1)('xenogears retail US Disc 1 (SLUS-00664)', () => {
    it('matches build ID, resident PS-X EXE signature words, chapters, and item tables', () => {
        const { fd, input } = openInputFile(CD1_PATH);
        try {
            const disc = openPsxDisc(input);
            expect(disc).not.toBeNull();
            if (!disc) return;
            expect(disc.buildId).toBe(XG_US_CD1_BUILD);
            expect(disc.exe.loadAddress).toBe(XG_EXE_LOAD_ADDR);
            expect(disc.exe.textSize).toBe(XG_EXE_TEXT_SIZE);

            const exeView = new DataView(
                disc.exe.bytes.buffer,
                disc.exe.bytes.byteOffset,
                disc.exe.bytes.byteLength,
            );
            const exeBase = 0x800 - XG_EXE_LOAD_ADDR;
            expect(exeView.getUint16(exeBase + XG_SIG.discNumberAddr, true)).toBe(1);
            expect(exeView.getUint32(exeBase + XG_SIG.overlayLoadPtrAddr, true)).toBe(
                XG_SIG.overlayLoadExpected,
            );
            expect(exeView.getUint32(exeBase + XG_SIG.pc0Addr, true)).toBe(
                XG_SIG.pc0Word0Expected,
            );
            expect(exeView.getUint32(exeBase + XG_SIG.pc0Addr + 4, true)).toBe(
                XG_SIG.pc0Word1Expected,
            );

            const xgFs = openXgDiscFs(disc);
            expect(xgFs.discNumber).toBe(1);

            const chaptersRaw = xgFs.readFile(XG_DISC_DIRS.textTables, 1);
            if (!chaptersRaw) throw new Error('missing Dir 0x11 File 1');
            const runs = parseXgChapterRuns(chaptersRaw);
            expect(runs).toHaveLength(68);
            expect(runs[0]).toMatchObject({
                index: 0,
                startProgress: 0,
                endProgress: 7,
            });
            expect(runs[0]?.title.length).toBeGreaterThan(3);
            expect(runs[67]).toMatchObject({
                index: 67,
                startProgress: 340,
                endProgress: 353,
            });
            expect(runs[67]?.title.length).toBeGreaterThan(3);

            const itemBundle = xgFs.readFile(XG_DISC_DIRS.textTables, 5);
            if (!itemBundle) throw new Error('missing Dir 0x11 File 5');
            const subs = splitXgArchive(itemBundle);
            const sub22 = subs[22];
            if (!sub22) throw new Error('missing sub-archive 22');
            const itemsAndKeys = parseXgStringTable(sub22);
            expect(itemsAndKeys[1]).toBe('Aquasol');
            expect(itemsAndKeys[0x4c]).toBe('RPS Badge');
            expect(itemsAndKeys[0x4d]).toBe('H&S Badge');
            expect(itemsAndKeys[0x6c]).toBe('Dirty Badge');
        } finally {
            fs.closeSync(fd);
        }
    });
});

describe.skipIf(!hasCd2)('xenogears retail US Disc 2 (SLUS-00669)', () => {
    it('matches build ID, identical resident signature words, and discNumber = 2', () => {
        const { fd, input } = openInputFile(CD2_PATH);
        try {
            const disc = openPsxDisc(input);
            expect(disc).not.toBeNull();
            if (!disc) return;
            expect(disc.buildId).toBe(XG_US_CD2_BUILD);

            const exeView = new DataView(
                disc.exe.bytes.buffer,
                disc.exe.bytes.byteOffset,
                disc.exe.bytes.byteLength,
            );
            const exeBase = 0x800 - XG_EXE_LOAD_ADDR;
            expect(exeView.getUint16(exeBase + XG_SIG.discNumberAddr, true)).toBe(2);
            expect(exeView.getUint32(exeBase + XG_SIG.overlayLoadPtrAddr, true)).toBe(
                XG_SIG.overlayLoadExpected,
            );
            expect(exeView.getUint32(exeBase + XG_SIG.pc0Addr, true)).toBe(
                XG_SIG.pc0Word0Expected,
            );

            const xgFs = openXgDiscFs(disc);
            expect(xgFs.discNumber).toBe(2);
            expect(xgFs.fileSize(XG_DISC_DIRS.field, 184 + 702 * 2)).toBeGreaterThan(64);
        } finally {
            fs.closeSync(fd);
        }
    });
});
