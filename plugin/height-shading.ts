import {
    encodeHeights,
    extent,
    type FloorplanDrawingOutput,
    type FloorplanLayer,
} from '@mabelguide/sdk';
import type { Vec3 } from './topdown.js';

/*
 * A room's ground with its heights, for the app to shade by its height relative to the player (the
 * core's MAP-65 to MAP-92). Shared by the games whose rooms are 3D floors: each hands over its own
 * triangles and edges with y up, the way its live position is.
 *
 * What the drawing said before stays: the flat fills, grid and white edges are marked, so the app
 * swaps them for its own shading and anything else (an older app, no WebGL2) still draws them. The
 * app draws the ground nearest the player's height, so a bridge overhead never covers them; its
 * edges are drawn over the ground as an outline, whichever level the player is on.
 */

export type GroundTriangle = readonly [Vec3, Vec3, Vec3];
export type GroundEdge = readonly [Vec3, Vec3];

/** One quiet line round the ground, under it: it keeps the darkest grey apart from the page. */
export const GROUND_OUTLINE = '#6e7586';
/** The edges of ground that runs over other ground. */
export const BRIDGE_OUTLINE = '#a4abbb';
const GROUND_OUTLINE_WIDTH = 3;
const BRIDGE_OUTLINE_WIDTH = 1.6;

/** The PlayStation's y runs down; the app's heights, and its pins', run up. */
export const yUp = ([x, y, z]: Vec3): Vec3 => [x, 0 - y, z];

/** The ground's height at a spot, or null outside the triangle (or on one that stands upright). */
export function heightAt([a, b, c]: GroundTriangle, x: number, z: number): number | null {
    const area = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (area === 0) return null;
    const p = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / area;
    const q = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / area;
    const r = 1 - p - q;
    return p < 0 || q < 0 || r < 0 ? null : p * a[1] + q * b[1] + r * c[1];
}

/** The spot on a triangle nearest to a place seen from above: how far off it is, and how high. */
function nearestOn(t: GroundTriangle, x: number, z: number): { distance: number; height: number } {
    const under = heightAt(t, x, z);
    if (under !== null) return { distance: 0, height: under };
    const [a, b, c] = t;
    return ([[a, b], [b, c], [c, a]] satisfies GroundEdge[])
        .map(([from, to]) => {
            const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
            const along = ((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz || 1);
            const share = Math.min(1, Math.max(0, along));
            return {
                distance: Math.hypot(from[0] + share * dx - x, from[2] + share * dz - z),
                height: from[1] + share * (to[1] - from[1]),
            };
        })
        .reduce((best, spot) => (spot.distance < best.distance ? spot : best));
}

/**
 * A pin put on the ground at its spot, or on the nearest ground to it. Some of the games' records
 * hold a height and some a plain 0: of floors one over another, the one nearest the pin's own
 * height is taken, which for a 0 is a guess.
 */
export function onGround(ground: readonly GroundTriangle[], [x, y, z]: Vec3): Vec3 {
    const spots = ground.map(t => nearestOn(t, x, z));
    const nearest = spots.reduce((least, s) => Math.min(least, s.distance), Infinity);
    const height = spots
        .filter(s => s.distance <= nearest)
        .reduce<number | null>((best, s) => (best === null || Math.abs(s.height - y) < Math.abs(best - y) ? s.height : best), null);
    return [x, height ?? y, z];
}

/** The index's cells along the room's longer side. */
const INDEX_CELLS = 48;

/** Finds the triangles over a spot without reading them all: a room holds up to thousands. */
function groundIndex(ground: readonly GroundTriangle[]) {
    /* some fields are two triangles 25,000 units wide: cells by the room's size, not the units' */
    const xs = extent(ground.flatMap(t => t.map(v => v[0])), 'the ground from side to side');
    const zs = extent(ground.flatMap(t => t.map(v => v[2])), 'the ground from top to bottom');
    const cell = Math.max(1, xs.max - xs.min, zs.max - zs.min) / INDEX_CELLS;
    const cells = new Map<string, GroundTriangle[]>();
    const span = (t: GroundTriangle, i: 0 | 2): readonly [number, number] => [
        Math.floor(Math.min(t[0][i], t[1][i], t[2][i]) / cell),
        Math.floor(Math.max(t[0][i], t[1][i], t[2][i]) / cell),
    ];
    for (const t of ground) {
        const [x0, x1] = span(t, 0);
        const [z0, z1] = span(t, 2);
        for (let i = x0; i <= x1; i++)
            for (let j = z0; j <= z1; j++) {
                const held = cells.get(`${i},${j}`);
                if (held) held.push(t);
                else cells.set(`${i},${j}`, [t]);
            }
    }
    return (x: number, z: number): readonly GroundTriangle[] =>
        cells.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) ?? [];
}

export interface BridgeSize {
    /** How far under an edge other ground must lie for the edge to be a bridge's. */
    readonly clearance: number;
    /** An edge is looked under every so many units: only some of it may cross the lower ground. */
    readonly stretch: number;
}

/* how far each side of an edge is looked under, as a share of a stretch */
const BESIDE = 0.1;

/**
 * The stretches of the ground's edges that run over other ground: a bridge's or an overhanging
 * floor's. Other ground lies below on both sides of them; a plain drop has it on one side only,
 * and the greys show that by themselves.
 */
export function bridgeEdges(
    ground: readonly GroundTriangle[],
    edges: readonly GroundEdge[],
    { clearance, stretch }: BridgeSize,
): GroundEdge[] {
    const over = groundIndex(ground);
    const isOver = (x: number, y: number, z: number): boolean =>
        over(x, z).some(t => {
            const h = heightAt(t, x, z);
            return h !== null && y - h >= clearance;
        });
    return edges.flatMap(([a, b]): GroundEdge[] => {
        const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
        const length = Math.hypot(dx, dz);
        if (length === 0) return [];
        const parts = Math.ceil(length / stretch);
        const along = (share: number): Vec3 => [
            a[0] + share * dx,
            a[1] + share * (b[1] - a[1]),
            a[2] + share * dz,
        ];
        const [ox, oz] = [(-dz / length) * stretch * BESIDE, (dx / length) * stretch * BESIDE];
        const out: GroundEdge[] = [];
        for (let i = 0; i < parts; i++) {
            const [x, y, z] = along((i + 0.5) / parts);
            if (isOver(x + ox, y, z + oz) && isOver(x - ox, y, z - oz))
                out.push([along(i / parts), along((i + 1) / parts)]);
        }
        return out;
    });
}

const cornerKey = (v: Vec3): string => v.join();

/** Each triangle once: a room can store the same one in several of its blocks. */
export function distinctTriangles(ground: readonly GroundTriangle[]): GroundTriangle[] {
    const byCorners = new Map(ground.map(t => [t.map(cornerKey).sort().join('|'), t]));
    return [...byCorners.values()];
}

/** The line round a set of triangles: the sides only one of them has. */
export function outlineOf(ground: readonly GroundTriangle[]): GroundEdge[] {
    const sides = new Map<string, { edge: GroundEdge; count: number }>();
    for (const [a, b, c] of ground)
        for (const edge of [[a, b], [b, c], [c, a]] satisfies GroundEdge[]) {
            const key = edge.map(cornerKey).sort().join('|');
            const held = sides.get(key);
            if (held) held.count += 1;
            else sides.set(key, { edge, count: 1 });
        }
    return [...sides.values()].filter(s => s.count === 1).map(s => s.edge);
}

export interface ShadedRoom {
    /** A world position in the drawing's units. */
    readonly at: (v: Vec3) => readonly [number, number];
    readonly ground: readonly GroundTriangle[];
    /** Where the ground ends: a wall, or a drop. */
    readonly edges: readonly GroundEdge[];
    /** Left out where no floor can run over another. */
    readonly bridge?: BridgeSize;
    /** The height difference where the app's grey stops changing. */
    readonly reach: number;
    /** The drawing as it was: its fills and grid, and its walls. */
    readonly floor: readonly FloorplanLayer[];
    readonly walls: readonly FloorplanLayer[];
    /** Lines drawn over the ground, shaded or not: what the fills alone told apart. */
    readonly over: readonly FloorplanLayer[];
}

const tenth = (n: number): number => Math.round(n * 10) / 10;

/** Lines as one stroked path each, in the drawing's units. */
export const edgePaths = (at: ShadedRoom['at'], edges: readonly GroundEdge[]): string[] =>
    edges.map(([a, b]) => `M${at(a).map(tenth).join(' ')}L${at(b).map(tenth).join(' ')}`);

/** The room's layers, and its heights, for its drawing. */
export function shadeRoom(room: ShadedRoom): Pick<FloorplanDrawingOutput, 'layers' | 'heights'> {
    const { at, ground, edges, bridge, reach, floor, walls, over } = room;
    if (ground.length === 0) return { layers: [...floor, ...over, ...walls] };
    const line = (stroke: string, strokeWidth: number, lines: readonly GroundEdge[]): FloorplanLayer[] =>
        lines.length > 0 ? [{ stroke, strokeWidth, lineCap: 'round', paths: edgePaths(at, lines) }] : [];
    return {
        layers: [
            ...line(GROUND_OUTLINE, GROUND_OUTLINE_WIDTH, edges),
            ...floor.map((l): FloorplanLayer => ({ ...l, ground: true })),
            ...over,
            ...line(BRIDGE_OUTLINE, BRIDGE_OUTLINE_WIDTH, bridge ? bridgeEdges(ground, edges, bridge) : []),
            ...walls.map((l): FloorplanLayer => ({ ...l, walls: true })),
        ],
        heights: {
            data: encodeHeights({
                triangles: ground.map(t => t.flatMap(v => [...at(v), v[1]])),
                walls: edges.map(([a, b]) => [
                    ...at(a),
                    ...at(b),
                    Math.min(a[1], b[1]),
                    Math.max(a[1], b[1]),
                ]),
            }),
            reach,
        },
    };
}
