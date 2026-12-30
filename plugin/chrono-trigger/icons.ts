import type { AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { cropRgba, decodePsxTim, psxIconOutput } from '../psx-tim.js';
import { CT_DISC_FILES, CT_DISC_OFFSETS } from './addresses.js';
import { CT_CHARACTERS } from './items.js';

/*
 * Lossless WebP HUD icons extracted locally from the player's Chrono Trigger US PS1 disc:
 * `IMAI/PICCHARA.BIN` (`0..6` * `0x40800` B), 7 uncompressed 8bpp character portraits
 * (`Crono, Marle, Lucca, Robo, Frog, Ayla, Magus`), cropped around the upper portrait square and
 * box-downsampled to `64x64`. The disc has no picture of an item, only a sign for its kind (PICS-01).
 */

const PORTRAIT_OUT_PX = 64;

function downsampleBoxRgba(
    src: Uint8Array,
    srcW: number,
    srcH: number,
    dstSize: number,
): Uint8Array {
    const out = new Uint8Array(dstSize * dstSize * 4);
    for (let dy = 0; dy < dstSize; dy++) {
        const y0 = Math.floor((dy * srcH) / dstSize);
        const y1 = Math.max(y0 + 1, Math.floor(((dy + 1) * srcH) / dstSize));
        for (let dx = 0; dx < dstSize; dx++) {
            const x0 = Math.floor((dx * srcW) / dstSize);
            const x1 = Math.max(x0 + 1, Math.floor(((dx + 1) * srcW) / dstSize));
            let r = 0;
            let g = 0;
            let b = 0;
            let a = 0;
            let opaque = 0;
            let total = 0;
            for (let sy = y0; sy < y1; sy++) {
                for (let sx = x0; sx < x1; sx++) {
                    const o = (sy * srcW + sx) * 4;
                    const alpha = src[o + 3] ?? 0;
                    total++;
                    a += alpha;
                    if (alpha > 0) {
                        r += src[o] ?? 0;
                        g += src[o + 1] ?? 0;
                        b += src[o + 2] ?? 0;
                        opaque++;
                    }
                }
            }
            const dst = (dy * dstSize + dx) * 4;
            if (opaque > 0) {
                out[dst] = Math.round(r / opaque);
                out[dst + 1] = Math.round(g / opaque);
                out[dst + 2] = Math.round(b / opaque);
                out[dst + 3] = Math.round(a / Math.max(1, total));
            }
        }
    }
    return out;
}

export function extractCtIcons(disc: PsxDisc): AssetOutput[] {
    const outputs: AssetOutput[] = [];

    const picEntry = disc.findFile(CT_DISC_FILES.PICCHARA_BIN);
    if (!picEntry) {
        throw new Error(`Chrono Trigger disc is missing ${CT_DISC_FILES.PICCHARA_BIN}`);
    }
    for (const ch of CT_CHARACTERS) {
        const byteOff = ch.charIndex * CT_DISC_OFFSETS.piccharaStrideBytes;
        const rawTim = disc.readRange(
            picEntry.lba,
            CT_DISC_OFFSETS.piccharaStrideBytes,
            byteOff,
        );
        const tim = decodePsxTim(rawTim, 0);
        const side = Math.min(tim.width, Math.min(tim.height, 256));
        const cropX = Math.floor((tim.width - side) / 2);
        const cropY = Math.min(12, Math.max(0, tim.height - side));
        const square = cropRgba(tim.pixels, tim.width, tim.height, cropX, cropY, side, side);
        const scaled = downsampleBoxRgba(square, side, side, PORTRAIT_OUT_PX);
        outputs.push(psxIconOutput(ch.iconId, scaled, PORTRAIT_OUT_PX, PORTRAIT_OUT_PX, 1));
    }

    return outputs;
}
