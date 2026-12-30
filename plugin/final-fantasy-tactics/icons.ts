import type { AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { psxBgr555ToRgba, psxIconOutput } from '../psx-tim.js';
import { FFT_EXE_ITEM_PRIMARY_DATA_OFF, FFT_EXE_ITEM_PRIMARY_STRIDE } from './addresses.js';
import {
    FFT_LEGENDARY_ARMS,
    FFT_SCRIPTURES_AND_NOVELS,
    FFT_ZODIAC_STONES,
} from './items.js';

/*
 * Extracts lossless WebP icons directly from the player's Final Fantasy Tactics US disc
 * (`SCUS-94221`):
 * - All 13 Zodiac Stones (`Aries`..`Serpentarius`), `Germonik Scriptures`, and all 4 Sound Novels
 *   from `WORLD/WLDPIC.BIN` (uncompressed 8bpp PS1 TIM paintings, centered on a 96x96 canvas).
 * - All 14 Legendary & Progression Arms (`Excalibur`, `Chaos Blade`, `Save the Queen`, `Ragnarok`,
 *   `Materia Blade`, `Nagrarock`, `Chirijiraden`, `Masamune`, `Faith Rod`, `Perseus Bow`,
 *   `Javelin II`, `Escutcheon II`, `Genji Armor`, `Chantage`) from `EVENT/ITEM.BIN` (`256x256`
 *   4bpp sheet + 16 CLUTs at `+0x8000`) indexed by `SCUS_942.21 + 0x536b8`.
 */

const WLDPIC_CANVAS = 96;
const ITEM_ICON_SIZE = 16;
const ITEM_ICON_SCALE = 4;
const ITEM_SHEET_ROW_BYTES = 128; // 256 px @ 4bpp
const ITEM_CLUT_BASE_OFF = 0x8000;
const PAL16_BYTES = 32;

function extractWldpicTimIcon(
    disc: PsxDisc,
    wldpicLba: number,
    sectorOffset: number,
    iconId: string,
): AssetOutput {
    /* Each 8bpp TIM in WLDPIC.BIN fits within 5 sectors (10,240 B) */
    const raw = disc.readRange(wldpicLba + sectorOffset, 5 * 2048);
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const magic = view.getUint32(0, true);
    const flags = view.getUint32(4, true);
    if (magic !== 0x10 || (flags & 0x0b) !== 0x09) {
        throw new Error(`WLDPIC.BIN +${sectorOffset} is not an 8bpp CLUT PS1 TIM (0x${magic.toString(16)}/0x${flags.toString(16)})`);
    }
    const clutBlockLen = view.getUint32(8, true);
    const clutColors = raw.subarray(20, 20 + 256 * 2);
    const clutRgba = psxBgr555ToRgba(clutColors);

    const pixHdrOff = 8 + clutBlockLen;
    const wHalfwords = view.getUint16(pixHdrOff + 8, true);
    const h = view.getUint16(pixHdrOff + 10, true);
    const w = wHalfwords * 2;
    const pixOff = pixHdrOff + 12;

    if (w <= 0 || h <= 0 || w > WLDPIC_CANVAS || h > WLDPIC_CANVAS || pixOff + w * h > raw.length) {
        throw new Error(`Invalid WLDPIC TIM dimensions ${w}x${h} for ${iconId}`);
    }

    const canvas = new Uint8Array(WLDPIC_CANVAS * WLDPIC_CANVAS * 4);
    const ox = Math.floor((WLDPIC_CANVAS - w) / 2);
    const oy = Math.floor((WLDPIC_CANVAS - h) / 2);

    for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
            const cIdx = raw[pixOff + py * w + px] ?? 0;
            if (cIdx === 0) continue;
            const a = clutRgba[cIdx * 4 + 3] ?? 0;
            if (a === 0) continue;
            const dst = ((oy + py) * WLDPIC_CANVAS + (ox + px)) * 4;
            canvas.set(clutRgba.subarray(cIdx * 4, cIdx * 4 + 4), dst);
        }
    }

    return psxIconOutput(iconId, canvas, WLDPIC_CANVAS, WLDPIC_CANVAS, 1);
}

function extractItemSheetIcon(
    exeBytes: Uint8Array,
    itemBin: Uint8Array,
    itemId: number,
    iconId: string,
): AssetOutput {
    const recOff = FFT_EXE_ITEM_PRIMARY_DATA_OFF + itemId * FFT_EXE_ITEM_PRIMARY_STRIDE;
    if (recOff + 2 > exeBytes.length) {
        throw new Error(`SCUS_942.21 truncated reading item ${itemId} icon metadata`);
    }
    const palIdx = (exeBytes[recOff] ?? 0) & 0x0f;
    const spriteIdx = exeBytes[recOff + 1] ?? 0;
    const u0 = (spriteIdx % 15) * ITEM_ICON_SIZE;
    const v0 = Math.floor(spriteIdx / 15) * ITEM_ICON_SIZE + 32;
    const palOff = ITEM_CLUT_BASE_OFF + palIdx * PAL16_BYTES;
    if (palOff + PAL16_BYTES > itemBin.length || (v0 + ITEM_ICON_SIZE) * ITEM_SHEET_ROW_BYTES > ITEM_CLUT_BASE_OFF) {
        throw new Error(`EVENT/ITEM.BIN out of bounds for item ${itemId} (sprite ${spriteIdx})`);
    }
    const palRgba = psxBgr555ToRgba(itemBin.subarray(palOff, palOff + PAL16_BYTES));
    const rgba = new Uint8Array(ITEM_ICON_SIZE * ITEM_ICON_SIZE * 4);

    for (let py = 0; py < ITEM_ICON_SIZE; py++) {
        const rowOff = (v0 + py) * ITEM_SHEET_ROW_BYTES;
        for (let px = 0; px < ITEM_ICON_SIZE; px++) {
            const sx = u0 + px;
            const b = itemBin[rowOff + (sx >>> 1)] ?? 0;
            const cIdx = (sx & 1) === 0 ? b & 0x0f : (b >>> 4) & 0x0f;
            if (cIdx === 0) continue;
            const dst = (py * ITEM_ICON_SIZE + px) * 4;
            rgba.set(palRgba.subarray(cIdx * 4, cIdx * 4 + 4), dst);
        }
    }

    return psxIconOutput(iconId, rgba, ITEM_ICON_SIZE, ITEM_ICON_SIZE, ITEM_ICON_SCALE);
}

export function extractFftIcons(disc: PsxDisc): AssetOutput[] {
    const wldpicEntry = disc.findFile('WORLD/WLDPIC.BIN');
    if (!wldpicEntry || wldpicEntry.size <= 0) {
        throw new Error('WORLD/WLDPIC.BIN missing on Final Fantasy Tactics disc');
    }
    const itemEntry = disc.findFile('EVENT/ITEM.BIN');
    if (!itemEntry || itemEntry.size < ITEM_CLUT_BASE_OFF + 16 * PAL16_BYTES) {
        throw new Error('EVENT/ITEM.BIN missing on Final Fantasy Tactics disc');
    }
    const itemBin = disc.readRange(itemEntry.lba, itemEntry.size);

    const outputs: AssetOutput[] = [];
    for (const stone of FFT_ZODIAC_STONES) {
        outputs.push(
            extractWldpicTimIcon(disc, wldpicEntry.lba, stone.wldpicSectorOffset, stone.iconId),
        );
    }
    for (const doc of FFT_SCRIPTURES_AND_NOVELS) {
        outputs.push(
            extractWldpicTimIcon(disc, wldpicEntry.lba, doc.wldpicSectorOffset, doc.iconId),
        );
    }
    for (const arm of FFT_LEGENDARY_ARMS) {
        outputs.push(extractItemSheetIcon(disc.exe.bytes, itemBin, arm.itemId, arm.iconId));
    }
    return outputs;
}
