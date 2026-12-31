/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README names the run that
 * proved it (.claude/rules/memory-offsets.md), and its Untracked table what would lift each of the others.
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
    /* Which Guardian Forces have joined */
    'guardians',
    /* Who has junctioned each of them */
    'junctions',
    'gil',
    'playtime',
    'seed',
    /* The story's own count */
    'story',
    'items',
    'cards',
    /* That a fight is on */
    'fights',
    /* The marks the scripts leave of what was taken */
    'finds',
    /* The weapon each of the party holds */
    'weapons',
    /* What is missing to the next level */
    'nextLevel',
    /* The most HP each of the party can have */
    'maxHp',
    /* Who is in a fight, their HP, and the party's while it lasts */
    'battle',
] as const;

export type Ff8EvidenceGroup = (typeof FF8_EVIDENCE_GROUPS)[number];

export const FF8_TRACKED: ReadonlySet<Ff8EvidenceGroup> = new Set<Ff8EvidenceGroup>([
    'place', 'position', 'worldMap', 'party', 'spells', 'guardians', 'junctions', 'gil', 'playtime', 'seed', 'story', 'items', 'cards', 'fights', 'finds', 'weapons', 'nextLevel', 'maxHp',
]);

/** Every group on: for decoder tests, and for the runs that will prove them. */
export const FF8_ALL_GROUPS: ReadonlySet<Ff8EvidenceGroup> = new Set(FF8_EVIDENCE_GROUPS);
