import { Bytes, guard, guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { mgsItemId, type MGS_ITEMS, type MGS_WEAPONS } from './items.js';
import { mgsNameCode, mgsStageSectors, readMgsStage } from './world/stage-files.js';

/*
 * What is carried, as the game's own two windows show it, made on the player's PC from their disc. The game loads one file
 * for them as it starts: first how many palettes and how many pictures, where each lies after that list, and then each
 * with four numbers before it, of which the last two are how wide it is, in fours of dots, and how high.
 */
export const MGS_PICTURES_ASSET = 'item-pictures';
const [FIRST_STAGE, FILE] = ['init', 'item'];
const [LIST, ENTRY, HEAD] = [4, 4, 4];
const [DOTS_A_WORD, COLOURS, DOT] = [4, 16, 4];
const ENCODING = { format: 'webp', lossless: true } as const;

/** Which picture is whose, by its number after the palettes; two have a palette of their own. */
const PICTURE: Readonly<Record<(typeof MGS_WEAPONS)[number] | (typeof MGS_ITEMS)[number], number>> = {
    'SOCOM': 2, 'FA-MAS': 3, 'Grenade': 5, 'Nikita': 10, 'Stinger': 9, 'Claymore': 8, 'C4': 7, 'Stun grenade': 6, 'Chaff grenade': 11, 'PSG1': 4,
    'Cigarettes': 14, 'Scope': 30, 'Cardboard box A': 17, 'Cardboard box B': 17, 'Cardboard box C': 17, 'Night vision goggles': 15, 'Thermal goggles': 16,
    'Gas mask': 19, 'Body armor': 18, 'Ketchup': 25, 'Stealth': 32, 'Bandana': 31, 'Camera': 12, 'Ration': 22, 'Medicine': 21, 'Diazepam': 21,
    'PAL key': 23, 'ID card': 27, 'Time bomb': 26, 'Mine detector': 20, 'MO disc': 28, 'Rope': 24, 'Handkerchief': 29, 'Suppressor': 13,
};
const OWN_PALETTE: ReadonlyMap<number, number> = new Map([[22, 46], [27, 47]]);

export interface MgsItemPicture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

export function mgsItemPicture(contents: Uint8Array, picture: number): MgsItemPicture {
    const file = new Bytes(contents);
    const count = file.readUInt8(0) + file.readUInt8(1);
    const startOf = (entry: number): number => {
        guard(entry < count, () => `no picture ${entry} among what is carried`);
        return LIST + ENTRY * count + file.readUInt32LE(LIST + ENTRY * entry);
    };
    const [at, palette] = [startOf(picture), startOf(OWN_PALETTE.get(picture) ?? 0) + HEAD];
    const [width, height] = [DOTS_A_WORD * file.readUInt8(at + 2), file.readUInt8(at + 3)];
    const colours = Array.from({ length: COLOURS }, (_, i) => file.readUInt16LE(palette + 2 * i));
    const pixels = new Uint8Array(DOT * width * height);
    for (let i = 0; i < width * height; i++) {
        const colour = colours[(file.readUInt8(at + HEAD + (i >> 1)) >> (i % 2 === 0 ? 0 : 4)) & 15] ?? 0;
        /* a colour of nothing at all is a hole on the console */
        if (colour !== 0) pixels.set([colour & 31, (colour >> 5) & 31, (colour >> 10) & 31, 31].map(five => (five << 3) | (five >> 2)), DOT * i);
    }
    return { width, height, pixels };
}

export function mgsPictureFile(disc: PsxDisc): Uint8Array {
    const sector = mgsStageSectors(disc).get(FIRST_STAGE);
    guardNotNull(sector, 'the disc has no first file');
    const file = readMgsStage(disc, FIRST_STAGE, sector).files.find(({ kind, name }) => kind === 'r' && name === mgsNameCode(FILE));
    guardNotNull(file, 'the disc has no pictures of what is carried');
    return file.bytes;
}

export const mgsItemPictures = (file: Uint8Array): AssetOutput[] =>
    Object.entries(PICTURE).map(([name, picture]): AssetOutput => ({ kind: 'image', id: mgsItemId(name), purpose: 'icon', encoding: ENCODING, ...mgsItemPicture(file, picture) }));
