/*
 * Which of the values the decoder reads are shown. A group goes in once the README names the run that proved it
 * (.claude/rules/memory-offsets.md); until then it is only read by the tests and by the runs.
 */
export const BOF4_EVIDENCE_GROUPS = [
    /* What the game is doing, the map and its section: every state needs it */
    'place',
    /* Where the leader stands, on which floor, and the way they look */
    'position',
    /* Who is in the party, with HP and AP */
    'party',
    /* Their level and what they wear */
    'gear',
    /* How far each is from the next level */
    'next',
    'zenny',
    'playtime',
    /* The lists of what is held */
    'items',
    /* Which things were ever held */
    'had',
    /* The magic each one knows */
    'magic',
    /* The story's marks */
    'marks',
    /* Which chests are opened and which hidden things are found */
    'treasure',
    /* What the masters look at, and what each has given */
    'masters',
    /* Which kinds of enemy were beaten */
    'kinds',
    /* Those who are fought, with their health */
    'foes',
    /* The shapes one can change into */
    'shapes',
] as const;

export type Bof4EvidenceGroup = (typeof BOF4_EVIDENCE_GROUPS)[number];
/** Every group: for decoder tests, and for the runs that prove them. */
export const BOF4_ALL_GROUPS: ReadonlySet<Bof4EvidenceGroup> = new Set(BOF4_EVIDENCE_GROUPS);
/** All of them by the runs of 2026-12-31; the README says what of each was seen, and its Caveats what wasn't. */
export const BOF4_TRACKED = BOF4_ALL_GROUPS;
