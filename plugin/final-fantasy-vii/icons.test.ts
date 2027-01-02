import { isValidAssetOutput, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF7_BOSS_PICTURES } from './enemy-pictures.js';
import { PICTURE_FILES, rowRed } from './icons.fixtures.js';
import { FF7_ICON_IDS, ff7Icons } from './icons.js';
import { ff7Pack } from './pack.js';

const file = (name: string): Uint8Array => {
    const found = Object.entries(PICTURE_FILES).find(([path]) => path.endsWith(`/${name}`))?.[1];
    if (!found) throw new Error(`no ${name}`);
    return found;
};
const eightBits = (five: number): number => (five << 3) | (five >> 2);
const redOf = (outputs: readonly AssetOutput[], id: string): number | undefined => {
    const found = outputs.find(o => o.kind === 'image' && o.id === id);
    return found?.kind === 'image' ? found.pixels[0] : undefined;
};

describe('Final Fantasy VII: small pictures', () => {
    it('FF7-22: cuts the ball and everyone’s own face from the disc', () => {
        const outputs = ff7Icons(file);
        expect(outputs.filter(o => !isValidAssetOutput(o))).toEqual([]);
        expect(outputs.map(o => (o.kind === 'image' ? o.id : o.kind))).toEqual([...FF7_ICON_IDS]);
        const GREEN_ROW = 4;
        expect(redOf(outputs, 'ball')).toBe(eightBits(rowRed(GREEN_ROW)));
        expect([redOf(outputs, 'face_0'), redOf(outputs, 'face_7')]).toEqual([eightBits(1), eightBits(8)]);
    });

    it('FF7-22: refuses a file that ends too soon', () => {
        expect(() => ff7Icons(name => (name === 'WINDOW.BIN' ? file(name).subarray(0, 40) : file(name)))).toThrow(/first part/);
    });

    it('FF7-22: asks for no picture that isn’t made, and makes none that nothing asks for', () => {
        const { items, pinRules, manual } = ff7Pack.catalogue;
        const asked = [...items, ...pinRules].flatMap(i => (i.icon === undefined ? [] : [i.icon]));
        for (const page of manual?.sections ?? []) if (page.kind === 'onScreen') asked.push(page.picture);
        /* the pictures of the great fights are built with the enemies' */
        expect([...new Set(asked)].sort()).toEqual([...FF7_ICON_IDS, ...FF7_BOSS_PICTURES.flatMap(({ icon }) => icon ?? [])].sort());
    });

    it('FF7-22: leaves the name of each thing carried where it is: a picture would take its place', () => {
        expect(ff7Pack.catalogue.items.filter(i => i.icon !== undefined && i.category !== 'Party')).toEqual([]);
    });
});
