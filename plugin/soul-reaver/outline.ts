import { encodeHeights, type FloorplanDrawingOutput, type FloorplanLayer } from '@mabelguide/sdk';
import { distinctTriangles, GROUND_OUTLINE, outlineOf, shadeRoom, type GroundEdge, type GroundTriangle } from '../height-shading.js';
import { pxAt, svgAt, type TopDownFit, type Vec3 } from '../topdown.js';
import type { SrPlaced } from './layout.js';
import type { SrRealm } from './level.js';
import { srSpot, upwardOf } from './spots.js';
import { srCell } from './stacked.js';
import { waterInSight } from './waterline.js';

/* A place's shapes and heights, for Outline: the ground each level has on one side of the world, each level a cell. */
/** Ground is what lies flatter than this: the upward share of a face's own direction. */
const FLAT = 0.5;
const [GROUND, WATER, WALL] = ['#33443c', '#2f6f8f', '#a9c4b4'];
/** The height a grey reaches as far as, and what a bridge must clear, in metres. */
const [REACH, CLEARANCE, STRETCH] = [12, 2.5, 3];

export interface SrGround {
    readonly cell: string;
    readonly ground: readonly GroundTriangle[];
    readonly water: readonly GroundTriangle[];
}
export function srGroundOf(placed: readonly SrPlaced[], realm: SrRealm): SrGround[] {
    return placed.map(({ level, at }, i) => {
        const faces = level.faces(realm).filter(f => upwardOf(f.corners) > FLAT);
        const only = (isWater: boolean): GroundTriangle[] => distinctTriangles(faces.filter(f => f.isWater === isWater).map(({ corners: [a, b, c] }) => [srSpot(a, at), srSpot(b, at), srSpot(c, at)]));
        return { cell: srCell(i), ground: only(false), water: only(true) };
    });
}

const sideKey = (edge: GroundEdge): string => edge.map(v => v.map(n => Math.round(n * 100)).join()).sort().join('|');

/** Where each level's ground ends, less where another's goes on. */
function edgesOf(levels: readonly SrGround[]): GroundEdge[][] {
    const all = levels.map(({ ground }) => outlineOf(ground));
    const times = new Map<string, number>();
    for (const edge of all.flat()) times.set(sideKey(edge), (times.get(sideKey(edge)) ?? 0) + 1);
    return all.map(own => own.filter(edge => times.get(sideKey(edge)) === 1));
}

/** The order a level's layers come in: the line round its ground, the ground, the water, its bridges, its walls. */
const ORDER = ['line', 'ground', 'water', 'bridge', 'wall edge', 'wall'];
const kindOf = ({ fill, stroke, ground, walls }: FloorplanLayer): string => {
    if (walls) return stroke === WALL ? 'wall' : 'wall edge';
    if (fill !== undefined) return ground ? 'ground' : 'water';
    return stroke === GROUND_OUTLINE ? 'line' : 'bridge';
};

/** The levels of one storey drawn together: a layer for each kind, whose paths still say which level they are of. */
function joined(layers: readonly FloorplanLayer[]): FloorplanLayer[] {
    return ORDER.flatMap(kind => {
        const [first, ...rest] = layers.filter(layer => kindOf(layer) === kind);
        return first ? [{ ...first, paths: [first, ...rest].flatMap(l => l.paths), cells: [first, ...rest].flatMap(l => l.cells ?? []) }] : [];
    });
}

export function srOutline(fit: TopDownFit, grounds: readonly SrGround[], storeys: readonly number[]): FloorplanDrawingOutput {
    /* from the lowest up, so that where the app draws no heights a level still lies over what is under it */
    const byStorey = grounds.map((own, i) => ({ own, storey: storeys[i] ?? 0 })).sort((a, b) => a.storey - b.storey);
    const levels = byStorey.map(({ own }) => own);
    const edges = edgesOf(levels);
    /* one shape: of its own, each triangle would show its sides */
    const fill = (colour: string, shapes: readonly (readonly Vec3[])[]): FloorplanLayer[] => (shapes.length > 0 ? [{ fill: colour, fillRule: 'nonzero', paths: [shapes.map(t => `M${t.map(v => svgAt(fit, v)).join('L')}Z`).join('')] }] : []);
    const line = (stroke: string, strokeWidth: number, own: readonly GroundEdge[]): FloorplanLayer => ({ stroke, strokeWidth, lineCap: 'round', paths: own.map(([a, b]) => `M${svgAt(fit, a)}L${svgAt(fit, b)}`) });
    const drawings = levels.map(({ cell, ground, water }, i) => {
        const own = edges[i] ?? [];
        const drawn = shadeRoom({
            at: v => pxAt(fit, v), ground, edges: own, reach: REACH, bridge: { clearance: CLEARANCE, stretch: STRETCH },
            floor: fill(GROUND, ground), over: fill(WATER, waterInSight(water, ground)), walls: own.length > 0 ? [line(GROUND_OUTLINE, 2, own), line(WALL, 1, own)] : [],
        });
        return drawn.layers.map((layer): FloorplanLayer => ({ ...layer, cells: layer.paths.map(() => cell) }));
    });
    const layers = [...new Set(byStorey.map(({ storey }) => storey))].flatMap(storey => joined(drawings.flatMap((own, i) => (byStorey[i]?.storey === storey ? own : []))));
    const spot = (v: GroundTriangle[number]): readonly [number, number] => pxAt(fit, v);
    return {
        width: fit.width, height: fit.height, layers,
        heights: {
            reach: REACH,
            data: encodeHeights({
                triangles: levels.flatMap(({ ground }) => ground.map(t => t.flatMap(v => [...spot(v), v[1]]))),
                triangleCells: levels.flatMap(({ cell, ground }) => ground.map(() => cell)),
                walls: edges.flatMap(own => own.map(([a, b]) => [...spot(a), ...spot(b), Math.min(a[1], b[1]), Math.max(a[1], b[1])])),
                wallCells: edges.flatMap((own, i) => own.map(() => levels[i]?.cell)),
            }),
        },
    };
}
