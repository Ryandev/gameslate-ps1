import { guard, guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { decodePsxTim, type DecodedPsxTim } from '../psx-tim.js';
import { RE2_ITEMS } from './items.js';

/*
 * The things' pictures, made on the player's PC from their disc: the large ones the game shows when a thing is looked at, one after
 * another in a file by the things' own numbers, each with its own colours. Both discs have the same file.
 */
export const RE2_PICTURES_ASSET = 'item-pictures';
const FILE = 'COMMON/DATA/ITPS.ITP';
const PICTURE_BYTES = 0x3000;
/** The white line round each picture, and the one plain blue behind the thing, are the game's screen's: here each stands in a square of the app's. One picture has its line
 * a dot further in than the rest. */
const FRAME = 3;
const DOT = 4;
const ENCODING = { format: 'webp', lossless: true } as const;

export const re2ItemPicture = (file: Uint8Array, item: number): DecodedPsxTim => {
    guard((item + 1) * PICTURE_BYTES <= file.length, () => `no picture of thing ${item}`);
    return decodePsxTim(file.subarray(item * PICTURE_BYTES, (item + 1) * PICTURE_BYTES));
};

export function re2PictureFile(disc: Pick<PsxDisc, 'findFile' | 'readRange'>): Uint8Array {
    const entry = disc.findFile(FILE);
    guardNotNull(entry, `the disc has no ${FILE}`);
    return disc.readRange(entry.lba, entry.size);
}

type Picture = Pick<DecodedPsxTim, 'width' | 'height' | 'pixels'>;

/** A picture without its frame, and clear where its background was. */
export function re2CutOut({ width, height, pixels }: Picture): Picture {
    const [w, h] = [width - 2 * FRAME, height - 2 * FRAME];
    const at = (x: number, y: number): number => DOT * ((y + FRAME) * width + x + FRAME);
    const colour = (from: number): number => ((pixels[from] ?? 0) << 16) | ((pixels[from + 1] ?? 0) << 8) | (pixels[from + 2] ?? 0);
    const behind = colour(at(0, 0));
    const cut = new Uint8Array(DOT * w * h);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const from = at(x, y);
            if (colour(from) !== behind) cut.set(pixels.subarray(from, from + DOT), DOT * (y * w + x));
        }
    return { width: w, height: h, pixels: cut };
}

export const re2ItemPictures = (file: Uint8Array): AssetOutput[] =>
    [...RE2_ITEMS].map(([item, id]): AssetOutput => {
        const { width, height, pixels } = re2CutOut(re2ItemPicture(file, item));
        return { kind: 'image', id, purpose: 'icon', encoding: ENCODING, width, height, pixels };
    });
