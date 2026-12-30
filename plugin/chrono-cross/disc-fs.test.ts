import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isValidAssetOutput, type InputFile } from '@mabelguide/sdk';
import { openPsxDisc } from '../psx-iso.js';
import {
    decodeUsaGlyphs,
    EXE_STRING_TABLES_OFFSET,
    isDummyPayload,
    MENU_PRD_RECORD,
    openCcDiscFs,
    parseCpt,
    parseDrp,
    readExeStringTable,
    readStblChapters,
    type CcDiscFs,
} from './disc-fs.js';
import { downsample4xRgba, extractCcIcons } from './icons.js';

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
        /* Item with leading 0x80 category icon + "Sea" */
        expect(decodeUsaGlyphs(new Uint8Array([0x80, 0x44, 0x50, 0x4c, 0x00]))).toBe('Sea');
        expect(() => parseDrp(new Uint8Array([0x00, 0x01, 0x02]))).toThrow(/drp/);
    });

    it('parses synthetic stbl chapter tables, EXE string tables, and portrait/key-item TIM icons', () => {
        /* Synthetic stbl: 2 entries -> firstOffset = 8, entry 0 at 8 (scenario 0, "Act 1\r\nPart A\0"), entry 1 at 23 (scenario 8, "Act 2\0") */
        const s0 = Uint8Array.from('\x00Act 1\r\nPart A\0', c => c.charCodeAt(0));
        const s1 = Uint8Array.from('\x08Act 2\0', c => c.charCodeAt(0));
        const stbl = new Uint8Array(8 + s0.length + s1.length);
        const stblView = new DataView(stbl.buffer);
        stblView.setUint32(0, 8, true);
        stblView.setUint32(4, 8 + s0.length, true);
        stbl.set(s0, 8);
        stbl.set(s1, 8 + s0.length);
        expect(readStblChapters(stbl)).toEqual([
            { scenario: 0, title: 'Act 1 — Part A' },
            { scenario: 8, title: 'Act 2' },
        ]);
        /* the disc ends a first line with its own dash, which isn't drawn beside ours */
        const dashed = Uint8Array.from('\x04\0\0\0\x10Act 3 -\r\nSea-side -\0', c => c.charCodeAt(0));
        expect(readStblChapters(dashed)).toEqual([{ scenario: 16, title: 'Act 3 — Sea-side -' }]);
        expect(() => readStblChapters(new Uint8Array(2))).toThrow(/too short/);

        /* Synthetic EXE string table at EXE_STRING_TABLES_OFFSET: 1 table with 1 entry "Sea" */
        const exe = new Uint8Array(EXE_STRING_TABLES_OFFSET + 32);
        const exeView = new DataView(exe.buffer);
        exeView.setUint32(EXE_STRING_TABLES_OFFSET, 1, true);
        exeView.setUint32(EXE_STRING_TABLES_OFFSET + 4, 8, true);
        /* Table base = EXE_STRING_TABLES_OFFSET + 8; offsetCount = 2 -> firstRel = 4, secondRel = 8 */
        exeView.setUint16(EXE_STRING_TABLES_OFFSET + 8, 4, true);
        exeView.setUint16(EXE_STRING_TABLES_OFFSET + 10, 8, true);
        exe.set([0x44, 0x50, 0x4c, 0x00], EXE_STRING_TABLES_OFFSET + 12);
        expect(readExeStringTable(exe, 0)).toEqual(['Sea']);
        expect(() => readExeStringTable(exe, 5)).toThrow(/outside/);

        /* Premultiplied-alpha 4x4 downsample preserves opaque RGB without transparent-black fringe */
        const patch = new Uint8Array(4 * 4 * 4);
        patch.set([200, 100, 50, 255], 0);
        const down = downsample4xRgba(patch, 4, 4);
        expect([...down]).toEqual([200, 100, 50, 16]);
        expect(() => downsample4xRgba(new Uint8Array(36), 3, 3)).toThrow(/divisible by 4/);

        /* Synthetic 16bpp portrait TIM (128x224) + 256x256 key-item TIM */
        const make16BppTim = (w: number, h: number, fillWord: number): Uint8Array => {
            const buf = new Uint8Array(20 + w * h * 2);
            const v = new DataView(buf.buffer);
            v.setUint32(0, 0x10, true);
            v.setUint32(4, 2, true);
            v.setUint32(8, 12 + w * h * 2, true);
            v.setUint16(16, w, true);
            v.setUint16(18, h, true);
            for (let i = 0; i < w * h; i++) v.setUint16(20 + i * 2, fillWord, true);
            return buf;
        };
        const portraitTim = make16BppTim(128, 224, 0x6f7b);
        const keyTim = make16BppTim(256, 256, 0x03e0);
        const fakeFs: CcDiscFs = {
            discNumber: 1,
            entries: [],
            readRecord: idx => (idx < 152 ? portraitTim : keyTim),
            readRoomBin: () => null, hasRoom: () => false,
        };
        const icons = extractCcIcons(fakeFs);
        expect(icons.length).toBeGreaterThan(90);
        const firstIcon = icons[0];
        const lastIcon = icons[icons.length - 1];
        if (!firstIcon || !lastIcon) throw new Error('expected extracted icons');
        expect(isValidAssetOutput(firstIcon)).toBe(true);
        expect(isValidAssetOutput(lastIcon)).toBe(true);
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
