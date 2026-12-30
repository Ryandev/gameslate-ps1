import { guard, guardNotNull, type AssetDescriptor, type AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../../psx-iso.js';
import { cropRgba, decodePsxTim, type DecodedPsxTim } from '../../psx-tim.js';
import { listShFiles, readShFile, type ShFile } from './disc-files.js';
import { readShSheets, SH_PIXEL, SH_SHEET_NUMBERS, SH_SHEET_SIZE, type ShPiece, type ShSheet } from './marks.js';
import { readShProgram } from './program.js';

/* The sheets and the red pen's marks as pictures, made on the player's PC from their disc. */

export const SH_MARKS_ASSET = 'sheet-marks';
export const shSheetId = (sheet: number): string => `sheet-${sheet}`;

const ENCODING = { format: 'webp', lossless: true } as const;
const CHANNELS = 4;
const FULL = 255;

/** What the parts share, read once from a disc. */
export interface ShSheetDisc {
    readonly sheets: readonly ShSheet[];
    readonly picture: (file: number, folderAndStart: string) => DecodedPsxTim;
}

export function openShSheets(disc: Pick<PsxDisc, 'exe' | 'readRange' | 'sectorCount'>): ShSheetDisc {
    const files: readonly ShFile[] = listShFiles(disc);
    return {
        sheets: readShSheets(readShProgram(disc)),
        picture: (number, folderAndStart) => {
            const file = files[number];
            guardNotNull(file, `Silent Hill has no file ${number}`);
            guard(file.path.startsWith(folderAndStart), `file ${number} is ${file.path}, not a ${folderAndStart}`);
            return decodePsxTim(readShFile(disc, file));
        },
    };
}

/** Each pixel twice as wide, as the game's screen shows it. */
function widened(pixels: Uint8Array, width: number): Uint8Array {
    const out = new Uint8Array(pixels.length * SH_PIXEL.across);
    const outWidth = width * SH_PIXEL.across;
    for (let i = 0; i * CHANNELS < out.length; i++) {
        const from = (Math.floor(i / outWidth) * width + Math.floor((i % outWidth) / SH_PIXEL.across)) * CHANNELS;
        for (let c = 0; c < CHANNELS; c++) out[i * CHANNELS + c] = pixels[from + c] ?? 0;
    }
    return out;
}

function sheetPicture(disc: ShSheetDisc, { number, pictureFile }: ShSheet): AssetOutput {
    const { width, height, pixels } = disc.picture(pictureFile, 'TIM/MP_');
    guard(width * SH_PIXEL.across === SH_SHEET_SIZE.width && height * SH_PIXEL.down === SH_SHEET_SIZE.height, `sheet ${number}'s picture is ${width} by ${height}`);
    /* black is the console's see-through colour, and black is what is behind the sheet */
    for (let i = CHANNELS - 1; i < pixels.length; i += CHANNELS) pixels[i] = FULL;
    return { kind: 'image', id: shSheetId(number), purpose: 'map', encoding: ENCODING, ...SH_SHEET_SIZE, pixels: widened(pixels, width) };
}

/** The pen's colours are what it takes away from the paper: no red, and much of the green and blue. See-through where it takes nothing. */
function penOf(cut: Uint8Array): Uint8Array {
    const pen = cut.slice();
    for (let i = 0; i < pen.length; i += CHANNELS) pen[i + CHANNELS - 1] = pen[i] || pen[i + 1] || pen[i + 2] ? FULL : 0;
    return pen;
}

/** Every piece some sheet uses, once. */
export function shPieces(sheets: readonly ShSheet[]): ShPiece[] {
    const pieces = new Map(sheets.flatMap(s => s.marks).flatMap(m => m.forms).map(({ piece }) => [piece.id, piece]));
    return [...pieces.values()];
}

function markPictures(disc: ShSheetDisc): AssetOutput[] {
    const pictures = new Map<number, DecodedPsxTim>();
    return shPieces(disc.sheets).map(({ id, file, left, top, width, height }): AssetOutput => {
        const whole = pictures.get(file) ?? disc.picture(file, 'TIM/MR_');
        pictures.set(file, whole);
        const cut = cropRgba(whole.pixels, whole.width, whole.height, left, top, width, height);
        const pixels = widened(penOf(cut), width);
        return { kind: 'image', id, purpose: 'icon', encoding: ENCODING, width: width * SH_PIXEL.across, height: height * SH_PIXEL.down, pixels };
    });
}

/** The parts of an asset build: a picture for each sheet, then all the marks' small pictures. */
export const shSheetParts = (): AssetDescriptor[] => [
    ...SH_SHEET_NUMBERS.map(n => ({ id: shSheetId(n), label: `Paper map ${n}` })),
    { id: SH_MARKS_ASSET, label: 'The marks on the paper maps' },
];

export function buildShSheetPart(id: string, disc: ShSheetDisc): AssetOutput[] {
    if (id === SH_MARKS_ASSET) return markPictures(disc);
    const sheet = disc.sheets.find(s => shSheetId(s.number) === id);
    guardNotNull(sheet, `unknown Silent Hill part "${id}"`);
    return [sheetPicture(disc, sheet)];
}
