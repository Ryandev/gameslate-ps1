/*
 * Which of the values the decoder reads ship as tracked (HONEST-02). A group ships only once the
 * README's Verification names a run whose screens back it (.claude/rules/memory-offsets.md, the
 * PS1 row), or, for a read the decomp names beyond doubt, with an "(untested)" Caveats line
 * (HONEST-01). Until then `lomState` leaves its fields out of the state (unknown, never false or
 * 0), and the README's "Untracked" table says what run would lift it. Turn a group on by adding
 * it to `LOM_TRACKED` in the same change that records its evidence.
 */

export const LOM_EVIDENCE_GROUPS = [
    /* The 68 Events' stages: nibbles of the save's generic `words` array, whose meaning (which
     * nibble is which Event, which values are active, missed, done) the decomp doesn't name */
    'events',
    /* The partner and the pet or golem: party slots 1 and 2, which slot holds which never seen */
    'companions',
    /* Battle: the battle flag, the combat dots and the target's HP, picked by object-state bits
     * whose meaning is the pack's reading; no battle in the runs */
    'combat',
    /* The Cactus Diaries count: the decomp names the bits (encyclopedia entries 640 to 739 at bit
     * 200 on, `ZUKAN_CACTUS_DIARY_BIT`), but which of those entries are diaries is the disc's ZUKAN
     * display order, not in its source; the 70 ids counted are the pack's reading (the Event ids
     * less eight) */
    'diaries',
    /* The script variables a treasure chest's opened bit sits in: CHESTRUN */
    'chests',
] as const;

export type LomEvidenceGroup = (typeof LOM_EVIDENCE_GROUPS)[number];

export const LOM_TRACKED: ReadonlySet<LomEvidenceGroup> = new Set<LomEvidenceGroup>(['chests']);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const LOM_ALL_GROUPS: ReadonlySet<LomEvidenceGroup> = new Set(LOM_EVIDENCE_GROUPS);
