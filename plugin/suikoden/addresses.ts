/*! Derived from retro-save-docs (CC0-1.0) and opensuiko (MIT, Copyright (c) 2026 菊花男) */

/*
 * Where the first US release keeps things. The save is one block of memory written out as it is, so its layout is
 * the save's, which retro-save-docs tested by loading saves it had changed; the rest was read in this release's own
 * program (README). The second US release has other addresses.
 */
export const SUIKODEN_BUILD = 'SLUS-00292.6050fac7';

export const SUIKODEN_RAM = {
    /** Counts every picture the console shows. */
    frames: 0x8017b914,
    /** The routine that is running: it says that a game is being played. */
    running: 0x80181a88,
    save: 0x801b8000,
    /** What the program knows of itself: when it last began to count the time. */
    program: 0x801819b0,
    /** The hero in a place: where, and which way he looks. */
    hero: 0x80180cb0,
    /** The screen the hero is on, once its ground is there. */
    screen: 0x80181728,
    /** The corner of the World Map that is on the screen, in tiles. */
    worldCorner: 0x8017383c,
    world: 0x8017d604,
    fight: 0x8018157c,
} as const;

/** The routine at `running` while a game is played; the title's and the first are others. */
export const SUIKODEN_PLAYING = 0x800c9adc;
export const SUIKODEN_NOT_PLAYING: ReadonlySet<number> = new Set([0x800c98ec, 0x800c962c]);
export const SUIKODEN_PROGRAM_BASE = 0x800c0800;
/** In the program on the disc: by zone, where on the World Map each place is; and the tile of its running water. */
export const SUIKODEN_TABLES = { worldPoints: 0x80174608, worldWater: 0x801738a8 } as const;
/** Where an area's file begins in memory, and where its root points at its screens. */
export const SUIKODEN_AREA = { from: 0x80010000, root: 0x801818b0, screens: 8, screenBytes: 16 } as const;

/** The block that is saved, from its first byte in memory. */
export const SUIKODEN_SAVE = {
    bytes: 0x1bd0,
    area: 0x0,
    screen: 0x1,
    zone: 0x2,
    /** Where the hero was when he left a place: for the World Map, or a fight. */
    spot: 0x4,
    /** Six numbers of people, and the order they stand in, as places in that list. */
    people: 0x8,
    order: 0xe,
    slots: 6,
    behind: 0x1a,
    potch: 0x1c,
    bagCount: 0x20,
    bag: 0x21,
    bagSlots: 7,
    onWorld: 0x2e,
    castle: 0x34,
    /** How many of each thing the castle's vault has, a byte each. */
    vault: 0x90,
    marks: 0x190,
    marksBytes: 0xec,
    records: 0x294,
    recordCount: 78,
    joined: 0x1af4,
    playtime: 0x1b8c,
    /** What each of the six is worked out in while a fight goes on. */
    working: 0x1b9c,
    before: 0x1bb8,
    mode: 0x1bbc,
} as const;
export const SUIKODEN_MODE = { justBegun: 0, world: 1, area: 2, fight: 3, other: 4, over: 5, lost: 0x63 } as const;
export const SUIKODEN_NOBODY = 0xff;
export const SUIKODEN_FRAMES_A_SECOND = 60;
/** In the program's own block: which area's file is in memory (the zone times 100, and the area), and the frame the time is counted from. */
export const SUIKODEN_PROGRAM = { bytes: 0x34, loaded: 0x1c, zoneStep: 100, countedFrom: 0x30 } as const;

export const SUIKODEN_RECORD = {
    bytes: 0x50, id: 0, maxHp: 4, hp: 6, magic: 9, level: 0xd, itemCount: 0x1f, items: 0x20, itemBytes: 4, itemSlots: 9, weaponLevel: 0x45,
} as const;
/** Someone who has joined, and someone who is gone for good. */
export const SUIKODEN_JOINED = { here: 1, gone: 2 } as const;

export const SUIKODEN_FIGHT = { bytes: 0x1000, count: 0x1c, fighters: 0xb94, fighterBytes: 0x54, maxHp: 0x10, hp: 0x12, working: 0xf90, workingBytes: 0xc, record: 0x1c } as const;
/** Which way a figure is drawn, by its first byte: down, up, left or right. */
export const SUIKODEN_FACES = [180, 0, 270, 90] as const;
/** The hero in a place, and his figure there. */
export const SUIKODEN_HERO_AT = { bytes: 0xc, x: 0, y: 1, figure: 8 } as const;
/** His figure on the World Map. The number beside it, at 0x23, is the way of his last step, and says right before he has taken one. */
export const SUIKODEN_WORLD_AT = { bytes: 0x2c, figure: 0x28 } as const;
