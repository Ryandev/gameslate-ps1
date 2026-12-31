import type { GridKinds } from '../../world-drawing/grid-edges.js';
import type { MgsFaces } from './faces.js';
import { MGS_NOTHING, MGS_SPOT_M, type MgsGrid } from './walked.js';

/*
 * What is left of a floor's faces for the Map. The game lays a black lid on its walls and round its rooms. It stays
 * where he can't walk, for without it the rooms run into one another; over a way he walks, a duct, it is taken off.
 * What stands far from anywhere he walks, or is only the country round the place, isn't drawn.
 */
/** Further than this from anywhere he walks, it is the country round the place, not its walls. */
const FAR_M = 4;
/** This far in from the edge of where he walks, in spots, and it is his way, not the wall beside it. */
const INSIDE = 3;
const NEVER = 0xffff;

/** How far each spot is from the nearest one asked for, in spots, counted along the grid and across its corners. */
function awayFrom(side: number, isAsked: (spot: number) => boolean): Uint16Array {
    const away = new Uint16Array(side * side).fill(NEVER);
    let edge = Array.from(away.keys()).filter(isAsked);
    for (const spot of edge) away[spot] = 0;
    for (let steps = 1; edge.length > 0; steps++) {
        const next: number[] = [];
        for (const spot of edge) {
            const [column, row] = [spot % side, Math.floor(spot / side)];
            for (let r = Math.max(0, row - 1); r <= Math.min(side - 1, row + 1); r++) {
                for (let c = Math.max(0, column - 1); c <= Math.min(side - 1, column + 1); c++) {
                    if (away[r * side + c] !== NEVER) continue;
                    away[r * side + c] = steps;
                    next.push(r * side + c);
                }
            }
        }
        edge = next;
    }
    return away;
}

export interface MgsReach {
    /** Where he walks on this floor, and on any floor of the place. */
    readonly walked: GridKinds;
    readonly anywhere: GridKinds;
    readonly grid: MgsGrid;
}

/** The faces that are left; `scenery` is the pictures that are only on the country round the place. */
export function mgsWithoutScenery(faces: MgsFaces, { walked, anywhere, grid }: MgsReach, scenery: readonly number[]): MgsFaces {
    const { side } = walked;
    const isIn = ({ kinds: [kinds] }: GridKinds) => (spot: number): boolean => (kinds?.[spot] ?? MGS_NOTHING) !== MGS_NOTHING;
    const away = awayFrom(side, isIn(anywhere));
    const inside = awayFrom(side, spot => !isIn(walked)(spot));
    /* nothing walked at all: there is no telling what is far from it */
    const isAnything = away.some(steps => steps !== NEVER);
    const spotOf = (metres: number, from: number): number => Math.max(0, Math.min(side - 1, Math.floor((metres - from) / MGS_SPOT_M)));
    const under = (face: number, has: (spot: number) => boolean): boolean => {
        const xs = [0, 1, 2, 3].map(k => spotOf(faces.at[12 * face + 3 * k] ?? 0, grid.left));
        const zs = [0, 1, 2, 3].map(k => spotOf(faces.at[12 * face + 3 * k + 2] ?? 0, grid.near));
        /* spread-ok: four corners */
        const [left, right, near, far] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
        for (let row = near; row <= far; row++) for (let column = left; column <= right; column++) if (has(row * side + column)) return true;
        return false;
    };
    const isKept = (face: number): boolean => {
        const tile = faces.tiles[faces.tile[face] ?? 0];
        if (!tile || scenery.includes(tile.picture)) return false;
        if (tile.isLid) return !under(face, spot => (inside[spot] ?? 0) >= INSIDE);
        return !isAnything || under(face, spot => (away[spot] ?? NEVER) * MGS_SPOT_M <= FAR_M);
    };
    return only(faces, Array.from({ length: faces.count }, (_, face) => face).filter(isKept));
}

function only({ at, uv, tile, tiles }: MgsFaces, kept: readonly number[]): MgsFaces {
    const pick = (list: ArrayLike<number>, each: number): Float32Array => Float32Array.from({ length: kept.length * each }, (_, i) => list[(kept[Math.floor(i / each)] ?? 0) * each + (i % each)] ?? 0);
    return { count: kept.length, at: pick(at, 12), uv: pick(uv, 8), tile: Uint16Array.from(kept, face => tile[face] ?? 0), square: new Uint16Array(kept.length), tiles };
}
