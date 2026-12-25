import { describe, expect, it } from 'vitest';
import { VRAM_W } from '../psx-gpu.js';
import { readVsMesh, readVsZoneVram } from './mesh.js';

/** A room file with one group: a triangle and a quad, every number its own. */
function roomFile(fine: boolean, cut = 0): Uint8Array {
    const start = 0x20 + 96;
    const size = 4 + 64 + 8 + 32 + 40;
    const bytes = new Uint8Array(start + size);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x20, true);
    view.setUint32(0x20, size - cut, true);
    view.setUint32(start, 1, true);
    bytes[start + 5] = fine ? 0x08 : 0x42;
    const counts = start + 4 + 64;
    view.setUint32(counts, 1, true);
    view.setUint32(counts + 4, 1, true);
    const face = (at: number, type: number, page: number): void => {
        [100, -200, 300].forEach((v, i) => view.setInt16(at + i * 2, v, true));
        [1, -2, 3, -4, 5, -6].forEach((v, i) => view.setInt8(at + 6 + i, v));
        bytes.set([10, 11, 12, type, 20, 21, 22, 63, 30, 31, 32, 64, 61, 62], at + 12);
        view.setUint16(at + 26, 0x3873, true);
        bytes.set([65, 66], at + 28);
        view.setUint16(at + 30, page, true);
    };
    face(counts + 8, 0x34, 0x0a);
    face(counts + 40, 0x3e, 0x26);
    [7, 8, -9].forEach((v, i) => view.setInt8(counts + 40 + 32 + i, v));
    bytes.set([67, 40, 41, 42, 68], counts + 40 + 35);
    return bytes;
}

describe("Vagrant Story's room faces", () => {
    it('VS-14: a face is read whole: its corners y up, its colours, its place in the texture', () => {
        const [triangle, quad] = readVsMesh(roomFile(false));
        expect(triangle).toEqual({
            corners: [
                { at: [100, 200, 300], rgb: [10, 11, 12], u: 61, v: 62 },
                { at: [108, 216, 324], rgb: [20, 21, 22], u: 65, v: 66 },
                { at: [68, 160, 252], rgb: [30, 31, 32], u: 63, v: 64 },
            ],
            page: 0x0a, clut: 0x3873, seeThrough: false, shared: false,
        });
        expect(quad?.corners[3]).toEqual({ at: [156, 136, 228], rgb: [40, 41, 42], u: 67, v: 68 });
        expect([quad?.seeThrough, quad?.shared]).toEqual([true, true]);
    });

    it('VS-14: a finely made group counts its corners by one, not by eight', () => {
        expect(readVsMesh(roomFile(true))[0]?.corners[1]?.at).toEqual([101, 202, 303]);
    });

    it("VS-14: faces that don't end where the section does are no faces", () => {
        expect(() => readVsMesh(roomFile(false, 4))).toThrow(/faces end at/);
    });

    it("VS-14: a zone's pictures lie where the console has them", () => {
        const tim = new Uint8Array(20 + 8);
        const view = new DataView(tim.buffer);
        [0x10, 2, 12 + 8].forEach((v, i) => view.setUint32(i * 4, v, true));
        [640, 5, 2, 2].forEach((v, i) => view.setUint16(12 + i * 2, v, true));
        [1, 2, 3, 4].forEach((v, i) => view.setUint16(20 + i * 2, v, true));
        const znd = new Uint8Array(0x40 + 24 + tim.length);
        const head = new DataView(znd.buffer);
        head.setUint32(0x10, 0x40, true);
        head.setUint32(0x50, 1, true);
        head.setUint32(0x54, tim.length, true);
        znd.set(tim, 0x58);
        const vram = readVsZoneVram(znd);
        expect([...vram.subarray(5 * VRAM_W + 640, 5 * VRAM_W + 643)]).toEqual([1, 2, 0]);
        expect([...vram.subarray(6 * VRAM_W + 640, 6 * VRAM_W + 643)]).toEqual([3, 4, 0]);
        head.setUint32(0x58, 0x11, true);
        expect(() => readVsZoneVram(znd)).toThrow(/no TIM/);
    });
});
