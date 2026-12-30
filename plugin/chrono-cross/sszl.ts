import { Bytes } from '@mabelguide/sdk';

/*
 * Chrono Cross SSZL ("sszl") LZSS decompressor, implemented from the clean-room binary format
 * specification:
 * - 12-byte header: "sszl" magic, u32 LE uncompressed byte length, 4-byte skipped encoder field
 * - 4,096-byte zero-filled ring buffer with initial write cursor at index 1
 * - MSB-first bit stream starting at byte 12:
 *   - flag 1 -> 8-bit literal byte
 *   - flag 0 -> 12-bit ring offset (0 = end-of-stream sentinel), else 4-bit length + 2 (2..17)
 */

const SSZL_MAGIC = 'sszl';
const HEADER_BYTES = 12;
const RING_SIZE = 4096;
const RING_MASK = RING_SIZE - 1;
const MIN_MATCH = 2;
const MAX_UNCOMPRESSED_BYTES = 16 * 1024 * 1024;

export const isSszl = (bytes: Uint8Array): boolean =>
    bytes.length >= HEADER_BYTES && new Bytes(bytes).toString('ascii', 0, 4) === SSZL_MAGIC;

class MsbBitReader {
    private bytePos: number;
    private curByte = 0;
    private bitMask = 0;
    private readonly data: Uint8Array;

    constructor(data: Uint8Array, startOffset: number) {
        this.data = data;
        this.bytePos = startOffset;
    }

    readBit(): number {
        if (this.bitMask === 0) {
            if (this.bytePos >= this.data.length) {
                throw new Error('SSZL stream ended before end-of-stream sentinel');
            }
            this.curByte = this.data[this.bytePos] ?? 0;
            this.bytePos += 1;
            this.bitMask = 0x80;
        }
        const bit = (this.curByte & this.bitMask) !== 0 ? 1 : 0;
        this.bitMask >>>= 1;
        return bit;
    }

    readBits(width: number): number {
        let value = 0;
        for (let i = 0; i < width; i++) {
            value = (value << 1) | this.readBit();
        }
        return value;
    }
}

export function decompressSszl(input: Uint8Array): Uint8Array {
    if (!isSszl(input)) {
        throw new Error('expected 12-byte "sszl" header');
    }
    const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
    const expectedLength = view.getUint32(4, true);
    if (expectedLength > MAX_UNCOMPRESSED_BYTES) {
        throw new Error(`SSZL uncompressed length ${expectedLength} exceeds 16 MiB cap`);
    }

    const out = new Uint8Array(expectedLength);
    const ring = new Uint8Array(RING_SIZE);
    const bits = new MsbBitReader(input, HEADER_BYTES);
    let writePos = 1;
    let outPos = 0;

    for (;;) {
        const isLiteral = bits.readBit() === 1;
        if (isLiteral) {
            const literal = bits.readBits(8);
            if (outPos >= expectedLength) {
                throw new Error(`SSZL literal overflows declared length ${expectedLength}`);
            }
            out[outPos] = literal;
            outPos += 1;
            ring[writePos] = literal;
            writePos = (writePos + 1) & RING_MASK;
            continue;
        }

        const ringOffset = bits.readBits(12);
        if (ringOffset === 0) break;

        const matchLength = bits.readBits(4) + MIN_MATCH;
        if (outPos + matchLength > expectedLength) {
            throw new Error(`SSZL back-reference overflows declared length ${expectedLength}`);
        }
        for (let k = 0; k < matchLength; k++) {
            const b = ring[(ringOffset + k) & RING_MASK] ?? 0;
            out[outPos] = b;
            outPos += 1;
            ring[writePos] = b;
            writePos = (writePos + 1) & RING_MASK;
        }
    }

    if (outPos !== expectedLength) {
        throw new Error(`SSZL emitted ${outPos} bytes, header declared ${expectedLength}`);
    }
    return out;
}

/** Decompresses `bytes` when prefixed with `"sszl"`, otherwise returns `bytes` unchanged. */
export const maybeDecompressSszl = (bytes: Uint8Array): Uint8Array =>
    isSszl(bytes) ? decompressSszl(bytes) : bytes;
