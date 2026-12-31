/*! Derived from TheMobyCollective/spyro-2 (CC0-1.0) */
/*
 * Where the US release keeps what the reader looks at. The places are the matching decompilation's (TheMobyCollective/spyro-2,
 * CC0-1.0), which rebuilds this very program byte for byte; `disc.test.ts` finds each one in the routine named beside it, by its
 * address, on the player's own disc.
 */
export const SPYRO2_GAME_ID = 'spyro-2';

export interface Spyro2Build {
    readonly id: string;
}
export const SPYRO2_BUILDS: readonly Spyro2Build[] = [{ id: 'SCUS-94425.cdc0917c' }];

export const SPYRO2_RAM = {
    /** What the game is doing (`SPYRO2_DOING`). The turn of every frame, 8001b140, goes by it. */
    doing: 0x800681c8,
    /** Counts the game's turns; set to 0 as a level loads. 8001c734. */
    frames: 0x8006700c,
    /** Not 0 while the title plays by itself. 80012488. */
    demo: 0x80067024,
    /** The level, as the game numbers it: tens for its chapter, ones for the level in it. 8001c734. */
    level: 0x80066f90,
    /** Three words: x, y and z. 8001c734. */
    position: 0x80069ff0,
    /** 4096 to a circle. 8001c734. */
    facing: 0x8006a05c,
    /** 8001722c takes one off as he comes back. */
    lives: 0x8006712c,
    /** Sparx: 3 gold, 2 blue, 1 green, 0 gone. 80032e74 sets it full. */
    sparx: 0x8006a248,
    /** What he has to spend: Moneybags takes it off here. 8003a568. */
    gemsHeld: 0x800670cc,
    /** In all. 8003a0d8. */
    orbs: 0x8006702c,
    /** In all. 80016328. */
    talismans: 0x80067108,
    /** A word for each level: what was found in it. 80039678. */
    gemsIn: 0x8006ac04,
    /** A byte for each level: a bit for each orb. 8003a0d8. */
    orbsIn: 0x80069fd0,
    /** A byte for each level: its talisman is his, its boss is beaten, or, in a level with neither, what it is about is done. 80016328, 8003ccb4. */
    talismansIn: 0x8006b264,
    /** 32 bytes for each level: a bit for each thing in it, set as it is taken. 80039678. */
    taken: 0x8006ac84,
    /** A byte for each level: he has been in it. 8001a6f8. */
    visited: 0x8006b084,
    /** What Moneybags asks for each thing he sells, a half-word, and whether it is paid, another. 8003a568. */
    tolls: 0x80064670,
    /** A byte for each of its skill points: done. 800175a4. */
    skills: 0x8006470c,
} as const;

/** Levels in the game's lists. */
export const SPYRO2_LEVELS = 29;
export const SPYRO2_TAKEN_BYTES = 32;
export const SPYRO2_CIRCLE = 4096;
/** The first of the game's list of marks are what Moneybags sells. */
export const [SPYRO2_TOLLS, SPYRO2_TOLL_BYTES] = [19, 4];
export const SPYRO2_SKILLS = 17;

export const SPYRO2_DOING = { play: 0, talk: 1, looksOn: 2, respawn: 3, pause: 4, leaves: 5, story: 6, flies: 7, scene: 8, load: 9, credits: 10, title: 11, beam: 12 } as const;
