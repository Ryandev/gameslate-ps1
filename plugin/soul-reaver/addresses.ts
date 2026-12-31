/*
 * Where the US release keeps things. The names and places are facts from soul-re's table for this very program (README);
 * each was then looked for in the player's own disc's program, by the test that reads it.
 */
export const SR_BUILD = 'SLUS-00708.3773b4d3';

export const SR_RAM = {
    /** The game's own record of what is going on. */
    tracker: 0x800d1010,
    /** The levels that are loaded, the one he is in among them. */
    units: 0x800d1984,
    /** What the game knows of Raziel himself. */
    raziel: 0x800d5278,
    /** Where the save the game keeps in memory begins, and where it ends. */
    saved: 0x800d5a28,
} as const;
/** The program reaches its small values from here. */
export const SR_GLOBAL_POINTER = 0x800d5cf8;

export const SR_TRACKER = { bytes: 0x17c, realm: 0xa, player: 0x2c, frames: 0x12c, mode: 0x172, unit: 0x178 } as const;
export const SR_MODE = { playing: 0, menu: 4, paused: 6 } as const;

export const SR_UNITS = { count: 16, bytes: 0x40, id: 0, used: 4, level: 8, loaded: 2 } as const;
/** From a level to how far the game has moved it to fit the one he is in: its first tree of faces is moved with it. */
export const SR_LEVEL = { terrain: 0, trees: 0x48, moved: 0xc } as const;

export const SR_PLAYER = { bytes: 0x7c, unit: 0x38, position: 0x5c, turn: 0x78 } as const;
export const SR_FULL_TURN = 4096;

/** Within the block at `raziel`, from its health on. */
export const SR_RAZIEL = { from: 0x3f8, bytes: 0x44, coils: 0x0, pieces: 0x2, health: 0x4, abilities: 0x10, glyph: 0x18, glyphMost: 0x1a, plane: 0x40 } as const;
export const SR_PLANE = { material: 1, spectral: 2 } as const;
/** One coil of the health spiral; in the material realm the first of them is what holds him there, and isn't drawn. */
export const SR_COIL = 100_000;
export const SR_MOST_COILS = 4;
export const SR_MOST_PIECES = 15;
/** The save is block after block, each with its kind and its length in words; one of them is the marks of what is gone for good. */
export const SR_SAVED = { kind: 0, words: 1, marks: 2, gone: 4, most: 0x8000 } as const;
/** What has happened in a level: five values under a number of its own, in words or, when they are small, in bytes. */
export const SR_EVENT = { wide: 2, small: 9, level: 2, number: 4, wideValues: 6, smallValues: 5, values: 5 } as const;
/** In a level with a warp gate, the first event's first value is 1 once the gate is lit. */
export const SR_GATE_LIT = { event: 1, value: 1 } as const;
