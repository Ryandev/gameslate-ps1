/** The game's own: how wide a tile is, and how high a step of height ("h"). */
export const TILE_UNITS = 28;
export const STEP_UNITS = 12;

/** The pack's: a tile is 100 a side, and a step is as much of a tile as the game draws it. */
export const FFT_TILE_UNITS = 100;
export const FFT_STEP_UNITS = (FFT_TILE_UNITS * STEP_UNITS) / TILE_UNITS;
