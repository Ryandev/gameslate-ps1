/*! Derived from retro-save-docs (CC0-1.0) and opensuiko (MIT, Copyright (c) 2026 菊花男) */

/*
 * Where the US release keeps things. The save is one block of memory written out as it is, so its layout is the
 * save's, which retro-save-docs tested by loading saves it had changed; how each is known is in docs/specs/suikoden-ii.md.
 */
export const SUIKODEN2_BUILD = 'SLUS-00958.9eaa9ae8';

/** The program's own, read in it, and seen in a running game since (README, Verification). */
export const SUIKODEN2_RAM = {
    /** The start of all the program knows, and where that is. */
    root: 0x8010d6d0,
    /** Counts the pictures of a second, up to 60, while the play time runs. */
    tick: 0x8010d704,
    /** Which of its programs runs. */
    mode: 0x8010bde8,
    /** The place that is played, or the World Map. */
    field: 0x80062234,
    /** The fight that goes on; nothing while none does. */
    fight: 0x80109fc8,
} as const;
export const SUIKODEN2_ROOT = 0x80061000;
/** 1 walks about, 2 is a fight, and 8 is what runs first, the title. 4 and 5 are gone to from 1 and come back to it: which is which isn't known. */
export const SUIKODEN2_MODE = { field: 1, fight: 2, title: 8 } as const;
/** In the place that is played: which it is, and what is shown of it, where the hero is in halves of a tile. */
export const SUIKODEN2_FIELD = { bytes: 0x8c, zone: 1, area: 2, screen: 3, view: 0x88 } as const;
export const SUIKODEN2_VIEW = { bytes: 0x2c8, x: 0x1a, y: 0x1c, people: 0x2c4 } as const;
/** Who stands there, the hero first: which way he looks is in the low half of a byte, 0 down, 1 up, 2 left and 3 right. */
export const SUIKODEN2_FIGURE = { bytes: 0x50, facing: 6 } as const;

/** In a fight: a record for each of the party who fights, and then for each enemy. */
export const SUIKODEN2_FIGHT = { fighters: 0x354, fighterBytes: 0x7c, who: 0, maxHp: 0x10, hp: 0x12 } as const;

/** What is saved, from its first byte in memory; places in it are those of a save, whose block begins at 0x280. */
export const SUIKODEN2_SAVE = {
    from: 0x800690ae,
    bytes: 0x1f50,
    /** Two bytes for each person, from nobody on: the low half of the second says what they are. */
    kinds: 0x46,
    /** By the number of a person, from 1; there is a place for nobody before it. */
    records: 0x7c0,
    recordBytes: 0x24,
    people: 83,
    party: 0x13b7,
    slots: 6,
    /** Two who come along and don't fight. */
    behind: 0x13bd,
    /** What is carried: thirty places of two bytes, the thing's number, and its kind over how many. */
    bag: 0x1400,
    bagPlaces: 30,
    potch: 0x144a,
    playtime: 0x19a4,
    /** How big the headquarters is, from 0 to 4. */
    castle: 0x184a,
    /** By the number of a person, from 1, with no place before it. */
    recruited: 0x1d63,
    recruits: 122,
    /** How well somebody likes the Hero, from below nought up: a byte each, by the same numbers from nobody on. */
    liking: 0x740,
    /** How often the party ran away from a fight. */
    escapes: 0x1d13,
    /** A byte for each town, by the number the program's own table gives it. */
    towns: 0x1de2,
    townsBytes: 0x30,
    marks: 0x1e29,
    marksBytes: 0x100,
    taken: 0x1f31,
    takenBytes: 0x1f,
    /** Where the hero came in, in pixels: written as he changes places, and not as he walks. */
    cameIn: 0x1998,
} as const;

/** Someone's own record. */
export const SUIKODEN2_RECORD = { level: 0, hp: 4, maxHp: 6, weapon: 0x13 } as const;
/** In somebody's byte: they are with us, have left us, or are dead; and that the game has told their name. */
export const SUIKODEN2_JOINED = { named: 0x01, here: 0x04, left: 0x08, dead: 0x80 } as const;
/** In a town's byte: the party has been there. */
export const SUIKODEN2_BEEN = 0x80;
