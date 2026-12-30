import { isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { cropRgba, decodePsxTim, psxIconOutput } from './psx-tim.js';

describe('PS1 TIM texture decoder & icon output', () => {
    it('decodes 4bpp CLUT TIM textures with PS1 0x0000 transparency and 0x8000 opaque black', () => {
        /* 4x2 4bpp TIM (widthWords = 1): CLUT has 16 entries (0=transparent, 1=opaque black, 2=pure red) */
        const buf = new Uint8Array(8 + (12 + 32) + (12 + 4));
        const view = new DataView(buf.buffer);
        view.setUint32(0, 0x10, true);
        view.setUint32(4, 0x08 | 0x00, true); /* hasClut + 4bpp */
        /* CLUT block at 8 */
        view.setUint32(8, 44, true);
        view.setUint16(16, 16, true); /* 16 colours */
        view.setUint16(18, 1, true); /* 1 palette row */
        view.setUint16(20, 0x0000, true); /* colour 0: transparent */
        view.setUint16(22, 0x8000, true); /* colour 1: STP=1 black -> opaque */
        view.setUint16(24, 0x001f, true); /* colour 2: pure red (R=31) */
        /* Image block at 52 */
        view.setUint32(52, 16, true);
        view.setUint16(60, 1, true); /* widthWords = 1 -> 4 pixels wide */
        view.setUint16(62, 2, true); /* height = 2 */
        /* Row 0: pixels [0, 1, 2, 1] -> low/high nibbles: 0x10, 0x12 */
        buf[64] = 0x10;
        buf[65] = 0x12;
        buf[66] = 0x22;
        buf[67] = 0x22;

        const tim = decodePsxTim(buf);
        expect(tim.width).toBe(4);
        expect(tim.height).toBe(2);
        /* pixel (0,0) = transparent */
        expect([...tim.pixels.slice(0, 4)]).toEqual([0, 0, 0, 0]);
        /* pixel (1,0) = opaque black */
        expect([...tim.pixels.slice(4, 8)]).toEqual([0, 0, 0, 255]);
        /* pixel (2,0) = pure red */
        expect([...tim.pixels.slice(8, 12)]).toEqual([255, 0, 0, 255]);

        const cropped = cropRgba(tim.pixels, 4, 2, 1, 0, 2, 2);
        const icon = psxIconOutput('test_icon', cropped, 2, 2);
        expect(isValidAssetOutput(icon)).toBe(true);
    });

    it('decodes 16bpp direct TIM textures and refuses completely transparent icons', () => {
        const buf = new Uint8Array(8 + 12 + 8);
        const view = new DataView(buf.buffer);
        view.setUint32(0, 0x10, true);
        view.setUint32(4, 0x02, true); /* 16bpp direct, no CLUT */
        view.setUint32(8, 20, true);
        view.setUint16(16, 2, true); /* width = 2 */
        view.setUint16(18, 2, true); /* height = 2 */
        /* All 0x0000 -> completely transparent */
        const emptyTim = decodePsxTim(buf);
        expect(() => psxIconOutput('empty_icon', emptyTim.pixels, 2, 2)).toThrow(
            /zero opaque pixels/,
        );

        /* Set pixel 0 to pure blue (B=31 -> 31 << 10 = 0x7c00) */
        view.setUint16(20, 0x7c00, true);
        const blueTim = decodePsxTim(buf);
        expect([...blueTim.pixels.slice(0, 4)]).toEqual([0, 0, 255, 255]);
        expect(isValidAssetOutput(psxIconOutput('blue_icon', blueTim.pixels, 2, 2))).toBe(true);
    });
});
