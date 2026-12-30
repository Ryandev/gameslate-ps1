/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import type { AssetOutput } from '@mabelguide/sdk';
import { decodePsxTim, psxIconOutput } from '../psx-tim.js';
import { XG_DISC_DIRS, type XgDiscFs } from './addresses.js';
import type { XgPersonId } from './manual-text.js';

/*
 * Ref's Characters, each with the game's own picture of them, read from the player's disc at
 * asset-build time and never committed (data-licensing.md).
 *
 * Seven of them join the party, and show the Status screen portrait the Hangar shows (icons.ts):
 * one person, one picture. The other six show the portrait their dialogue box draws, a 64 x 64
 * 8-bit TIM of its own, `Dir 4 File 0x46 + n` (Noah's `battleDialogLoadPortrait`), the same on both
 * discs. Which number is whose is the disc's: a field script sets a speaker's portrait
 * (opcode `FE 0D`) before the lines that open with their name. `portraits.test.ts` counts them.
 */

export const XG_PORTRAITS_ASSET_ID = 'portraits';
const PORTRAIT_FILE_BASE = 0x46;
export const XG_PORTRAIT_SIZE = 64;
/* drawn twice its size, pixel for pixel, as the Status portraits are */
const PORTRAIT_SCALE = 2;

/** The dialogue portraits, by the file number past `Dir 4 File 0x46`. */
export const XG_DIALOGUE_PORTRAITS = {
    grahf: 41,
    shakhan: 60,
    ramsus: 43,
    miang: 42,
    margie: 26,
    wiseman: 49,
} as const satisfies Partial<Record<XgPersonId, number>>;

type XgDialogueFace = keyof typeof XG_DIALOGUE_PORTRAITS;

export const XG_DIALOGUE_FACES: readonly XgDialogueFace[] = ['grahf', 'shakhan', 'ramsus', 'miang', 'margie', 'wiseman'];

const dialogueIconId = (person: XgDialogueFace): string => `portrait_${person}`;

/** The icon each person's Ref entry names. */
export const XG_PERSON_ICONS: Readonly<Record<XgPersonId, string>> = {
    fei: 'icon_fei',
    citan: 'icon_citan',
    elly: 'icon_elly',
    bart: 'icon_bart',
    rico: 'icon_rico',
    billy: 'icon_billy',
    maria: 'icon_maria',
    grahf: dialogueIconId('grahf'),
    shakhan: dialogueIconId('shakhan'),
    ramsus: dialogueIconId('ramsus'),
    miang: dialogueIconId('miang'),
    margie: dialogueIconId('margie'),
    wiseman: dialogueIconId('wiseman'),
};

/** The portraits asset: the dialogue portrait of each person who never joins the party. */
export function xgPortraitOutputs(fs: Pick<XgDiscFs, 'readFile'>): AssetOutput[] {
    return XG_DIALOGUE_FACES.map(person => {
        const file = PORTRAIT_FILE_BASE + XG_DIALOGUE_PORTRAITS[person];
        const bytes = fs.readFile(XG_DISC_DIRS.field, file);
        if (!bytes) throw new Error(`Xenogears Dir 4 File ${file} (${person}'s portrait) missing from disc`);
        const tim = decodePsxTim(bytes);
        if (tim.width !== XG_PORTRAIT_SIZE || tim.height !== XG_PORTRAIT_SIZE) {
            throw new Error(`Xenogears Dir 4 File ${file} is ${tim.width}x${tim.height}, not a ${XG_PORTRAIT_SIZE}x${XG_PORTRAIT_SIZE} portrait`);
        }
        return psxIconOutput(dialogueIconId(person), tim.pixels, XG_PORTRAIT_SIZE, XG_PORTRAIT_SIZE, PORTRAIT_SCALE);
    });
}
