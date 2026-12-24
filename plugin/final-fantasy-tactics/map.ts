import {
    extent,
    type FloorplanDrawingOutput,
    type FloorplanLayer,
    type LocalManifest,
    type MapLandmark,
} from '@gameslate/sdk';
import { PADDING, VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { FFT_WORLD_MAP_LOCATION_ID, FFT_WORLD_NODES } from './places.js';
import type { FftIvaliceWorldGraph, FftTacticalGrid } from './terrain.js';

/*
 * Top-down 2D tactical battlefield grids & Ivalice World Map for Final Fantasy Tactics (`SCUS-94221`):
 * 1. Tactical Battlefields (`MAP001..MAP119`):
 *    - North (`+Y` in FFT battle grid) is UP (`+Z`) and East (`+X` in FFT battle grid) is RIGHT:
 *      `world = [gridX * FFT_TILE_UNITS + 50, height, gridY * FFT_TILE_UNITS + 50]`.
 *    - Unit 4-way facing (`posFlags & 0x0f`: `2`=North `0°`, `3`=East `90°`, `0`=South `180°`,
 *      `1`=West `270°`) uses `headingSign = 1`, `headingOffsetDeg = 0`.
 * 2. Ivalice World Map (`ivalice-world-map`):
 *    - `WLDCORE.BIN` coordinates `(wx in [-256, 256], wy in [-192, 192])` project to
 *      `world = [wx, 0, -wy]` (`+X` = East/Right, `+Z` = North/Up), rendering all 48 road polylines
 *      and 43 town, castle, story, dungeon, and wilderness pins.
 */

export const FFT_HEADING_SIGN: 1 | -1 = 1;
export const FFT_HEADING_OFFSET_DEG = 0;
export const FFT_TILE_UNITS = 100;
const HYSTERESIS_MS = 200;

export const FFT_MAP_COLOURS = {
    worldBg: '#2b2018',
    worldBorder: '#d9c29c',
    worldRoad: '#c8a977',
    lowTile: '#4a3c2c',
    midTile: '#68543d',
    highTile: '#8c7252',
    bridgeTile: '#b3956b',
    waterTile: '#274f6e',
    lavaTile: '#8f3824',
    blockedTile: '#1f1612',
    gridLine: '#cbb692',
    outerWall: '#f0e2c8',
} as const;

export type FftLocationMeta = LocalManifest['locations'][string];

export interface FftFit {
    readonly scale: number;
    readonly dx: number;
    readonly dz: number;
}

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();

export function fftFacingToHeadingDeg(facingNibble: number): number {
    const f = facingNibble & 0x03;
    if (f === 2) return 0; // North (+Y)
    if (f === 3) return 90; // East (+X)
    if (f === 0) return 180; // South (-Y)
    return 270; // West (-X)
}

export function fftGridTileToWorld(gridX: number, gridY: number, height = 0): Vec3 {
    return [
        gridX * FFT_TILE_UNITS + FFT_TILE_UNITS / 2,
        height,
        gridY * FFT_TILE_UNITS + FFT_TILE_UNITS / 2,
    ];
}

export function fftWorldCoordsToVec3(wx: number, wy: number): Vec3 {
    return [wx, 0, -wy];
}

/** The World Map marker's angle, 4096 to a turn: 0 faces down the map and it grows clockwise. */
export function fftMarkerAngleToHeadingDeg(angle: number): number {
    return ((((angle * 360) / 4096 + 180) % 360) + 360) % 360;
}

export const fftPxAt = (f: FftFit, [x, , z]: Vec3): [number, number] => [
    x * f.scale + f.dx,
    -z * f.scale + f.dz,
];

const fmtAt = (f: FftFit, v: Vec3): string => {
    const [u, w] = fftPxAt(f, v);
    return `${fmt(u)} ${fmt(w)}`;
};

export const fftAffineOf = (
    f: FftFit,
): [number, number, number, number, number, number] => [f.scale, 0, f.dx, 0, -f.scale, f.dz];

function fitWorldBounds(minX: number, maxX: number, minZ: number, maxZ: number): FftFit {
    const span = Math.max(FFT_TILE_UNITS, maxX - minX, maxZ - minZ);
    const scale = (VIEW_WIDTH - 2 * PADDING) / span;
    return {
        scale,
        dx: VIEW_WIDTH / 2 - scale * ((minX + maxX) / 2),
        dz: VIEW_WIDTH / 2 + scale * ((minZ + maxZ) / 2),
    };
}

function rectPath(fit: FftFit, x0: number, z0: number, x1: number, z1: number): string {
    return `M${fmtAt(fit, [x0, 0, z0])}L${fmtAt(fit, [x1, 0, z0])}L${fmtAt(fit, [x1, 0, z1])}L${fmtAt(fit, [x0, 0, z1])}Z`;
}

export function fftTacticalGridToDrawing(grid: FftTacticalGrid): {
    fit: FftFit;
    drawing: FloorplanDrawingOutput;
    landmarks: MapLandmark[];
} {
    const maxW = grid.width * FFT_TILE_UNITS;
    const maxD = grid.depth * FFT_TILE_UNITS;
    const fit = fitWorldBounds(0, maxW, 0, maxD);

    const low: string[] = [];
    const mid: string[] = [];
    const high: string[] = [];
    const bridge: string[] = [];
    const water: string[] = [];
    const lava: string[] = [];
    const blocked: string[] = [];
    const allCells: string[] = [];

    for (const tile of grid.tiles) {
        const x0 = tile.x * FFT_TILE_UNITS;
        const z0 = tile.y * FFT_TILE_UNITS;
        const cell = rectPath(fit, x0, z0, x0 + FFT_TILE_UNITS, z0 + FFT_TILE_UNITS);
        allCells.push(cell);
        if (tile.kind === 'low') low.push(cell);
        else if (tile.kind === 'mid') mid.push(cell);
        else if (tile.kind === 'high') high.push(cell);
        else if (tile.kind === 'bridge') bridge.push(cell);
        else if (tile.kind === 'water') water.push(cell);
        else if (tile.kind === 'lava') lava.push(cell);
        else blocked.push(cell);
    }

    const outer = rectPath(fit, 0, 0, maxW, maxD);
    const layers: FloorplanLayer[] = [];
    if (blocked.length > 0) layers.push({ fill: FFT_MAP_COLOURS.blockedTile, paths: blocked });
    if (low.length > 0) layers.push({ fill: FFT_MAP_COLOURS.lowTile, paths: low });
    if (mid.length > 0) layers.push({ fill: FFT_MAP_COLOURS.midTile, paths: mid });
    if (high.length > 0) layers.push({ fill: FFT_MAP_COLOURS.highTile, paths: high });
    if (water.length > 0) layers.push({ fill: FFT_MAP_COLOURS.waterTile, paths: water });
    if (lava.length > 0) layers.push({ fill: FFT_MAP_COLOURS.lavaTile, paths: lava });
    if (bridge.length > 0) layers.push({ fill: FFT_MAP_COLOURS.bridgeTile, paths: bridge });
    if (allCells.length > 0) {
        layers.push({
            stroke: FFT_MAP_COLOURS.gridLine,
            strokeWidth: 0.9,
            strokeOpacity: 0.45,
            paths: allCells,
        });
    }
    layers.push({
        stroke: FFT_MAP_COLOURS.outerWall,
        strokeWidth: 2.4,
        paths: [outer],
    });

    /* Calibration points are never drawn; a layer needs three */
    const landmarks: MapLandmark[] = [
        {
            id: `m${grid.mapId}_center`,
            label: 'Centre',
            world: fftGridTileToWorld(
                Math.floor(grid.width / 2),
                Math.floor(grid.depth / 2),
            ),
            kind: 'calibration',
        },
        {
            id: `m${grid.mapId}_sw`,
            label: 'SW Corner (0, 0)',
            world: fftGridTileToWorld(0, 0),
            kind: 'calibration',
        },
        {
            id: `m${grid.mapId}_ne`,
            label: `NE Corner (${grid.width - 1}, ${grid.depth - 1})`,
            world: fftGridTileToWorld(grid.width - 1, grid.depth - 1),
            kind: 'calibration',
        },
    ];

    return {
        fit,
        drawing: { width: VIEW_WIDTH, height: VIEW_WIDTH, layers },
        landmarks,
    };
}

export function buildFftBattleLocationMap(
    opts: { readonly id: string; readonly name: string },
    grids: readonly FftTacticalGrid[],
    /** Each battlefield's own pins, by `MAP###`. */
    pins: ReadonlyMap<number, readonly MapLandmark[]>,
): {
    drawings: Array<{ id: string; drawing: FloorplanDrawingOutput }>;
    location: FftLocationMeta;
} {
    if (grids.length === 0) {
        throw new Error(`${opts.id}: no tactical battlefields found on Final Fantasy Tactics disc`);
    }
    const built = grids.map((grid, idx) => {
        const drawingId = grids.length === 1 ? opts.id : `${opts.id}-m${grid.mapId}`;
        const { fit, drawing, landmarks } = fftTacticalGridToDrawing(grid);
        return {
            id: drawingId,
            drawing,
            layer: {
                id: drawingId,
                name:
                    grids.length === 1 && grid.title === opts.name
                        ? opts.name
                        : `${opts.name} — ${grid.title}`,
                priority: idx + 1,
                rooms: [grid.mapId],
                svg: `maps/${drawingId}.svg`,
                affine: fftAffineOf(fit),
                headingOffsetDeg: FFT_HEADING_OFFSET_DEG,
                headingSign: FFT_HEADING_SIGN,
                landmarks: [...landmarks, ...(pins.get(grid.mapId) ?? [])],
            },
        };
    });

    return {
        drawings: built.map(b => ({ id: b.id, drawing: b.drawing })),
        location: {
            name: opts.name,
            map: {
                viewBox: [VIEW_WIDTH, VIEW_WIDTH],
                hysteresisMs: HYSTERESIS_MS,
                layers: built.map(b => b.layer),
            },
        },
    };
}

export function buildFftIvaliceWorldMap(graph: FftIvaliceWorldGraph): {
    drawings: Array<{ id: string; drawing: FloorplanDrawingOutput }>;
    location: FftLocationMeta;
} {
    const xs = extent(
        [-256, 256, ...graph.nodes.map(n => n.x)],
        'Ivalice World Map X bounds',
    );
    const zs = extent(
        [-192, 192, ...graph.nodes.map(n => -n.y)],
        'Ivalice World Map Z bounds',
    );
    const fit = fitWorldBounds(xs.min, xs.max, zs.min, zs.max);
    const outer = rectPath(fit, -256, -192, 256, 192);

    const roadPaths: string[] = [];
    for (const route of graph.routes) {
        const parts: string[] = [];
        route.forEach(([rx, ry], idx) => {
            parts.push(`${idx === 0 ? 'M' : 'L'}${fmtAt(fit, fftWorldCoordsToVec3(rx, ry))}`);
        });
        if (parts.length >= 2) roadPaths.push(parts.join(''));
    }

    const nodeById = new Map(graph.nodes.map(n => [n.nodeId, n]));
    const landmarks: MapLandmark[] = [];
    for (const spec of FFT_WORLD_NODES) {
        const pt = nodeById.get(spec.nodeId);
        if (!pt) {
            throw new Error(`WORLD/WLDCORE.BIN missing coordinates for node ${spec.nodeId}`);
        }
        const base = {
            id: `wld_${spec.id}`,
            label: spec.name,
            world: fftWorldCoordsToVec3(pt.x, pt.y),
        };
        if (spec.kind === 'castle') {
            landmarks.push({ ...base, kind: 'poi', category: PIN_CATEGORIES.castles });
        } else if (spec.kind === 'town') {
            landmarks.push({ ...base, kind: 'poi', category: PIN_CATEGORIES.towns });
        } else if (spec.kind === 'dungeon') {
            landmarks.push({ ...base, kind: 'poi', category: PIN_CATEGORIES.dungeons });
        } else if (spec.kind === 'story') {
            landmarks.push({ ...base, kind: 'objective', category: PIN_CATEGORIES.objectives });
        } else {
            landmarks.push({ ...base, kind: 'poi', category: PIN_CATEGORIES.wilderness });
        }
    }

    const drawing: FloorplanDrawingOutput = {
        width: VIEW_WIDTH,
        height: VIEW_WIDTH,
        layers: [
            { fill: FFT_MAP_COLOURS.worldBg, paths: [outer] },
            ...(roadPaths.length > 0
                ? [
                      {
                          stroke: FFT_MAP_COLOURS.worldRoad,
                          strokeWidth: 2.2,
                          lineCap: 'round' as const,
                          paths: roadPaths,
                      },
                  ]
                : []),
            {
                stroke: FFT_MAP_COLOURS.worldBorder,
                strokeWidth: 2.4,
                paths: [outer],
            },
        ],
    };

    const id = FFT_WORLD_MAP_LOCATION_ID;
    return {
        drawings: [{ id, drawing }],
        location: {
            name: 'Ivalice World Map',
            map: {
                viewBox: [VIEW_WIDTH, VIEW_WIDTH],
                hysteresisMs: HYSTERESIS_MS,
                layers: [
                    {
                        id,
                        name: 'Kingdom of Ivalice (43 Locations & 48 Trade Roads)',
                        priority: 1,
                        rooms: [],
                        svg: `maps/${id}.svg`,
                        affine: fftAffineOf(fit),
                        headingOffsetDeg: FFT_HEADING_OFFSET_DEG,
                        headingSign: FFT_HEADING_SIGN,
                        landmarks,
                    },
                ],
            },
        },
    };
}
