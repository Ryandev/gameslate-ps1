import type { SpyroGround } from './world.js';

/*
 * Where Spyro can walk, from the ground the game itself holds him up with: flat enough by its own measure, and joined to a
 * place he is known to be able to stand at.
 */
/** The side of a spot of the grid that heights are looked up in, in the engine's units. */
export const SPYRO_SPOT = 512;
/** The game takes his footing away on a slope of 33 parts in 256 of a circle. */
const STEEPEST = Math.cos((33 / 256) * 2 * Math.PI);
/** From one spot to the next: the steepest slope, and a kerb. */
const STEP = 640;
/** Two heights this near in one spot are one floor. */
const SAME = 200;
/** What stands on the ground may be set a little into it, or hang over it. */
const [INTO, OVER] = [400, 4000];

/** Heights in the spots of a grid: those of a spot are together, `first[spot]` to `first[spot + 1]`. */
export interface SpyroHeights {
    readonly left: number;
    readonly near: number;
    readonly columns: number;
    readonly rows: number;
    readonly first: Uint32Array;
    readonly z: Int32Array;
}
export interface SpyroSpot {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** The triangles he could stand on, wherever they are. */
export function spyroStandable({ count, at, isHarmful }: SpyroGround): number[] {
    const found: number[] = [];
    for (let i = 0; i < count; i++) {
        if (isHarmful[i] === 1) continue;
        const o = 9 * i;
        const n = (k: number): number => at[o + k] ?? 0;
        const [ax, ay, az, bx, by, bz] = [n(3) - n(0), n(4) - n(1), n(5) - n(2), n(6) - n(0), n(7) - n(1), n(8) - n(2)];
        const [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
        if (nz > 0 && nz >= STEEPEST * Math.hypot(nx, ny, nz)) found.push(i);
    }
    return found;
}

/** Calls `spot` with every spot whose middle a triangle covers, and its height there. */
function eachSpot(at: Int32Array, triangle: number, grid: Pick<SpyroHeights, 'left' | 'near' | 'columns' | 'rows'>, spot: (index: number, z: number) => void): void {
    const o = 9 * triangle;
    const [x0 = 0, y0 = 0, z0 = 0, x1 = 0, y1 = 0, z1 = 0, x2 = 0, y2 = 0, z2 = 0] = at.subarray(o, o + 9);
    const whole = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (whole === 0) return;
    const from = (low: number, start: number): number => Math.max(0, Math.ceil((low - start) / SPYRO_SPOT - 0.5));
    const to = (high: number, start: number, most: number): number => Math.min(most - 1, Math.floor((high - start) / SPYRO_SPOT - 0.5));
    const [left, right] = [from(Math.min(x0, x1, x2), grid.left), to(Math.max(x0, x1, x2), grid.left, grid.columns)];
    const [near, far] = [from(Math.min(y0, y1, y2), grid.near), to(Math.max(y0, y1, y2), grid.near, grid.rows)];
    for (let row = near; row <= far; row++)
        for (let column = left; column <= right; column++) {
            const [x, y] = [grid.left + (column + 0.5) * SPYRO_SPOT, grid.near + (row + 0.5) * SPYRO_SPOT];
            const b = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / whole;
            const c = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / whole;
            if (b >= 0 && c >= 0 && b + c <= 1) spot(row * grid.columns + column, Math.round(z0 + b * (z1 - z0) + c * (z2 - z0)));
        }
}

function heightsOf(at: Int32Array, triangles: readonly number[]): SpyroHeights {
    let [left, near, right, far] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const i of triangles)
        for (let corner = 0; corner < 3; corner++) {
            const [x = 0, y = 0] = [at[9 * i + 3 * corner], at[9 * i + 3 * corner + 1]];
            left = Math.min(left, x);
            right = Math.max(right, x);
            near = Math.min(near, y);
            far = Math.max(far, y);
        }
    const grid = { left, near, columns: Math.max(1, Math.ceil((right - left) / SPYRO_SPOT)), rows: Math.max(1, Math.ceil((far - near) / SPYRO_SPOT)) };
    const first = new Uint32Array(grid.columns * grid.rows + 1);
    for (const i of triangles) eachSpot(at, i, grid, index => { first[index + 1] = (first[index + 1] ?? 0) + 1; });
    for (let i = 1; i < first.length; i++) first[i] = (first[i] ?? 0) + (first[i - 1] ?? 0);
    const z = new Int32Array(first[first.length - 1] ?? 0);
    const next = first.slice();
    for (const i of triangles)
        eachSpot(at, i, grid, (index, height) => {
            const to = next[index] ?? 0;
            z[to] = height;
            next[index] = to + 1;
        });
    return { ...grid, first, z };
}

const spotOf = ({ left, near, columns, rows }: SpyroHeights, x: number, y: number): number => {
    const [column, row] = [Math.floor((x - left) / SPYRO_SPOT), Math.floor((y - near) / SPYRO_SPOT)];
    return column < 0 || row < 0 || column >= columns || row >= rows ? -1 : row * columns + column;
};

export interface SpyroReach {
    /** The heights he can get to. */
    readonly reached: (x: number, y: number) => readonly number[];
    readonly triangles: readonly number[];
}

/** Goes out from where he is known to stand, a spot at a time. */
export function spyroReach(ground: SpyroGround, stands: readonly SpyroSpot[]): SpyroReach {
    const standable = spyroStandable(ground);
    const heights = heightsOf(ground.at, standable);
    const { first, z, columns, rows } = heights;
    const isReached = new Uint8Array(z.length);
    const todo: number[] = [];
    const spots: number[] = [];
    const take = (spot: number, isNear: (height: number) => boolean): void => {
        for (let i = first[spot] ?? 0; i < (first[spot + 1] ?? 0); i++) {
            if (isReached[i] === 1 || !isNear(z[i] ?? 0)) continue;
            isReached[i] = 1;
            todo.push(i);
            spots.push(spot);
        }
    };
    /** The ground under a place, and whether there is any near enough. */
    const standAt = (x: number, y: number, height: number): boolean => {
        const spot = spotOf(heights, x, y);
        if (spot < 0) return false;
        let under = -Infinity;
        for (let i = first[spot] ?? 0; i < (first[spot + 1] ?? 0); i++) if ((z[i] ?? 0) <= height + INTO) under = Math.max(under, z[i] ?? 0);
        if (height - under >= OVER) return false;
        take(spot, other => other === under);
        return true;
    };
    for (const { x, y, z: height } of stands) {
        if (standAt(x, y, height)) continue;
        /* at the edge of the ground its spot's middle may be past it: the spots around, then */
        for (const dy of [-SPYRO_SPOT, 0, SPYRO_SPOT]) for (const dx of [-SPYRO_SPOT, 0, SPYRO_SPOT]) standAt(x + dx, y + dy, height);
    }
    for (let next = todo.pop(); next !== undefined; next = todo.pop()) {
        const [spot, height] = [spots.pop() ?? 0, z[next] ?? 0];
        const [column, row] = [spot % columns, Math.floor(spot / columns)];
        take(spot, other => Math.abs(other - height) <= SAME);
        const isStep = (other: number): boolean => Math.abs(other - height) <= STEP;
        if (column > 0) take(spot - 1, isStep);
        if (column < columns - 1) take(spot + 1, isStep);
        if (row > 0) take(spot - columns, isStep);
        if (row < rows - 1) take(spot + columns, isStep);
    }
    const reached = (x: number, y: number): number[] => {
        const spot = spotOf(heights, x, y);
        const found: number[] = [];
        if (spot >= 0) for (let i = first[spot] ?? 0; i < (first[spot + 1] ?? 0); i++) if (isReached[i] === 1) found.push(z[i] ?? 0);
        return found;
    };
    const { at } = ground;
    const middle = (i: number, axis: number): number => ((at[9 * i + axis] ?? 0) + (at[9 * i + 3 + axis] ?? 0) + (at[9 * i + 6 + axis] ?? 0)) / 3;
    const triangles = standable.filter(i => {
        const height = middle(i, 2);
        return reached(middle(i, 0), middle(i, 1)).some(other => Math.abs(other - height) <= STEP);
    });
    return { reached, triangles };
}

/** All of a level's ground, for one he flies over: none of it is under anything. */
export const spyroAnywhere = (ground: SpyroGround): SpyroReach => ({ reached: () => [], triangles: spyroStandable(ground) });
