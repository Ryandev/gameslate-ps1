import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { InputFile } from '@mabelguide/sdk';
import { openPsxDisc } from '../psx-iso.js';
import { openCcDiscFs, parseCpt } from './disc-fs.js';
import { decompressSszl, isSszl } from './sszl.js';

class BitPacker {
    private readonly bytes: number[] = [];
    private cur = 0;
    private mask = 0x80;

    writeBits(value: number, width: number): void {
        for (let i = width - 1; i >= 0; i--) {
            if (((value >>> i) & 1) !== 0) this.cur |= this.mask;
            this.mask >>>= 1;
            if (this.mask === 0) {
                this.bytes.push(this.cur);
                this.cur = 0;
                this.mask = 0x80;
            }
        }
    }

    finish(): Uint8Array {
        if (this.mask !== 0x80) this.bytes.push(this.cur);
        return Uint8Array.from(this.bytes);
    }
}

function makeSszlHeader(uncompressedLength: number, body: Uint8Array): Uint8Array {
    const out = new Uint8Array(12 + body.length);
    out.set([0x73, 0x73, 0x7a, 0x6c], 0);
    new DataView(out.buffer).setUint32(4, uncompressedLength, true);
    out.set(body, 12);
    return out;
}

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

describe('decompressSszl', () => {
    it('decompresses an empty SSZL payload encoded as the 13-bit zero sentinel', () => {
        const bits = new BitPacker();
        bits.writeBits(0, 1);
        bits.writeBits(0, 12);
        const stream = makeSszlHeader(0, bits.finish());
        expect(isSszl(stream)).toBe(true);
        expect(decompressSszl(stream)).toEqual(new Uint8Array(0));
    });

    it('decompresses literals and overlapping run-length ring-buffer back-references', () => {
        const bits = new BitPacker();
        /* write 'A' (0x41) to ring[1] and 'B' (0x42) to ring[2] */
        bits.writeBits(1, 1);
        bits.writeBits(0x41, 8);
        bits.writeBits(1, 1);
        bits.writeBits(0x42, 8);
        /* copy 6 bytes starting from ring[1] -> writePos starts at 3, overlaps and repeats "ABABAB" */
        bits.writeBits(0, 1);
        bits.writeBits(1, 12);
        bits.writeBits(6 - 2, 4);
        /* end sentinel */
        bits.writeBits(0, 1);
        bits.writeBits(0, 12);

        const out = decompressSszl(makeSszlHeader(8, bits.finish()));
        expect(Buffer.from(out).toString('ascii')).toBe('ABABABAB');
    });

    it('refuses invalid headers, truncated streams, and mismatched output lengths', () => {
        expect(() => decompressSszl(new Uint8Array([1, 2, 3]))).toThrow(/sszl/);

        const truncated = makeSszlHeader(4, new Uint8Array([0xff]));
        expect(() => decompressSszl(truncated)).toThrow(/ended before/);

        const bits = new BitPacker();
        bits.writeBits(1, 1);
        bits.writeBits(0x55, 8);
        bits.writeBits(0, 1);
        bits.writeBits(0, 12);
        /* declares 2 bytes, emits 1 */
        expect(() => decompressSszl(makeSszlHeader(2, bits.finish()))).toThrow(/emitted 1/);
        /* declares 0 bytes, tries to emit 1 */
        expect(() => decompressSszl(makeSszlHeader(0, bits.finish()))).toThrow(/overflows/);
    });

    const cd1Path = process.env.CC_CD1_ROM;
    const oraclePath = process.env.CC_SSZL_ORACLE;
    it.runIf(Boolean(cd1Path))(
        'decompresses real Chrono Cross Disc 1 room SSZL subfiles cleanly (and matches oracle when CC_SSZL_ORACLE is set)',
        () => {
            const disc = openPsxDisc(fileInput(cd1Path ?? ''));
            if (!disc) throw new Error('failed to open CC_CD1_ROM');
            const fsView = openCcDiscFs(disc);
            const sampleRooms = [22, 27, 28, 71, 72, 142, 204, 250, 251, 311, 458];
            const tmpDir = oraclePath ? fs.mkdtempSync(path.join(os.tmpdir(), 'cc-sszl-')) : null;

            for (const roomId of sampleRooms) {
                const roomBin = fsView.readRoomBin(roomId);
                expect(roomBin, `room ${roomId}`).not.toBeNull();
                const subfiles = parseCpt(roomBin ?? new Uint8Array(0));
                for (const subIdx of [2, 3, 7, 8]) {
                    const sub = subfiles[subIdx];
                    expect(sub && isSszl(sub), `room ${roomId} subfile ${subIdx}`).toBe(true);
                    const ours = decompressSszl(sub ?? new Uint8Array(0));
                    if (oraclePath && tmpDir && sub) {
                        const inFile = path.join(tmpDir, `r${roomId}_${subIdx}.sszl`);
                        const outFile = path.join(tmpDir, `r${roomId}_${subIdx}.bin`);
                        fs.writeFileSync(inFile, sub);
                        execFileSync(oraclePath, [inFile, outFile]);
                        const expected = new Uint8Array(fs.readFileSync(outFile));
                        expect(ours, `oracle match room ${roomId} subfile ${subIdx}`).toEqual(
                            expected,
                        );
                    }
                }
            }
            if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
        },
    );
});
