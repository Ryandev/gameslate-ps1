/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README's
 * Verification names the route's evidence for it: three screen snapshots, one of them a change,
 * and any stride on two instances (.claude/rules/memory-offsets.md). Until then `xgState` leaves
 * its fields out of the state (unknown, never false or 0), and the README's "Untracked" table
 * says what run would lift it. Turn a group on by adding it to `XG_TRACKED` in the same change
 * that records its evidence.
 */

export const XG_EVIDENCE_GROUPS = [
    /* Leader HP/EP/level/attributes and companion HP labels: two menu screens, one character */
    'vitals',
    /* Gold: two menu screens */
    'gold',
    /* Play time: two menu screens */
    'playtime',
    /* Scenario progress and chapter: never on screen */
    'story',
    /* Roster bits, active party, party-member actor ids: never changed on screen */
    'party',
    /* Gear hangar frame mask, mounted flags, Gear HP and fuel: never on screen */
    'gears',
    /* Key items in the bag: never on screen */
    'keyItems',
    /* Signature accessories and Gear parts: never on screen */
    'rareEquip',
    /* Deathblow masks: never on screen */
    'deathblows',
    /* Field variables (chest and event flags): never on screen */
    'fieldVars',
    /* World Map radar position, heading, Gear mode, saved-slot location: never visited */
    'worldMap',
    /* Battling arena overlay: never visited */
    'arena',
    /* Battle party-wipe byte: never seen */
    'partyWipe',
    /* Disc number word: Disc 2 never booted */
    'disc',
] as const;

export type XgEvidenceGroup = (typeof XG_EVIDENCE_GROUPS)[number];

export const XG_TRACKED: ReadonlySet<XgEvidenceGroup> = new Set<XgEvidenceGroup>([]);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const XG_ALL_GROUPS: ReadonlySet<XgEvidenceGroup> = new Set(XG_EVIDENCE_GROUPS);
