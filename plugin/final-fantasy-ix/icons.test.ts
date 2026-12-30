import { describe, expect, it } from 'vitest';
import { join, u16, u32 } from '../final-fantasy-vii/field.fixtures.js';
import { FF9_FOLDER, FF9_PART, openFf9Archive } from './archive.js';
import { buildFf9Part, Ff9Discs } from './assets.js';
import { boxOf, discOf, pictureBytes } from './files.fixtures.js';
import { FF9_FACES_FILE, ff9FaceIcon, FF9_ICONS_ASSET, FF9_MENU_FILE, ff9ThingIcon, ff9WornIcon } from './icons.js';
import { FF9_ITEM_NAMES } from './names.js';

/* a sign on the made-up picture's page: its left half is red at every other pixel, its right half blue */
const [RED_HALF, BLUE_HALF] = [0, 32];
const sign = (left: number): Uint8Array => join([left, 0], u16(250 << 6), [4, 4], u16(5));
const [FIRST_THING, FIRST_WORN] = [0x5c, 0xf9];
const [POTION, DAGGER] = [FF9_ITEM_NAMES.indexOf('Potion'), 1];
const SIGN_OF: Readonly<Record<number, readonly number[]>> = { [DAGGER]: [3, 0], [POTION]: [4, 0] };
const signs = Array.from({ length: 256 }, (_, i) => sign(i === FIRST_THING + 4 || i === FIRST_WORN + 1 ? BLUE_HALF : RED_HALF));
/* every other thing has the row of colours below, where there are none */
const things = Array.from({ length: 256 }, (_, i) => join(new Uint8Array(8), SIGN_OF[i] ?? [0, 1], new Uint8Array(8)));
const boot = join(new Uint8Array(0x18), u32(0x800686d0), new Uint8Array(0x800 - 0x1c), ...signs, [0xfd, 0xe3, 0, 0x60, 0xff, 0xff, 0xc0, 0x60], ...things);
/* face n is all of one red, n + 1 of 31 */
const faces = join(...Array.from({ length: 13 }, (_, n) => join(u16(n + 1), new Uint8Array(254), new Uint8Array(32 * 46))));
const iconsOf = (faceFile = faces) => {
    const disc = discOf({ [FF9_FOLDER.shared]: [[FF9_FACES_FILE, faceFile], [FF9_MENU_FILE, boxOf([[FF9_PART.pictures, [[1, pictureBytes()]]]])]] });
    return new Map(buildFf9Part(FF9_ICONS_ASSET, new Ff9Discs([openFf9Archive(disc)], () => boot)).flatMap(o => (o.kind === 'image' ? [[o.id, o] as const] : [])));
};
const firstPixel = (id: string, icons = iconsOf()) => [...(icons.get(id)?.pixels.subarray(0, 4) ?? [])];

describe('FF9-21: faces and signs are cut from the player’s disc', () => {
    it('gives each person and each guest their own face, past the later look', () => {
        const icons = iconsOf();
        /* Zidane's is the first, Steiner's the fifth for Dagger has two, Freya's the eighth */
        expect([0, 3, 4].map(who => firstPixel(ff9FaceIcon(who), icons)[0])).toEqual([1, 5, 8].map(red => (red << 3) | (red >> 2)));
        expect([8, 11].map(guest => firstPixel(ff9FaceIcon(guest), icons)[0])).toEqual([10, 13].map(red => (red << 3) | (red >> 2)));
        expect(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(who => firstPixel(ff9FaceIcon(who), icons)[0])).size).toBe(12);
    });

    it('draws a thing by its own row of the boot program’s table, and leaves out a blank one', () => {
        const icons = iconsOf();
        expect(firstPixel(ff9ThingIcon(DAGGER), icons)).toEqual([255, 0, 0, 255]);
        expect(firstPixel(ff9ThingIcon(POTION), icons)).toEqual([0, 0, 255, 255]);
        expect([...icons.keys()].filter(id => id.startsWith('item_'))).toEqual([ff9ThingIcon(DAGGER), ff9ThingIcon(POTION)]);
    });

    it('has a sign for each place gear is worn', () => {
        expect([0, 1, 4].map(place => firstPixel(ff9WornIcon(place))[2])).toEqual([0, 255, 0]);
    });

    it('stops where the faces do', () => {
        expect(() => iconsOf(faces.subarray(0, 2000))).toThrow(/faces ends before number/);
    });
});
