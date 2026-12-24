/*
 * Which of the values the decoder reads ship as tracked (HONEST-02). Chrono Cross has no decomp
 * this repo may use: every address comes from a clean-room reading of the retail disassembly, so
 * each is a lead until a run's screens back it. A group ships only once the README's
 * Verification names that run (.claude/rules/memory-offsets.md, the PS1 row). Until then
 * `ccState` leaves its fields out of the state (unknown, never false or 0), and the README's
 * "Untracked" table says what run would lift it. Turn a group on by adding it to `CC_TRACKED`
 * in the same change that records its evidence.
 */

export const CC_EVIDENCE_GROUPS = [
    /* Key items (the 64-bit mask): two picked up and listed by the Key Items menu on 2026-12-24 */
    'keyItems',
    /* Consumable Elements (stock and the grids' stacks): found, moved and used on 2026-12-24 */
    'elements',
    /* Smithing materials: never on screen */
    'materials',
    /* The recruited mask and Lynx's body (the roster, its count): never changed on screen */
    'roster',
    /* SCENARIO's chapters: stepped by the game to the save screen's chapters 1, 2 and 3 on 2026-12-24 */
    'story',
    /* New Game+: no run of one, and none can be started without a finished save */
    'newGamePlus',
    /* The battle overlay's combatants (party HP in battle, enemies, encounter group): no battle in the runs */
    'battle',
    /* The script variables a chest's opened bit sits in: four chests opened on 2026-12-24 */
    'chests',
    /* The World Map's rooms, on foot and by boat: walked and sailed on 2026-12-24 */
    'worldMap',
    /* The shop's menu overlay: never opened */
    'shop',
    /* The disc byte, and Disc 2's own rooms (slots 458..530 that Disc 1 uses for others): no Disc 2 run */
    'disc2',
] as const;

export type CcEvidenceGroup = (typeof CC_EVIDENCE_GROUPS)[number];

export const CC_TRACKED: ReadonlySet<CcEvidenceGroup> = new Set<CcEvidenceGroup>([
    'keyItems',
    'elements',
    'story',
    'chests',
    'worldMap',
]);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const CC_ALL_GROUPS: ReadonlySet<CcEvidenceGroup> = new Set(CC_EVIDENCE_GROUPS);
