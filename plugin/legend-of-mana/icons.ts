/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import type { AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { psxBgr555ToRgba, psxIconOutput } from '../psx-tim.js';
import { decompressLomStream } from './decompress.js';
import { LOM_ARTIFACTS, LOM_MANA_SPIRITS } from './items.js';

/*
 * Extracts lossless WebP icons directly from the player's Legend of Mana US disc (`SLUS-01013`):
 * - All 26 full-colour 8bpp painted Artifact icons (`WM/WMAP/WM1.TIM` + `WM/WMAP/WM2.TIM` CLUT +
 *   `BIN/WMAP.BIN` `g_wmap_artifact_images` `<4H>` rectangles at `0x7C4F4`), centred on a `48x48`
 *   transparent canvas (`96x96` lossless WebP via `psxIconOutput`).
 * - All 8 Mana Spirit icons (`0x35..0x3C`) and 3 clean UI tab symbols (`lom_icon_sword` = `0x46`,
 *   `lom_icon_heart` = `0x33`, `lom_icon_sunburst` = `0x69`) from `BIN/MENU.BIN` (`g_menu_tim` at
 *   `0x20260`, sprite rects at `0xFBF4`, palette codes at `0xFDB8`).
 */

const WMAP_ARTIFACT_TABLE_OFF = 0x7c4f4;
const WMAP_ARTIFACT_STRIDE = 24;
const WM1_HEADER_BYTES = 20;
const WM1_STRIDE_HALFWORDS = 320;
const WM1_ARTIFACT_X_HALFWORDS = 192; // VRAM x = 896 - 704 = 192 halfwords
const WM2_CLUT_OFFSET = 20 + 255 * 320 * 2; // 163,220 (256 * u16 BGR555)
const ARTIFACT_CANVAS = 48;

const MENU_SPRITE_DEFS_OFF = 0x0fbf4;
const MENU_CLUT_CODES_OFF = 0x0fdb8;
const MENU_CLUT_LOW_OFF = 0x20280; // palettes 0x00..0x0F (16 * 32 B)
const MENU_PIXELS_OFF = 0x2048c; // 256x256 4bpp (128 bytes/row)
const MENU_CLUT_HIGH_OFF = 0x2848c; // palettes 0x10..0x1F (16 * 32 B)
const MENU_CANVAS = 16;

const TAB_MENU_ICONS: ReadonlyArray<{ readonly id: string; readonly menuIdx: number }> = [
    { id: 'lom_icon_sword', menuIdx: 0x46 },
    { id: 'lom_icon_heart', menuIdx: 0x33 },
    { id: 'lom_icon_sunburst', menuIdx: 0x69 },
];

function readDiscFile(disc: PsxDisc, path: string): Uint8Array {
    const entry = disc.findFile(path);
    if (!entry || entry.size <= 0) {
        throw new Error(`${path} missing on Legend of Mana disc`);
    }
    return disc.readRange(entry.lba, entry.size);
}

function extractArtifactIcon(
    wm1: Uint8Array,
    clutRgba: Uint8Array,
    wmapView: DataView,
    landId: number,
    iconId: string,
): AssetOutput {
    const recOff = WMAP_ARTIFACT_TABLE_OFF + landId * WMAP_ARTIFACT_STRIDE;
    if (recOff + 8 > wmapView.byteLength) {
        throw new Error(`WMAP.BIN truncated reading artifact record for land ${landId}`);
    }
    const u = wmapView.getUint16(recOff, true);
    const v = wmapView.getUint16(recOff + 2, true);
    const w = wmapView.getUint16(recOff + 4, true);
    const h = wmapView.getUint16(recOff + 6, true);
    if (w <= 0 || h <= 0 || w > ARTIFACT_CANVAS || h > ARTIFACT_CANVAS) {
        throw new Error(`Invalid artifact sprite size ${w}x${h} for land ${landId}`);
    }

    const canvas = new Uint8Array(ARTIFACT_CANVAS * ARTIFACT_CANVAS * 4);
    const ox = Math.floor((ARTIFACT_CANVAS - w) / 2);
    const oy = Math.floor((ARTIFACT_CANVAS - h) / 2);

    for (let py = 0; py < h; py++) {
        const rowOff =
            WM1_HEADER_BYTES + ((v + py) * WM1_STRIDE_HALFWORDS + WM1_ARTIFACT_X_HALFWORDS) * 2;
        for (let px = 0; px < w; px++) {
            const cIdx = wm1[rowOff + u + px] ?? 0;
            if (cIdx === 0) continue;
            const dst = ((oy + py) * ARTIFACT_CANVAS + (ox + px)) * 4;
            canvas.set(clutRgba.subarray(cIdx * 4, cIdx * 4 + 4), dst);
        }
    }
    return psxIconOutput(iconId, canvas, ARTIFACT_CANVAS, ARTIFACT_CANVAS, 2);
}

function extractMenuIcon(menu: Uint8Array, menuIdx: number, iconId: string): AssetOutput {
    const defOff = MENU_SPRITE_DEFS_OFF + menuIdx * 4;
    if (defOff + 4 > menu.length || MENU_CLUT_HIGH_OFF + 512 > menu.length) {
        throw new Error(`MENU.BIN truncated reading icon 0x${menuIdx.toString(16)}`);
    }
    const u = menu[defOff] ?? 0;
    const v = menu[defOff + 1] ?? 0;
    const w = Math.min(MENU_CANVAS, menu[defOff + 2] ?? 0);
    const h = Math.min(MENU_CANVAS, menu[defOff + 3] ?? 0);
    const palCode = (menu[MENU_CLUT_CODES_OFF + menuIdx] ?? 0) & 0x1f;
    const palOff =
        palCode < 16
            ? MENU_CLUT_LOW_OFF + palCode * 32
            : MENU_CLUT_HIGH_OFF + (palCode - 16) * 32;
    const palette = psxBgr555ToRgba(menu.subarray(palOff, palOff + 32));

    const canvas = new Uint8Array(MENU_CANVAS * MENU_CANVAS * 4);
    const ox = Math.floor((MENU_CANVAS - w) / 2);
    const oy = Math.floor((MENU_CANVAS - h) / 2);

    for (let py = 0; py < h; py++) {
        const rowOff = MENU_PIXELS_OFF + (v + py) * 128;
        for (let px = 0; px < w; px++) {
            const sx = u + px;
            const b = menu[rowOff + (sx >>> 1)] ?? 0;
            const cIdx = (sx & 1) === 0 ? b & 0x0f : (b >>> 4) & 0x0f;
            if (cIdx === 0) continue;
            const dst = ((oy + py) * MENU_CANVAS + (ox + px)) * 4;
            canvas.set(palette.subarray(cIdx * 4, cIdx * 4 + 4), dst);
        }
    }
    return psxIconOutput(iconId, canvas, MENU_CANVAS, MENU_CANVAS, 4);
}

export function extractLomIcons(disc: PsxDisc): AssetOutput[] {
    const wmap = decompressLomStream(readDiscFile(disc, 'BIN/WMAP.BIN'));
    const menu = decompressLomStream(readDiscFile(disc, 'BIN/MENU.BIN'));
    const wm1 = decompressLomStream(readDiscFile(disc, 'WM/WMAP/WM1.TIM'));
    const wm2 = decompressLomStream(readDiscFile(disc, 'WM/WMAP/WM2.TIM'));
    if (WM2_CLUT_OFFSET + 512 > wm2.length) {
        throw new Error('WM/WMAP/WM2.TIM truncated before 256-colour artifact CLUT');
    }

    const clut256 = psxBgr555ToRgba(wm2.subarray(WM2_CLUT_OFFSET, WM2_CLUT_OFFSET + 512));
    const wmapView = new DataView(wmap.buffer, wmap.byteOffset, wmap.byteLength);

    const out: AssetOutput[] = [];
    for (const artifact of LOM_ARTIFACTS) {
        out.push(extractArtifactIcon(wm1, clut256, wmapView, artifact.landId, artifact.iconId));
    }
    for (const spirit of LOM_MANA_SPIRITS) {
        out.push(extractMenuIcon(menu, spirit.menuIconIndex, spirit.iconId));
    }
    for (const tabIcon of TAB_MENU_ICONS) {
        out.push(extractMenuIcon(menu, tabIcon.menuIdx, tabIcon.id));
    }
    return out;
}
