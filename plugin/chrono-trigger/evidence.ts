/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README's
 * Verification names the route's evidence for it: three screen snapshots, one of them a change,
 * and any stride on two instances (.claude/rules/memory-offsets.md). Until then `ctState` leaves
 * its fields out of the state (unknown, never false or 0), and the README's "Untracked" table
 * says what run would lift it. Turn a group on by adding it to `CT_TRACKED` in the same change
 * that records its evidence.
 */

export const CT_EVIDENCE_GROUPS = [
    /* Leader HP/MP/level/stats, companion HP labels: one menu screen, one character (stride 0x50) */
    'vitals',
    /* Gold: one menu screen */
    'gold',
    /* Play time: one menu screen */
    'playtime',
    /* Key items and Elemental Rocks: one ITEM screen */
    'items',
    /* Party slots and recruited mask (who leads, who has joined): never changed on screen */
    'party',
    /* Storyline byte, chapter index and the endgame unlock: never on screen */
    'story',
    /* Millennial Fair Silver Points: never on screen */
    'silverPoints',
    /* Endgame side-quest bits: never on screen */
    'quests',
    /* Chest bitfield: no chest opened in the run */
    'chests',
    /* Tech masks: never on screen */
    'techs',
    /* The Epoch's status, flight flag and parked position: never reached */
    'epoch',
    /* Overworld pixel position: one Overworld snapshot */
    'overworld',
    /* Field NPC and companion dots (presence and draw flags): two snapshots */
    'fieldActors',
    /* Battle overlay and battle flag: no battle in the run */
    'battle',
    /* Time-gate warp overlay: never reached */
    'warp',
    /* Mode-7 party wipe and 1999 A.D. game over: never seen */
    'gameOver',
] as const;

export type CtEvidenceGroup = (typeof CT_EVIDENCE_GROUPS)[number];

export const CT_TRACKED: ReadonlySet<CtEvidenceGroup> = new Set<CtEvidenceGroup>([]);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const CT_ALL_GROUPS: ReadonlySet<CtEvidenceGroup> = new Set(CT_EVIDENCE_GROUPS);
