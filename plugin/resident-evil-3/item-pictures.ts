import { guard, guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { decodePsxTim, type DecodedPsxTim } from '../psx-tim.js';
import { re2CutOut } from '../resident-evil-2/item-pictures.js';
import { RE3_ITEMS } from './items.js';

/*
 * The things' pictures, made on the player's PC from their disc: the large ones the game shows when a thing is looked at, one after
 * another by the things' own numbers, framed as Resident Evil 2's are.
 */
export const RE3_PICTURES_ASSET = 'item-pictures';
const FILE = 'CD_DATA/ETC/ITEMG.PIX';
const PICTURE_BYTES = 0x2800;
const ENCODING = { format: 'webp', lossless: true } as const;

/** A thing that has been looked at has another number and name, and the picture it had. */
const FIRST_LOOKED_AT = 176;
const LOOKED_AT: Readonly<Record<string, string>> = {
    'backdoor-key': 'warehouse-key', 'stars-key': 'emblem-key', sapphire: 'blue-gem', emerald: 'green-gem', 'rusted-hex-crank': 'rusted-crank', 'square-crank': 'crank', 'book-of-wisdom': 'bronze-book',
    'future-compass': 'bronze-compass', 'graveyard-key': 'park-graveyard-key', 'main-gate-key': 'park-main-gate-key', 'rear-gate-key': 'park-rear-gate-key', 'bezel-key': 'clock-tower-key-bezel', 'winder-key': 'clock-tower-key-winder',
};

/** Which picture each thing has, once a thing: several numbers are one thing with other rounds in it. */
export function re3PictureNumbers(): ReadonlyMap<string, number> {
    const own = new Map([...RE3_ITEMS].filter(([number]) => number < FIRST_LOOKED_AT).reverse().map(([number, id]) => [id, number] as const));
    return new Map([...new Set(RE3_ITEMS.values())].map(id => {
        const number = own.get(id) ?? own.get(LOOKED_AT[id] ?? '');
        guardNotNull(number, `no picture for ${id}`);
        return [id, number] as const;
    }));
}

export const re3ItemPicture = (file: Uint8Array, item: number): DecodedPsxTim => {
    guard((item + 1) * PICTURE_BYTES <= file.length, () => `no picture of thing ${item}`);
    return decodePsxTim(file.subarray(item * PICTURE_BYTES, (item + 1) * PICTURE_BYTES));
};

export function re3PictureFile(disc: Pick<PsxDisc, 'findFile' | 'readRange'>): Uint8Array {
    const entry = disc.findFile(FILE);
    guardNotNull(entry, `the disc has no ${FILE}`);
    return disc.readRange(entry.lba, entry.size);
}

export const re3ItemPictures = (file: Uint8Array): AssetOutput[] =>
    [...re3PictureNumbers()].map(([id, number]): AssetOutput => {
        const { width, height, pixels } = re2CutOut(re3ItemPicture(file, number));
        return { kind: 'image', id, purpose: 'icon', encoding: ENCODING, width, height, pixels };
    });
