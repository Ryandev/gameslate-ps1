/*
 * Which of the values the decoder reads ship as tracked. adamrt/fft_decomp's target hashes match
 * the disc's files, but no build of the decomp was recorded, so its symbols and probed offsets
 * are leads, not sources (memory-offsets.md, "The decomp route"). A group whose only evidence is
 * the decomp ships once the README's Verification names three screen snapshots for it, one a
 * change; until then `fftState` leaves its fields out (unknown, never false or 0). Turn a group
 * on by adding it to `FFT_TRACKED` in the same change that records its evidence.
 */

export const FFT_EVIDENCE_GROUPS = [
    /* Chapter, story step, Gil, unexplored lands, injured and casualty counts, play time */
    'campaign',
    /* Zodiac Stones, Scriptures and Sound Novels, rare treasures (the treasure bitfield) */
    'treasures',
    /* Legendary arms in the stock and on the roster's equipment */
    'arms',
    /* Roster size, guests, highest level, unlocked jobs, Ramza's record outside battle */
    'roster',
    /* World Map flag (`onWorldMap`) */
    'worldMap',
    /* Deployment screen flag (`onDeployment`) */
    'deployment',
    /* Game-over events and finish ops */
    'gameOver',
] as const;

export type FftEvidenceGroup = (typeof FFT_EVIDENCE_GROUPS)[number];

export const FFT_TRACKED: ReadonlySet<FftEvidenceGroup> = new Set<FftEvidenceGroup>([]);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const FFT_ALL_GROUPS: ReadonlySet<FftEvidenceGroup> = new Set(FFT_EVIDENCE_GROUPS);
