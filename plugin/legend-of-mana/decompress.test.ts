import { describe, expect, it } from 'vitest';
import { decodeLomText, decompressLomStream } from './decompress.js';

describe('decompressLomStream', () => {
    it('passes uncompressed streams through unchanged', () => {
        const raw = new Uint8Array([0x53, 0x4b, 0x6d, 0x61]);
        expect(decompressLomStream(raw)).toBe(raw);
    });

    it('decodes literal, RLE, stride, ramp, and LZ back-reference opcodes', () => {
        const stream = new Uint8Array([
            0x01, // magic tag
            0x02, 0x10, 0x20, 0x30, // literal 3 bytes: 10 20 30
            0xf0, 0xa1, // nibble RLE: 4 copies of 0x0A -> 0a 0a 0a 0a
            0xf1, 0x01, 0x77, // byte RLE: 5 copies of 0x77
            0xf2, 0x00, 0x31, // nibble-pair RLE: 2 pairs of [1, 3]
            0xf3, 0x00, 0xab, 0xcd, // 2-byte RLE: 2 copies of [ab, cd]
            0xf8, 0x00, 0x05, // +1 ramp: 4 steps -> 05 06 07 08
            0xf9, 0x00, 0x04, // -1 ramp: 4 steps -> 04 03 02 01
            0xfc, 0x03, 0x00, // 12-bit LZ: len=4, off=3 -> repeats last 4 bytes from dst[len-4]
            0xff, // terminator
            0x00, 0x99, // ignored trailing data
        ]);
        expect(Array.from(decompressLomStream(stream))).toEqual([
            0x10, 0x20, 0x30,
            0x0a, 0x0a, 0x0a, 0x0a,
            0x77, 0x77, 0x77, 0x77, 0x77,
            0x01, 0x03, 0x01, 0x03,
            0xab, 0xcd, 0xab, 0xcd,
            0x05, 0x06, 0x07, 0x08,
            0x04, 0x03, 0x02, 0x01,
            0x04, 0x03, 0x02, 0x01,
        ]);
    });

    it('decodes 16-bit delta ramp (0xFB) and stride fills (0xF5..0xF7)', () => {
        const stream = new Uint8Array([
            0x01,
            0xf5, 0x00, 0xaa, 0x01, 0x02, 0x03, 0x04, // 4 pairs [aa, x]
            0xfb, 0x00, 0x00, 0x01, 0xfe, // 3 u16 values starting at 0x0100, step -2
            0xff,
        ]);
        expect(Array.from(decompressLomStream(stream))).toEqual([
            0xaa, 0x01, 0xaa, 0x02, 0xaa, 0x03, 0xaa, 0x04,
            0x00, 0x01, 0xfe, 0x00, 0xfc, 0x00,
        ]);
    });
});

describe('decodeLomText', () => {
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
    });

    it('skips multi-byte formatting control codes cleanly', () => {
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
    });
});
