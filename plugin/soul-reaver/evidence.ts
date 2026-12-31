/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README names the run that proved it
 * (.claude/rules/memory-offsets.md).
 */
export const SR_EVIDENCE_GROUPS = [
    /* Whether a game is played, the level he is in and the side of the world: every state needs it */
    'place',
    /* His spot in that level, and which way he looks */
    'position',
    /* His health, how many coils it has, and the pieces found towards the next */
    'health',
    /* The power for glyphs */
    'glyph',
    /* What he has learnt */
    'abilities',
    /* What he has found for good */
    'found',
    /* The places he has been to, and the warp gates that are lit */
    'been',
] as const;
export type SrEvidenceGroup = (typeof SR_EVIDENCE_GROUPS)[number];
export const SR_TRACKED: ReadonlySet<SrEvidenceGroup> = new Set<SrEvidenceGroup>(['place', 'position', 'health', 'glyph', 'abilities', 'found', 'been']);
/** Every group on: for decoder tests, and for the runs that prove them. */
export const SR_ALL_GROUPS: ReadonlySet<SrEvidenceGroup> = new Set(SR_EVIDENCE_GROUPS);
