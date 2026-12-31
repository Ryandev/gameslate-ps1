import type { FloorplanDrawingOutput } from '@mabelguide/sdk';
import { gridRings, type GridDot, type GridKinds, type GridRing } from '../../world-drawing/grid-edges.js';
import type { MgsCollision } from './collision.js';
import type { MgsPlaceFloor } from './floors.js';
import { MGS_FLOOR, MGS_NOTHING, MGS_SLOPE, MGS_SPOT_M, type MgsGrid } from './walked.js';

/*
 * A floor as the app's own line drawing: where he can walk is filled, and the walls the game stops him with are lines
 * exactly where it has them.
 */
export const MGS_MAP_COLOURS = { floor: '#33464a', slope: '#4b6266', edge: '#7f9a9c', wall: '#d3e6e4' } as const;
const WIDTHS = { edge: 0.7, wall: 1.4 } as const;
/** How far a line may be from the grid it is drawn from, in spots: clear of the stair a slanting edge makes there. */
const STRAIGHT = 0.9;
/** Fewer spots of a wall than this beside his floor is only its end, on the way out; more in a row than that is an edge. */
const [SHORT, LONG] = [3, 8];
/** A wall less high than this is a kerb. */
const KERB_MM = 300;
const MM = 1000;

export type MgsAffine = readonly [number, number, number, number, number, number];

const round = (n: number): string => String(Math.round(n * 100) / 100);

/** From where to where a wall has something, of those long enough to be a wall. */
function stretches(steps: number, has: (step: number) => boolean): (readonly [number, number])[] {
    const found: (readonly [number, number])[] = [];
    let first = -1;
    for (let step = 0; step <= steps + 1; step++) {
        const isOn = step <= steps && has(step);
        if (isOn && first < 0) first = step;
        if (isOn || first < 0) continue;
        if (step - 1 - first >= Math.min(steps, SHORT)) found.push([first, step - 1]);
        first = -1;
    }
    return found;
}

/** An edge a spot out of true over its whole length is a straight wall, with the grid's one step at its end. */
export function mgsTrue(ring: readonly GridDot[]): GridDot[] {
    return ring.flatMap((from, i): GridDot[] => {
        const to = ring[(i + 1) % ring.length] ?? from;
        const [across, down] = [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])];
        if (Math.min(across, down) === 0 || Math.min(across, down) > 1 || Math.max(across, down) < LONG) return [from];
        return [from, across < down ? [from[0], to[1]] : [to[0], from[1]]];
    });
}

function wallLines(collisions: readonly MgsCollision[], { from, to }: Pick<MgsPlaceFloor, 'from' | 'to'>, { kinds: [kinds], side }: GridKinds, grid: MgsGrid, at: (x: number, z: number) => string): string {
    const isWalked = ([x, z]: readonly [number, number]): boolean => {
        const [column, row] = [Math.floor((x - grid.left) / MGS_SPOT_M), Math.floor((z - grid.near) / MGS_SPOT_M)];
        return [-1, 0, 1].some(dz => [-1, 0, 1].some(dx => {
            const [c, r] = [column + dx, row + dz];
            return c >= 0 && r >= 0 && c < side && r < side && (kinds?.[r * side + c] ?? MGS_NOTHING) !== MGS_NOTHING;
        }));
    };
    const lines = collisions.flatMap(({ walls }) => walls).flatMap(({ from: a, to: b, heights, marks }) => {
        const [low, high] = [Math.min(a[1], b[1]), Math.max(a[1] + heights[0], b[1] + heights[1])];
        if ((marks & 1) !== 0 || high - low < KERB_MM || high / MM <= from || low / MM >= to) return [];
        const along = (part: number): readonly [number, number] => [(a[0] + (b[0] - a[0]) * part) / MM, (a[2] + (b[2] - a[2]) * part) / MM];
        const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / MM / MGS_SPOT_M));
        const drawn = (step: number): string => {
            const [x, z] = along(step / steps);
            return at(x, z);
        };
        return stretches(steps, step => isWalked(along(step / steps))).map(([first, last]) => `M${drawn(first)}L${drawn(last)}`);
    });
    return [...new Set(lines)].join('');
}

export interface MgsOutlined {
    readonly floor: MgsPlaceFloor;
    readonly walked: GridKinds;
    readonly grid: MgsGrid;
    readonly affine: MgsAffine;
    readonly frame: { readonly width: number; readonly height: number };
}

export function mgsOutline({ floor, walked, grid, affine: [a, b, x0, c, d, y0], frame }: MgsOutlined): FloorplanDrawingOutput {
    const at = (x: number, z: number): string => `${round(a * x + b * z + x0)} ${round(c * x + d * z + y0)}`;
    const dotAt = ([column, row]: GridDot): string => at(grid.left + column * MGS_SPOT_M, grid.near + row * MGS_SPOT_M);
    const shape = (rings: readonly GridRing[]): string => rings.map(ring => `M${mgsTrue(ring.flatMap(({ dots }, i) => (i === 0 ? dots : dots.slice(1)))).map(dotAt).join('L')}Z`).join('');
    const ground = shape(gridRings(walked, 0, kind => kind !== MGS_NOTHING && kind >= MGS_FLOOR, STRAIGHT));
    const slopes = shape(gridRings(walked, 0, kind => kind === MGS_SLOPE, STRAIGHT));
    const walls = wallLines(floor.parts.map(part => part.collision), floor, walked, grid, at);
    const layer = (paths: string, paint: Omit<FloorplanDrawingOutput['layers'][number], 'paths'>): FloorplanDrawingOutput['layers'] => (paths === '' ? [] : [{ ...paint, paths: [paths] }]);
    return {
        ...frame,
        layers: [
            ...layer(ground, { fill: MGS_MAP_COLOURS.floor, fillRule: 'evenodd' }),
            ...layer(slopes, { fill: MGS_MAP_COLOURS.slope, fillRule: 'evenodd' }),
            ...layer(ground, { stroke: MGS_MAP_COLOURS.edge, strokeWidth: WIDTHS.edge, lineCap: 'round' }),
            ...layer(walls, { stroke: MGS_MAP_COLOURS.wall, strokeWidth: WIDTHS.wall, lineCap: 'round' }),
        ],
    };
}
