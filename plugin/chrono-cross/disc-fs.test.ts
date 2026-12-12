import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { InputFile } from '@gameslate/sdk';
import { openPsxDisc } from '../psx-iso.js';
import {
    decodeUsaGlyphs,
    isDummyPayload,
    MENU_PRD_RECORD,
    openCcDiscFs,
    parseCpt,
    parseDrp,
    readExeStringTable,
    readStblChapters,
} from './disc-fs.js';

function fileInput(filePath: string): InputFile {
    const fd = fs.openSync(filePath, 'r');
    const size = fs.fstatSync(fd).size;
    return {
        name: path.basename(filePath),
        size,
        read(offset, length) {
            const buf = new Uint8Array(length);
            const got = fs.readSync(fd, buf, 0, length, offset);
            return got === length ? buf : buf.subarray(0, got);
        },
    };
}

describe('Chrono Cross disc archive & text formats', () => {
    it('detects CDMAKE dummy placeholder payloads', () => {
        expect(isDummyPayload(Buffer.from("It's CDMAKE Dummy !", 'ascii'))).toBe(true);
        expect(isDummyPayload(Buffer.from('drp\0', 'ascii'))).toBe(false);
    });

    it('parses CPT containers with both explicit and implicit end offsets', () => {
        /* Explicit end offset: count = 2, offset[0] = 16, offset[1] = 19, end = 21, +3 pad bytes */
        const explicit = new Uint8Array(24);
        const ev = new DataView(explicit.buffer);
        ev.setUint32(0, 2, true);
        ev.setUint32(4, 16, true);
        ev.setUint32(8, 19, true);
        ev.setUint32(12, 21, true);
        explicit.set([1, 2, 3], 16);
        explicit.set([9, 8], 19);
        const subA = parseCpt(explicit);
        expect(subA.map(s => [...s])).toEqual([
            [1, 2, 3],
            [9, 8],
        ]);

        /* Implicit end offset: count = 2, offset[0] = 12, offset[1] = 14 */
        const implicit = new Uint8Array(16);
        const iv = new DataView(implicit.buffer);
        iv.setUint32(0, 2, true);
        iv.setUint32(4, 12, true);
        iv.setUint32(8, 14, true);
        implicit.set([7, 7], 12);
        implicit.set([5, 6], 14);
        const subB = parseCpt(implicit);
        expect(subB.map(s => [...s])).toEqual([
            [7, 7],
            [5, 6],
        ]);
    });

    it('parses DRP named-chunk archives and decodes UsaGlyphs strings', () => {
        const archive = new Uint8Array(36);
        const view = new DataView(archive.buffer);
        archive.set([0x64, 0x72, 0x70, 0x00], 0);
        view.setUint32(8, 1 << 6, true);
        view.setUint32(12, 16, true);
        /* entry at offset 16: tag "stbl", type 7, length 5 -> 5 * 16 = 80 in 24-bit LE */
        archive.set([0x73, 0x74, 0x62, 0x6c], 20);
        archive[24] = 7;
        archive[25] = 80;
        archive.set([10, 20, 30, 40, 50], 28);

        const entries = parseDrp(archive);
        expect(entries).toHaveLength(1);
        expect(entries[0]?.tag).toBe('stbl');
        expect(entries[0]?.type).toBe(7);
        expect([...(entries[0]?.payload ?? [])]).toEqual([10, 20, 30, 40, 50]);

        /* "Lynx" in UsaGlyphs: L=0x3D, y=0x64, n=0x59, x=0x63, NUL=0x00 */
        expect(decodeUsaGlyphs(new Uint8Array([0x3d, 0x64, 0x59, 0x63, 0x00]))).toBe('Lynx');
        /* Item with leading 0x80 category icon + "Sea Swallow" */
        expect(decodeUsaGlyphs(new Uint8Array([0x80, 0x44, 0x50, 0x4c, 0x00]))).toBe('Sea');
    });

    const cd1Path = process.env.CC_CD1_ROM;
    it.runIf(Boolean(cd1Path))(
        'reads Master File Table, EXE string tables, and stbl chapters from Chrono Cross Disc 1',
        () => {
            const disc = openPsxDisc(fileInput(cd1Path ?? ''));
            if (!disc) throw new Error('failed to open CC_CD1_ROM');
            expect(disc.buildId).toBe('SLUS-01041.3d7086f2');

            const fsView = openCcDiscFs(disc);
            expect(fsView.discNumber).toBe(1);
            expect(fsView.entries.length).toBeGreaterThan(0);

            const characters = readExeStringTable(disc.exe.bytes, 1);
            expect(characters[0]).toBe('Serge');
            expect(characters[1]).toBe('Kid');
            expect(characters[19]).toBe('Glenn');
            expect(characters[22]).toBe('Harle');
            expect(characters[43]).toBe('Pip');
            expect(characters[49]).toBe('Lynx');

            const keyItems = readExeStringTable(disc.exe.bytes, 5);
            expect(keyItems[1]).toBe('Tele-Porter');
            expect(keyItems[3]).toBe('Astral Amulet');
            expect(keyItems[45]).toBe('Chrono Cross');
            expect(keyItems[53]).toBe('Time Egg');

            const menuPrd = fsView.readRecord(MENU_PRD_RECORD);
            expect(menuPrd).not.toBeNull();
            const stbl = parseDrp(menuPrd ?? new Uint8Array(0)).find(e => e.tag === 'stbl');
            expect(stbl).toBeDefined();
            const chapters = readStblChapters(stbl?.payload ?? new Uint8Array(0));
            expect(chapters.length).toBeGreaterThan(0);
            expect(chapters[0]?.scenario).toBe(0);
            expect(chapters[1]?.scenario).toBe(8);
        },
    );
});
