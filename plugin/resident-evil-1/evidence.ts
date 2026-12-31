/*
 * Which of the values the reader takes are told. A group is told only once the README's Verification names the run that showed it beside
 * the game's own screen (.claude/rules/memory-offsets.md).
 */
export const RE1_EVIDENCE_GROUPS = [
    /* What the game is doing, which room, and whose story: every state needs it */
    'place',
    /* The spot in the room, and the facing */
    'position',
    'condition',
    'ill',
    /* What is carried, and what is in the item box, with the counts */
    'bag',
    'box',
    /* The rooms been in, and the maps held */
    'explored',
    'maps',
    'doors',
    'pickups',
    'story',
    'gameOver',
] as const;

export type Re1EvidenceGroup = (typeof RE1_EVIDENCE_GROUPS)[number];
export const RE1_TRACKED: ReadonlySet<Re1EvidenceGroup> = new Set<Re1EvidenceGroup>(['place', 'position', 'condition', 'ill', 'bag', 'box', 'explored', 'maps', 'doors', 'pickups', 'story', 'gameOver']);
/** Every group on: for the reader's tests, and for the runs that will prove them. */
export const RE1_ALL_GROUPS: ReadonlySet<Re1EvidenceGroup> = new Set(RE1_EVIDENCE_GROUPS);
