/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import { describe, expect, it } from 'vitest';
import type { PsxDisc } from '../psx-iso.js';
import { decodeLomText, decompressLomStream, openLomCdIndex } from './decompress.js';

describe('decompressLomStream', () => {
    it('passes uncompressed streams through unchanged', () => {
        const raw = new Uint8Array([0x53, 0x4b, 0x6d, 0x61]);
        expect(decompressLomStream(raw)).toBe(raw);
    });

    it('decodes literal, RLE (0xF0..0xF4), ramp (0xF8..0xFA), and 12-bit LZ (0xFC) opcodes', () => {
        const stream = new Uint8Array([
            0x01, // magic tag
            0x02, 0x10, 0x20, 0x30, // literal 3 bytes: 10 20 30
            0xf0, 0xa1, // nibble RLE: 4 copies of 0x0A -> 0a 0a 0a 0a
            0xf1, 0x01, 0x77, // byte RLE: 5 copies of 0x77
            0xf2, 0x00, 0x31, // nibble-pair RLE: 2 pairs of [1, 3]
            0xf3, 0x00, 0xab, 0xcd, // 2-byte RLE: 2 copies of [ab, cd]
            0xf4, 0x00, 0x11, 0x22, 0x33, // 3-byte RLE: 2 copies of [11, 22, 33]
            0xf8, 0x00, 0x05, // +1 ramp: 4 steps -> 05 06 07 08
            0xf9, 0x00, 0x04, // -1 ramp: 4 steps -> 04 03 02 01
            0xfa, 0x00, 0x10, 0x03, // +step ramp: 5 steps (+3) -> 10 13 16 19 1c
            0xfc, 0x04, 0x00, // 12-bit LZ: len=4, off=4 -> repeats [10, 13, 16, 19] (t-1 = len-5 => [01, 10, 13, 16])
            0xff, // terminator
            0x00, 0x99, // ignored trailing data
        ]);
        expect(Array.from(decompressLomStream(stream))).toEqual([
            0x10, 0x20, 0x30,
            0x0a, 0x0a, 0x0a, 0x0a,
            0x77, 0x77, 0x77, 0x77, 0x77,
            0x01, 0x03, 0x01, 0x03,
            0xab, 0xcd, 0xab, 0xcd,
            0x11, 0x22, 0x33, 0x11, 0x22, 0x33,
            0x05, 0x06, 0x07, 0x08,
            0x04, 0x03, 0x02, 0x01,
            0x10, 0x13, 0x16, 0x19, 0x1c,
            0x10, 0x13, 0x16, 0x19,
        ]);
    });

    it('decodes 16-bit delta ramp (0xFB), stride fills (0xF5..0xF7), long LZ (0xFD), and aligned short LZ (0xFE)', () => {
        const stream = new Uint8Array([
            0x01,
            0xf5, 0x00, 0xaa, 0x01, 0x02, 0x03, 0x04, // 4 pairs [aa, x] -> 8 bytes
            0xf6, 0x00, 0xbb, 0xcc, 0x05, 0x06, 0x07, // 3 triples [bb, cc, x] -> 9 bytes
            0xf7, 0x00, 0xd0, 0xd1, 0xd2, 0x08, 0x09, // 2 quads [d0, d1, d2, x] -> 8 bytes
            0xfb, 0x00, 0x00, 0x01, 0xfe, // 3 u16 values starting at 0x0100, step -2 -> 6 bytes
            /* Total dst so far = 31 bytes; 0xFD off=5 (dst[31-5-1 = 25] = 0x00,0x01,0xfe,0x00,0xfc,0x00), len=20 */
            0xfd, 0x05, 0x00,
            /* 0xFE short aligned LZ: p1 = 0x10 (off = 8, n = 3) -> copies 3 bytes from dst[len - 8 - 8] */
            0xfe, 0x10,
            0xff,
        ]);
        const out = Array.from(decompressLomStream(stream));
        expect(out.slice(0, 31)).toEqual([
            0xaa, 0x01, 0xaa, 0x02, 0xaa, 0x03, 0xaa, 0x04,
            0xbb, 0xcc, 0x05, 0xbb, 0xcc, 0x06, 0xbb, 0xcc, 0x07,
            0xd0, 0xd1, 0xd2, 0x08, 0xd0, 0xd1, 0xd2, 0x09,
            0x00, 0x01, 0xfe, 0x00, 0xfc, 0x00,
        ]);
        expect(out).toHaveLength(31 + 20 + 3);
        expect(out.slice(31, 37)).toEqual([0x00, 0x01, 0xfe, 0x00, 0xfc, 0x00]);
        expect(out.slice(51, 54)).toEqual(out.slice(51 - 16, 51 - 13));
    });

    it('throws loudly on missing 0xFF terminator, truncated operands, and LZ back-reference underflows', () => {
        /* Missing 0xFF terminator */
        expect(() => decompressLomStream(new Uint8Array([0x01, 0x00, 0x42]))).toThrow(/0xFF/);
        /* Truncated literal run */
        expect(() => decompressLomStream(new Uint8Array([0x01, 0x03, 0x11, 0x22]))).toThrow(
            /truncated/,
        );
        /* Truncated 0xF6 stride payload */
        expect(() => decompressLomStream(new Uint8Array([0x01, 0xf6, 0x00, 0xaa, 0xbb, 0x01]))).toThrow(
            /truncated/,
        );
        /* LZ back-reference underflows for 0xFC, 0xFD, and 0xFE */
        expect(() => decompressLomStream(new Uint8Array([0x01, 0xfc, 0x05, 0x00, 0xff]))).toThrow(
            /0xFC LZ/,
        );
        expect(() => decompressLomStream(new Uint8Array([0x01, 0xfd, 0x02, 0x00, 0xff]))).toThrow(
            /0xFD LZ/,
        );
        expect(() => decompressLomStream(new Uint8Array([0x01, 0xfe, 0x00, 0xff]))).toThrow(
            /0xFE LZ/,
        );
    });
});

describe('decodeLomText & openLomCdIndex', () => {
    it('expands US single-byte and 0x1F two-byte dictionary tokens and stops at 0x00/0x06', () => {
        const encoded = new Uint8Array([
            0x4e, 0x69, 0x63, // "Nic"
            0x18, // "'s "
            0x53, 0x77, 0x6f, 0x72, 0x64, // "Sword"
            0x1f, 0x04, // " of"
            0x14, // " the"
            0x20, 0x4d, 0x61, 0x6e, 0x61, // " Mana"
            0x06, // FINISH terminator
            0x42, 0x41, 0x44,
        ]);
        expect(decodeLomText(encoded)).toBe("Nic's Sword of the Mana");
        /* GNAME.BIN player-entered wide glyph range (`0x80..0xDF` = `0x20..0x7F` + `0x60`, e.g. "YOU" = 0xB9, 0xAF, 0xB5) */
        expect(decodeLomText(new Uint8Array([0xb9, 0xaf, 0xb5, 0x00]))).toBe('YOU');
        expect(decodeLomText(new Uint8Array([0xa1, 0xcc, 0xc5, 0xd8, 0x91, 0xdf, 0x00]))).toBe(
            'Alex1"',
        );
    });

    it('skips multi-byte formatting control codes and decodes BCD SKCDPOSE.DAT MSF entries', () => {
        const encoded = new Uint8Array([
            0x10, 0x02, // color 2
            0x57, 0x61, 0x6c, 0x6b, // "Walk"
            0x16, // "in"
            0x27, // "'"
            0x0b, 0x01, // 1 space
            0x4e, 0x6f, 0x72, 0x74, 0x68, // "North"
            0x00,
        ]);
        expect(decodeLomText(encoded)).toBe("Walkin' North");

        /* Entry 0: empty (mode 0); Entry 1: BCD 00:02:15 (0*60+2)*75 + 15 - 150 = LBA 15, size = 32 */
        const skcd = new Uint8Array(16);
        skcd[8] = 0x00;
        skcd[9] = 0x02;
        skcd[10] = 0x15;
        skcd[11] = 0x02;
        new DataView(skcd.buffer).setInt32(12, 32, true);

        const fakeDisc: PsxDisc = {
            serial: 'SLUS-01013',
            buildId: 'SLUS-01013.00000000',
            volumeId: 'LOM',
            bootPath: 'SLUS_010.13',
            sectorCount: 100,
            exe: {
                loadAddress: 0x80010000,
                pc0: 0x80010000,
                textSize: 0,
                crc32: 0,
                bytes: new Uint8Array(0),
            },
            findFile: p =>
                p === 'SKCDPOSE.DAT'
                    ? { name: 'SKCDPOSE.DAT', lba: 10, size: skcd.length, isDirectory: false }
                    : null,
            listDir: () => [],
            readSector: () => new Uint8Array(2048),
            readRange: (lba, size) => (lba === 10 ? skcd : new Uint8Array(size).fill(0x5a)),
        };

        const idx = openLomCdIndex(fakeDisc);
        expect(idx?.getEntry(0)).toBeNull();
        expect(idx?.getEntry(1)).toEqual({ lba: 15, size: 32 });
        expect(idx?.readResource(1)).toHaveLength(32);
    });
});
