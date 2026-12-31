/*
 * Where the US release (SLUS-00923) keeps what places its rooms on its own map. Found in the disc's own program, disassembled for it; no
 * decompilation or editor of the game was looked at. Facts only.
 */

export const RE3_GAME_ID = 'resident-evil-3';

/** `<SERIAL>.<boot program crc32>`, as `peekPsxBuildId` gives it. */
export const RE3_BUILD = 'SLUS-00923.54c92e07';

export const RE3_PROGRAM = {
    /** Four bytes a row, up to one that begins with 255: a room, by its stage and number, and the sheet and place that stand for it. */
    places: 0x800a0430,
    /** Room in the program for no more rows than this. */
    mostPlaces: 80,
    /** The size of each sheet's part of the map's file, one after the other. */
    sheetSizes: 0x800a03ac,
    /**
     * Two rooms have a half that is somewhere else on the map. The numbers are in the routine's own steps: from which x on that is, and how
     * far to move it there.
     */
    halves: {
        '20f': { from: 0x80073d0c, moved: 0x8006f048 },
        '415': { from: 0x80073d48, moved: 0x8006f084 },
    },
} as const;

/*
 * Where the running game keeps what the reader takes. Each is from the program's own routines. `evidence.ts` says which have been
 * compared with the game's own screen, and keeps the others from a player.
 */
export const RE3_RAM = {
    /** Counts the picture's own refreshes, whatever is on. */
    frames: 0x800a2c00,
    system: 0x800cc858,
    /** How far a change of room is, and how far a screen over the game is: a byte each, 0 for none. */
    door: 0x800c7960,
    player: 0x800ccbc4,
    /** The stage and the room, both from 0, a half word each. */
    room: 0x800d1f76,
    /** Four rows of marks, among others that aren't taken: what has happened, what has been picked up, and the locks undone. */
    marks: 0x800d1fa0,
    /** The rooms been in, the maps held, the bags and the boxes. */
    carried: 0x800d20dc,
} as const;

/** The marks of the system's word. */
export const RE3_SYSTEM = {
    /** the game beside the main one, which is played against a clock */
    otherGame: 0x80,
    /** the clock or the health has run out, by the three steps the program takes to its end */
    ended: 0x20240,
    /** the game's own screen for a save */
    saving: 0x4000,
    /** a room's files are read */
    reading: 0x400000,
    /** set once the first room is up, and cleared for the title */
    playing: 0x8000000,
    /** the title's demo, played from presses that were kept */
    demo: 0x10000000,
} as const;

export const RE3_PLAYER = { bytes: 0xd4, x: 0x34, z: 0x3c, facing: 0x6e, life: 0xcc, most: 0xce, marks: 0xd2 } as const;
/** The player's marks: no health left, and the two the word for Condition asks for before the health. */
export const RE3_PLAYER_MARKS = { dead: 0x800, ill: 0x300 } as const;

/** Offsets in what is carried. Whoever is played has a set of their own: a bag, then a box. */
export const RE3_CARRIED = {
    bytes: 0x2e0,
    roomsBeen: 0,
    wordsASheet: 2,
    mapsHeld: 0x48,
    bag: { at: 0x58, slots: 10 },
    box: { at: 0x80, slots: 64 },
    sets: 2,
    setBytes: 0x140,
    /** Where the bag in use is, and whose set that is: 0 or 1. */
    bagInUse: 0x2d8,
    setInUse: 0x2dc,
} as const;
/** The third byte is how the figure is drawn, and 0 where there is none: the count of such a thing is no number of them. */
export const RE3_SLOT = { bytes: 4, id: 0, count: 1, figure: 2 } as const;
/** What is beside a thing's picture: nothing, or by its two lowest bits a number (1), a share of a hundred (2), or the sign for no end (3), whatever the count says. */
export const RE3_FIGURE = { none: 0, kind: 3, endless: 3 } as const;

/** In words, each from the top bit down. A script names the row by a number of its own (`RE3_BANK`). */
export const RE3_MARKS = {
    bytes: 0x13c,
    story: { at: 0, words: 8 },
    /** Of the first two stages. */
    pickups: { at: 0x68, words: 8 },
    /** Of the later ones, numbered from the start again. */
    latePickups: { at: 0x88, words: 8 },
    doors: { at: 0x12c, words: 2 },
} as const;
/** The numbers the scripts have for a row of marks. */
export const RE3_BANK = {
    system: 0,
    story: 3,
    pickups: 7,
    latePickups: 8,
    doors: 9,
    /** Which of two spots, or two things, the game has picked for this story. */
    chances: 48,
} as const;
/** The lock of the treatment room: the game never keeps it as undone, in no save past it. */
export const RE3_LOCK_NOT_KEPT = 11;
/** The first stage whose things are marked in the later row. */
export const RE3_LATE_STAGE = 2;

/** The most health at which the status screen has the next word for Condition. */
export const RE3_CONDITION = { caution: 100, danger: 20 } as const;
