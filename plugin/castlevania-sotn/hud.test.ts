import fs from 'node:fs';
import { builtAssetProblems } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { extractSotnIcons } from './icons.js';
import { readSotnHudHeart, SOTN_HEART_ICON_ID, sotnHudHeartOutput } from './hud.js';
import { sotnPack } from './pack.js';

/*
 * A hand-made BIN/F_GAME.BIN: 33 strips of 0x20 x 0x80 halfwords, with made-up colours and
 * indices where DrawHud reads its frame, never the game's picture. The test's own copies of the
 * places (so a wrong constant fails): strip 28 lies at x 0x3C0, y 0x100..0x17F; the frame starts
 * at u 0x20 (x 0x3C8); the colour tables are strip 32 at x 0, y 0xF0, table 0x172 at (0x20, 0xF7).
 */
const STRIP_BYTES = 0x2000;
const STRIP_W = 0x20;
const HUD_STRIP = 28;
const FRAME_U = 0x20;
const CLUT_STRIP = 32;
const CLUT_ROW_W = 0x100;
const CLUT_X = 0x20;
const CLUT_Y = 7;

const RED = 0x001f;
const DARK = 0x2108;
const GREEN = 0x03e0;

function setTexel(file: Uint8Array, x: number, y: number, index: number): void {
    const view = new DataView(file.buffer);
    const u = FRAME_U + x;
    const at = HUD_STRIP * STRIP_BYTES + (y * STRIP_W + Math.floor(u / 4)) * 2;
    const shift = (u % 4) * 4;
    view.setUint16(at, (view.getUint16(at, true) & ~(0xf << shift)) | (index << shift), true);
}
function setColour(file: Uint8Array, index: number, word: number): void {
    new DataView(file.buffer).setUint16(CLUT_STRIP * STRIP_BYTES + (CLUT_Y * CLUT_ROW_W + CLUT_X + index) * 2, word, true);
}

/* a frame whose heart is a 2 x 2 red square at (20, 12), outlined in colour 9, beside a band of 9 */
function gameFile(extraRed?: [number, number]): Uint8Array {
    const file = new Uint8Array((CLUT_STRIP + 1) * STRIP_BYTES);
    setColour(file, 1, RED);
    setColour(file, 9, DARK);
    setColour(file, 5, GREEN);
    for (let x = 0; x < 72; x++) setTexel(file, x, 5, 9);
    for (let y = 11; y <= 14; y++) for (let x = 19; x <= 22; x++) setTexel(file, x, y, 9);
    for (const [x, y] of [[20, 12], [21, 12], [20, 13], [21, 13]] as const) setTexel(file, x, y, 1);
    /* green beside the heart: not the heart's, left clear */
    setTexel(file, 19, 13, 5);
    /* red just outside the frame on both sides (the next sprites' texels): never the heart's */
    setTexel(file, -1, 12, 1);
    setTexel(file, 72, 12, 1);
    setTexel(file, 20, 24, 1);
    if (extraRed) setTexel(file, extraRed[0], extraRed[1], 1);
    return file;
}
const rgbaAt = (p: { width: number; pixels: Uint8Array }, x: number, y: number) =>
    [...p.pixels.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];

describe('SOTN-39: the HUD heart, the Hearts counter icon', () => {
    it("is the frame's red patch and the outline touching it, in table 0x172's colours", () => {
        const heart = readSotnHudHeart(gameFile());
        expect([heart.width, heart.height, heart.frameX, heart.frameY]).toEqual([4, 4, 19, 11]);
        expect(rgbaAt(heart, 1, 1)).toEqual([255, 0, 0, 255]);
        /* the outline beside the red: drawn; the corners touch no red: clear */
        expect(rgbaAt(heart, 1, 0)[3]).toBe(255);
        expect(rgbaAt(heart, 1, 0)[0]).toBeLessThan(100);
        expect(rgbaAt(heart, 0, 0)[3]).toBe(0);
        /* green at (19, 13) is no outline: clear */
        expect(rgbaAt(heart, 0, 2)[3]).toBe(0);
    });

    it('throws on a frame with no red, or with two red patches', () => {
        expect(() => readSotnHudHeart(new Uint8Array((CLUT_STRIP + 1) * STRIP_BYTES))).toThrow(/no red/);
        expect(() => readSotnHudHeart(gameFile([40, 20]))).toThrow(/more than one red patch/);
        /* red at a row's right edge and the next row's left edge: two patches, not one across the wrap */
        const edges = gameFile();
        for (const [x, y] of [[20, 12], [21, 12], [20, 13], [21, 13]] as const) setTexel(edges, x, y, 0);
        setTexel(edges, 71, 11, 1);
        setTexel(edges, 0, 12, 1);
        expect(() => readSotnHudHeart(edges)).toThrow(/more than one red patch/);
        expect(() => readSotnHudHeart(new Uint8Array(STRIP_BYTES))).toThrow(/colour tables/);
    });

    it("is the Hearts counter's icon, built as an icon the core takes", () => {
        const out = sotnHudHeartOutput(gameFile());
        expect(out).toMatchObject({ kind: 'image', id: SOTN_HEART_ICON_ID, purpose: 'icon' });
        expect(builtAssetProblems([{ id: 'icons', outputs: [out] }])).toEqual([]);
        expect(sotnPack.catalogue.counters?.find(c => c.id === 'hearts')?.icon).toBe(SOTN_HEART_ICON_ID);
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        "from the retail disc: one red patch left of the Hearts digits, built with the icons",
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
                const entry = disc.findFile('BIN/F_GAME.BIN');
                if (!entry) throw new Error('BIN/F_GAME.BIN missing');
                const heart = readSotnHudHeart(disc.readRange(entry.lba, entry.size));
                /* the digits start at screen x 59, the frame at 34 (g_HudSpriteX): the heart lies left of them */
                expect(heart.frameX + heart.width).toBeLessThanOrEqual(59 - 34);
                const opaque = heart.pixels.filter((b, i) => i % 4 === 3 && b === 255).length;
                expect(opaque).toBeGreaterThan(0);
                expect(extractSotnIcons(disc).filter(o => o.id === SOTN_HEART_ICON_ID)).toHaveLength(1);
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
