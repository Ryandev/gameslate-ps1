import { describe, expect, it } from 'vitest';
import { PsxGpu, PsxGpuError, VRAM_H, VRAM_W } from './psx-gpu.js';

const SIDE = 32;
const canvas = (): { width: number; height: number; pixels: Uint8Array } => ({ width: SIDE, height: SIDE, pixels: new Uint8Array(SIDE * SIDE * 4) });
const at = (pic: ReturnType<typeof canvas>, x: number, y: number): number[] => [...pic.pixels.subarray((y * SIDE + x) * 4, (y * SIDE + x) * 4 + 3)];
const xy = (x: number, y: number): number => ((y & 0xffff) << 16) | (x & 0xffff);
const ALL = [0, 0, SIDE, SIDE] as const;

describe('SOTN-51: the console\'s drawing commands', () => {
    /* a 4-bit texture on page 1 (x 64): texel 1 at u 0-3, texel 2 past it; colours at y 480 */
    const vram = (): Uint16Array => {
        const v = new Uint16Array(VRAM_W * VRAM_H);
        for (let row = 0; row < 16; row++) {
            v[row * VRAM_W + 64] = 0x1111;
            v[row * VRAM_W + 65] = 0x2222;
        }
        v[480 * VRAM_W + 1] = 31;
        v[480 * VRAM_W + 2] = (31 << 5) | 0x8000;
        return v;
    };
    const CLUT = (480 << 6) << 16;
    const quad = (op: number, colour: number, uRight = 8): number[] => [
        (op << 24) | colour, xy(4, 4), CLUT, xy(12, 4), (1 << 16) | uRight, xy(4, 12), 8 << 8, xy(12, 12), (8 << 8) | uRight,
    ];

    it('draws a textured quad from its page and colours, clear where a texel has none', () => {
        const pic = canvas();
        pic.pixels.fill(9);
        new PsxGpu(pic, vram(), ALL).draw(quad(0x2c, 0x808080, 12));
        expect(at(pic, 4, 4)).toEqual([248, 0, 0]);
        expect(at(pic, 7, 11)).toEqual([0, 248, 0]);
        /* texel 0's colour is 0: a hole */
        expect(at(pic, 11, 4)).toEqual([9, 9, 9]);
        expect(at(pic, 12, 4)).toEqual([9, 9, 9]);
        expect(at(pic, 4, 12)).toEqual([9, 9, 9]);
    });

    it('shades a texture by its colour, and mixes only the texels marked to', () => {
        const pic = canvas();
        pic.pixels.fill(100);
        new PsxGpu(pic, vram(), ALL).draw(quad(0x2e, 0x404040));
        expect(at(pic, 4, 4)).toEqual([124, 0, 0]);
        expect(at(pic, 8, 4)).toEqual([50, 112, 50]);
    });

    it('draws a shaded triangle, a tile and a line, inside its part of the canvas and moved to it', () => {
        const pic = canvas();
        const gpu = new PsxGpu(pic, vram(), [8, 8, 24, 24]);
        gpu.offsetX = 8;
        gpu.offsetY = 8;
        gpu.draw([0x60ff0000, xy(-4, -4), xy(8, 8)]);
        expect(at(pic, 8, 8)).toEqual([0, 0, 255]);
        expect(at(pic, 7, 7)).toEqual([0, 0, 0]);
        expect(at(pic, 12, 12)).toEqual([0, 0, 0]);
        gpu.draw([0x300000ff, xy(0, 0), 0x0000ff, xy(8, 0), 0x0000ff, xy(0, 8)]);
        expect(at(pic, 9, 9)).toEqual([255, 0, 0]);
        gpu.draw([0x4000ff00, xy(0, 15), xy(40, 15)]);
        expect(at(pic, 23, 23)).toEqual([0, 255, 0]);
        expect(at(pic, 24, 23)).toEqual([0, 0, 0]);
    });

    it('draws a texture in the making in video memory, not on the picture, until given the screen back', () => {
        const pic = canvas();
        const v = vram();
        const gpu = new PsxGpu(pic, v, ALL);
        gpu.draw([0xe3000000 | (256 << 10), 0xe4000000 | (300 << 10) | 63, 0xe5000000 | (256 << 11), 0x600000ff, xy(2, 3), xy(4, 4)]);
        expect(v[(256 + 3) * VRAM_W + 2]).toBe(31);
        expect(v[(256 + 3) * VRAM_W + 6]).toBe(0);
        expect(pic.pixels.every(b => b === 0)).toBe(true);
        gpu.draw([0xe3000000, 0xe4000000 | (239 << 10) | 255, 0xe5000000, 0x600000ff, xy(2, 3), xy(4, 4)]);
        expect(at(pic, 2, 3)).toEqual([255, 0, 0]);
    });

    it('refuses a command it lacks, or one cut short', () => {
        const gpu = new PsxGpu(canvas(), vram(), ALL);
        expect(() => { gpu.draw([0xc0000000]); }).toThrow(PsxGpuError);
        expect(() => { gpu.draw([0x60ff0000, 0]); }).toThrow('cut short');
    });
});
