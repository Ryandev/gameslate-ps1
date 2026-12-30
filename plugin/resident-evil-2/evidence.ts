/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README's Verification
 * names the run that showed it beside the game's own screen (.claude/rules/memory-offsets.md); until then it
 * is under "Not seen" there. Turn one on by adding it to `RE2_TRACKED` in the change that records it.
 */
export const RE2_EVIDENCE_GROUPS = [
    /* What the game is doing and which room: every state needs it */
    'place',
    /* The spot and facing on the game's own page */
    'position',
    /* Leon or Claire, first scenario or second */
    'scenario',
    'condition',
    /* What is carried, with its counts */
    'bag',
    /* What is in the item box */
    'box',
    /* The rooms been in, the floors been on and the floor maps held */
    'explored',
    /* The locks opened with a key */
    'doors',
    /* The things picked up */
    'pickups',
    /* Those of parts 5 to 7, which have marks of their own */
    'latePickups',
    /* What has happened in the story, in the save's two sets of marks for it */
    'story',
    'gameOver',
] as const;

export type Re2EvidenceGroup = (typeof RE2_EVIDENCE_GROUPS)[number];

/** All of them: each has been seen on the game's own screen (README, Verification). */
export const RE2_TRACKED: ReadonlySet<Re2EvidenceGroup> = new Set<Re2EvidenceGroup>(['place', 'position', 'scenario', 'condition', 'bag', 'box', 'explored', 'doors', 'pickups', 'latePickups', 'story', 'gameOver']);

/** Every group on: for decoder tests, and for the runs that will prove them. */
export const RE2_ALL_GROUPS: ReadonlySet<Re2EvidenceGroup> = new Set(RE2_EVIDENCE_GROUPS);
