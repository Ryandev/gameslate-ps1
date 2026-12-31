/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README names the run that
 * proved it (.claude/rules/memory-offsets.md). Two haven't had theirs: the program's own scripts read them where the
 * decoder does, but nothing on a screen of ours has said the same yet.
 */
export const SUIKODEN2_EVIDENCE_GROUPS = [
    /* Whether a game is played, the place and its screen: every state needs it */
    'place',
    /* The hero's spot and facing in a place */
    'position',
    'worldMap',
    /* The six in the party: level, health */
    'party',
    /* Their health while a fight goes on */
    'fight',
    'potch',
    'playtime',
    /* The story's marks, what was taken, the towns come to, and what else the scripts ask */
    'marks',
    /* Who has joined, and the headquarters' level */
    'joined',
] as const;
export type Suikoden2EvidenceGroup = (typeof SUIKODEN2_EVIDENCE_GROUPS)[number];
export const SUIKODEN2_TRACKED: ReadonlySet<Suikoden2EvidenceGroup> = new Set<Suikoden2EvidenceGroup>(['place', 'position', 'worldMap', 'party', 'fight', 'potch', 'playtime']);
/** Every group on: for decoder tests, and for the runs that prove them. */
export const SUIKODEN2_ALL_GROUPS: ReadonlySet<Suikoden2EvidenceGroup> = new Set(SUIKODEN2_EVIDENCE_GROUPS);
