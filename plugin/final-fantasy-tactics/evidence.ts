/*
 * Which of the values the decoder reads ship as tracked. adamrt/fft_decomp builds the disc's five
 * program files byte for byte, and shared saves' own screens have shown every group (the README's
 * Verification). A group a later change adds stays off until a screen backs it: `fftState` leaves
 * its fields out (unknown, never false or 0).
 */

export const FFT_EVIDENCE_GROUPS = [
    /* Chapter, story step, Gil, injured and casualty counts, play time */
    'campaign',
    /* The Brave Story's two lists: treasures (Zodiac Stones, Scriptures and Sound Novels, what bar
     * jobs find) and Unexplored Lands */
    'treasures',
    /* Legendary arms in the stock and on the roster's equipment */
    'arms',
    /* Roster size, guests, highest level, unlocked jobs, Ramza's record outside battle */
    'roster',
    /* Found bits of the battlefields' Move-Find tiles */
    'hiddenItems',
    /* The World Map: the player's place and facing, its menus as paused, `onWorldMap`, and which
     * places are on it */
    'worldMap',
    /* Deployment screen flag (`onDeployment`) */
    'deployment',
    /* Game-over events and finish ops */
    'gameOver',
] as const;

export type FftEvidenceGroup = (typeof FFT_EVIDENCE_GROUPS)[number];

export const FFT_TRACKED: ReadonlySet<FftEvidenceGroup> = new Set<FftEvidenceGroup>([
    'treasures',
    'arms',
    'roster',
    'hiddenItems',
    'worldMap',
    'campaign',
    'deployment',
    'gameOver',
]);

/** Every group on, whichever ship: for decoder tests and evidence runs. */
export const FFT_ALL_GROUPS: ReadonlySet<FftEvidenceGroup> = new Set(FFT_EVIDENCE_GROUPS);
