/*
 * Where the US release keeps things. The layouts were read in this release's own program; which routine to read, and
 * most of what is kept in memory, is documented by bof4-recomp (GPL-3.0: facts only, no code of it is here; README).
 */
export const BOF4_BUILD = 'SLUS-01324.33c88cff';

/** Where a map's file puts its parts. */
export const BOF4_PARTS = { block: 0x80069800, colours: 0x80036000, coloursEnd: 0x8003a000, program: 0x801f0800 } as const;

/** In the program that runs while a game is played (`GAME.EMI`, its first part): for each kind of map, its headers by number. */
export const BOF4_GAME_PROGRAM = { path: 'BIN/SYSTEM/GAME.EMI', base: 0x8018d800 } as const;
/** The names of what can be held: which part of which file. */
export const BOF4_NAMES = { path: 'BIN/SYSTEM/INIT.EMI', part: 6 } as const;
export const BOF4_HEADERS = { S: 0x8019d560, D: 0x8019d2a0, E: 0x8019d734, M: 0x8019d654 } as const;

/*
 * In memory while a game is played. "Read" is seen in this release's own program; "documented" is bof4-recomp's word for
 * it, which nothing here has checked. evidence.ts says which a run has shown.
 */
export const BOF4_RAM = {
    /** Documented: what the game is doing. */
    mode: 0x80114850,
    /** Documented: a count of the frames. */
    frames: 0x80116b20,
    /** Read: the map one is in, and its section. */
    map: 0x8011c944, section: 0x8011c946,
    /** Read: the map whose files are there; it lags behind the map while one is loaded. */
    loaded: 0x80116bc4,
    /** Read: those who walk about, the party first, and which of them leads. */
    walkers: 0x80116fb0, leader: 0x801172af,
    /** Read: the start of what a save keeps. */
    save: 0x8011a94c,
    /** Documented: those who fight, the party's. A run has shown it. */
    fighters: 0x801c79b8,
    /** Documented by bof4-recomp, and seen in a run: those the party fights. */
    foes: 0x801c6ec0,
    /** Read: the program's own table of what each level takes. */
    levels: 0x8019bbf8,
} as const;

/** 0 (from the start to the first map, the title too), 2, 3, 4 and 5 were seen in a run; the others are documented. What 9 is nobody says, so nothing is read then. */
export const BOF4_MODE = { title: 0, loading: 1, field: 2, menu: 3, event: 4, battle: 5, turning: 6, shop: 7, inn: 8, trade: 10 } as const;

/** One who walks about. The place is in cells, with 16 bits after the point, and a whole number is a cell's middle. */
export const BOF4_WALKER = { bytes: 0xfc, x: 12, height: 16, z: 20, floor: 24, facing: 0x4c } as const;
export const [BOF4_WALKERS, BOF4_ONE] = [3, 65536];

/** From the start of what a save keeps. */
export const BOF4_SAVE = {
    bytes: 0x13d0,
    records: 0, recordBytes: 0x98, recordCount: 7,
    zenny: 0x434, party: 0x43c, partySlots: 6,
    /** Read: who is in the party while it camps, for the leader alone walks about there and the list above has nobody else. */
    camping: 0xd62,
    hours: 0x444, minutes: 0x448,
    /** Read: the program's own table of what is held: things, weapons, armor, the rest and what the story gives, each a number and how many. After each of the first four lies the other party's. */
    held: [[0x44c, 128], [0x64c, 128], [0x84c, 128], [0xa4c, 128], [0xc4c, 24]],
    laidBy: [[0x54c, 128], [0x74c, 128], [0x94c, 128], [0xb4c, 128]],
    /** The story's marks: a word for each part of the story. */
    marks: 0xe84, markWords: 0x33,
    /** Read: a mark for each chest that is opened, and for each hidden thing that is found, by its number. */
    chests: 0xcf0, chestBytes: 0x16, finds: 0xd10, findBytes: 6,
    /** Read: the routine that hands a thing over sets a mark for it here, for good: the first four lists, one after the other. */
    had: 0xc90, hadBytes: 0x40,
    /** Documented, and the same in thirteen saves: the most hits and the most damage in one combo, the most in one hit, a mark for each kind of enemy fought, the fights. */
    hits: 0xd48, combo: 0xde8, blow: 0xe14, kinds: 0xcd0, kindBytes: 32, fights: 0xd30,
    /** The same: the points of each kind of fish, and who lives in the faerie village. */
    fishing: { at: 0x1010, count: 30 }, faeries: { at: 0x10b0, bytes: 40, count: 20 },
    /** The same: how many gifts each master has given. */
    gave: 0xd56, masters: 11,
    /** Seen in a fight: the shapes one can change into. The lowest bit says that it is there. */
    shapes: { at: 0xf8c, bytes: 6, count: 6 },
} as const;
/** In a character's record. */
export const BOF4_RECORD = { level: 0xa, experience: 0xc, hp: 0x14, ap: 0x18, maxHp: 0x38, maxAp: 0x3c, /** Seen in the menu and in a fight: 16 numbers, 0 for none. */ magic: 0x1e, weapon: 0x80, armor: 0x81, other: 0x82 } as const;
/** For each of the seven, and each level to the last: half of the experience it takes from the one before, and what grows with it. */
export const BOF4_LEVELS = { personBytes: 800, bytes: 8, last: 99 } as const;
export const BOF4_NOBODY = 0xff;
/**
 * One who fights: a copy of their record, which is what the fight changes; the record itself is written when it ends. The lowest
 * bit of the first byte is on while the fight goes on. A copy is left lying there after it, with that bit off.
 */
export const BOF4_FOE = { bytes: 0x1c8, count: 6, fights: 1, name: 0x9c, nameBytes: 8, hp: 0xb0, maxHp: 0xd4, /** What its kind has on the disc: a spell can lower the most it has. */ ownHp: 0xf8 } as const;
export const BOF4_FIGHTER = { bytes: 0x1a4, count: 6, fights: 1, record: 0x9c, who: 8 } as const;
/** Seen of the first, read of the other: a dragon fights under a number of its own, with HP of its own, in the place of the one who changed. */
export const BOF4_DRAGONS: ReadonlyMap<number, number> = new Map([[7, 0], [8, 6]]);
/** Read: the inside of a tent, in the program's own words three maps. */
export const BOF4_CAMPS: ReadonlySet<number> = new Set([0x21e, 0x101a, 0x102e]);
/** What the map's number is while a fight's winnings are shown. */
export const BOF4_NO_MAP = 0xffff;
