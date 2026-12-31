import type { Vec3 } from '../topdown.js';
import type { SrFace } from './level.js';

/*
 * A spot of the game's own, as the Map has it. The game counts across, up the page, then high; the Map across, high, then down the
 * page, in metres.
 */
/** The game's units in a metre: Raziel is some 400 tall. */
export const SR_METRE = 200;

/** `from` is where the level it is in lies on the page, in the game's units. */
export const srSpot = ([across, up, high]: Vec3, from: Vec3 = [0, 0, 0]): Vec3 => [(across + from[0]) / SR_METRE, (high + from[2]) / SR_METRE, -(up + from[1]) / SR_METRE];

/** How much of a face looks up: 1 is a floor, 0 a wall, less a ceiling. */
export function upwardOf([a, b, c]: SrFace['corners']): number {
    const [p, q] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const];
    const [x, y, z] = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    return z / (Math.hypot(x, y, z) || 1);
}
