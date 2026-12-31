import type { AssetOutput } from '@mabelguide/sdk';
import { psxIconOutput } from '../psx-tim.js';

/*
 * The Manual's picture of a fight's own display (FF7-41): our drawing, in boxes, bars and plain letters, with nothing of the
 * game's in it. The command window is drawn above the row of bars it covers in the game, so that both can be seen.
 */
export const FF7_SCREEN_ICON = 'battle_screen';
const SCREEN = { width: 320, height: 224 } as const;
const PICTURE_SCALE = 3;

type Rgb = readonly [number, number, number];
const WHITE: Rgb = [240, 240, 248];
const PALE: Rgb = [140, 170, 230];
const GREEN: Rgb = [90, 220, 130];
const PINK: Rgb = [240, 110, 150];
const GOLD: Rgb = [250, 210, 80];
const DARK: Rgb = [20, 20, 40];

/** Five by five, a row of each letter to a word. */
const LETTERS: Readonly<Record<string, string>> = {
    A: '.###. #...# ##### #...# #...#',
    B: '####. #...# ####. #...# ####.',
    C: '.#### #.... #.... #.... .####',
    D: '####. #...# #...# #...# ####.',
    E: '##### #.... ####. #.... #####',
    F: '##### #.... ####. #.... #....',
    G: '.#### #.... #..## #...# .####',
    H: '#...# #...# ##### #...# #...#',
    I: '.###. ..#.. ..#.. ..#.. .###.',
    K: '#..#. #.#.. ##... #.#.. #..#.',
    L: '#.... #.... #.... #.... #####',
    M: '#...# ##.## #.#.# #...# #...#',
    O: '.###. #...# #...# #...# .###.',
    P: '####. #...# ####. #.... #....',
    R: '####. #...# ####. #..#. #...#',
    T: '##### ..#.. ..#.. ..#.. ..#..',
    U: '#...# #...# #...# #...# .###.',
    '0': '.###. #..## #.#.# ##..# .###.',
    '1': '..#.. .##.. ..#.. ..#.. .###.',
    '2': '####. ....# .###. #.... #####',
    '3': '####. ....# .###. ....# ####.',
    '4': '#..#. #..#. ##### ...#. ...#.',
    '5': '##### #.... ####. ....# ####.',
    '8': '.###. #...# .###. #...# .###.',
};
const LETTER_STEP = 6;

class Drawing {
    readonly pixels = new Uint8Array(SCREEN.width * SCREEN.height * 4);

    put(x: number, y: number, [r, g, b]: Rgb): void {
        if (x >= 0 && y >= 0 && x < SCREEN.width && y < SCREEN.height) this.pixels.set([r, g, b, 0xff], (y * SCREEN.width + x) * 4);
    }

    box(at: { x: number; y: number; w: number; h: number }, colourAt: (down: number) => Rgb): void {
        for (let dy = 0; dy < at.h; dy++) for (let dx = 0; dx < at.w; dx++) this.put(at.x + dx, at.y + dy, colourAt(dy / at.h));
    }

    /** A window: a pale frame round a blue that darkens. */
    window(at: { x: number; y: number; w: number; h: number }): void {
        this.box(at, () => PALE);
        this.box({ x: at.x + 2, y: at.y + 2, w: at.w - 4, h: at.h - 4 }, down => [10, 20, Math.round(150 - 90 * down)]);
    }

    bar(x: number, y: number, w: number, full: number, colour: Rgb, h = 5): void {
        this.box({ x, y, w, h }, () => DARK);
        this.box({ x, y, w: Math.round(w * full), h }, () => colour);
    }

    words(text: string, x: number, y: number, colour: Rgb = WHITE): void {
        for (const [i, letter] of [...text].entries())
            for (const [row, dots] of (LETTERS[letter] ?? '').split(' ').entries())
                for (const [column, dot] of [...dots].entries()) if (dot === '#') this.put(x + i * LETTER_STEP + column, y + row, colour);
    }

    /** Somebody standing: a head, a body and two legs. */
    figure(x: number, y: number, tall: number, colour: Rgb): void {
        const u = tall / 8;
        for (let dy = -u; dy <= u; dy++) for (let dx = -u; dx <= u; dx++) if (dx * dx + dy * dy <= u * u) this.put(Math.round(x + dx), Math.round(y + u + dy), colour);
        this.box({ x: Math.round(x - 1.5 * u), y: Math.round(y + 2 * u), w: Math.round(3 * u), h: Math.round(3 * u) }, () => colour);
        this.box({ x: Math.round(x - 1.5 * u), y: Math.round(y + 5 * u), w: Math.round(u), h: Math.round(3 * u) }, () => colour);
        this.box({ x: Math.round(x + 0.5 * u), y: Math.round(y + 5 * u), w: Math.round(u), h: Math.round(3 * u) }, () => colour);
    }
}

const PARTY = [
    { name: 'CLOUD', hp: '314', mp: '54', limit: 0.8, time: 1, barrier: 0.9 },
    { name: 'BARRET', hp: '222', mp: '15', limit: 0.35, time: 0.6, barrier: 0.5 },
    { name: 'TIFA', hp: '281', mp: '32', limit: 0.5, time: 0.25, barrier: 0 },
] as const;
const PANEL = { x: 4, y: 162, w: 312, h: 58 } as const;
const COLUMN = { name: 14, barrier: 62, hp: 122, mp: 164, limit: 196, time: 256 } as const;

function drawFf7Screen(): Uint8Array {
    const d = new Drawing();
    d.box({ x: 0, y: 0, w: SCREEN.width, h: 90 }, down => [Math.round(24 + 30 * down), Math.round(34 + 40 * down), Math.round(50 + 40 * down)]);
    d.box({ x: 0, y: 90, w: SCREEN.width, h: 134 }, down => [Math.round(70 - 20 * down), Math.round(74 - 24 * down), Math.round(70 - 20 * down)]);
    d.window({ x: 4, y: 4, w: 312, h: 18 });
    d.words('BOLT', 148, 10);
    d.figure(70, 48, 72, [150, 70, 60]);
    for (const [i, x] of [208, 244, 280].entries()) d.figure(x, 70 + i * 6, 44, i === 0 ? [90, 110, 190] : [120, 100, 90]);
    /* whose turn it is */
    for (let row = 0; row < 7; row++) d.box({ x: 201 + row, y: 56 + row, w: 15 - 2 * row, h: 1 }, () => GOLD);
    d.words('85', 64, 36);
    d.window({ x: 100, y: 112, w: 62, h: 44 });
    for (const [i, word] of ['ATTACK', 'MAGIC', 'ITEM'].entries()) d.words(word, 112, 120 + i * 11);
    d.window(PANEL);
    const head = PANEL.y + 7;
    d.words('BARRIER', COLUMN.barrier, head, PALE);
    d.words('HP', COLUMN.hp, head, PALE);
    d.words('MP', COLUMN.mp, head, PALE);
    d.words('LIMIT', COLUMN.limit, head, PALE);
    d.words('TIME', COLUMN.time, head, PALE);
    for (const [i, who] of PARTY.entries()) {
        const y = PANEL.y + 18 + i * 12;
        d.words(who.name, COLUMN.name, y);
        d.bar(COLUMN.barrier, y, 48, who.barrier, GREEN, 2);
        d.bar(COLUMN.barrier, y + 4, 48, who.barrier / 2, GOLD, 2);
        d.words(who.hp, COLUMN.hp, y);
        d.words(who.mp, COLUMN.mp, y);
        d.bar(COLUMN.limit, y, 50, who.limit, PINK);
        d.bar(COLUMN.time, y, 50, who.time, who.time === 1 ? GOLD : GREEN);
    }
    return d.pixels;
}

export const ff7ScreenOutput = (): AssetOutput => psxIconOutput(FF7_SCREEN_ICON, drawFf7Screen(), SCREEN.width, SCREEN.height, PICTURE_SCALE);

const CALLOUTS: readonly { readonly label: string; readonly text: string; readonly px?: readonly [number, number] }[] = [
    { label: 'What is being done', px: [124, 13], text: 'The name of the attack or spell, yours or an enemy’s. Press Select and it is a help line for whatever you point at.' },
    { label: 'What a hit did', px: [88, 38], text: 'White is HP lost. Green is HP given back. “Miss” is neither.' },
    { label: 'Whose turn it is', px: [224, 58], text: 'The mark over somebody’s head. Triangle passes the turn to the next one who is ready.' },
    { label: 'Commands', px: [172, 134], text: 'Opens for whoever is ready, over the barrier bars in the game. Right from here is Defend, and left is Change, for the front and the back row.' },
    { label: 'Barrier', px: [92, 156], text: 'Two thin bars: how long the shield against blows lasts, and under it the one against magic.' },
    { label: 'HP', px: [146, 171], text: 'What is left, over the most there can be. The number changes colour when it gets low.' },
    { label: 'Limit', px: [236, 171], text: 'Fills up as this person is hurt. When it is full, Attack turns into Limit.' },
    { label: 'Time', px: [290, 171], text: 'Fills up by itself. When it is full, it is this person’s turn. Haste and Slow change its pace.' },
    { label: 'Outside a fight', text: 'Nothing is drawn over the place you walk in, but Select shows a hand over you, and marks the ways out and the ladders.' },
];

/** What the Manual says of the picture, each with its place on it from 0 to 1. */
export const FF7_CALLOUTS = CALLOUTS.map(({ label, text, px }): { label: string; text: string; at?: [number, number] } =>
    px ? { label, text, at: [px[0] / SCREEN.width, px[1] / SCREEN.height] } : { label, text },
);
