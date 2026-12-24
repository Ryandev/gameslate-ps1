/*
 * Which of the values the decoder reads ship as tracked. adamrt/fft_decomp builds the disc's five
 * program files byte for byte (the README's Verification records it), so a value it names beyond
 * doubt ships with an "(untested)" caveat until a screen shows it (HONEST-01). A group that rests
 * on a guess, or that nobody has checked against that build, stays off: `fftState` leaves its
 * fields out (unknown, never false or 0).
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
    /* The World Map: the player's place and facing, its menus as paused, `onWorldMap` */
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
]);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const FFT_ALL_GROUPS: ReadonlySet<FftEvidenceGroup> = new Set(FFT_EVIDENCE_GROUPS);
