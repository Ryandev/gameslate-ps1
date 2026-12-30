/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import type { AssetOutput } from '@mabelguide/sdk';
import { decodePsxTim, psxIconOutput } from '../psx-tim.js';
import {
    XG_DISC_DIRS,
    decompressXgLzss,
    splitXgArchive,
    type XgDiscFs,
} from './addresses.js';

/*
 * Lossless WebP ROM icon extraction for Xenogears (identical on US Disc 1 & Disc 2):
 * - 11 `48x48` 8bpp Character Status Portraits (`Dir 0x10 File 1 sub[4]`, stride `0xB20` B)
 * - 11 `24x24` 8bpp Mini-Portraits (`Dir 0x10 File 1 sub[1][18..28]`)
 * - 4 Menu & Field HUD TIM icons (`Dir 0x10 File 1 sub[1][0,1,2,31]` + `Dir 4 File 167 [0,3]`
 *   Field Compass Ring & Compass Rose)
 */

const PORTRAIT_TIM_STRIDE = 0x0b20;

const PORTRAIT_IDS: ReadonlyArray<readonly [number, string]> = [
    [0, 'icon_fei'],
    [1, 'icon_elly'],
    [2, 'icon_citan'],
    [3, 'icon_bart'],
    [4, 'icon_billy'],
    [5, 'icon_rico'],
    [6, 'icon_emeralda'],
    [7, 'icon_chuchu'],
    [8, 'icon_maria'],
    [9, 'icon_citan_sword'],
    [10, 'icon_emeralda_adult'],
];

const MINI_PORTRAIT_IDS: ReadonlyArray<readonly [number, string]> = [
    [18, 'icon_mini_0'],
    [19, 'icon_mini_1'],
    [20, 'icon_mini_2'],
    [21, 'icon_mini_3'],
    [22, 'icon_mini_4'],
    [23, 'icon_mini_5'],
    [24, 'icon_mini_6'],
    [25, 'icon_mini_7'],
    [26, 'icon_mini_8'],
    [27, 'icon_mini_9'],
    [28, 'icon_mini_10'],
];

const UI_SUB1_ICONS: ReadonlyArray<readonly [number, string]> = [
    [0, 'icon_menu_cursor'],
    [1, 'icon_equip_badge_a'],
    [2, 'icon_equip_badge_b'],
    [31, 'icon_zohar_emblem'],
];

export const XG_ICON_COUNT = PORTRAIT_IDS.length + MINI_PORTRAIT_IDS.length + UI_SUB1_ICONS.length + 2;

function timSliceToIcon(id: string, timBytes: Uint8Array): AssetOutput {
    const decoded = decodePsxTim(timBytes);
    return psxIconOutput(id, decoded.pixels, decoded.width, decoded.height);
}

export function extractXgIcons(xgFs: XgDiscFs): AssetOutput[] {
    const menuArchive = xgFs.readFile(XG_DISC_DIRS.menuUi, 1);
    if (!menuArchive) {
        throw new Error('Xenogears Dir 0x10 File 1 (menu graphics archive) missing from disc');
    }
    const menuSubs = splitXgArchive(menuArchive);
    const sub1Raw = menuSubs[1];
    const sub4Raw = menuSubs[4];
    if (!sub1Raw || !sub4Raw) {
        throw new Error('Xenogears Dir 0x10 File 1 is missing sub[1] or sub[4]');
    }

    const portraitsBuf = decompressXgLzss(sub4Raw);
    const uiTims = splitXgArchive(decompressXgLzss(sub1Raw));
    const outputs: AssetOutput[] = [];

    for (const [slot, iconId] of PORTRAIT_IDS) {
        const start = slot * PORTRAIT_TIM_STRIDE;
        const end = Math.min(portraitsBuf.byteLength, start + PORTRAIT_TIM_STRIDE);
        if (start + 64 > portraitsBuf.byteLength) {
            throw new Error(`Xenogears portrait slot ${slot} truncated`);
        }
        outputs.push(timSliceToIcon(iconId, portraitsBuf.subarray(start, end)));
    }

    for (const [timIdx, iconId] of MINI_PORTRAIT_IDS) {
        const tim = uiTims[timIdx];
        if (!tim) throw new Error(`Xenogears UI TIM sub[1][${timIdx}] missing`);
        outputs.push(timSliceToIcon(iconId, tim));
    }

    for (const [timIdx, iconId] of UI_SUB1_ICONS) {
        const tim = uiTims[timIdx];
        if (!tim) throw new Error(`Xenogears UI TIM sub[1][${timIdx}] missing`);
        outputs.push(timSliceToIcon(iconId, tim));
    }

    const compassRaw = xgFs.readFile(XG_DISC_DIRS.field, 167);
    if (!compassRaw) {
        throw new Error('Xenogears Dir 4 File 167 (Field Compass TIM bundle) missing from disc');
    }
    const compassTims = splitXgArchive(compassRaw);
    if (!compassTims[0] || !compassTims[3]) {
        throw new Error('Xenogears Compass TIM bundle truncated');
    }
    outputs.push(timSliceToIcon('icon_compass_ring', compassTims[0]));
    outputs.push(timSliceToIcon('icon_compass_rose', compassTims[3]));

    return outputs;
}
