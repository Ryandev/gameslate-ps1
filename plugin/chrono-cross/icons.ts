import type { AssetOutput } from '@mabelguide/sdk';
import { cropRgba, decodePsxTim, psxIconOutput } from '../psx-tim.js';
import { CC_CHARACTERS, LYNX_MODEL_ID, LYNX_SPEC } from './characters.js';
import type { CcDiscFs } from './disc-fs.js';
import { CC_KEY_ITEMS } from './items.js';
import { maybeDecompressSszl } from './sszl.js';

/*
 * Extracts Chrono Cross's painted character face portraits and Key Item illustrations locally from
 * the player's own US Disc 1 or Disc 2 (both discs store identical `menu/` TIM records):
 * - Records `50..93` (`50 + slot`) + `99` (`50 + 49`, Lynx): `sszl`-compressed `128x224` 8bpp TIMs
 *   holding a 64x448 strip of Nobuteru Yuuki's painted figure, its lower half beside its upper.
 *   The face sits at its own height in each, so each portrait is the 64x96 that holds it
 *   (characters.ts's `faceTop`). The paper stays as painted: it isn't one colour, and clearing it
 *   cut holes in hair and skin.
 * - Records `153..205` + `213..215` (`152 + keyItem.code`): `sszl`-compressed `256x256` 8bpp TIMs
 *   with `0x0000` transparent backgrounds, downsampled 4x4 (premultiplied alpha) to `64x64`.
 */

const PORTRAIT_BASE_RECORD = 50;
const KEY_ITEM_BASE_RECORD = 152;
const ICON_SIZE = 64;
const PORTRAIT_WIDTH = 64;
const PORTRAIT_HEIGHT = 96;

function extractPortraitIcon(fsView: CcDiscFs, id: string, modelId: number, faceTop: number): AssetOutput {
    const recIndex = PORTRAIT_BASE_RECORD + modelId;
    const raw = fsView.readRecord(recIndex);
    if (!raw) {
        throw new Error(`Chrono Cross portrait TIM record ${recIndex} (${id}) missing on disc`);
    }
    const tim = decodePsxTim(maybeDecompressSszl(raw));
    if (tim.width !== PORTRAIT_WIDTH * 2 || tim.height * 2 < faceTop + PORTRAIT_HEIGHT) {
        throw new Error(`portrait TIM record ${recIndex} (${tim.width}x${tim.height}) doesn't hold ${id}'s face`);
    }
    /* the right half goes on where the left ends */
    const strip = new Uint8Array(PORTRAIT_WIDTH * tim.height * 2 * 4);
    strip.set(cropRgba(tim.pixels, tim.width, tim.height, 0, 0, PORTRAIT_WIDTH, tim.height));
    strip.set(cropRgba(tim.pixels, tim.width, tim.height, PORTRAIT_WIDTH, 0, PORTRAIT_WIDTH, tim.height), strip.length / 2);
    const face = cropRgba(strip, PORTRAIT_WIDTH, tim.height * 2, 0, faceTop, PORTRAIT_WIDTH, PORTRAIT_HEIGHT);
    /* a painting has no clear parts: some paint black with the colour that is clear elsewhere */
    for (let i = 3; i < face.length; i += 4) face[i] = 255;
    return psxIconOutput(id, face, PORTRAIT_WIDTH, PORTRAIT_HEIGHT, 1);
}

/** Premultiplied-alpha 4x4 box downsample from `256x256` RGBA to `64x64` RGBA. */
export function downsample4xRgba(src: Uint8Array, srcWidth: number, srcHeight: number): Uint8Array {
    if (srcWidth % 4 !== 0 || srcHeight % 4 !== 0) {
        throw new Error(`4x downsample requires dimensions divisible by 4, got ${srcWidth}x${srcHeight}`);
    }
    const dstW = srcWidth / 4;
    const dstH = srcHeight / 4;
    const out = new Uint8Array(dstW * dstH * 4);
    for (let dy = 0; dy < dstH; dy++) {
        for (let dx = 0; dx < dstW; dx++) {
            let sumR = 0;
            let sumG = 0;
            let sumB = 0;
            let sumA = 0;
            for (let ky = 0; ky < 4; ky++) {
                const sy = dy * 4 + ky;
                for (let kx = 0; kx < 4; kx++) {
                    const sx = dx * 4 + kx;
                    const sOff = (sy * srcWidth + sx) * 4;
                    const a = src[sOff + 3] ?? 0;
                    if (a > 0) {
                        sumR += (src[sOff] ?? 0) * a;
                        sumG += (src[sOff + 1] ?? 0) * a;
                        sumB += (src[sOff + 2] ?? 0) * a;
                        sumA += a;
                    }
                }
            }
            const dOff = (dy * dstW + dx) * 4;
            if (sumA > 0) {
                out[dOff] = Math.round(sumR / sumA);
                out[dOff + 1] = Math.round(sumG / sumA);
                out[dOff + 2] = Math.round(sumB / sumA);
                out[dOff + 3] = Math.round(sumA / 16);
            }
        }
    }
    return out;
}

function extractKeyItemIcon(fsView: CcDiscFs, id: string, code: number): AssetOutput {
    const recIndex = KEY_ITEM_BASE_RECORD + code;
    const raw = fsView.readRecord(recIndex);
    if (!raw) {
        throw new Error(`Chrono Cross Key Item TIM record ${recIndex} (${id}) missing on disc`);
    }
    const tim = decodePsxTim(maybeDecompressSszl(raw));
    if (tim.width !== 256 || tim.height !== 256) {
        throw new Error(
            `expected 256x256 Key Item TIM at record ${recIndex}, got ${tim.width}x${tim.height}`,
        );
    }
    const downsampled = downsample4xRgba(tim.pixels, 256, 256);
    return psxIconOutput(id, downsampled, ICON_SIZE, ICON_SIZE, 1);
}

export function extractCcIcons(fsView: CcDiscFs): AssetOutput[] {
    const outputs: AssetOutput[] = [];
    for (const ch of CC_CHARACTERS) {
        outputs.push(extractPortraitIcon(fsView, ch.id, ch.slot, ch.faceTop));
    }
    outputs.push(extractPortraitIcon(fsView, LYNX_SPEC.id, LYNX_MODEL_ID, LYNX_SPEC.faceTop));
    for (const keyItem of CC_KEY_ITEMS) {
        outputs.push(extractKeyItemIcon(fsView, keyItem.id, keyItem.code));
    }
    return outputs;
}
