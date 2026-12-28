/*
 * Which of the values the decoder reads ship as tracked (the build skill's "evidence groups";
 * Chrono Trigger's `evidence.ts` is the pattern). An untracked group's values are left out of the
 * state, and the README's "Untracked" table says what run would lift it. Turn a group on by
 * adding it to `VS_TRACKED` in the same change that records its evidence.
 */

export const VS_EVIDENCE_GROUPS = [
    /* `paused` from `BATTLE.PRG`'s mode word (`D_800F196C`) at 5: the decomp leaves the word
     * unnamed; on three shared saves it is 5 while the Triangle menu or a page under it shows, and
     * 1 before and after (2026-12-28) */
    'pauseMenu',
] as const;

export type VsEvidenceGroup = (typeof VS_EVIDENCE_GROUPS)[number];

export const VS_TRACKED: ReadonlySet<VsEvidenceGroup> = new Set<VsEvidenceGroup>(['pauseMenu']);

/** Every group on: for decoder tests. */
export const VS_ALL_GROUPS: ReadonlySet<VsEvidenceGroup> = new Set(VS_EVIDENCE_GROUPS);
