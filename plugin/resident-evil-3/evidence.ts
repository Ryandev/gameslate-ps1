/*
 * Which of the values the reader takes are told. A group is told only once the README's Verification names the run that showed it beside
 * the game's own screen (.claude/rules/memory-offsets.md).
 */
export const RE3_EVIDENCE_GROUPS = [
    /* What the game is doing and which room: every state needs it */
    'place',
    /* The spot in the room, and the facing */
    'position',
    'condition',
    /* The two marks that make a player ill, whatever their health */
    'ill',
    /* What is carried, with its counts */
    'bag',
    /* What is in the item box */
    'box',
    /* The rooms been in */
    'explored',
    /* The maps held: each shows its whole sheet */
    'maps',
    /* The locks undone */
    'doors',
    /* The things picked up in the first two stages */
    'pickups',
    /* Those of the later stages, in marks of their own */
    'latePickups',
    /* What has happened in the story */
    'story',
    'gameOver',
] as const;

export type Re3EvidenceGroup = (typeof RE3_EVIDENCE_GROUPS)[number];

export const RE3_TRACKED: ReadonlySet<Re3EvidenceGroup> = new Set<Re3EvidenceGroup>(['place', 'position', 'condition', 'bag', 'box', 'explored', 'doors', 'pickups', 'latePickups', 'gameOver']);

/** Every group on: for the reader's tests, and for the runs that will prove them. */
export const RE3_ALL_GROUPS: ReadonlySet<Re3EvidenceGroup> = new Set(RE3_EVIDENCE_GROUPS);
