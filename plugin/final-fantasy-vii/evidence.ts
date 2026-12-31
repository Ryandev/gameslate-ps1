/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README's
 * Verification names the run's evidence for it (.claude/rules/memory-offsets.md); the ones left out
 * are under Untracked there. Turn one on by adding it to `FF7_TRACKED` in the change that records it.
 */
export const FF7_EVIDENCE_GROUPS = [
    /* Which field, the World Map or a battle on either: every state needs it */
    'place',
    /* The player's spot and facing in a field */
    'position',
    /* The player's spot on the World Map */
    'worldMap',
    /* The three in the party: level, HP, MP, Limit, EXP, what they wear */
    'party',
    'gil',
    'playtime',
    /* The disc the story wants */
    'disc',
    /* The story's own counter */
    'story',
    'items',
    /* Materia held and worn */
    'materia',
    'keyItems',
    /* The enemy skills in the materia held, and who has learned their last limit break */
    'learned',
    /* The marks the fields' scripts leave of what was taken, and of side quests done */
    'finds',
    /* The party's HP and MP during a battle, and the enemies' */
    'battle',
    /* The field's order to show Game Over */
    'gameOver',
] as const;

export type Ff7EvidenceGroup = (typeof FF7_EVIDENCE_GROUPS)[number];

export const FF7_TRACKED: ReadonlySet<Ff7EvidenceGroup> = new Set<Ff7EvidenceGroup>([
    'place',
    'position',
    'worldMap',
    'party',
    'gil',
    'playtime',
    'disc',
    'story',
    'items',
    'materia',
    'keyItems',
    'learned',
    'finds',
    'battle',
]);

/** Every group on: for decoder tests, and for the runs that will prove them. */
export const FF7_ALL_GROUPS: ReadonlySet<Ff7EvidenceGroup> = new Set(FF7_EVIDENCE_GROUPS);
