export interface Ff8Build {
    /** `<SERIAL>.<boot program crc32>`, as `peekPsxBuildId` gives it. */
    readonly id: string;
    readonly disc: 1 | 2 | 3 | 4;
}

/** One boot program on all four, so one set of addresses. */
export const FF8_BUILDS: readonly Ff8Build[] = [
    { id: 'SLUS-00892.0c172592', disc: 1 },
    { id: 'SLUS-00908.0c172592', disc: 2 },
    { id: 'SLUS-00909.0c172592', disc: 3 },
    { id: 'SLUS-00910.0c172592', disc: 4 },
];

/*
 * Where the running game keeps what the reader reads. Every one is named by the matching decompilation of this very
 * program (roengstrom/ff8-decomp, CC0-1.0: its target is byte for byte the boot program and the overlays of the four
 * discs above), and each was looked for in the discs' own programs, which use it. None is shown until a run has
 * shown it right (`evidence.ts`).
 */
export const FF8_RAM = {
    /** Counts every picture shown: the vertical blank's own handler adds one, whatever program runs. */
    frames: 0x8005d58c,
    /** The field asked for last: the one the player is in, or left for the World Map or a fight. */
    field: 0x8005f14e,
    program: 0x8005f158,
    previousProgram: 0x8005f14c,
    /** Everything a save keeps, in the same order. */
    save: 0x80077378,
    /** The pointer to a field's people. */
    people: 0x80085224,
    /** The player on the World Map: only there while that part of the game is loaded. */
    worldPlayer: 0x800c9868,
    /** Which way they are turned there, 4096 to a turn. */
    worldTurn: 0x800c977a,
    /** Where each part of the game is put as it takes over: the title's, the intro's, the fields', the World Map's, the fights'. */
    part: 0x80098000,
    /** The party as the game last worked it out from the record: what a menu shows. */
    partyNow: 0x80078720,
    /** Everybody in a fight: only there while that part of the game is loaded. */
    fighters: 0x800ed158,
    /** Which of the four discs is in the drive. */
    discInDrive: 0x8008a3da,
} as const;

export const FF8_PROGRAM = { none: 0, field: 1, world: 2, battle: 3, battleTest: 4, battleWon: 5, menu: 6, cards: 8, discChange: 9, scriptMenu: 10 } as const;

/** How the title's part and the intro's begin; the others begin with a table, never with code. */
export const FF8_PART = { title: 0x27bdffe8, intro: 0x27bdffd0 } as const;

/** Inside `FF8_RAM.save`. */
export const FF8_SAVE = {
    bytes: 0x13a0,
    guardians: { at: 0x50, stride: 0x44, count: 16, isHere: 0x11, hp: 0x12 },
    people: { at: 0x490, stride: 0x98, count: 8, hp: 0x0, exp: 0x4, actsAs: 0x8, weapon: 0x9, spells: 0x10, spellSlots: 32, guardians: 0x58, flags: 0x94, isHere: 0x1 },
    gil: 0xb0c,
    /** The purse of the people in the dream. */
    dreamGil: 0xb10,
    items: { at: 0xb44, slots: 198 },
    seconds: 0xcd0,
    /**
     * Whose records walk with the player, in the order the menu has them; 0xff for an empty place. The save has the same three once more,
     * by their own numbers, in the order they joined: `joined`. Those of the dream are numbered from `dreamers`, and use the record of whoever they stand in for.
     */
    party: { at: 0xaf4, joined: 0xd38, slots: 3, empty: 0xff, dreamers: 8, all: 11 },
    /** The scripts' own variables, the first of them. */
    marks: { at: 0xd60, bytes: 1024 },
    /** Inside the scripts' variables: the SeeD level is this in hundreds. */
    seed: 0x10,
    story: 0x100,
    drawPoints: 0x74,
    /** The disc this part of the story is on: with another in the drive the game asks for it. */
    discNeeded: 0xcc,
    /** Which of the field's people each one in the party is. */
    walkers: 0xc2,
    /** How many of each common card, then for each rare one where it is: this number is the player. */
    cards: { at: 0x12e0, common: 77, rare: 33, isHeld: 0xf0 },
} as const;

/** One of a field's people. A place is in 4096ths. */
export const FF8_WALKER = { stride: 0x264, bytes: 0xb4, from: 0x190, x: 0x0, y: 0x4, height: 0x8, facing: 0xb1, facings: 256, whole: 4096, most: 64 } as const;
export const FF8_WORLD_PLAYER = { bytes: 12, x: 0, y: 4, height: 8, facings: 4096 } as const;
/** What a level costs: the same for everybody. */
export const FF8_LEVEL = { exp: 1000, most: 100 } as const;
/** One of the party in `partyNow`. */
export const FF8_PARTY_NOW = { stride: 0x1d0, slots: 3, maxHp: 0x174, who: 0x1c3 } as const;
/** One of `fighters`: the party's three places, then the enemies' four. `kind` is somebody of the party's own number, or an enemy's on the disc with `enemyKinds` before it. */
export const FF8_FIGHTER = { stride: 0xd0, slots: 7, firstEnemy: 3, hp: 0x18, maxHp: 0x1c, flags: 0x7c, isThere: 1, kind: 0xbb, level: 0xbc, enemyKinds: 0x10 } as const;
