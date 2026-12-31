/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README names the run that
 * proved it (.claude/rules/memory-offsets.md). A new value starts outside the set until its own run.
 */
export const FFIV_EVIDENCE_GROUPS = [
    /* Whether a game is played, and the place: every state needs it */
    'place',
    /* The party's square and which way it looks, in a place */
    'position',
    /* The same on the three worlds, on foot or not */
    'worldMap',
    /* The five: who, level, health, magic points, what they wear */
    'party',
    /* Their health while a fight goes on */
    'fight',
    'gil',
    'playtime',
    /* The bag */
    'items',
    /* What has happened, by the game's own marks */
    'events',
    /* Which chests are open */
    'chests',
    /* Who has learned which spells */
    'spells',
] as const;

export type FfivEvidenceGroup = (typeof FFIV_EVIDENCE_GROUPS)[number];
export const FFIV_TRACKED: ReadonlySet<FfivEvidenceGroup> = new Set<FfivEvidenceGroup>(FFIV_EVIDENCE_GROUPS);
/** Every group on: for decoder tests, and for the runs that prove them. */
export const FFIV_ALL_GROUPS: ReadonlySet<FfivEvidenceGroup> = new Set(FFIV_EVIDENCE_GROUPS);
