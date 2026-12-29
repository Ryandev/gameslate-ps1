/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README's
 * Verification names the run's evidence for it (.claude/rules/memory-offsets.md); until then it is
 * under Untracked there. Turn one on by adding it to `SH_TRACKED` in the change that records it.
 */
export const SH_EVIDENCE_GROUPS = [
    /* Which map, and what the game is doing: every state needs it */
    'place',
    /* Harry's spot and facing */
    'position',
    'health',
    /* The weapon in hand, its rounds and those to spare */
    'weapon',
    'items',
    /* The paper maps he has */
    'sheets',
    /* The light and the radio, on or off */
    'light',
    /* The save's named marks of the story */
    'story',
    /* The living creatures about */
    'enemies',
    'playtime',
    'difficulty',
    'gameOver',
] as const;

export type ShEvidenceGroup = (typeof SH_EVIDENCE_GROUPS)[number];

/** All but two: no run has shown a creature beside the count of them, nor a Game Over. */
export const SH_TRACKED: ReadonlySet<ShEvidenceGroup> = new Set<ShEvidenceGroup>([
    'place',
    'position',
    'health',
    'weapon',
    'items',
    'sheets',
    'light',
    'story',
    'playtime',
    'difficulty',
]);

/** Every group on: for decoder tests, and for the runs that will prove them. */
export const SH_ALL_GROUPS: ReadonlySet<ShEvidenceGroup> = new Set(SH_EVIDENCE_GROUPS);
