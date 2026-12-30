import type { AssetOutput } from '@mabelguide/sdk';
import { psxBgr555ToRgba, psxIconOutput } from '../psx-tim.js';
import {
    SOTN_HEART_ICON_ID,
    SOTN_HUD_FRAME,
    SOTN_HUD_HEART_COLOUR,
    SOTN_HUD_OUTLINE_COLOUR,
    SOTN_HUD_TPAGE_X,
    SOTN_HUD_TPAGE_Y,
} from './addresses.js';
import { sotnGameVram, sotnVramWord } from './render.js';
import type { SotnPicture } from './pictures.js';

export { SOTN_HEART_ICON_ID };

/*
 * The heart the game's HUD draws beside the Hearts count (SOTN-39), read from the player's
 * `BIN/F_GAME.BIN` at asset-build time (addresses.ts, `SOTN_HUD_FRAME`), never committed
 * (data-licensing.md): the frame's red patch and the dark outline touching it, the rest clear.
 */


const CLUT_COLOURS = 16;
const PIXELS_PER_WORD = 4;
const BITS_PER_PIXEL = 4;
/* the heart is about 8 pixels a side: drawn 8x, about the 64 px of the other icons */
const ICON_SCALE = 8;
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The HUD frame's colour index at (`x`, `y`) of the frame. */
function frameIndex(vram: Uint16Array, x: number, y: number): number {
    const u = SOTN_HUD_FRAME.u + x;
    const word = sotnVramWord(vram, SOTN_HUD_TPAGE_X + Math.floor(u / PIXELS_PER_WORD), SOTN_HUD_TPAGE_Y + SOTN_HUD_FRAME.v + y);
    return (word >> ((u % PIXELS_PER_WORD) * BITS_PER_PIXEL)) & 0xf;
}

/**
 * The HUD's heart, cut to its outline, with where its cut starts in the frame (`frameX`, `frameY`);
 * throws unless the frame has exactly one red patch.
 */
export function readSotnHudHeart(gameChr: Uint8Array): SotnPicture & { frameX: number; frameY: number } {
    const vram = sotnGameVram(gameChr);
    const { width: fw, height: fh } = SOTN_HUD_FRAME;
    const index = (x: number, y: number): number =>
        x < 0 || y < 0 || x >= fw || y >= fh ? -1 : frameIndex(vram, x, y);
    const red: Array<[number, number]> = [];
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (index(x, y) === SOTN_HUD_HEART_COLOUR) red.push([x, y]);
    if (red.length === 0) throw new RangeError('the HUD frame has no red: F_GAME.BIN read wrong');
    /* one patch: every red pixel reached from the first through red neighbours */
    const key = (x: number, y: number) => y * fw + x;
    const redKeys = new Set(red.map(([x, y]) => key(x, y)));
    /* off the frame is never red: a key past a row's end would name the next row's first pixel */
    const isRed = (x: number, y: number) => x >= 0 && y >= 0 && x < fw && y < fh && redKeys.has(key(x, y));
    const [first] = red;
    const seen = new Set<number>();
    const stack = first ? [first] : [];
    for (let at = stack.pop(); at; at = stack.pop()) {
        const [x, y] = at;
        if (seen.has(key(x, y)) || !isRed(x, y)) continue;
        seen.add(key(x, y));
        for (const [dx, dy] of NEIGHBOURS) stack.push([x + dx, y + dy]);
    }
    if (seen.size !== red.length) throw new RangeError('the HUD frame has more than one red patch: not the heart');
    const near = (x: number, y: number) =>
        NEIGHBOURS.some(([dx, dy]) => isRed(x + dx, y + dy));
    const drawn = (x: number, y: number) =>
        index(x, y) === SOTN_HUD_HEART_COLOUR || (index(x, y) === SOTN_HUD_OUTLINE_COLOUR && near(x, y));
    let minX: number = fw;
    let minY: number = fh;
    let maxX = -1;
    let maxY = -1;
    for (const [x, y] of red) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
    }
    /* a pixel round the red for its outline */
    const left = minX - 1;
    const top = minY - 1;
    const w = maxX - minX + 3;
    const h = maxY - minY + 3;
    const clut = new Uint8Array(CLUT_COLOURS * 2);
    const clutView = new DataView(clut.buffer);
    for (let i = 0; i < CLUT_COLOURS; i++)
        clutView.setUint16(i * 2, sotnVramWord(vram, SOTN_HUD_FRAME.clutX + i, SOTN_HUD_FRAME.clutY), true);
    const colours = psxBgr555ToRgba(clut);
    const pixels = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            if (!drawn(left + x, top + y)) continue;
            const c = index(left + x, top + y) * 4;
            pixels.set(colours.subarray(c, c + 4), (y * w + x) * 4);
        }
    return { width: w, height: h, pixels, frameX: left, frameY: top };
}

/** The Hearts counter's icon. */
export function sotnHudHeartOutput(gameChr: Uint8Array): AssetOutput {
    const heart = readSotnHudHeart(gameChr);
    return psxIconOutput(SOTN_HEART_ICON_ID, heart.pixels, heart.width, heart.height, ICON_SCALE);
}
