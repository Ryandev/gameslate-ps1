import { guard, type Bytes } from '@mabelguide/sdk';
import { SR_PICTURE_BYTES, SR_PICTURE_LINE_BYTES } from './bigfile.js';

/*
 * What a level's faces wear. Its file is the right-hand half of the console's picture memory as it stands while he is there: pages
 * of 256 dots a side, half a byte a dot, and lists of 16 colours among them.
 */
/** Where the block starts across the console's memory, in its 16-bit units. */
const FROM_ACROSS = 512;
const [PAGE_UNITS, PAGE_LINES] = [64, 256];
const COLOURS = 16;
/** How bright a part of a colour is at its most: five bits, spread over eight. */
const spread = (five: number): number => (five << 3) | (five >> 2);

/** A page and a colour list as a face names them, one number each. */
export interface SrWorn {
    readonly page: number;
    readonly palette: number;
}
/** How what is behind shows through, by the page's own bits: 0 half of each, 1 added on top, 3 a quarter added. */
export const srBlend = (page: number): number => (page >> 5) & 3;

/** The colour of a dot, red first, as the bytes of a number; 0 where the picture has a hole. */
export function srPicture(memory: Bytes, { page, palette }: SrWorn): (across: number, down: number) => number {
    guard(memory.length === SR_PICTURE_BYTES, 'a level’s whole block of pictures');
    guard(((page >> 7) & 3) === 0, () => `a page of another depth: ${page}`);
    const left = 2 * ((page & 15) * PAGE_UNITS - FROM_ACROSS);
    const [listAcross, listLine] = [2 * ((palette & 63) * COLOURS - FROM_ACROSS), palette >> 6];
    guard(left >= 0 && (page & 16) === 0 && listAcross >= 0 && listLine < PAGE_LINES, () => `a picture outside the level’s own: page ${page}, colours ${palette}`);
    const colours = Array.from({ length: COLOURS }, (_, i) => {
        const packed = memory.readUInt16LE(listLine * SR_PICTURE_LINE_BYTES + listAcross + 2 * i);
        return packed === 0 ? 0 : (0xff000000 | (spread((packed >> 10) & 31) << 16) | (spread((packed >> 5) & 31) << 8) | spread(packed & 31)) >>> 0;
    });
    return (across, down) => {
        const pair = memory.readUInt8(down * SR_PICTURE_LINE_BYTES + left + (across >> 1));
        return colours[(across & 1) === 0 ? pair & 15 : pair >> 4] ?? 0;
    };
}
