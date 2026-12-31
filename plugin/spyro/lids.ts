import type { SpyroReach } from './reach.js';

/*
 * A roof, a hill over a tunnel, a bridge: what lies over ground he can walk on would hide him from above. Each is in a cell by
 * its height, and the Map leaves out those higher than he is.
 */
/** How high a cell is, and how far over the ground something is a lid: more than his own height and a jump. */
export const [SPYRO_LID_STEP, CLEAR] = [1024, 1800];
/** Not a lid. */
export const SPYRO_GROUND = -1;

/** The cell of what has these corners, `at` being x, y, z of each. */
export function spyroLid({ reached }: Pick<SpyroReach, 'reached'>, at: ArrayLike<number>, from: number, corners: number): number {
    let [x, y, z, low] = [0, 0, 0, Infinity];
    for (let i = 0; i < corners; i++) {
        x += (at[from + 3 * i] ?? 0) / corners;
        y += (at[from + 3 * i + 1] ?? 0) / corners;
        z += (at[from + 3 * i + 2] ?? 0) / corners;
        low = Math.min(low, at[from + 3 * i + 2] ?? 0);
    }
    /* at its middle, and halfway from there to each corner */
    let over = 0;
    for (let i = -1; i < corners; i++) {
        const half = (axis: number, middle: number): number => (i < 0 ? middle : (middle + (at[from + 3 * i + axis] ?? 0)) / 2);
        const height = half(2, z);
        if (reached(half(0, x), half(1, y)).some(ground => ground < height - CLEAR)) over++;
    }
    return 2 * over > corners ? Math.floor(low / SPYRO_LID_STEP) : SPYRO_GROUND;
}
