/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import type { AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { cropRgba, psx4bppToRgba, psxIconOutput } from '../psx-tim.js';

/*
 * Extracts Vagrant Story's 16x16 golden HUD & inventory category icons locally from the player's
 * own `SLUS-01040` disc (upscaled 4x nearest-neighbour to crisp 64x64 lossless WebP icons):
 * - `BATTLE/SYSTEM.DAT`: `ui_tex0` (`offsets[0] + 8`, `256x224` 4bpp) paired with its golden HUD
 *   palette `CLUT (976, 223)` stored in `font.table2` (`offsets[7] + 0xE000 + (223 - 66) * 128 + 32`).
 * - `MENU/MCDATA.BIN`: Ashley Riot's 16x16 4bpp Memory Card portrait (`palette 0` at `0x400`,
 *   `bitmap 0` at `0x4E0`).
 */

const UI_TEX0_WIDTH = 256;
const UI_TEX0_HEIGHT = 224;
const UI_TEX0_BYTES = (UI_TEX0_WIDTH / 2) * UI_TEX0_HEIGHT;
const TABLE2_OFFSET = 0xe000;
const CLUT_976_223_REL = (223 - 66) * 128 + (976 - 960) * 2;

const MCDATA_PAL0_OFFSET = 1024;
const MCDATA_BMP0_OFFSET = 1024 + 7 * 32;

const SYSTEM_DAT_CROPS: ReadonlyArray<{
    readonly id: string;
    readonly x: number;
    readonly y: number;
}> = [
    { id: 'vs_icon_key', x: 64, y: 96 },
    { id: 'vs_icon_sigil', x: 176, y: 112 },
    { id: 'vs_icon_rood', x: 240, y: 16 },
    { id: 'vs_icon_bag', x: 216, y: 128 },
    { id: 'vs_icon_blades', x: 120, y: 128 },
    { id: 'vs_icon_notice', x: 232, y: 128 },
    { id: 'vs_icon_eye', x: 208, y: 16 },
];

export function extractVsIcons(disc: PsxDisc): AssetOutput[] {
    const sysEntry = disc.findFile('BATTLE/SYSTEM.DAT');
    if (!sysEntry || sysEntry.size < 32) {
        throw new Error('BATTLE/SYSTEM.DAT missing on Vagrant Story disc');
    }
    const sysBytes = disc.readRange(sysEntry.lba, sysEntry.size);
    const sysView = new DataView(sysBytes.buffer, sysBytes.byteOffset, sysBytes.byteLength);
    const tex0Off = sysView.getUint32(0, true);
    const fontOff = sysView.getUint32(7 * 4, true);
    const clutOff = fontOff + TABLE2_OFFSET + CLUT_976_223_REL;

    if (
        tex0Off + 8 + UI_TEX0_BYTES > sysBytes.length ||
        clutOff + 32 > sysBytes.length
    ) {
        throw new Error('BATTLE/SYSTEM.DAT ui_tex0 or CLUT (976, 223) truncated');
    }

    const sheetRgba = psx4bppToRgba(
        sysBytes.subarray(tex0Off + 8, tex0Off + 8 + UI_TEX0_BYTES),
        sysBytes.subarray(clutOff, clutOff + 32),
        UI_TEX0_WIDTH,
        UI_TEX0_HEIGHT,
    );

    const outputs: AssetOutput[] = SYSTEM_DAT_CROPS.map(spec => {
        const tile = cropRgba(sheetRgba, UI_TEX0_WIDTH, UI_TEX0_HEIGHT, spec.x, spec.y, 16, 16);
        return psxIconOutput(spec.id, tile, 16, 16, 4);
    });

    const mcEntry = disc.findFile('MENU/MCDATA.BIN');
    if (!mcEntry || mcEntry.size < MCDATA_BMP0_OFFSET + 128) {
        throw new Error('MENU/MCDATA.BIN missing on Vagrant Story disc');
    }
    const mcBytes = disc.readRange(mcEntry.lba, mcEntry.size);
    const ashleyRgba = psx4bppToRgba(
        mcBytes.subarray(MCDATA_BMP0_OFFSET, MCDATA_BMP0_OFFSET + 128),
        mcBytes.subarray(MCDATA_PAL0_OFFSET, MCDATA_PAL0_OFFSET + 32),
        16,
        16,
    );
    outputs.push(psxIconOutput('vs_icon_ashley', ashleyRgba, 16, 16, 4));

    return outputs;
}
