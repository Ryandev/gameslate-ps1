/*
 * Which of the values the decoder reads ship as tracked. A group ships only once the README's
 * Verification names the route's evidence for it: three screen snapshots, one of them a change,
 * and any stride on two instances (.claude/rules/memory-offsets.md). Until then `xgState` leaves
 * its fields out of the state (unknown, never false or 0), and the README's "Untracked" table
 * says what run would lift it. Turn a group on by adding it to `XG_TRACKED` in the same change
 * that records its evidence.
 */

export const XG_EVIDENCE_GROUPS = [
    /* Leader HP/EP/level and companion HP labels */
    'vitals',
    /* Attack to Ether Defense: the record holds them before the equipment the Status screen adds */
    'attributes',
    /* Gold */
    'gold',
    /* Play time */
    'playtime',
    /* Scenario progress and chapter */
    'story',
    /* Roster bits, active party, party-member actor ids */
    'party',
    /* Gear hangar frame mask, mounted flags, Gear HP and fuel */
    'gears',
    /* Key items in the bag */
    'keyItems',
    /* Signature accessories and Gear parts, worn and in the bag */
    'rareEquip',
    /* Deathblow masks */
    'deathblows',
    /* The save's field variables that hold which chests are open */
    'chests',
    /* World Map radar position, heading, saved-slot location, on foot and in a Gear */
    'worldMap',
    /* The World Map's Yggdrasil modes: never boarded */
    'yggdrasil',
    /* Battling arena overlay: never visited */
    'arena',
    /* Battle party-wipe byte: never seen */
    'partyWipe',
    /* Disc number word */
    'disc',
] as const;

export type XgEvidenceGroup = (typeof XG_EVIDENCE_GROUPS)[number];

export const XG_TRACKED: ReadonlySet<XgEvidenceGroup> = new Set<XgEvidenceGroup>([
    'vitals',
    'gold',
    'playtime',
    'story',
    'party',
    'gears',
    'keyItems',
    'rareEquip',
    'deathblows',
    'chests',
    'worldMap',
    'disc',
]);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const XG_ALL_GROUPS: ReadonlySet<XgEvidenceGroup> = new Set(XG_EVIDENCE_GROUPS);
