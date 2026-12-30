import type { AssetOutput } from '@mabelguide/sdk';
import { psxBlend, type PsxVram } from '../psx-gpu.js';
import { cropRgba, psxBgr555ToRgba, psxIconOutput } from '../psx-tim.js';
import {
    SOTN_DRA_MAGIC_BAR_OFF,
    SOTN_DRA_SUBWPN_ICON_STRIDE,
    SOTN_DRA_SUBWPN_ICONS_OFF,
    SOTN_SCREEN_PICTURE_ID,
} from './addresses.js';
import { SOTN_CAMERA_DOWN } from './objects.js';
import { SOTN_SCREEN } from './on-screen-text.js';
import { sotnGameVram, sotnVramWord, type SotnImage } from './render.js';

/*
 * The picture of the game's own display for Ref's On screen page (SOTN-82), put together from the
 * player's disc at asset-build time, never committed (data-licensing.md): a screen of one of the
 * castle's rooms, and over it what the game draws there, each sprite where its code puts it:
 *
 * - top left, `DrawHud` and `DrawHudSubweapon` (sotn-decomp `dra/5F60C.c`): the ring with life in
 *   it, the frame, the magic bar, the hearts and the sub-weapon;
 * - the foot of the screen, `BottomCornerText` (`st/popup.h`): an item's name at the left, an
 *   enemy's at the right;
 * - a hit's number, `EntityDamageDisplay` (`st/entity_damage_display.h`).
 *
 * The game shows one name box at a time; the picture has both. The numbers and names shown are an example of ours; their letters are the disc's.
 * Facts, not code, from sotn-decomp (AGPL-3.0): places, sizes and which picture; the drawing is ours.
 */

/** The room behind it: the Castle Entrance's hall of windows, its second screen. */
export const SOTN_SCREEN_ROOM = { zoneId: 'castle-entrance', roomIndex: 2, corner: { x: 256, y: 0 } } as const;

const PIXELS_PER_WORD = 4;
const BITS_PER_PIXEL = 4;
/* 4x on a 256 px screen: the digits still read on a tablet */
const PICTURE_SCALE = 4;

interface Sprite {
    readonly tpage: number;
    readonly clut: number;
    readonly u: number;
    readonly v: number;
    readonly w: number;
    readonly h: number;
}

class Screen {
    constructor(
        readonly vram: PsxVram,
        readonly out: SotnImage,
    ) {}

    put(x: number, y: number, rgb: ArrayLike<number>): void {
        if (x < 0 || y < 0 || x >= this.out.width || y >= this.out.height) return;
        this.out.pixels.set([rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0, 255], (y * this.out.width + x) * 4);
    }

    /** The 16 colours of table `id`, as `func_800EAD7C`'s `g_ClutIds` places it. */
    private colours(id: number): Uint8Array {
        const bytes = new Uint8Array(32);
        const view = new DataView(bytes.buffer);
        for (let i = 0; i < 16; i++)
            view.setUint16(i * 2, sotnVramWord(this.vram, (id & 0xf) * 16 + i, 0xf0 + ((id - 0x100) >> 4)), true);
        return psxBgr555ToRgba(bytes);
    }

    /** Draws a 4-bit sprite; `place` says where a texel lands, its own size unless told. */
    sprite(s: Sprite, x: number, y: number, place?: (du: number, dv: number) => [number, number]): void {
        const colours = this.colours(s.clut);
        const left = (s.tpage & 0xf) * 64;
        const top = (s.tpage >> 4) * 256;
        for (let dv = 0; dv < s.h; dv++)
            for (let du = 0; du < s.w; du++) {
                const u = s.u + du;
                const word = sotnVramWord(this.vram, left + Math.floor(u / PIXELS_PER_WORD), top + s.v + dv);
                const index = (word >> ((u % PIXELS_PER_WORD) * BITS_PER_PIXEL)) & 0xf;
                if ((colours[index * 4 + 3] ?? 0) === 0) continue;
                const [px, py] = place ? place(du, dv) : [x + du, y + dv];
                this.put(px, py, colours.subarray(index * 4, index * 4 + 3));
            }
    }

    /** Darkens towards the foot, tinted at the top, as the name boxes' first shape does. */
    tintedBox(box: { x: number; y: number; w: number; h: number }, tint: readonly [number, number, number]): void {
        for (let dy = 0; dy < box.h; dy++)
            for (let dx = 0; dx < box.w; dx++) {
                const x = box.x + dx;
                const y = box.y + dy;
                if (x < 0 || x >= this.out.width || y >= this.out.height) continue;
                const at = (y * this.out.width + x) * 4;
                const left = 1 - dy / box.h;
                this.put(x, y, tint.map((c, i) => psxBlend(0, this.out.pixels[at + i] ?? 0, Math.round(c * left))));
            }
    }
}

const HUD = 0x1f;
const digitsOf = (n: number): number[] => [...String(n)].map(Number);

/* writes a file's 4-bit picture into video memory, as the game loads it there */
function load(vram: PsxVram, bytes: Uint8Array, at: { x: number; y: number; words: number; rows: number }): void {
    if (bytes.length < at.words * at.rows * 2) throw new RangeError('DRA.BIN is too short for its display pictures');
    for (let r = 0; r < at.rows; r++)
        for (let w = 0; w < at.words; w++) {
            const from = (r * at.words + w) * 2;
            vram[(at.y + r) * 1024 + at.x + w] = (bytes[from] ?? 0) | ((bytes[from + 1] ?? 0) << 8);
        }
}

/** What the picture shows: a new game's kind of numbers. */
const SHOWN = { life: 70, hearts: 15, subWeapon: 1, magicSteps: 40, hit: 12, enemy: 'Warg', item: 'Potion' } as const;

function drawHud(screen: Screen, dra: Uint8Array): void {
    const icon = SOTN_DRA_SUBWPN_ICONS_OFF + SHOWN.subWeapon * SOTN_DRA_SUBWPN_ICON_STRIDE + 4;
    load(screen.vram, dra.subarray(icon, icon + 0x80), { x: 0x3c0, y: 0x120, words: 4, rows: 16 });
    /* the bar's column is emptied and filled to the magic held (`LoadTPage`, `mpFillSteps`) */
    load(screen.vram, new Uint8Array(4 * 56), { x: 0x3dc, y: 0x100, words: 2, rows: 56 });
    load(screen.vram, dra.subarray(SOTN_DRA_MAGIC_BAR_OFF + 4), { x: 0x3dc, y: 0x100, words: 2, rows: SHOWN.magicSteps });
    /* the last sprite is drawn first: the game lays them back to front */
    screen.sprite({ tpage: HUD, clut: 0x173, u: 0, v: 0x20, w: 16, h: 16 }, 90, 25);
    screen.sprite({ tpage: HUD, clut: 0x170, u: 0x68, v: 0, w: 8, h: 8 }, 90, 25);
    screen.sprite({ tpage: HUD, clut: 0x172, u: 0x20, v: 0, w: 72, h: 24 }, 34, 22);
    screen.sprite({ tpage: HUD, clut: 0x171, u: 0, v: 0, w: 32, h: 32 }, 2, 19);
    /* the bar's texture stands on end: its foot is the bar's left */
    screen.sprite({ tpage: HUD, clut: 0x174, u: 0x70, v: 0, w: 8, h: 56 }, 0, 0, (du, dv) => [31 + dv, 33 - du]);
    digitsOf(SHOWN.life).forEach((d, i) => screen.sprite({ tpage: HUD, clut: 0x171, u: d * 8 + 0x20, v: 0x20, w: 8, h: 16 }, 8 + i * 7, 33));
    digitsOf(SHOWN.hearts).forEach((d, i) => screen.sprite({ tpage: HUD, clut: 0x196, u: d * 8 + 0x20, v: 0x18, w: 8, h: 8 }, 59 + i * 4, 34));
}

/* the game's small letters: 16 to a row from the space on, in cells of 8 x 8 */
const LETTERS = { tpage: 0x1e, clut: 0x196, perRow: 16, cell: 8, spaceWidth: 4 } as const;

const letterWidth = (letter: string): number => (letter === ' ' ? LETTERS.spaceWidth : LETTERS.cell);
const textWidth = (text: string): number => [...text].map(letterWidth).reduce((a, b) => a + b, 0);

function drawText(screen: Screen, text: string, left: number, top: number): void {
    const { tpage, clut, perRow, cell } = LETTERS;
    let x = left;
    for (const letter of text) {
        const index = letter.charCodeAt(0) - ' '.charCodeAt(0);
        const at = { u: (index % perRow) * cell, v: Math.floor(index / perRow) * cell };
        screen.sprite({ tpage, clut, ...at, w: cell, h: cell }, x, top);
        x += letterWidth(letter);
    }
}

/*
 * A name's box, measured from the text inside it: how far each piece reaches past the text's ends,
 * and its row. The item's box, at the left, has 4 px more after its text.
 */
const NAME_BOX = {
    textTop: 212,
    cap: { w: 16, h: 24, top: 203, gap: 6, leftU: 0x80, rightU: 0xa8 },
    band: { u: 0x98, v: 2, w: 1, h: 20, top: 205, before: 6, after: 8 },
    tint: { top: 208, h: 15, before: 16, after: 16 },
} as const;
const ITEM_BOX = { textLeft: 23, slack: 4, tint: [0, 0, 0xaf] } as const;
const ENEMY_BOX = { textRight: 228, slack: 0, tint: [0, 0x5f, 0] } as const;

function drawNameBox(screen: Screen, name: string, box: typeof ITEM_BOX | typeof ENEMY_BOX): void {
    const { cap, band, tint } = NAME_BOX;
    const left = 'textLeft' in box ? box.textLeft : box.textRight - textWidth(name);
    const right = left + textWidth(name) + box.slack;
    const tinted = { x: left - tint.before, y: tint.top, w: right - left + tint.before + tint.after, h: tint.h };
    screen.tintedBox(tinted, box.tint);
    const frame = { tpage: HUD, clut: 0x197 };
    for (let x = left - band.before; x < right + band.after; x++)
        screen.sprite({ ...frame, u: band.u, v: band.v, w: band.w, h: band.h }, x, band.top);
    screen.sprite({ ...frame, u: cap.leftU, v: 0, w: cap.w, h: cap.h }, left - cap.gap - cap.w, cap.top);
    screen.sprite({ ...frame, u: cap.rightU, v: 0, w: cap.w, h: cap.h }, right + cap.gap, cap.top);
    drawText(screen, name, left, NAME_BOX.textTop);
}

/* a plain hit's digits: where each lies in its row of the texture, 0 first */
const HIT_DIGITS = { tpage: 0x1a, clut: 0x1b2, v: 0x40, w: 6, h: 9, apart: 4, u: [104, 32, 40, 48, 56, 64, 72, 80, 88, 96] } as const;
const HIT_AT = { x: 176, y: 112 } as const;
function drawHit(screen: Screen): void {
    const { u, apart, ...digit } = HIT_DIGITS;
    digitsOf(SHOWN.hit).forEach((d, i) => screen.sprite({ ...digit, u: u[d] ?? 0 }, HIT_AT.x + i * apart, HIT_AT.y));
}

/** The screen, one pixel a pixel of the game's: `room` is a room's picture, `corner` its top left. */
export function drawSotnScreen(gameChr: Uint8Array, dra: Uint8Array, room: SotnImage, corner: { x: number; y: number }): SotnImage {
    const out = {
        ...SOTN_SCREEN,
        pixels: cropRgba(room.pixels, room.width, room.height, corner.x, corner.y + SOTN_CAMERA_DOWN, SOTN_SCREEN.width, SOTN_SCREEN.height),
    };
    const screen = new Screen(sotnGameVram(gameChr), out);
    drawHud(screen, dra);
    drawNameBox(screen, SHOWN.item, ITEM_BOX);
    drawNameBox(screen, SHOWN.enemy, ENEMY_BOX);
    drawHit(screen);
    return out;
}

export function sotnScreenOutput(gameChr: Uint8Array, dra: Uint8Array, room: SotnImage, corner: { x: number; y: number }): AssetOutput {
    const s = drawSotnScreen(gameChr, dra, room, corner);
    return psxIconOutput(SOTN_SCREEN_PICTURE_ID, s.pixels, s.width, s.height, PICTURE_SCALE);
}
