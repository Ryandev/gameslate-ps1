import type { AssetOutput } from '@gameslate/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { cropRgba, decodePsxTim, psxIconOutput } from '../psx-tim.js';
import { CT_DISC_FILES, CT_DISC_OFFSETS } from './addresses.js';
import { CT_CHARACTERS } from './items.js';

/*
 * Lossless WebP HUD icons extracted locally from the player's Chrono Trigger US PS1 disc:
 * 1. `IMAI/PICCHARA.BIN` (`0..6` * `0x40800` B): 7 uncompressed 8bpp character portraits
 *    (`Crono, Marle, Lucca, Robo, Frog, Ayla, Magus`), cropped around the upper portrait square
 *    and box-downsampled to `64x64`.
 * 2. `IMAI/FONT8.TIM` (`120x108` 8bpp proportional menu font): 12x12 equipment, item, and magic
 *    glyphs in cells `73..83` (`4x` nearest-neighbour scaled to `48x48`).
 */

const PORTRAIT_OUT_PX = 64;

interface Font8GlyphCrop {
    readonly id: string;
    readonly cell: number;
}

const FONT8_GLYPHS: readonly Font8GlyphCrop[] = [
    { id: 'ct_icon_star', cell: 73 },
    { id: 'ct_icon_broadsword', cell: 74 },
    { id: 'ct_icon_bow', cell: 75 },
    { id: 'ct_icon_katana', cell: 76 },
    { id: 'ct_icon_scythe', cell: 77 },
    { id: 'ct_icon_gun', cell: 78 },
    { id: 'ct_icon_arm', cell: 79 },
    { id: 'ct_icon_fist', cell: 79 },
    { id: 'ct_icon_helm', cell: 80 },
    { id: 'ct_icon_armor', cell: 81 },
    { id: 'ct_icon_accessory', cell: 82 },
    { id: 'ct_icon_consumable', cell: 83 },
];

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

    const fontEntry = disc.findFile(CT_DISC_FILES.FONT8_TIM);
    if (!fontEntry) {
        throw new Error(`Chrono Trigger disc is missing ${CT_DISC_FILES.FONT8_TIM}`);
    }
    const fontTim = decodePsxTim(disc.readRange(fontEntry.lba, fontEntry.size), 0);
    for (const g of FONT8_GLYPHS) {
        const row = Math.floor(g.cell / 10);
        const col = g.cell % 10;
        const cellRgba = cropRgba(
            fontTim.pixels,
            fontTim.width,
            fontTim.height,
            col * 12,
            row * 12,
            12,
            12,
        );
        outputs.push(psxIconOutput(g.id, cellRgba, 12, 12, 4));
    }

    return outputs;
}
