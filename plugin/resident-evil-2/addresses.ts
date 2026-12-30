/*
 * Where the first US release (SLUS-00421 and SLUS-00592, 19 December 1997) keeps what the decoder reads.
 * Community notes and decompilations are of the later Dual Shock release, whose addresses differ; these were
 * found in this release's own program (its table of flag banks, and the code that picks the word for
 * Condition) and then seen beside the running game (README, Verification). Facts only: no code or text of either is here.
 */

export const RE2_GAME_ID = 'resident-evil-2';

export interface Re2Build {
    /** `<SERIAL>.<boot program crc32>`, as `peekPsxBuildId` gives it. */
    readonly id: string;
    /** The disc's sha1: of the copy read here first, then the published one's data track (README). */
    readonly sha1s: readonly string[];
    /** Whose disc it is: its story is never the other's. */
    readonly character: 'leon' | 'claire';
    /** How far below the first disc's this disc's program keeps the same values, and its map's table of floors. */
    readonly dataBelow: number;
    readonly tablesBelow: number;
    /** Where the program sets the width it leaves of one room of the laboratory in scenario B (`map-rules.ts`). */
    readonly narrowedWidth: number;
    /** Goes up by one a frame, in every screen of the game. */
    readonly frames: number;
}

/** Leon's disc and Claire's are two builds of one program. */
export const RE2_BUILDS: readonly Re2Build[] = [
    {
        id: 'SLUS-00421.d2ff1b37',
        sha1s: ['692464fde709e59cd43cf4e4d0a5a98a90827521', '289af72d48c8758bca46b7fedef97a88ea376bde'],
        character: 'leon',
        dataBelow: 0,
        tablesBelow: 0,
        narrowedWidth: 0x800640cc,
        frames: 0x800a3fe4,
    },
    {
        id: 'SLUS-00592.666d3824',
        sha1s: ['55cc6d6b6689a194f1d8b71742b4c8ee8fa98df9', 'd18e962d473a3e0f42315115f7c3e11912e0694d'],
        character: 'claire',
        dataBelow: 0x238,
        tablesBelow: 0xf8,
        narrowedWidth: 0x80064050,
        frames: 0x800a3eac,
    },
];

/** On the first disc. */
export const RE2_RAM = {
    system: 0x800c7ce4,
    /** The rest of what is read lies together from here. */
    status: 0x800c7d04,
    player: 0x800c7d24,
    save: 0x800cc5d0,
    floors: 0x800a2df4,
} as const;

/** What the program is doing. */
export const RE2_SYSTEM = {
    /** A room is up, with the player in it. */
    inRoom: 0x40000000,
    gameOver: 0x04000000,
    door: 0x02000000,
    ending: 0x00200000,
    saving: 0x00040000,
    demo: 0x00002000,
    film: 0x00000200,
    /** The two short games the main one opens. */
    fourthSurvivor: 0x10,
    tofu: 0x1,
} as const;

export const RE2_STATUS = {
    claire: 0x80000000,
    scenarioB: 0x40000000,
    easy: 0x04000000,
    statusScreen: 0x8000,
    scene: 0x10,
} as const;

export const RE2_PLAYER = {
    bytes: 0x21c,
    /** Who is played, by the number of their model's file on the disc. */
    who: 0x8,
    x: 0x38,
    z: 0x40,
    /** 4096 to a full turn; not kept within one. */
    facing: 0x76,
    /** How high up they stand: a storey for four. */
    level: 0x106,
    life: 0x156,
    maxLife: 0x162,
    /** Counts while poisoned; 0 when not. */
    poison: 0x218,
} as const;

/** The part of the save that is read, from its first field to the end of the item box. */
export const RE2_SAVE = {
    first: 0x378,
    stage: 0x378,
    room: 0x37a,
    /** The room they came from, as the files number it. */
    cameFrom: 0x37e,
    /** What has happened in the story: the game keeps two sets, the rooms' scripts' banks 3 and 4. */
    scenes: { at: 0x390, words: 8 },
    story: { at: 0x3b0, words: 8 },
    /** The things picked up in parts 1 to 4; those in parts 5 to 7 are numbered from 0 again, in marks of their own. */
    pickups: { at: 0x418, words: 8 },
    latePickups: { at: 0x438, words: 4 },
    floorsSeen: { at: 0x464, words: 1 },
    roomsSeen: { at: 0x468, words: 5 },
    /** Rooms the story has changed. */
    changes: { at: 0x47c, words: 1 },
    floorMaps: { at: 0x480, words: 1 },
    doorsUnlocked: { at: 0x590, words: 2 },
    /** Ten slots and the character's own thing after them. */
    bag: { at: 0x598, slots: 11 },
    box: { at: 0x5c4, slots: 64 },
    /** The camera the room they are in opened on. */
    entry: 0x8b0,
    end: 0x8b1,
} as const;

export const RE2_SLOT = { bytes: 4, id: 0, count: 1, size: 2, secondHalf: 2 } as const;

/** Rooms are numbered from 0 in each of the seven parts; a room's mark is its number after those of the parts before. */
export const RE2_ROOMS_IN_STAGE: readonly number[] = [30, 28, 14, 17, 10, 24, 5];

/** The two played for a short while in the other's story. */
export const RE2_OTHERS: readonly number[] = [0x0e, 0x0f];

/** The rooms' own scripts mark a thing taken in `latePickups` from this part on, counted from 0. */
export const RE2_LATE_STAGE = 4;

/** The word for Condition (README): above half the player's most, Fine; at `danger` and under, Danger. */
export const RE2_CONDITION = { danger: 20 } as const;

/** The tables the game draws its own map from. */
export const RE2_FLOORS = { count: 20, bytes: 8, mostRooms: 32, roomBytes: 16 } as const;
