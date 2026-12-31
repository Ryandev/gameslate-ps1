import { Bytes, extent, guard, guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { psx8bppToRgba } from '../psx-tim.js';
import { RE1_ITEMS } from './items.js';
import { RE1_NEVER_IN_A_SQUARE } from './things.js';

/*
 * The things' pictures, made on the player's PC from their disc: the small ones of the bag's own squares, one after another in a file. The
 * program has a record for each thing that says which is its own, and the colours are the third table of the status screen's file.
 */
export const RE1_PICTURES_ASSET = 'item-pictures';
const FILES = { pictures: 'PSXUSA/DATA/ITEM_ALL.PIX', screen: 'PSXUSA/DATA/STATUS.TIM' } as const;
const PICTURE = { width: 40, height: 30 } as const;
const PICTURE_BYTES = PICTURE.width * PICTURE.height;
/** The records, by a thing's number from 1; the picture's own number counts from 1 too, and nought is none. */
const RECORDS = { at: 0x80092fcc, bytes: 4, picture: 1 } as const;
const COLOURS = { at: 20, table: 2, bytes: 512 } as const;
/** The three blues of the square behind every thing. No thing has them in it: looked at in all 76. */
const BACKDROP: ReadonlySet<number> = new Set([227, 228, 230]);
const DOT = 4;
const ENCODING = { format: 'webp', lossless: true } as const;

export interface Re1PictureFiles {
    readonly records: Uint8Array;
    readonly pictures: Uint8Array;
    readonly screen: Uint8Array;
}

/** Which picture each thing has, from 0, by the first of its numbers: several can be one thing. */
export function re1PictureNumbers(records: Uint8Array): ReadonlyMap<string, number> {
    const table = new Bytes(records);
    const numbers = new Map<string, number>();
    for (const [item, id] of RE1_ITEMS) {
        if (numbers.has(id) || RE1_NEVER_IN_A_SQUARE.includes(id)) continue;
        const picture = table.readUInt8(RECORDS.bytes * (item - 1) + RECORDS.picture);
        guard(picture > 0, () => `thing ${item} has no picture`);
        numbers.set(id, picture - 1);
    }
    return numbers;
}

function pictureOf({ pictures, screen }: Re1PictureFiles, number: number): Uint8Array {
    const from = number * PICTURE_BYTES;
    guard(from + PICTURE_BYTES <= pictures.length, () => `no picture ${number} in the file`);
    const drawn = pictures.subarray(from, from + PICTURE_BYTES);
    const colours = COLOURS.at + COLOURS.table * COLOURS.bytes;
    const pixels = psx8bppToRgba(drawn, screen.subarray(colours, colours + COLOURS.bytes), PICTURE.width, PICTURE.height);
    drawn.forEach((colour, at) => {
        if (BACKDROP.has(colour)) pixels.fill(0, DOT * at, DOT * (at + 1));
    });
    return pixels;
}

export function re1ReadPictures(disc: Pick<PsxDisc, 'findFile' | 'readRange'> & { readonly exe: Pick<PsxDisc['exe'], 'bytes' | 'loadAddress' | 'textSize'> }): Re1PictureFiles {
    const read = (file: string): Uint8Array => {
        const entry = disc.findFile(file);
        guardNotNull(entry, `the disc has no ${file}`);
        return disc.readRange(entry.lba, entry.size);
    };
    const { bytes, loadAddress, textSize } = disc.exe;
    const from = RECORDS.at - loadAddress + bytes.length - textSize;
    return { records: bytes.subarray(from, from + RECORDS.bytes * extent([...RE1_ITEMS.keys()], 'the numbers of the things').max), pictures: read(FILES.pictures), screen: read(FILES.screen) };
}

export const re1ItemPictures = (files: Re1PictureFiles): AssetOutput[] =>
    [...re1PictureNumbers(files.records)].map(([id, number]): AssetOutput => ({ kind: 'image', id, purpose: 'icon', encoding: ENCODING, ...PICTURE, pixels: pictureOf(files, number) }));
