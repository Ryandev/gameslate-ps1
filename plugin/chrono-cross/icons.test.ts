import { isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { CC_CHARACTERS, LYNX_SPEC } from './characters.js';
import type { CcDiscFs } from './disc-fs.js';
import { extractCcIcons } from './icons.js';

/** A 16-bit TIM with a colour for each pixel. */
function tim(width: number, height: number, colour: (x: number, y: number) => number): Uint8Array {
    const out = new Uint8Array(20 + width * height * 2);
    const view = new DataView(out.buffer);
    view.setUint32(0, 0x10, true);
    view.setUint32(4, 2, true);
    view.setUint32(8, 12 + width * height * 2, true);
    view.setUint16(16, width, true);
    view.setUint16(18, height, true);
    for (let i = 0; i < width * height; i++) view.setUint16(20 + i * 2, colour(i % width, Math.floor(i / width)), true);
    return out;
}

const PAPER = 0x6f7b;
/* the strip's row, as red and green: the left half's 224 rows, then the right half's */
const rowColour = (row: number): number => 0x8000 | (row & 31) | ((row >> 5) << 5);
const discOf = (portrait: Uint8Array): CcDiscFs => {
    const keyItem = tim(256, 256, () => 0x83e0);
    return { discNumber: 1, entries: [], readRecord: i => (i < 152 ? portrait : keyItem), readRoomBin: () => null, hasRoom: () => false };
};
const wide = (five: number): number => (five << 3) | (five >> 2);

describe('CC-13: a portrait shows the face', () => {
    it('CC-13: each is the 64x96 of its strip that starts at its own face, across the two halves', () => {
        const icons = extractCcIcons(discOf(tim(128, 224, (x, y) => rowColour(x < 64 ? y : 224 + y))));
        for (const { id, faceTop } of [...CC_CHARACTERS, LYNX_SPEC]) {
            const icon = icons.find(i => i.id === id);
            if (icon?.kind !== 'image') throw new Error(`${id} has no picture`);
            expect(isValidAssetOutput(icon)).toBe(true);
            expect([icon.width, icon.height], id).toEqual([64, 96]);
            for (const y of [0, 95]) {
                const row = faceTop + y;
                expect([...icon.pixels.subarray(y * 64 * 4, y * 64 * 4 + 4)], `${id} row ${y}`).toEqual([wide(row & 31), wide(row >> 5), 0, 255]);
            }
        }
        /* one of them does cross, or the halves aren't tested */
        expect(CC_CHARACTERS.some(c => c.faceTop < 224 && c.faceTop + 96 > 224)).toBe(true);
    });

    it('CC-13: the paper’s colour and its black are kept wherever they are, so none is cut out of a face', () => {
        const [first] = extractCcIcons(discOf(tim(128, 224, (x, y) => ([PAPER, 0x801f, 0][(x + y) % 3] ?? 0))));
        if (first?.kind !== 'image') throw new Error('no picture');
        expect(first.pixels.filter((_, i) => i % 4 === 3).every(a => a === 255)).toBe(true);
    });

    it('CC-13: refuses a picture of another size', () => {
        expect(() => extractCcIcons(discOf(tim(64, 224, () => PAPER)))).toThrow("doesn't hold char_serge's face");
    });
});
