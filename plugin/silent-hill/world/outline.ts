import type { FloorplanDrawingOutput } from '@mabelguide/sdk';
import { SH_BLOCK_M, type ShBlock } from './block.js';
import { shSquareId } from './block-sets.js';
import { gridRings, type GridDot, type GridRing } from '../../world-drawing/grid-edges.js';
import type { ShDrawnSquare, ShWorldFloor } from './floors.js';
import { isShRoad, type ShGround } from './ground.js';
import { shIsOneFrame, shPlaced } from './placing.js';
import { SH_FLOOR, SH_NOTHING, SH_ROAD, SH_SLOPE, SH_THING, shWalkable, type ShWalkable } from './walkable.js';

/*
 * A floor as the app's own line drawing, from what the game stops him with: where he can walk is filled, with a strong
 * line where a wall ends it and a thin one round what stands on it.
 */
export const SH_MAP_COLOURS = {
    road: '#2e3a4e',
    floor: '#3e4e68',
    slope: '#586c8a',
    thing: '#283244',
    thingEdge: '#7a90b4',
    wall: '#d6e2f4',
} as const;

/** What stands in the street alone and is smaller than this is a lamp post, a tree or a sign. */
const POST_M = 2.5;
/** Indoors a thing this small is no more than a speck. */
const SPECK_M = 0.6;

/** How finely each kind of floor is looked at, and how wide its lines are, in dots of the drawing. */
const ROOMS = { spotM: 0.1, wall: 1.6, thing: 0.8 } as const;
const STREETS = { spotM: 0.25, wall: 0.7, thing: 0.3 } as const;
/** How far a line may be from the grid it is drawn from, in spots: clear of the stair a slanting wall makes there. */
const STRAIGHT = 0.9;

export interface ShOutlined extends ShDrawnSquare {
    readonly block: ShBlock;
    /** Where the events of the game are in it, from its own corner. */
    readonly spots: readonly (readonly [x: number, z: number])[];
    /** Whether the game draws anything at a place of the floor, in metres. */
    readonly isDrawn: (x: number, z: number) => boolean;
}

const isWalked = (kind: number): boolean => kind === SH_ROAD || kind === SH_FLOOR || kind === SH_SLOPE;
const round = (n: number): string => String(Math.round(n * 100) / 100);

/** A square's dots as the drawing's own. */
function drawnAt({ affine: [a, b, x0, c, d, y0] }: ShWorldFloor, { square, placing }: ShDrawnSquare, spotM: number): (dot: GridDot) => string {
    return ([column, row]) => {
        const on = shPlaced(placing, { x: square.x * SH_BLOCK_M + column * spotM, z: square.z * SH_BLOCK_M + row * spotM });
        return `${round(a * on.x + b * on.z + x0)} ${round(c * on.x + d * on.z + y0)}`;
    };
}

const lineOf = (dots: readonly GridDot[], at: (dot: GridDot) => string): string => `M${dots.map(at).join('L')}`;
const shapeOf = (rings: readonly GridRing[], at: (dot: GridDot) => string): string => rings.map(ring => `${lineOf(ring.flatMap(({ dots }, i) => (i === 0 ? dots : dots.slice(1))), at)}Z`).join('');

function isSmall(ring: GridRing, spots: number): boolean {
    const dots = ring.flatMap(run => run.dots);
    const across = (of: 0 | 1): number => dots.reduce((most, dot) => Math.max(most, dot[of]), 0) - dots.reduce((least, dot) => Math.min(least, dot[of]), Infinity);
    return Math.max(across(0), across(1)) < spots;
}

interface Paths {
    readonly road: string;
    readonly floor: string;
    readonly slope: string;
    readonly thing: string;
    readonly things: string;
    readonly walls: string;
}

function pathsOf(walkable: ShWalkable, square: number, at: (dot: GridDot) => string, postSpots: number): Paths {
    const rings = (isIn: (kind: number) => boolean): GridRing[] => gridRings(walkable, square, isIn, STRAIGHT);
    /* a post is a hole in the ground he walks on: without it, the ground is whole there */
    const walked = rings(isWalked).filter(ring => !isSmall(ring, postSpots));
    const runs = walked.flat();
    const lines = (is: (behind: number) => boolean): string => runs.filter(run => is(run.behind)).map(run => lineOf(run.dots, at)).join('');
    const kind = (only: number): string => shapeOf(rings(k => k === only), at);
    const hasRoad = walkable.kinds[square]?.includes(SH_ROAD) === true;
    return {
        road: hasRoad ? shapeOf(walked, at) : '',
        floor: hasRoad ? kind(SH_FLOOR) : shapeOf(walked, at),
        slope: kind(SH_SLOPE),
        thing: shapeOf(rings(k => k === SH_THING).filter(ring => !isSmall(ring, postSpots)), at),
        things: lines(behind => behind === SH_THING),
        walls: lines(behind => behind === SH_NOTHING || behind === -1),
    };
}

/** Where he can walk on a floor. */
export function shWalkedOn(floor: ShWorldFloor, squares: readonly ShOutlined[], ground: ShGround | null): ShWalkable {
    const { spotM } = ground ? STREETS : ROOMS;
    const side = Math.round(SH_BLOCK_M / spotM);
    const byId = new Map(squares.map(s => [shSquareId(s.square), s]));
    return shWalkable(squares.map(({ square, placing, yard, block, spots, isDrawn }) => ({
        square,
        block,
        spots,
        isDrawn: (x, z) => {
            const at = shPlaced(placing, { x: square.x * SH_BLOCK_M + x, z: square.z * SH_BLOCK_M + z });
            return isDrawn(at.x, at.z);
        },
        isRoad: (x, z) => {
            if (!ground || yard) return false;
            const at = shPlaced(placing, { x: square.x * SH_BLOCK_M + x, z: square.z * SH_BLOCK_M + z });
            return isShRoad(ground, at.x, at.z);
        },
        isJoined: next => {
            /* a room of Nowhere is there more than once, and ends where it does */
            const other = floor.world.kind === 'nowhere' ? undefined : byId.get(shSquareId(next));
            return other !== undefined && shIsOneFrame(other.placing, placing);
        },
    })), side);
}

export function shOutline(floor: ShWorldFloor, squares: readonly ShOutlined[], ground: ShGround | null, walkable: ShWalkable): FloorplanDrawingOutput {
    const { spotM, wall, thing } = ground ? STREETS : ROOMS;
    const drawn = squares.map((square, i) => ({
        cell: square.cell,
        paths: pathsOf(walkable, i, drawnAt(floor, square, spotM), (ground && !square.yard ? POST_M : SPECK_M) / spotM),
    }));
    const layer = (part: keyof Paths, paint: Omit<FloorplanDrawingOutput['layers'][number], 'paths' | 'cells'>): FloorplanDrawingOutput['layers'] => {
        const all = drawn.filter(({ paths }) => paths[part] !== '');
        return all.length === 0 ? [] : [{ ...paint, paths: all.map(d => d.paths[part]), cells: all.map(d => d.cell) }];
    };
    return {
        ...floor.frame,
        layers: [
            /* under the floors, which have a hole for each thing: what is a thing in one room can lie under the next one's floor */
            ...layer('thing', { fill: SH_MAP_COLOURS.thing, fillRule: 'evenodd' }),
            ...layer('road', { fill: SH_MAP_COLOURS.road, fillRule: 'evenodd' }),
            ...layer('floor', { fill: SH_MAP_COLOURS.floor, fillRule: 'evenodd' }),
            ...layer('slope', { fill: SH_MAP_COLOURS.slope, fillRule: 'evenodd' }),
            ...layer('things', { stroke: SH_MAP_COLOURS.thingEdge, strokeWidth: thing, lineCap: 'round' }),
            ...layer('walls', { stroke: SH_MAP_COLOURS.wall, strokeWidth: wall, lineCap: 'round' }),
        ],
    };
}
