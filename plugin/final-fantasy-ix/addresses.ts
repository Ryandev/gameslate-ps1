/*
 * Where the US release keeps what the decoder reads. Each was worked out from the disc's own boot program and the
 * parts it loads, and then found to agree with ff9-decomp's names for them (README, "Where it's from"); the ones
 * marked "codes" agree with addresses published for cheat devices too. Which of them a run
 * on the game has shown is in `evidence.ts`.
 */
export interface Ff9Build {
    /** `<SERIAL>.<boot program crc32>`, as `peekPsxBuildId` gives it. */
    readonly id: string;
    readonly disc: 1 | 2 | 3 | 4;
}

/** One boot program on all four, so one set of addresses. */
export const FF9_BUILDS: readonly Ff9Build[] = [
    { id: 'SLUS-01251.44df2df8', disc: 1 },
    { id: 'SLUS-01295.44df2df8', disc: 2 },
    { id: 'SLUS-01296.44df2df8', disc: 3 },
    { id: 'SLUS-01297.44df2df8', disc: 4 },
];

export const FF9_RAM = {
    /** The console library's own count of pictures shown: what its `VSync(-1)` answers. */
    frames: 0x800678ec,
    /** The block that lasts from program to program. The play time is by the codes. */
    system: 0x8008b000,
    /** What a save keeps of the party and its bag. Gil, items, cards and people's numbers are by the codes. */
    party: 0x8008b250,
    /** The marks the scripts keep, the story's own count first. The count is by a public note too. */
    marks: 0x8007aef0,
    /** Points to what runs the scripts of the place one is in. */
    scriptsPointer: 0x8007aecc,
    /** Which of the field's cameras is in use, from 0: what the scripts' "camera in use" answers. In the field's own program. */
    camera: 0x800ca0dd,
    /** Those of the party in a fight, in its order but with no gap for an empty place. In the fight's own program. */
    fighters: 0x80108efc,
} as const;

/** Offsets into `system`. `before` is the program a fight, or another part, was begun from. */
export const FF9_SYSTEM = { bytes: 0x30, program: 0x08, before: 0x0a, frames: 0x2c, framesPerSecond: 60 } as const;

/** The program that is running. */
export const FF9_PROGRAM = { title: 0, field: 1, battle: 2, world: 3, ending: 4, gameOver: 7, battleWon: 8, cards: 9 } as const;

/** Offsets into `party`, read whole. */
export const FF9_PARTY = {
    bytes: 0x7e0,
    /** Bits of what is going on: the menu, or the whole game, holds everything else still. As a fight begins, the menu's bit is set along with the one that shuts it off. */
    doing: 0x00, menuShutOff: 0x1, menuOpen: 0x2, paused: 0x100,
    field: 0x0c,
    people: 0x3c, personBytes: 0x90, personCount: 9,
    /** Four pointers to the people's records, 0 for nobody. */
    slots: 0x54c, slotCount: 4,
    gil: 0x560,
    items: 0x574, itemSlots: 256,
    keyItems: 0x774, keyItemBytes: 64,
    world: 0x7dc,
} as const;

/** Offsets into a person's record. `guest` is the bit of `flags` for one who has a later person's record for a while. */
export const FF9_PERSON = { flags: 0x0a, guest: 0x10, level: 0x0b, exp: 0x0c, hp: 0x10, mp: 0x12, stones: 0x17, maxHp: 0x18, maxMp: 0x1a, maxStones: 0x1f, trance: 0x20, worn: 0x39 } as const;

/** Offsets into one who fights. Their record keeps the health they came with until the fight is won. `person` points at `maxHp` of it. */
export const FF9_FIGHTER = { bytes: 0xd0, person: 0x24, hp: 0x28, mp: 0x2a } as const;

/** The places gear is worn, in a record's order. */
export const FF9_WORN = ['weapon', 'head', 'arm', 'body', 'addOn'] as const;

/** `joined` has a bit for each person, set by the scripts as they first join as themselves. */
export const FF9_MARKS = { bytes: 2048, story: 0, mostStory: 12000, joined: 19 } as const;

/** Offsets into what runs the scripts, and into its list of the things there. */
export const FF9_SCRIPTS = {
    from: 0x16d8, bytes: 0x20,
    first: 0x00, controlled: 0x15,
    /** Which field or World Map they were loaded for: 0 in a fight. The program sets it last of all as it loads them. */
    place: 0x1c,
    node: { bytes: 8, next: 0, thing: 4 },
    /** `y` is this while a thing has no place yet. */
    thing: { bytes: 0x24, kind: 0x05, id: 0x07, x: 0x14, y: 0x18, z: 0x1c, facing: 0x22, body: 4, unplaced: -32768, turn: 4096 },
    /** More than any place has: a list that goes round is a bad read. */
    most: 64,
} as const;
