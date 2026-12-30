import { guardNotNull, type AssetOutput } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { cropRgba, psx4bppToRgba, psxIconOutput } from '../psx-tim.js';
import { FFT_GENERIC_JOBS } from './items.js';
import { FFT_PEOPLE, type FftPersonId } from './manual-text.js';

/*
 * Ref's Characters and the job tree, each with the portrait the game's own unit lists draw, read from the
 * player's disc at asset-build time and never committed (data-licensing.md).
 *
 * `EVENT/WLDFACE.BIN` is four pages of 256 x 256, 4 bits a pixel (0x8000 bytes each). A page holds
 * 40 portraits of 32 x 48, eight to a row, in its first 240 lines, and their 40 colour tables of
 * 16 one after another in its last 16. Colour 0 is the flat backdrop round the head, which the
 * game's parchment windows share; it is left clear here.
 *
 * Who is who is the disc's own: BATTLE.BIN's sprite table names a sheet (`BATTLE/*.SPR`) for each
 * person's number, the game's name list (`EVENT/WORLD.LZW`) names that number, and each sheet holds
 * the same portrait on its side at (80, 256). `portraits.test.ts` holds every row below to all three.
 */

export const FFT_PORTRAITS_ASSET_ID = 'portraits';
export const FFT_FACE_FILE = 'EVENT/WLDFACE.BIN';
export const FFT_PORTRAIT_WIDTH = 32;
export const FFT_PORTRAIT_HEIGHT = 48;
const PAGE_BYTES = 0x8000;
const PAGE_SIZE_PX = 256;
const PORTRAITS_PER_ROW = 8;
const PORTRAITS_PER_PAGE = 40;
const PAGE_COUNT = 4;
const COLOUR_TABLES_OFF = 240 * (PAGE_SIZE_PX / 2);
const COLOUR_TABLE_BYTES = 32;
/* drawn three times its size, pixel for pixel, so a phone doesn't blur it */
const PORTRAIT_SCALE = 3;

/**
 * Each person's portrait number, their earliest face in the story: the cadets Ramza and Delita
 * (not their later chapters' faces, 1, 2, 120 and 121) and the Death Corps' Wiegraf (not 128).
 * Miluda has no face of her own: the game draws her as its lady Knight.
 */
export const FFT_PORTRAITS: Readonly<Record<FftPersonId, number>> = {
    ramza: 0,
    delita: 3,
    ovelia: 5,
    agrias: 23,
    gafgarion: 13,
    larg: 124,
    goltana: 125,
    alma: 21,
    teta: 16,
    algus: 4,
    zalbag: 122,
    dycedarg: 123,
    wiegraf: 133,
    miluda: 30,
    elmdor: 130,
    mustadio: 19,
    draclau: 129,
    olan: 12,
    simon: 10,
    izlude: 137,
    rafa: 14,
    malak: 15,
};

/**
 * Each job's portrait number: a man's, as Ramza is one, and a woman's for the Dancer. A job's sheets
 * are in the sprite table by job number, a man's and then a woman's.
 */
export const FFT_JOB_FACES: Readonly<Record<string, number>> = {
    Squire: 25,
    Chemist: 27,
    Knight: 29,
    Archer: 31,
    Monk: 33,
    Priest: 35,
    Wizard: 37,
    'Time Mage': 39,
    Summoner: 41,
    Thief: 43,
    Mediator: 45,
    Oracle: 47,
    Geomancer: 49,
    Lancer: 51,
    Samurai: 53,
    Ninja: 55,
    Calculator: 57,
    Bard: 59,
    Dancer: 60,
    Mime: 61,
};

/** The icon id a job's portrait is filed under. */
export const fftJobIconId = (careerSlot: number): string => `fft_job_${careerSlot}`;

/** The icon id a person's portrait is filed under, the one their Ref entry names. */
export const fftPortraitIconId = (person: FftPersonId): string => `fft_portrait_${person}`;

/** Portrait `index` of WLDFACE.BIN, 32 x 48 RGBA, its backdrop clear. */
export function readFftPortrait(faces: Uint8Array, index: number): Uint8Array {
    const page = Math.floor(index / PORTRAITS_PER_PAGE);
    const slot = index % PORTRAITS_PER_PAGE;
    if (!Number.isInteger(index) || page < 0 || page >= PAGE_COUNT) throw new RangeError(`${FFT_FACE_FILE} has no portrait ${index}`);
    if (faces.length < PAGE_COUNT * PAGE_BYTES) throw new RangeError(`${FFT_FACE_FILE} is ${faces.length} bytes, not ${PAGE_COUNT * PAGE_BYTES}`);
    const pageBytes = faces.subarray(page * PAGE_BYTES, (page + 1) * PAGE_BYTES);
    const tableOff = COLOUR_TABLES_OFF + slot * COLOUR_TABLE_BYTES;
    const colours = pageBytes.slice(tableOff, tableOff + COLOUR_TABLE_BYTES);
    colours[0] = 0;
    colours[1] = 0;
    const sheet = psx4bppToRgba(pageBytes, colours, PAGE_SIZE_PX, PAGE_SIZE_PX);
    return cropRgba(
        sheet,
        PAGE_SIZE_PX,
        PAGE_SIZE_PX,
        (slot % PORTRAITS_PER_ROW) * FFT_PORTRAIT_WIDTH,
        Math.floor(slot / PORTRAITS_PER_ROW) * FFT_PORTRAIT_HEIGHT,
        FFT_PORTRAIT_WIDTH,
        FFT_PORTRAIT_HEIGHT,
    );
}

/** The portraits asset: one icon per person in Ref's Characters, and one per job. */
export function fftPortraitOutputs(disc: PsxDisc): AssetOutput[] {
    const entry = disc.findFile(FFT_FACE_FILE);
    if (!entry) throw new Error(`${FFT_FACE_FILE} missing on Final Fantasy Tactics disc`);
    const faces = disc.readRange(entry.lba, entry.size);
    const picture = (iconId: string, index: number): AssetOutput =>
        psxIconOutput(iconId, readFftPortrait(faces, index), FFT_PORTRAIT_WIDTH, FFT_PORTRAIT_HEIGHT, PORTRAIT_SCALE);
    return [
        ...FFT_PEOPLE.map(({ id }) => picture(fftPortraitIconId(id), FFT_PORTRAITS[id])),
        ...FFT_GENERIC_JOBS.map(({ careerSlot, name }) => {
            const face = FFT_JOB_FACES[name];
            guardNotNull(face, () => `the job ${name} has no portrait number`);
            return picture(fftJobIconId(careerSlot), face);
        }),
    ];
}
