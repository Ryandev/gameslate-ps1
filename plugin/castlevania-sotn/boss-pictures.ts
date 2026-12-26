import { extent, guard } from '@gameslate/sdk';
import { psx4bppToRgba } from '../psx-tim.js';
import type { SotnPicture } from './pictures.js';

/*
 * Two bosses whose Enemy List page doesn't show, small, who they are (SOTN-24): the Doppleganger
 * dashes with after-images behind him and reads as a beast, and Olrox stands at the end of a row of
 * his own. Read from the player's disc at build time, never committed.
 */

/** The Doppleganger's fight, his sprites and colours in it (`config/assets.us.yaml`, us BO4). */
export const SOTN_DOUBLE_PATH = 'BOSS/BO4/BO4.BIN';
const OVERLAY_VRAM = 0x80180000;
/* `doppleganger_sprites`: a pointer a sprite, to its width, height and pivot, then 4-bit pixels */
const SPRITES_OFF = 0x435c;
const SPRITE_HEADER_BYTES = 4;
/* `D_us_801B0A78`: a pointer a frame, to the sprite it shows (the top bit is a flag) and where */
const FRAMES_OFF = 0x30a78;
const SPRITE_MASK = 0x7fff;
/* the first frame of him standing (`doppleganger_anim.c`, the loop of 0x13 to 0x18) */
const STANDING_FRAME = 0x13;
/* the first row of `D_us_801AC288`, the colours he's drawn in */
const COLOURS_OFF = 0x2c288;
const COLOURS_BYTES = 32;

/** The Doppleganger standing, drawn from his own fight's sprites. */
export function readSotnStandingDouble(bo4: Uint8Array): SotnPicture {
    const view = new DataView(bo4.buffer, bo4.byteOffset, bo4.byteLength);
    const pointed = (table: number, index: number): number => {
        const at = view.getUint32(table + index * 4, true) - OVERLAY_VRAM;
        guard(at > 0 && at + SPRITE_HEADER_BYTES <= bo4.length, `${SOTN_DOUBLE_PATH}: a pointer out of the file`);
        return at;
    };
    const sprite = pointed(SPRITES_OFF, view.getUint16(pointed(FRAMES_OFF, STANDING_FRAME), true) & SPRITE_MASK);
    const width = view.getUint8(sprite);
    const height = view.getUint8(sprite + 1);
    guard(width > 0 && height > 0, `${SOTN_DOUBLE_PATH}: the standing sprite is empty`);
    const colours = bo4.subarray(COLOURS_OFF, COLOURS_OFF + COLOURS_BYTES);
    return { width, height, pixels: psx4bppToRgba(bo4.subarray(sprite + SPRITE_HEADER_BYTES), colours, width, height) };
}

/* An after-image is violet: far more blue than red, and less green than red. */
const isViolet = (r: number, g: number, b: number): boolean => b * 5 >= r * 9 && (g < r || g === 0);
/* the dark both he and his after-images have, of 255: his coat's lining and the leg behind */
const SHARED_DARK_MAX = 0x27;

/**
 * Olrox's page without the after-images: what isn't violet is his, with the dark that lies between two
 * pixels of his in a row, then in a column; of that, the largest joined piece, cut to its box.
 */
export function withoutAfterImages({ width, height, pixels }: SotnPicture): SotnPicture {
    const his = new Uint8Array(width * height);
    const shared = new Uint8Array(width * height);
    for (let i = 0; i < his.length; i++) {
        const [r = 0, g = 0, b = 0, a = 0] = pixels.subarray(i * 4, i * 4 + 4);
        if (a === 0) continue;
        if (!isViolet(r, g, b)) his[i] = 1;
        if (Math.max(r, g, b) <= SHARED_DARK_MAX) shared[i] = 1;
    }
    const lines = (count: number, length: number, at: (line: number, step: number) => number) => {
        for (let line = 0; line < count; line++) {
            const cells = Array.from({ length }, (_, step) => at(line, step));
            const first = cells.findIndex(i => his[i] === 1);
            const last = cells.reduce((found, i, step) => (his[i] === 1 ? step : found), -1);
            for (const i of first < 0 ? [] : cells.slice(first, last)) if (shared[i] === 1) his[i] = 1;
        }
    };
    lines(height, width, (y, x) => y * width + x);
    lines(width, height, (x, y) => y * width + x);
    const kept = largestPiece(his, width);
    guard(kept.length > 0, 'the picture is all after-images');
    return cutTo(kept, { width, pixels });
}

/* the most cells of `cells` joined side to side or up and down, by index */
function largestPiece(cells: Uint8Array, width: number): number[] {
    const left = Uint8Array.from(cells);
    let best: number[] = [];
    for (let start = 0; start < left.length; start++) {
        if (left[start] !== 1) continue;
        left[start] = 0;
        const piece = [start];
        for (let n = 0; n < piece.length; n++) {
            const i = piece[n] ?? start;
            const x = i % width;
            for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
                if (left[next] !== 1) continue;
                left[next] = 0;
                piece.push(next);
            }
        }
        if (piece.length > best.length) best = piece;
    }
    return best;
}

function cutTo(kept: readonly number[], from: { width: number; pixels: Uint8Array }): SotnPicture {
    const xs = kept.map(i => i % from.width);
    const ys = kept.map(i => Math.floor(i / from.width));
    const { min: left, max: right } = extent(xs, 'the figure from side to side');
    const { min: top, max: bottom } = extent(ys, 'the figure from top to bottom');
    const width = right - left + 1;
    const height = bottom - top + 1;
    const pixels = new Uint8Array(width * height * 4);
    kept.forEach((i, n) => {
        const to = ((ys[n] ?? 0) - top) * width + (xs[n] ?? 0) - left;
        pixels.set(from.pixels.subarray(i * 4, i * 4 + 4), to * 4);
    });
    return { width, height, pixels };
}
