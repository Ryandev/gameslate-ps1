/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README names the run that
 * proved it (.claude/rules/memory-offsets.md). None has yet, so Mabel shows nothing live for this game.
 */
export const FF8_EVIDENCE_GROUPS = [
    /* Which field, or the World Map: every state needs it */
    'place',
    /* The player's spot and facing in a field */
    'position',
    /* The player's spot on the World Map */
    'worldMap',
    /* Who is in the party, their level and HP */
    'party',
    'spells',
    'guardians',
    'gil',
    'playtime',
    'seed',
    /* The story's own count */
    'story',
    'items',
    'cards',
    /* The marks the scripts leave of what was taken */
    'finds',
] as const;

export type Ff8EvidenceGroup = (typeof FF8_EVIDENCE_GROUPS)[number];

export const FF8_TRACKED: ReadonlySet<Ff8EvidenceGroup> = new Set<Ff8EvidenceGroup>();

/** Every group on: for decoder tests, and for the runs that will prove them. */
export const FF8_ALL_GROUPS: ReadonlySet<Ff8EvidenceGroup> = new Set(FF8_EVIDENCE_GROUPS);
