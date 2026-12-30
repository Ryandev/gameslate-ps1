import type { AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { cropRgba, decodePsxTim, psxIconOutput } from '../psx-tim.js';
import type { LomPersonId } from './manual-text.js';

/*
 * The Characters' pictures: the paintings of the game's own encyclopedia. Each of its pages is one
 * file (ANA/ZUKAN_P/Znn/JTnnnn.DAT) that keeps four parts: where the picture's pieces go on the
 * page, the title and text, the picture (a TIM), and an end. The page's title says who it is.
 */

export const LOM_PORTRAITS_ID = 'portraits';

/** Each person's page (portraits.test.ts holds each to the page's title). */
export const LOM_PAGES: Readonly<Record<LomPersonId, number>> = {
    'lil-cactus': 376,
    niccolo: 352,
    daena: 354,
    pearl: 357,
    elazul: 359,
    escad: 353,
    sierra: 356,
    larc: 355,
    lisa: 362,
    bud: 361,
};

const people = Object.keys(LOM_PAGES).filter((id): id is LomPersonId => id in LOM_PAGES);

export const lomPortraitIcon = (id: LomPersonId): string => `lom_person_${id}`;

const PAGES_A_FOLDER = 110;
export const lomPagePath = (page: number): string =>
    `ANA/ZUKAN_P/Z${String(Math.floor(page / PAGES_A_FOLDER)).padStart(2, '0')}/JT${String(page).padStart(4, '0')}.DAT`;

const PIECE_BYTES = 16;

interface Piece {
    readonly left: number;
    readonly top: number;
    readonly u: number;
    readonly v: number;
    readonly width: number;
    readonly height: number;
}

/** A page's picture, its pieces put where the page puts them. */
export function lomPagePicture(file: Uint8Array): { readonly width: number; readonly height: number; readonly pixels: Uint8Array } {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const [piecesAt, pictureAt, end] = [view.getUint32(4, true), view.getUint32(12, true), view.getUint32(16, true)];
    const u16 = (at: number): number => view.getUint16(at, true);
    const pieces = Array.from({ length: view.getUint32(piecesAt, true) }, (_, i): Piece => {
        const at = piecesAt + 4 + i * PIECE_BYTES;
        return { left: u16(at), top: u16(at + 2), u: u16(at + 4), v: u16(at + 6), width: u16(at + 8), height: u16(at + 10) };
    });
    if (pieces.length === 0) throw new Error('the page has no picture');
    const sheet = decodePsxTim(file.subarray(pictureAt, end));
    const left = pieces.reduce((n, p) => Math.min(n, p.left), Infinity);
    const top = pieces.reduce((n, p) => Math.min(n, p.top), Infinity);
    const width = pieces.reduce((n, p) => Math.max(n, p.left + p.width - left), 0);
    const height = pieces.reduce((n, p) => Math.max(n, p.top + p.height - top), 0);
    const pixels = new Uint8Array(width * height * 4);
    for (const p of pieces) {
        if (p.u + p.width > sheet.width || p.v + p.height > sheet.height) throw new Error('a piece of the page is off its picture');
        const piece = cropRgba(sheet.pixels, sheet.width, sheet.height, p.u, p.v, p.width, p.height);
        for (let y = 0; y < p.height; y++) {
            pixels.set(piece.subarray(y * p.width * 4, (y + 1) * p.width * 4), ((p.top - top + y) * width + p.left - left) * 4);
        }
    }
    return { width, height, pixels };
}

export function lomPortraitOutputs(disc: Pick<PsxDisc, 'findFile' | 'readRange'>): AssetOutput[] {
    return people.map(id => {
        const path = lomPagePath(LOM_PAGES[id]);
        const entry = disc.findFile(path);
        if (!entry) throw new Error(`${path} missing on Legend of Mana disc`);
        const { width, height, pixels } = lomPagePicture(disc.readRange(entry.lba, entry.size));
        return psxIconOutput(lomPortraitIcon(id), pixels, width, height, 1);
    });
}
