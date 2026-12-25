/*
 * The objects a room's picture leaves out, by the number a stage's table gives their kind
 * (`EntityUpdates` in sotn-decomp's `st/<stage>/e_init.c`, counted from 1). A foe needs no line
 * here: its own `enemyId` tells (objects.ts).
 */

/** Kinds every stage numbers alike. */
export const SOTN_LEFT_OUT_EVERYWHERE: readonly number[] = [
    /* explosions and prizes */
    0x02, 0x03, 0x04, 0x06, 0x07, 0x0d,
    /* the stage's name across the screen, and messages */
    0x09, 0x0e,
    /* what lies there to take: the pins say those */
    0x0a, 0x0b, 0x0c,
];

/* the sky's own: fixed to the screen, not the castle, so on a map it would hang once a screen */
const SKY: Readonly<Record<string, readonly number[]>> = {
    NP3: [0x28, 0x29],
    /* 0x11: the trees that pass in front of the forest */
    NO3: [0x11, 0x29, 0x2a, 0x55],
    NO1: [0x17, 0x18],
    RNO1: [0x16, 0x17],
    DAI: [0x1e, 0x1f, 0x20],
    RDAI: [0x19, 0x2a, 0x2b],
    TOP: [0x1a],
    RTOP: [0x1a],
    NZ1: [0x18],
    RNZ1: [0x17],
};

/* people, animals and the parts of a scene */
const LIVING: Readonly<Record<string, readonly number[]>> = {
    ST0: [0x16, 0x17, 0x18, 0x19],
    NO3: [0x5f, 0x60],
    NZ0: [0x4c],
    NO0: [0x18],
    NO1: [0x1a, 0x1d],
    LIB: [0x24],
    DAI: [0x23, 0x47],
    TOP: [0x23, 0x24, 0x25, 0x26],
    NO4: [0x2e, 0x3f],
    CEN: [0x18],
    RCEN: [0x26, 0x27],
    RDAI: [0x21],
};

/* what would tell of a secret: a hidden stair and its switch, a hidden lift */
const SECRET: Readonly<Record<string, readonly number[]>> = {
    ST0: [0x28, 0x29],
    TOP: [0x17, 0x18],
    RTOP: [0x17, 0x18],
    NO1: [0x35],
    RNO1: [0x2a],
};

/* the sub-weapons in the glass tanks */
const PICKUP: Readonly<Record<string, readonly number[]>> = {
    NZ0: [0x3d],
    RNO0: [0x3d],
};

const kinds = [SKY, LIVING, SECRET, PICKUP];

/** The kinds each stage's own table adds, by the stage's folder on the disc. */
export const SOTN_LEFT_OUT: Readonly<Record<string, readonly number[]>> = Object.fromEntries(
    [...new Set(kinds.flatMap(k => Object.keys(k)))].map(dir => [dir, kinds.flatMap(k => k[dir] ?? [])]),
);

/**
 * Kinds drawn in perspective, a far treeline, which every screen near them would show again in the
 * air: each is drawn only on the screen its own place in the room lies on.
 */
export const SOTN_FAR_AWAY: Readonly<Record<string, readonly number[]>> = {
    NP3: [0x1c],
    RNO3: [0x19],
};
