/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README names the run that
 * proved it (.claude/rules/memory-offsets.md). Not here yet: the camera, whose second side no run has shown.
 */
export const FF9_EVIDENCE_GROUPS = [
    /* Which field, or the World Map: every state needs it */
    'place',
    /* The player's spot and facing in a field */
    'position',
    /* Which of a field's cameras is in use, so which side of it is shown */
    'camera',
    /* The player's spot on the World Map */
    'worldMap',
    /* The four in the party: level, HP, MP, magic stones */
    'party',
    'gil',
    'playtime',
    /* The story's own count */
    'story',
    'items',
    'keyItems',
    /* The marks the scripts leave of what was opened */
    'finds',
] as const;

export type Ff9EvidenceGroup = (typeof FF9_EVIDENCE_GROUPS)[number];

export const FF9_TRACKED: ReadonlySet<Ff9EvidenceGroup> = new Set<Ff9EvidenceGroup>([
    'place', 'position', 'worldMap', 'party', 'gil', 'playtime', 'story', 'items', 'keyItems', 'finds',
]);

/** Every group on: for decoder tests, and for the runs that prove them. */
export const FF9_ALL_GROUPS: ReadonlySet<Ff9EvidenceGroup> = new Set(FF9_EVIDENCE_GROUPS);
