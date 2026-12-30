import fs from 'node:fs';
import path from 'node:path';
import { builtAssetProblems, isCoreInput, type InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_SCREEN_PICTURE_ID } from './addresses.js';
import { sotnExtractor } from './assets.js';
import { SOTN_ROM_PATH } from './disc.fixtures.js';
import { SOTN_CALLOUTS, SOTN_ON_SCREEN, SOTN_SCREEN } from './on-screen-text.js';
import { drawSotnScreen, sotnScreenOutput } from './on-screen.js';
import { psxBgr555ToRgba } from '../psx-tim.js';
import type { SotnImage } from './render.js';

/*
 * Hand-made files, never the game's art. Each colour table's words say which table and colour they
 * are; the display's own page (strip 28, u 0 to 0x7F) has a colour for each 8 x 8 cell, clear over
 * the sub-weapon's circle, and the page beside it (strip 29) is clear, so the name boxes show their
 * tint. The other pages are colour 1, the magic bar's picture 5 and the sub-weapon's 3.
 */
const STRIP = { bytes: 0x2000, words: 0x20, rows: 0x80, display: 28, frames: 29, colours: 32 } as const;
const cellColour = (u: number, v: number) => 1 + ((Math.floor(u / 8) + 3 * Math.floor(v / 8)) % 15);
const tableWord = (table: number, colour: number) => ((table - 0x100) << 4) | colour;
const GAME_CHR = (() => {
    const file = new Uint8Array(33 * STRIP.bytes).fill(0x11);
    const words = new DataView(file.buffer);
    file.fill(0, STRIP.frames * STRIP.bytes, (STRIP.frames + 1) * STRIP.bytes);
    for (let v = 0; v < STRIP.rows; v++)
        for (let word = 0; word < STRIP.words; word++) {
            const u = word * 4;
            const colour = u >= 88 && u < 104 && v < 24 ? 0 : cellColour(u, v);
            words.setUint16(STRIP.display * STRIP.bytes + (v * STRIP.words + word) * 2, colour * 0x1111, true);
        }
    for (let table = 0x100; table < 0x200; table++)
        for (let colour = 0; colour < 16; colour++)
            words.setUint16(STRIP.colours * STRIP.bytes + ((table - 0x100) * 16 + colour) * 2, colour === 0 ? 0 : tableWord(table, colour), true);
    return file;
})();
const MAGIC_BAR = 0x25214 + 4;
const DAGGER = 0x24cec + 0x84 + 4;
const DRA = new Uint8Array(0x26000).fill(0x22).fill(0x33, DAGGER, DAGGER + 0x80).fill(0x55, MAGIC_BAR, MAGIC_BAR + 4 * 56);
const room = { width: 512, height: 256, pixels: new Uint8Array(512 * 256 * 4).map((_, i) => (i % 4 === 3 ? 255 : 0)) };
const draw = (dra = DRA) => drawSotnScreen(GAME_CHR, dra, room, { x: 256, y: 0 });
const pixel = (pic: SotnImage, x: number, y: number) => [...pic.pixels.subarray((y * pic.width + x) * 4, (y * pic.width + x) * 4 + 3)];
const drawnAt = (x: number, y: number, pic = draw()) => pic.pixels.subarray((y * pic.width + x) * 4, (y * pic.width + x) * 4 + 3).some(c => c > 0);

describe('SOTN-82: what the game draws over play', () => {
    it('SOTN-82: at most 12 callouts, each short, inside the picture and apart from the others', () => {
        expect(SOTN_CALLOUTS.length).toBeGreaterThan(0);
        expect(SOTN_CALLOUTS.length).toBeLessThanOrEqual(12);
        for (const s of SOTN_ON_SCREEN) expect(s.label.length, s.id).toBeLessThanOrEqual(40);
        for (const c of SOTN_CALLOUTS) for (const v of c.at ?? []) expect(v > 0 && v < 1, c.label).toBe(true);
        /* one the picture can't show has no place, and is told below it */
        expect(SOTN_CALLOUTS.filter(c => !c.at).map(c => c.label)).toEqual(['What happened to you', 'Level up', 'Where you are', 'Whose display this is']);
        const shown = SOTN_ON_SCREEN.flatMap(s => (s.px ? [s.px] : []));
        for (const [i, a] of shown.entries())
            for (const b of shown.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(16);
    });

    it('SOTN-82: each number is beside what it names, and covers none of its words or digits on a phone', () => {
        /* the app's disc is 28 px across: 22 of the game's on a phone, where the picture is 330 px wide */
        const DISC = 11;
        const pic = draw();
        const near = ([x, y]: readonly [number, number]) =>
            [...Array(33 * 33).keys()].some(i => {
                const [dx, dy] = [(i % 33) - 16, Math.floor(i / 33) - 16];
                return Math.hypot(dx, dy) <= 16 && x + dx >= 0 && drawnAt(x + dx, y + dy, pic);
            });
        for (const s of SOTN_ON_SCREEN) if (s.px) expect(near(s.px), s.id).toBe(true);
        /* the first and last letter or digit of each, as the picture draws them */
        const read = [[8, 33], [17, 33], [59, 34], [65, 34], [24, 213], [70, 213], [197, 213], [227, 213], [177, 114], [186, 118]] as const;
        for (const s of SOTN_ON_SCREEN)
            for (const [x, y] of read)
                if (s.px) expect(Math.hypot(s.px[0] - x, s.px[1] - y), `${s.id} over ${x},${y}`).toBeGreaterThan(DISC);
    });

    it('SOTN-82: draws the display and leaves the rest of the room', () => {
        for (const [x, y] of [[128, 120], [200, 30], [10, 80], [128, 215]] as const) expect(drawnAt(x, y), `${x},${y}`).toBe(false);
        expect(draw()).toMatchObject(SOTN_SCREEN);
    });

    it.each<[string, number, number, number, number]>([
        ['the ring', 3, 20, 0x171, cellColour(1, 1)],
        ['the 7 of the life', 8, 33, 0x171, cellColour(88, 32)],
        ['its 0', 17, 33, 0x171, cellColour(32, 32)],
        ['the frame', 40, 23, 0x172, cellColour(38, 1)],
        ['the magic held', 40, 30, 0x174, 5],
        ['the frame past the magic held', 76, 30, 0x172, cellColour(74, 8)],
        ['the 1 of the hearts', 59, 34, 0x196, cellColour(40, 24)],
        ['their 5', 65, 34, 0x196, cellColour(72, 24)],
        ['the sub-weapon', 104, 38, 0x173, 3],
        ['an item’s name', 24, 213, 0x196, 1],
        ['an enemy’s name', 197, 213, 0x196, 1],
        ['a hit’s number', 177, 114, 0x1b2, 1],
    ])('SOTN-82: draws %s from its own picture and colours', (_, x, y, table, colour) => {
        const word = tableWord(table, colour);
        expect(pixel(draw(), x, y)).toEqual([...psxBgr555ToRgba(Uint8Array.of(word & 0xff, word >> 8))].slice(0, 3));
    });

    it('SOTN-82: an item’s box is blue, an enemy’s green', () => {
        const [item, enemy] = [pixel(draw(), 30, 221), pixel(draw(), 200, 221)];
        expect([item[0], item[1], (item[2] ?? 0) > 0]).toEqual([0, 0, true]);
        expect([enemy[0], (enemy[1] ?? 0) > 0, enemy[2]]).toEqual([0, true, 0]);
    });

    it('SOTN-82: is one picture, four of its pixels to one of the game’s', () => {
        const out = sotnScreenOutput(GAME_CHR, DRA, room, { x: 256, y: 0 });
        expect(builtAssetProblems([{ id: SOTN_SCREEN_PICTURE_ID, outputs: [out] }])).toEqual([]);
        expect(out).toMatchObject({ kind: 'image', id: SOTN_SCREEN_PICTURE_ID, width: 1024, height: 960 });
    });

    it('SOTN-82: refuses a file too short for the display’s pictures', () =>
        expect(() => draw(DRA.subarray(0, 0x25220))).toThrow(/too short/));

    it.skipIf(!SOTN_ROM_PATH)('SOTN-82: is built from the player’s disc, a room behind it', { timeout: 120_000 }, () => {
        const file = SOTN_ROM_PATH ?? '';
        const fd = fs.openSync(file, 'r');
        const input: InputFile = {
            name: path.basename(file),
            size: fs.fstatSync(fd).size,
            read(offset, length) {
                const buf = Buffer.alloc(length);
                const n = fs.readSync(fd, buf, 0, length, offset);
                return new Uint8Array(buf.buffer, buf.byteOffset, n);
            },
        };
        expect(isCoreInput(input.name)).toBe(false);
        const extractor = sotnExtractor();
        expect(extractor.listAssets([input], 'folder').assets.map(a => a.id)).toContain(SOTN_SCREEN_PICTURE_ID);
        const [out, ...more] = extractor.buildAsset(SOTN_SCREEN_PICTURE_ID, [input]);
        expect(more).toEqual([]);
        if (out?.kind !== 'image') throw new Error('no picture');
        const colours = new Set<number>();
        for (let i = 0; i < out.pixels.length; i += 4 * 97) colours.add(((out.pixels[i] ?? 0) << 16) | ((out.pixels[i + 1] ?? 0) << 8) | (out.pixels[i + 2] ?? 0));
        expect(colours.size).toBeGreaterThan(50);
    });
});

const decomp = process.env.SOTN_DECOMP;
describe('SOTN-82: against the code that draws it', () => {
    it.skipIf(!decomp).each<[string, string, RegExp]>([
        ['an enemy’s name takes its relic, switched on', 'src/st/collision.h', /relics\[RELIC_FAERIE_SCROLL\] & 2/],
        ['a hit’s number takes its relic, switched on', 'src/st/collision.h', /relics\[RELIC_SPIRIT_ORB\] & 2/],
        ['the display’s own sprites', 'src/dra/5F60C.c', /void DrawHudSubweapon/],
    ])('SOTN-82: %s', (_, file, words) => expect(fs.readFileSync(path.join(decomp ?? '', file), 'utf8')).toMatch(words));
});
