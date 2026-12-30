import type { AssetOutput } from '@mabelguide/sdk';

/*
 * PlayStation 1 `.TIM` texture & raw `ABGR1555` (`STP + BGR555` little-endian) decoders for
 * extracting HUD icons and character portraits locally from the player's disc inside QuickJS
 * (data-licensing.md: zero game art is ever committed).
 *
 * PS1 16-bit colour word (`u16` LE):
 * - bits 0..4:  Red   (0..31)
 * - bits 5..9:  Green (0..31)
 * - bits 10..14: Blue (0..31)
 * - bit 15:     STP (semi-transparency). `0x0000` (R=0, G=0, B=0, STP=0) is transparent on PS1
 *               GPU sprites; `0x8000` (R=0, G=0, B=0, STP=1) is opaque black.
 */

const TIM_MAGIC = 0x00000010;
const PMODE_MASK = 0x07;
const HAS_CLUT_BIT = 0x08;

export interface DecodedPsxTim {
    readonly width: number;
    readonly height: number;
    readonly pmode: 0 | 1 | 2;
    readonly clutCount: number;
    /** 8-bit RGBA buffer (`width * height * 4` bytes). */
    readonly pixels: Uint8Array;
}

const fiveToEight = (v: number): number => (v << 3) | (v >>> 2);

/** Converts an array of little-endian PS1 16-bit `STP+BGR555` pixels into 8-bit RGBA. */
export function psxBgr555ToRgba(bytes: Uint8Array): Uint8Array {
    const pixelCount = Math.floor(bytes.length / 2);
    const out = new Uint8Array(pixelCount * 4);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let i = 0; i < pixelCount; i++) {
        const w = view.getUint16(2 * i, true);
        const o = 4 * i;
        if (w === 0x0000) {
            out[o] = 0;
            out[o + 1] = 0;
            out[o + 2] = 0;
            out[o + 3] = 0;
        } else {
            out[o] = fiveToEight(w & 0x1f);
            out[o + 1] = fiveToEight((w >>> 5) & 0x1f);
            out[o + 2] = fiveToEight((w >>> 10) & 0x1f);
            out[o + 3] = 0xff;
        }
    }
    return out;
}

/** Decodes a 4-bit indexed (`CI4`, low nibble = left pixel, high nibble = right pixel) PS1 bitmap. */
export function psx4bppToRgba(
    indices: Uint8Array,
    clutBytes: Uint8Array,
    width: number,
    height: number,
): Uint8Array {
    if (clutBytes.length < 32) {
        throw new Error(`PS1 4bpp CLUT requires 32 bytes (16 colours), got ${clutBytes.length}`);
    }
    const palette = psxBgr555ToRgba(clutBytes.subarray(0, 32));
    const out = new Uint8Array(width * height * 4);
    const rowBytes = Math.ceil(width / 2);
    if (rowBytes * height > indices.length) {
        throw new Error(`PS1 4bpp image (${width}x${height}) truncated at ${indices.length} B`);
    }
    for (let y = 0; y < height; y++) {
        const rowOff = y * rowBytes;
        for (let x = 0; x < width; x++) {
            const b = indices[rowOff + (x >>> 1)] ?? 0;
            const cIdx = (x & 1) === 0 ? b & 0x0f : (b >>> 4) & 0x0f;
            const dst = (y * width + x) * 4;
            out.set(palette.subarray(cIdx * 4, cIdx * 4 + 4), dst);
        }
    }
    return out;
}

/** Decodes an 8-bit indexed (`CI8`, 1 byte per pixel) PS1 bitmap. */
export function psx8bppToRgba(
    indices: Uint8Array,
    clutBytes: Uint8Array,
    width: number,
    height: number,
): Uint8Array {
    if (clutBytes.length < 512) {
        throw new Error(`PS1 8bpp CLUT requires 512 bytes (256 colours), got ${clutBytes.length}`);
    }
    if (width * height > indices.length) {
        throw new Error(`PS1 8bpp image (${width}x${height}) truncated at ${indices.length} B`);
    }
    const palette = psxBgr555ToRgba(clutBytes.subarray(0, 512));
    const out = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
        const cIdx = indices[i] ?? 0;
        out.set(palette.subarray(cIdx * 4, cIdx * 4 + 4), i * 4);
    }
    return out;
}

/** Decodes a standard PlayStation `.TIM` texture (`4bpp`, `8bpp`, or `16bpp` direct) to RGBA. */
export function decodePsxTim(bytes: Uint8Array, clutRow = 0): DecodedPsxTim {
    if (bytes.length < 20) {
        throw new Error(`TIM buffer too short (${bytes.length} bytes)`);
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = view.getUint32(0, true);
    if (magic !== TIM_MAGIC) {
        throw new Error(`expected PS1 TIM magic 0x10, got 0x${magic.toString(16)}`);
    }
    const flags = view.getUint32(4, true);
    const pmode = flags & PMODE_MASK;
    if (pmode !== 0 && pmode !== 1 && pmode !== 2) {
        throw new Error(`unsupported PS1 TIM pixel mode ${pmode}`);
    }
    const hasClut = (flags & HAS_CLUT_BIT) !== 0;

    let pos = 8;
    let clutCount = 0;
    let selectedClut = new Uint8Array(0);
    if (hasClut) {
        if (pos + 12 > bytes.length) throw new Error('TIM CLUT header truncated');
        const clutBlockLen = view.getUint32(pos, true);
        if (clutBlockLen < 12 || pos + clutBlockLen > bytes.length) {
            throw new Error(`TIM CLUT block (${clutBlockLen} B) exceeds buffer`);
        }
        const colorsPerRow = view.getUint16(pos + 8, true);
        clutCount = view.getUint16(pos + 10, true);
        const rowStride = colorsPerRow * 2;
        const clampedRow = Math.max(0, Math.min(Math.max(0, clutCount - 1), clutRow));
        const rowStart = pos + 12 + clampedRow * rowStride;
        selectedClut = bytes.subarray(rowStart, Math.min(pos + clutBlockLen, rowStart + rowStride));
        pos += clutBlockLen;
    }

    if (pos + 12 > bytes.length) throw new Error('TIM image header truncated');
    const imgBlockLen = view.getUint32(pos, true);
    if (imgBlockLen < 12 || pos + imgBlockLen > bytes.length) {
        throw new Error(`TIM image block (${imgBlockLen} B) exceeds buffer`);
    }
    const widthWords = view.getUint16(pos + 8, true);
    const height = view.getUint16(pos + 10, true);
    const rawPixels = bytes.subarray(pos + 12, pos + imgBlockLen);

    if (pmode === 0) {
        if (!hasClut) throw new Error('4bpp TIM is missing a CLUT block');
        const width = widthWords * 4;
        return {
            width,
            height,
            pmode,
            clutCount,
            pixels: psx4bppToRgba(rawPixels, selectedClut, width, height),
        };
    }
    if (pmode === 1) {
        if (!hasClut) throw new Error('8bpp TIM is missing a CLUT block');
        const width = widthWords * 2;
        return {
            width,
            height,
            pmode,
            clutCount,
            pixels: psx8bppToRgba(rawPixels, selectedClut, width, height),
        };
    }
    const width = widthWords;
    if (width * height * 2 > rawPixels.length) {
        throw new Error(`PS1 16bpp TIM (${width}x${height}) truncated at ${rawPixels.length} B`);
    }
    return {
        width,
        height,
        pmode,
        clutCount,
        pixels: psxBgr555ToRgba(rawPixels.subarray(0, width * height * 2)),
    };
}

/** Extracts an `(x, y, w, h)` sub-rectangle from an 8-bit RGBA sheet. */
export function cropRgba(
    pixels: Uint8Array,
    sheetWidth: number,
    sheetHeight: number,
    x: number,
    y: number,
    w: number,
    h: number,
): Uint8Array {
    if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > sheetWidth || y + h > sheetHeight) {
        throw new Error(
            `crop (${x},${y} ${w}x${h}) outside ${sheetWidth}x${sheetHeight} RGBA sheet`,
        );
    }
    const out = new Uint8Array(w * h * 4);
    for (let row = 0; row < h; row++) {
        const srcStart = ((y + row) * sheetWidth + x) * 4;
        out.set(pixels.subarray(srcStart, srcStart + w * 4), row * w * 4);
    }
    return out;
}

function scaleNearest(pixels: Uint8Array, width: number, height: number, scale: number): Uint8Array {
    if (scale <= 1) return pixels.slice();
    const outW = width * scale;
    const outH = height * scale;
    const out = new Uint8Array(outW * outH * 4);
    for (let y = 0; y < outH; y++) {
        const sy = Math.floor(y / scale);
        for (let x = 0; x < outW; x++) {
            const sx = Math.floor(x / scale);
            const src = (sy * width + sx) * 4;
            out.set(pixels.subarray(src, src + 4), (y * outW + x) * 4);
        }
    }
    return out;
}

/** Wraps an RGBA sprite/portrait into a lossless WebP `purpose: 'icon'` output, failing if empty. */
export function psxIconOutput(
    id: string,
    rgba: Uint8Array,
    width: number,
    height = width,
    scale?: number,
): AssetOutput {
    if (rgba.length !== width * height * 4) {
        throw new Error(`icon "${id}" buffer (${rgba.length} B) != ${width}x${height}x4`);
    }
    let hasOpaque = false;
    for (let i = 3; i < rgba.length; i += 4) {
        if ((rgba[i] ?? 0) !== 0) {
            hasOpaque = true;
            break;
        }
    }
    if (!hasOpaque) {
        throw new Error(`icon "${id}" has zero opaque pixels (check sprite offset or CLUT)`);
    }
    const factor = scale ?? (Math.max(width, height) <= 24 ? 4 : Math.max(width, height) <= 48 ? 2 : 1);
    return {
        kind: 'image',
        id,
        purpose: 'icon',
        encoding: { format: 'webp', lossless: true },
        width: width * factor,
        height: height * factor,
        pixels: scaleNearest(rgba, width, height, factor),
    };
}
