import type { GroundEdge, GroundTriangle } from '../height-shading.js';
import type { Vec3 } from '../topdown.js';
import type { FftFloor, FftTacticalGrid, FftTacticalTile } from './terrain.js';
import { FFT_STEP_UNITS, FFT_TILE_UNITS } from './units.js';

/*
 * FFT-23: a battlefield's ground with its heights, for the Map to shade by the player's own. Every place a unit
 * can stand is there, one over another where a bridge crosses; what it can't isn't.
 */

/** A tile's corners seen from above, in the order a floor names them: south west, south east, north east, north west. */
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
/** Each side by its two corners, the tile beyond it, and that tile's corners there. */
export const SIDES = [
    { ends: [0, 1], beyond: [0, -1], theirs: [3, 2] },
    { ends: [1, 2], beyond: [1, 0], theirs: [0, 3] },
    { ends: [2, 3], beyond: [0, 1], theirs: [1, 0] },
    { ends: [3, 0], beyond: [-1, 0], theirs: [2, 1] },
] as const;

type Corner = 0 | 1 | 2 | 3;

const at = (tile: FftTacticalTile, floor: FftFloor, corner: Corner): Vec3 => {
    const [x, y] = CORNERS[corner];
    return [(tile.x + x) * FFT_TILE_UNITS, floor.corners[corner] * FFT_STEP_UNITS, (tile.y + y) * FFT_TILE_UNITS];
};

export function battlefieldGround({ tiles }: FftTacticalGrid): GroundTriangle[] {
    return tiles.flatMap(tile =>
        tile.floors.flatMap((floor): GroundTriangle[] => {
            const [a, b, c, d] = [at(tile, floor, 0), at(tile, floor, 1), at(tile, floor, 2), at(tile, floor, 3)];
            /* cut from corner to corner so that its middle is as high as the game says it is */
            return (floor.corners[0] + floor.corners[2]) / 2 === floor.height ? [[a, b, c], [a, c, d]] : [[b, c, d], [b, d, a]];
        }),
    );
}

export interface BattlefieldEdges {
    /** every side where a floor doesn't run on into the next tile's, at the floor's own height */
    readonly sides: GroundEdge[];
    /** where two tiles, seen from above, are a step or more apart, each line once */
    readonly drops: ReadonlyArray<{ readonly edge: GroundEdge; readonly steps: number }>;
    /** where the ground ends: past it no unit can stand */
    readonly ends: GroundEdge[];
}

export function battlefieldEdges({ tiles, width, depth }: FftTacticalGrid): BattlefieldEdges {
    const [sides, drops, ends]: [GroundEdge[], Array<{ edge: GroundEdge; steps: number }>, GroundEdge[]] = [[], [], []];
    const byPlace = new Map(tiles.map(t => [t.y * width + t.x, t]));
    for (const tile of tiles)
        for (const { ends: [p, q], beyond: [dx, dy], theirs: [r, s] } of SIDES) {
            const [x, y] = [tile.x + dx, tile.y + dy];
            const next = x < 0 || y < 0 || x >= width || y >= depth ? [] : (byPlace.get(y * width + x)?.floors ?? []);
            /* how far apart two floors are along the side they share */
            const apart = (a: FftFloor, b: FftFloor): number => Math.max(Math.abs(a.corners[p] - b.corners[r]), Math.abs(a.corners[q] - b.corners[s]));
            const edgeOf = (floor: FftFloor): GroundEdge => [at(tile, floor, p), at(tile, floor, q)];
            for (const floor of tile.floors) if (!next.some(other => apart(floor, other) === 0)) sides.push(edgeOf(floor));
            const [top, beyond] = [tile.floors.at(-1), next.at(-1)];
            if (!top) continue;
            if (!beyond) ends.push(edgeOf(top));
            else if (dx + dy > 0 && apart(top, beyond) >= 1) drops.push({ edge: edgeOf(top), steps: apart(top, beyond) });
        }
    return { sides, drops, ends };
}
