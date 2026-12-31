/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README names the run that
 * proved it (.claude/rules/memory-offsets.md). `asked` hasn't one, for no screen of the game says any of it.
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
    'marks',
    /* The treasure that is gone */
    'taken',
    /* The towns come to */
    'towns',
    /* Who has joined */
    'joined',
    /* The headquarters' level */
    'castle',
    'bag',
    /* How well somebody likes the hero, how often the party ran, and who is a woman: the program asks, and no screen says */
    'asked',
] as const;
export type Suikoden2EvidenceGroup = (typeof SUIKODEN2_EVIDENCE_GROUPS)[number];
export const SUIKODEN2_TRACKED: ReadonlySet<Suikoden2EvidenceGroup> = new Set<Suikoden2EvidenceGroup>(SUIKODEN2_EVIDENCE_GROUPS.filter(group => group !== 'asked'));
/** Every group on: for decoder tests, and for the runs that prove them. */
export const SUIKODEN2_ALL_GROUPS: ReadonlySet<Suikoden2EvidenceGroup> = new Set(SUIKODEN2_EVIDENCE_GROUPS);
