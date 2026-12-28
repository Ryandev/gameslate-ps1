/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README's
 * Verification names the route's evidence for it: three screen snapshots, one of them a change,
 * and any stride on two instances (.claude/rules/memory-offsets.md). Until then `ctState` leaves
 * its fields out of the state (unknown, never false or 0), and the README's "Untracked" table
 * says what run would lift it. Turn a group on by adding it to `CT_TRACKED` in the same change
 * that records its evidence.
 */

export const CT_EVIDENCE_GROUPS = [
    /* Leader HP/MP/level/stats, companion HP labels */
    'vitals',
    /* Gold */
    'gold',
    /* Play time */
    'playtime',
    /* Key items and Elemental Rocks */
    'items',
    /* The nine party slots (who leads, who is with the party) */
    'party',
    /* Storyline byte, chapter index and the endgame unlock */
    'story',
    /* Millennial Fair Silver Points: 0 in every save seen */
    'silverPoints',
    /* Endgame side-quest bits, as Gaspar's own script asks about them */
    'quests',
    /* Chest bitfield */
    'chests',
    /* The flags the rooms' scripts keep: sealed chests, things on the ground */
    'scriptFlags',
    /* Tech masks */
    'techs',
    /* The Epoch's status, flight flag and parked position */
    'epoch',
    /* Overworld pixel position and facing */
    'overworld',
    /* Field NPC and companion dots (presence, kind and draw flags) */
    'fieldActors',
    /* Battle overlay and battle flag */
    'battle',
    /* Time-gate warp overlay: never reached */
    'warp',
    /* Mode-7 party wipe and 1999 A.D. game over: never seen */
    'gameOver',
] as const;

export type CtEvidenceGroup = (typeof CT_EVIDENCE_GROUPS)[number];

export const CT_TRACKED: ReadonlySet<CtEvidenceGroup> = new Set<CtEvidenceGroup>([
    'vitals',
    'gold',
    'playtime',
    'items',
    'party',
    'story',
    'quests',
    'chests',
    'scriptFlags',
    'techs',
    'epoch',
    'overworld',
    'fieldActors',
    'battle',
]);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const CT_ALL_GROUPS: ReadonlySet<CtEvidenceGroup> = new Set(CT_EVIDENCE_GROUPS);
