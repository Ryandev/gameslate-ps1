import fs from 'node:fs';
import { builtAssetProblems } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { SOTN_TITLE_LBA, SOTN_TITLE_LOGO_HEIGHT, SOTN_TITLE_LOGO_WIDTH, SOTN_TITLE_PATH } from './addresses.js';
import { extractSotnIcons } from './icons.js';
import { readSotnTitleLogo, SOTN_LOGO_ICON_ID, sotnTitleLogoOutput } from './logo.js';
import { sotnPack } from './pack.js';

/*
 * A hand-made F_TITLE0.BIN: 32 strips of 0x20 x 0x80 halfwords, with made-up colours and indices
 * put where the title screen reads them, never the game's picture.
 */
const STRIP_BYTES = 0x2000;
const STRIP_W = 0x20;
/*
 * strip 2 sits at x 0x200, rows 0x80..0xFF (the clut row 0xF0); 16 at x 0x300, rows 0..0x7F;
 * 18 at x 0x300 and 31 at x 0x3E0, rows 0x80..0xFF
 */
const CLUT_STRIP = 2;
const LOGO_STRIP = 16;
const LOWER_LOGO_STRIP = 18;
const LAST_LOWER_STRIP = 31;
const STRIP_H = 0x80;
/* title.c's logo SPRTs, US: 0x80 wide each, 0x88 tall (the test's own copy, so a wrong constant fails) */
const DRAWN_W = 4 * 0x80;
const DRAWN_H = 0x88;

function setWord(file: Uint8Array, strip: number, col: number, row: number, word: number): void {
    new DataView(file.buffer).setUint16(strip * STRIP_BYTES + (row * STRIP_W + col) * 2, word, true);
}
const setColour = (file: Uint8Array, index: number, word: number) => setWord(file, CLUT_STRIP, index, 0x70, word);
/* a logo texel's index: u's word is x 0x300 + u / 2, its low byte the even texel */
function setTexel(file: Uint8Array, strip: number, u: number, v: number, index: number): void {
    const view = new DataView(file.buffer);
    const at = strip * STRIP_BYTES + (v * STRIP_W + Math.floor(u / 2)) * 2;
    const word = view.getUint16(at, true);
    view.setUint16(at, u % 2 === 0 ? (word & 0xff00) | index : (word & 0xff) | (index << 8), true);
}

const RED = 0x001f;
const BLUE = 0x7c00;
const OPAQUE_BLACK = 0x8000;

function titleFile(): Uint8Array {
    const file = new Uint8Array(32 * STRIP_BYTES);
    setColour(file, 1, RED);
    setColour(file, 2, BLUE);
    setColour(file, 3, OPAQUE_BLACK);
    setTexel(file, LOGO_STRIP, 10, 5, 1);
    setTexel(file, LOGO_STRIP, 21, 8, 2);
    setTexel(file, LOGO_STRIP, 15, 6, 3);
    return file;
}
const rgbaAt = (p: { width: number; pixels: Uint8Array }, x: number, y: number) =>
    [...p.pixels.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];

describe('the title logo (header theme.logo, SOTN-35)', () => {
    it("is cut to its drawn texels, in the clut's colours, clear where the colour is 0x0000", () => {
        const logo = readSotnTitleLogo(titleFile());
        expect([logo.width, logo.height]).toEqual([12, 4]);
        expect(rgbaAt(logo, 0, 0)).toEqual([255, 0, 0, 255]);
        expect(rgbaAt(logo, 11, 3)).toEqual([0, 0, 255, 255]);
        /* 0x8000 is the console's opaque black, not a hole */
        expect(rgbaAt(logo, 5, 1)).toEqual([0, 0, 0, 255]);
        expect(rgbaAt(logo, 0, 3)).toEqual([0, 0, 0, 0]);
    });

    it("clears by the colour 0x0000, not by index 0", () => {
        const file = titleFile();
        setColour(file, 0, RED);
        /* index 4 is left 0x0000 */
        setTexel(file, LOGO_STRIP, 12, 5, 4);
        const logo = readSotnTitleLogo(file);
        /* index 0 is now drawn, so the cut is the four pages whole */
        expect([logo.width, logo.height]).toEqual([DRAWN_W, DRAWN_H]);
        expect(rgbaAt(logo, 0, 0)).toEqual([255, 0, 0, 255]);
        expect(rgbaAt(logo, 12, 5)).toEqual([0, 0, 0, 0]);
    });

    it("reads all four pages and every row the title draws, and no row past them", () => {
        const file = titleFile();
        setTexel(file, LAST_LOWER_STRIP, 2 * STRIP_W - 1, DRAWN_H - 1 - STRIP_H, 1);
        /* row 0x88 isn't drawn */
        setTexel(file, LOWER_LOGO_STRIP, 0, DRAWN_H - STRIP_H, 1);
        const logo = readSotnTitleLogo(file);
        expect([logo.width, logo.height]).toEqual([DRAWN_W - 10, DRAWN_H - 5]);
        expect(rgbaAt(logo, logo.width - 1, logo.height - 1)).toEqual([255, 0, 0, 255]);
    });

    it('throws when nothing is drawn, or the file is short', () => {
        const blank = new Uint8Array(32 * STRIP_BYTES);
        setTexel(blank, LOGO_STRIP, 3, 3, 1);
        expect(() => readSotnTitleLogo(blank)).toThrow(/no pixel/);
        expect(() => readSotnTitleLogo(titleFile().subarray(0, 31 * STRIP_BYTES))).toThrow(RangeError);
    });

    it('is the icon the theme names', () => {
        expect(sotnPack.theme?.logo).toBe(SOTN_LOGO_ICON_ID);
        const out = sotnTitleLogoOutput(titleFile());
        expect(out).toMatchObject({ kind: 'image', id: SOTN_LOGO_ICON_ID, purpose: 'icon' });
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        'from the retail disc: F_TITLE0.BIN sits where the game reads it, and the icons build the logo',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const disc = openPsxDisc({
                    name: 'sotn.bin',
                    size: fs.fstatSync(fd).size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('SOTN_ROM is no PS1 disc');
                expect(disc.findFile(SOTN_TITLE_PATH)?.lba).toBe(SOTN_TITLE_LBA);
                const outputs = extractSotnIcons(disc);
                expect(builtAssetProblems([{ id: 'icons', outputs }])).toEqual([]);
                const logo = outputs.find(o => o.id === sotnPack.theme?.logo);
                if (logo?.kind !== 'image') throw new Error('no logo icon built');
                /* a wide wordmark with clear round it: cut smaller than the four pages, not left whole */
                expect(logo.width).toBeGreaterThan(logo.height * 2);
                expect(logo.width).toBeLessThan(SOTN_TITLE_LOGO_WIDTH);
                expect(logo.height).toBeLessThan(SOTN_TITLE_LOGO_HEIGHT);
                expect(logo.pixels.some((b, i) => i % 4 === 3 && b === 0)).toBe(true);
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
