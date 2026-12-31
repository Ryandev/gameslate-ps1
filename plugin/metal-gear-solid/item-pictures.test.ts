import { describe, expect, it } from 'vitest';
import { DISCS, openedMgsDisc } from './discs.fixtures.js';
import { mgsItemPicture, mgsItemPictures, mgsPictureFile } from './item-pictures.js';
import { MGS_ITEMS, MGS_WEAPONS, mgsItemId } from './items.js';

/** A made-up file: one palette and one picture of four dots by two. */
function madeUp(): Uint8Array {
    const file = new DataView(new ArrayBuffer(4 + 8 + 36 + 8));
    [1, 1].forEach((n, i) => file.setUint8(i, n));
    file.setUint32(8, 36, true);
    /* its second colour is all red, the third all blue, and the first none */
    file.setUint16(12 + 4 + 2, 31, true);
    file.setUint16(12 + 4 + 4, 31 << 10, true);
    [0, 0, 1, 2, 0x10, 0x02, 0x00, 0x21].forEach((n, i) => file.setUint8(48 + i, n));
    return new Uint8Array(file.buffer);
}
const [CLEAR, RED, BLUE] = [[0, 0, 0, 0], [255, 0, 0, 255], [0, 0, 255, 255]];

describe('Metal Gear Solid: the pictures of what is carried', () => {
    it('MGS-28: is the game’s own, dot by dot, clear where the game draws nothing', () => {
        expect(mgsItemPicture(madeUp(), 1)).toEqual({ width: 4, height: 2, pixels: new Uint8Array([CLEAR, RED, BLUE, CLEAR, CLEAR, CLEAR, RED, BLUE].flat()) });
        expect(() => mgsItemPicture(madeUp(), 2)).toThrow('no picture 2');
    });

    it.skipIf(DISCS.length === 0)('MGS-28: is there for every weapon and item, on either disc', () => {
        const [one, two] = DISCS.map(path => mgsItemPictures(mgsPictureFile(openedMgsDisc(path))));
        expect(one).toEqual(two);
        expect(one?.map(picture => ('id' in picture ? picture.id : ''))).toEqual([...MGS_WEAPONS, ...MGS_ITEMS].map(mgsItemId));
        for (const picture of one ?? []) if (picture.kind === 'image' && 'pixels' in picture) expect(picture.pixels.some(dot => dot !== 0)).toBe(true);
    });
});
