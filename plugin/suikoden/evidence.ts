/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README names the run that
 * proved it (.claude/rules/memory-offsets.md). Each has had one (2026-12-31), but for one value in them: no screen of the
 * game writes the headquarters' level, so it rests on the save's layout and a finished save. A new value starts outside
 * the set until its own run.
 */
export const SUIKODEN_EVIDENCE_GROUPS = [
    /* Whether a game is played, the place and its screen: every state needs it */
    'place',
    /* The hero's spot and facing in a place */
    'position',
    /* His spot on the World Map */
    'worldMap',
    /* The six in the party: level, health, magic, what they wear; and who walks behind */
    'party',
    /* Their health while a fight goes on */
    'fight',
    'potch',
    'playtime',
    /* The bag, what everyone carries and the castle's vault */
    'items',
    /* The story's marks, and what was taken */
    'marks',
    /* Who has joined, which a run showed; and the headquarters' level, which none has */
    'joined',
] as const;

export type SuikodenEvidenceGroup = (typeof SUIKODEN_EVIDENCE_GROUPS)[number];
export const SUIKODEN_TRACKED: ReadonlySet<SuikodenEvidenceGroup> = new Set<SuikodenEvidenceGroup>([
    'place', 'position', 'worldMap', 'party', 'fight', 'potch', 'playtime', 'items', 'marks', 'joined',
]);
/** Every group on: for decoder tests, and for the runs that prove them. */
export const SUIKODEN_ALL_GROUPS: ReadonlySet<SuikodenEvidenceGroup> = new Set(SUIKODEN_EVIDENCE_GROUPS);
