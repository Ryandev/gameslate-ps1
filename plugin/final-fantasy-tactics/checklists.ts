import type { CollectibleEntry, Condition } from '@mabelguide/sdk';
import { FFT_GENERIC_JOBS } from './items.js';
import { fftJobIconId } from './portraits.js';

/*
 * What each count on Items has left (design rule 12). The treasures' and lands' names are read
 * from the player's disc; the save's own bits tick them. No job is tied to an item: a job that
 * finds treasure (or a land) gives one at random of those still missing, so every row says that.
 */

export const FFT_CHECKLISTS_ASSET_ID = 'checklists';
export const FFT_CHECKLISTS_FILE = `notes/${FFT_CHECKLISTS_ASSET_ID}.json`;
export const FFT_TREASURES_KEY = 'treasures';
export const FFT_LANDS_KEY = 'lands';

/** The save's treasure bits: treasure `t` is bit `t + 1` (`SCRIPT_VAR_TREASURE_FIRST`). */
export const FFT_TREASURES_SET = 'treasures';
/** The save's Unexplored Land bits: land `n` is bit `n`. */
export const FFT_LANDS_SET = 'unexploredLands';

/* The bar's jobs draw from treasures 0 to 30; 17 to 20 are the Sound Novels, a list of their own */
const BAR_TREASURE_COUNT = 31;
const NOVEL_TREASURES = new Set([17, 18, 19, 20]);
export const FFT_BAR_TREASURES: readonly number[] = Array.from(
    { length: BAR_TREASURE_COUNT },
    (_, t) => t,
).filter(t => !NOVEL_TREASURES.has(t));
export const FFT_LAND_COUNT = 16;

/* The bar jobs that find each, all counted on the disc (checklists.test.ts) */
export const FFT_TREASURE_JOB_COUNT = 31;
export const FFT_LAND_JOB_COUNT = 16;

/* `EVENT/WORLD.LZW` text sections */
export const FFT_LAND_NAMES_SECTION = 27;
export const FFT_TREASURE_NAMES_SECTION = 28;

export const FFT_TREASURE_WHERE = `Any bar job that finds treasure: each success turns up one you lack, at random. There are ${FFT_TREASURE_JOB_COUNT} such jobs across the towns' bars; a failed one is offered again later.`;
const LAND_WHERE = `Any bar job that finds a new land: each success turns up one you lack, at random. There are ${FFT_LAND_JOB_COUNT} such jobs across the towns' bars; a failed one is offered again later.`;

export const fftBit = (set: string, bit: number): Condition => ({
    bit: { set, index: bit >> 3, mask: 1 << (bit & 7) },
});

function nameAt(names: readonly string[], index: number, what: string): string {
    const name = names[index];
    if (!name) throw new RangeError(`the disc names no ${what} ${index}`);
    return name;
}

export function fftChecklistsFile(names: {
    readonly treasures: readonly string[];
    readonly lands: readonly string[];
}): Record<string, CollectibleEntry[]> {
    return {
        [FFT_TREASURES_KEY]: FFT_BAR_TREASURES.map(t => ({
            id: `treasure_${t}`,
            name: nameAt(names.treasures, t, 'treasure'),
            locationName: 'Bar jobs',
            where: FFT_TREASURE_WHERE,
            collectedBy: fftBit(FFT_TREASURES_SET, t + 1),
        })),
        [FFT_LANDS_KEY]: Array.from({ length: FFT_LAND_COUNT }, (_, n) => ({
            id: `land_${n}`,
            name: nameAt(names.lands, n, 'Unexplored Land'),
            locationName: 'Bar jobs',
            where: LAND_WHERE,
            collectedBy: fftBit(FFT_LANDS_SET, n),
        })),
    };
}

/* Only a woman can be a Dancer: the game clears the job from every man's list, Ramza's too
 * (`job_calculate_unlocks`) */
const DANCER_SLOT = 18;
export const FFT_RAMZA_JOBS = FFT_GENERIC_JOBS.filter(j => j.careerSlot !== DANCER_SLOT);

/* Which of the two starting jobs a job's levels grow from */
const FROM_CHEMIST = new Set([1, 5, 6, 7, 8, 10, 11, 16, 17]);
const MIME_SLOT = 19;
function jobGroup(careerSlot: number): string {
    if (careerSlot === MIME_SLOT) return 'From Squire and Chemist';
    return FROM_CHEMIST.has(careerSlot) ? 'From Chemist' : 'From Squire';
}

export const FFT_JOB_ENTRIES: readonly CollectibleEntry[] = FFT_RAMZA_JOBS.map(j => ({
    id: `job_${j.careerSlot}`,
    name: j.name,
    icon: fftJobIconId(j.careerSlot),
    locationName: jobGroup(j.careerSlot),
    where: j.prereq,
    collectedBy: { flag: `job_${j.careerSlot}` },
}));
