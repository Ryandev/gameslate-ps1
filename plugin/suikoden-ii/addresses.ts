/*! Derived from retro-save-docs (CC0-1.0) and opensuiko (MIT, Copyright (c) 2026 菊花男) */

/*
 * Where the US release keeps things. The save is one block of memory written out as it is, so its layout is the
 * save's, which retro-save-docs tested by loading saves it had changed; how each is known is in docs/specs/suikoden-ii.md.
 */
export const SUIKODEN2_BUILD = 'SLUS-00958.9eaa9ae8';

/** The program's own, read in it: nothing here has been seen in a running game yet. */
export const SUIKODEN2_RAM = {
    /** The start of all the program knows, and where that is. */
    root: 0x8010d6d0,
    /** Counts the pictures of a second, up to 60, while the play time runs. */
    tick: 0x8010d704,
    /** Which of its programs runs. */
    mode: 0x8010bde8,
    /** The place that is played, or the World Map. */
    field: 0x80062234,
} as const;
export const SUIKODEN2_ROOT = 0x80061000;
/** 1 walks about, and 8 is what runs first, the title. 2, 4 and 5 are gone to from 1 and come back to it: fights, but which is which is not known. */
export const SUIKODEN2_MODE = { field: 1, title: 8 } as const;
/** In the place that is played: which it is, and what is shown of it, where the hero is in halves of a tile. */
export const SUIKODEN2_FIELD = { bytes: 0x8c, zone: 1, area: 2, screen: 3, view: 0x88 } as const;
export const SUIKODEN2_VIEW = { bytes: 0x1e, x: 0x1a, y: 0x1c } as const;

/** What is saved, from its first byte in memory; places in it are those of a save, whose block begins at 0x280. */
export const SUIKODEN2_SAVE = {
    from: 0x800690ae,
    bytes: 0x1f50,
    /** By the number of a person, from 1; there is a place for nobody before it. */
    records: 0x7c0,
    recordBytes: 0x24,
    people: 83,
    party: 0x13b7,
    slots: 6,
    /** Where the record of each of the party, and of who follows it, is in memory. */
    recordsOfParty: 0x13c2,
    recordsOfPartyCount: 8,
    potch: 0x144a,
    playtime: 0x19a4,
    recruited: 0x1d63,
    marks: 0x1e29,
    marksBytes: 0x100,
    taken: 0x1f31,
    /** Where the hero came in, in pixels: written as he changes places, and not as he walks. */
    cameIn: 0x1998,
} as const;

/** Someone's own record. */
export const SUIKODEN2_RECORD = { level: 0, hp: 4, maxHp: 6 } as const;
/** In somebody's byte: they are with us. */
export const SUIKODEN2_JOINED = 0x04;
