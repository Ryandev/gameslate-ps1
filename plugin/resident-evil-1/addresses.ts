/*
 * Where the US release SLUS-00747 (Resident Evil: Director's Cut, Dual Shock Ver.) keeps what the reader takes. The places come from a
 * public decompilation that is byte for byte this disc's, read for facts only, and each was found again in the disc's own program.
 * `evidence.ts` says which have been compared with the game's own screen, and keeps the others from a player.
 */

export const RE1_GAME_ID = 'resident-evil-1';

/** `<SERIAL>.<boot program crc32>`, as `peekPsxBuildId` gives it. */
export const RE1_BUILD = 'SLUS-00747.437c968a';

export const RE1_RAM = {
    /** The pictures shown since the program started, as Sony's own library counts them. */
    frames: 0x800b18e0,
    /** Where the title's own program is put, over the room's: two of its steps that stand there in every moment of the title, and in none of play. */
    titleProgram: 0x800e009c,
    /** The system's word, then the status word. */
    system: 0x800c3000,
    player: 0x800c5124,
    /** What a save keeps, past the file's own heading. */
    saved: 0x800c8660,
} as const;

/** What stands at `titleProgram` while the title is up, by its distance from there. */
export const RE1_TITLE_STEPS = [[0, 0x3c01800d], [8, 0x3c028020]] as const;

/** The marks of the system's word. */
export const RE1_SYSTEM = {
    /** a screen over the game is asked for or up */
    screen: 0xff00,
    /** the player has died, or a demo is at its end */
    ended: 0x1000000,
    /** a door, or a room being read */
    door: 0x4000000,
    /** the picture isn't shown: a game begins, or a save is read */
    dark: 0x40000000,
} as const;
/** Those of the status word. */
export const RE1_STATUS = {
    arrange: 0x20000,
    /** the list of saves, over the game at a typewriter */
    saving: 0x200000,
    /** the title's demo, played from presses that were kept */
    demo: 0x10000000,
} as const;

export const RE1_PLAYER = { bytes: 0x178, inUse: 0, who: 1, x: 0x34, z: 0x3c, facing: 0x74, life: 0x88, condition: 0xdc, most: 0x175 } as const;
/** The marks of the condition that the program's own word for being poisoned asks. */
export const RE1_ILL = 0x22;

/** Offsets in what a save keeps. A thing is two bytes: what it is, and how many. */
export const RE1_SAVED = {
    bytes: 0x134,
    stage: 0,
    room: 1,
    marks: { more: { at: 0x34, bits: 256 }, locks: { at: 0x54, bits: 64 }, killed: { at: 0x5c, bits: 256 }, left: { at: 0x7c, bits: 256 }, story: { at: 0xa0, bits: 128 }, been: { at: 0xb0, bits: 160 } },
    box: { at: 0xc4, slots: 48 },
    /** Chris has six squares and Jill eight. Past his sixth is the bag of whoever else is played for a while, which Jill never has. */
    bag: { at: 0x124, slots: 6 },
    jillsBag: { at: 0x124, slots: 8 },
} as const;
/** Of the player's own slot, for a save's copy is written only when the game is saved. The first two bits: Chris 0, Jill 1. The rest is what they wear. A third is Rebecca, for a short while. */
export const RE1_WHO = { bits: 3, chris: 0, jill: 1, rebecca: 3 } as const;

/** The two things that are marked once the player has put them down, where every other is marked until it is taken. */
export const RE1_PUT_DOWN: readonly number[] = [1, 172];

/** The numbers the scripts have for a row of marks. */
export const RE1_BANK = { story: 0, more: 1, locks: 2, system: 5, things: 7 } as const;
/** In the system's row: whether the second of the two is played, and whether it is the Arrange game. */
export const RE1_ASKS = { second: 8, arrange: 46 } as const;

/** Among the marks of the rooms: where each part's begin, then the maps, then the files. */
export const RE1_BEEN = { rooms: [0, 0x20, 0x3f, 0x52, 0x64], counts: [0x20, 0x1f, 0x13, 0x12, 0x18], maps: 0x7c } as const;
