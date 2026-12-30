import type { AssetOutput } from '@mabelguide/sdk';
import { psxBgr555ToRgba } from '../psx-tim.js';
import {
    SOTN_TITLE_CLUT_X,
    SOTN_TITLE_CLUT_Y,
    SOTN_TITLE_LOGO_HEIGHT,
    SOTN_TITLE_LOGO_WIDTH,
    SOTN_TITLE_LOGO_X,
} from './addresses.js';
import type { SotnPicture } from './pictures.js';
import { sotnChrVram, sotnVramWord } from './render.js';

/*
 * The title screen's "Castlevania: Symphony of the Night" logo, read from the player's
 * `BIN/F_TITLE0.BIN` at asset-build time for the header (`theme.logo`), never committed
 * (data-licensing.md). Clear where the game's own colour is 0x0000, which the console draws as
 * nothing; cut to the drawn part.
 */

export const SOTN_LOGO_ICON_ID = 'sotn_title_logo';

const PIXELS_PER_WORD = 2;
const CLUT_COLOURS = 0x100;

/** The logo as the title screen draws it, cut to its drawn pixels; throws when none is drawn. */
export function readSotnTitleLogo(title: Uint8Array): SotnPicture {
    const vram = sotnChrVram(title);
    const clut = new Uint8Array(CLUT_COLOURS * 2);
    const clutView = new DataView(clut.buffer);
    for (let i = 0; i < CLUT_COLOURS; i++)
        clutView.setUint16(i * 2, sotnVramWord(vram, SOTN_TITLE_CLUT_X + i, SOTN_TITLE_CLUT_Y), true);
    const colours = psxBgr555ToRgba(clut);
    const width = SOTN_TITLE_LOGO_WIDTH;
    const height = SOTN_TITLE_LOGO_HEIGHT;
    const index = (u: number, v: number): number =>
        (sotnVramWord(vram, SOTN_TITLE_LOGO_X + Math.floor(u / PIXELS_PER_WORD), v) >> ((u % PIXELS_PER_WORD) * 8)) & 0xff;
    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let v = 0; v < height; v++) {
        for (let u = 0; u < width; u++) {
            if ((colours[index(u, v) * 4 + 3] ?? 0) === 0) continue;
            left = Math.min(left, u);
            right = Math.max(right, u);
            top = Math.min(top, v);
            bottom = Math.max(bottom, v);
        }
    }
    if (right < 0) throw new RangeError('the title logo draws no pixel: F_TITLE0.BIN read wrong');
    const w = right - left + 1;
    const h = bottom - top + 1;
    const pixels = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const c = index(left + x, top + y) * 4;
            pixels.set(colours.subarray(c, c + 4), (y * w + x) * 4);
        }
    }
    return { width: w, height: h, pixels };
}

/** The header's logo icon (`theme.logo`). */
export function sotnTitleLogoOutput(title: Uint8Array): AssetOutput {
    return {
        kind: 'image',
        id: SOTN_LOGO_ICON_ID,
        purpose: 'icon',
        encoding: { format: 'webp', lossless: true },
        ...readSotnTitleLogo(title),
    };
}
