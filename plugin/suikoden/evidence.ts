/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README names the run that
 * proved it (.claude/rules/memory-offsets.md). Not here yet: what is held and who has joined, for no run has opened the
 * party's bag, the vault or the stone with the names.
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
    /* Who has joined, and the castle's size */
    'joined',
] as const;

export type SuikodenEvidenceGroup = (typeof SUIKODEN_EVIDENCE_GROUPS)[number];
export const SUIKODEN_TRACKED: ReadonlySet<SuikodenEvidenceGroup> = new Set<SuikodenEvidenceGroup>([
    'place', 'position', 'worldMap', 'party', 'fight', 'potch', 'playtime', 'marks',
]);
/** Every group on: for decoder tests, and for the runs that prove them. */
export const SUIKODEN_ALL_GROUPS: ReadonlySet<SuikodenEvidenceGroup> = new Set(SUIKODEN_EVIDENCE_GROUPS);
