/*
 * Which of the values the decoder reads ship as tracked (the build skill's "evidence groups";
 * Chrono Trigger's `evidence.ts` is the pattern). An untracked group's values are left out of the
 * state, and the README's "Untracked" table says what run would lift it. Turn a group on by
 * adding it to `VS_TRACKED` in the same change that records its evidence.
 */

export const VS_EVIDENCE_GROUPS = [
    /* `paused` from `BATTLE.PRG`'s mode word (`D_800F196C`) at 4: the decomp leaves the word
     * unnamed, and the one place that sets 4 (`func_800733F8`) issues an action effect, so "4 is
     * the menu" is a guess no run has shown */
    'pauseMenu',
] as const;

export type VsEvidenceGroup = (typeof VS_EVIDENCE_GROUPS)[number];

export const VS_TRACKED: ReadonlySet<VsEvidenceGroup> = new Set<VsEvidenceGroup>([]);

/** Every group on: for decoder tests, and for the evidence run that will lift them. */
export const VS_ALL_GROUPS: ReadonlySet<VsEvidenceGroup> = new Set(VS_EVIDENCE_GROUPS);
