/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import {
    extent,
    type FloorplanDrawingOutput,
    type FloorplanLayer,
    type LocalManifest,
    type MapLandmark,
} from '@gameslate/sdk';
import { PADDING, VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { LOM_CHESTS_SET } from './addresses.js';
import { lomLocationName } from './places.js';
import { LOM_WORLD_MAP_TARGET, type LomDiscIndex, type LomRoomFloorplan } from './skmap.js';

/*
 * Top-down 2D walkmesh floorplans for Legend of Mana (`SLUS-01013`):
 * - World coordinates have East = `+X` (right) and North = `+Z` (up):
 *   `affine = [+scale, 0, dx, 0, -scale, dz]`.
 * - Live actor `direction` (`0..255` clockwise, `0 = East, 64 = South, 128 = West, 192 = North`)
 *   converts directly to compass bearing `headingDeg = ((direction * 360) / 256 + 90) % 360`
 *   (`0° = North/Up, 90° = East/Right, 180° = South/Down, 270° = West/Left`), so
 *   `headingSign = 1` and `headingOffsetDeg = 0`.
 */

export const LOM_HEADING_SIGN: 1 | -1 = 1;
export const LOM_HEADING_OFFSET_DEG = 0;
export const LOM_WMAP_CELL_SIZE = 100;
export const LOM_WMAP_GRID_CELLS = 6;
const HYSTERESIS_MS = 250;
const MIN_LANDMARKS = 3;

export const LOM_MAP_COLOURS = {
    groundFloor: '#3d2838',
    raisedFloor: '#583b50',
    obstacleFill: '#221420',
    wallStroke: '#f0d8df',
    platformStroke: '#d6a4b4',
    gridStroke: '#7a5470',
} as const;

export type LomLocationMeta = LocalManifest['locations'][string];

export interface LomNorthUpFit {
    readonly scale: number;
    readonly dx: number;
    readonly dz: number;
}

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();

export function lomDirectionToHeadingDeg(directionByte: number): number {
    return (((directionByte & 0xff) * 360) / 256 + 90) % 360;
}

export const lomPxAt = (f: LomNorthUpFit, [x, , z]: Vec3): [number, number] => [
    x * f.scale + f.dx,
    -z * f.scale + f.dz,
];

const fmtAt = (f: LomNorthUpFit, v: Vec3): string => {
    const [u, w] = lomPxAt(f, v);
    return `${fmt(u)} ${fmt(w)}`;
};

export const lomAffineOf = (
    f: LomNorthUpFit,
): [number, number, number, number, number, number] => [f.scale, 0, f.dx, 0, -f.scale, f.dz];

function fitBoundsNorthUp(minX: number, maxX: number, minZ: number, maxZ: number): LomNorthUpFit {
    const span = Math.max(64, maxX - minX, maxZ - minZ);
    const scale = (VIEW_WIDTH - 2 * PADDING) / span;
    return {
        scale,
        dx: VIEW_WIDTH / 2 - scale * ((minX + maxX) / 2),
        dz: VIEW_WIDTH / 2 + scale * ((minZ + maxZ) / 2),
    };
}

function fitLomRoom(room: LomRoomFloorplan): LomNorthUpFit {
    const xsList: number[] = [0, room.width];
    const zsList: number[] = [0, room.depth];
    for (const poly of room.polygons) {
        for (const [px, pz] of poly.points) {
            if (px >= -64 && px <= room.width + 64) xsList.push(px);
            if (pz >= -64 && pz <= room.depth + 64) zsList.push(pz);
        }
    }
    for (const ex of room.exits) {
        xsList.push(ex.position[0]);
        zsList.push(ex.position[2]);
    }
    const xs = extent(xsList, 'Legend of Mana room X bounds');
    const zs = extent(zsList, 'Legend of Mana room Z bounds');
    return fitBoundsNorthUp(xs.min, xs.max, zs.min, zs.max);
}

function rectPath(fit: LomNorthUpFit, x0: number, z0: number, x1: number, z1: number): string {
    return `M${fmtAt(fit, [x0, 0, z0])}L${fmtAt(fit, [x1, 0, z0])}L${fmtAt(fit, [x1, 0, z1])}L${fmtAt(fit, [x0, 0, z1])}Z`;
}

function polygonPath(
    fit: LomNorthUpFit,
    points: ReadonlyArray<readonly [number, number]>,
): string {
    const parts: string[] = [];
    for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        if (!pt) continue;
        parts.push(`${i === 0 ? 'M' : 'L'}${fmtAt(fit, [pt[0], 0, pt[1]])}`);
    }
    parts.push('Z');
    return parts.join('');
}

export function lomRoomToDrawing(room: LomRoomFloorplan): {
    fit: LomNorthUpFit;
    drawing: FloorplanDrawingOutput;
} {
    const fit = fitLomRoom(room);
    const outerRect = rectPath(fit, 0, 0, room.width, room.depth);
    const solidPaths: string[] = [];
    const platformPaths: string[] = [];

    for (const poly of room.polygons) {
        const d = polygonPath(fit, poly.points);
        if (poly.solid) {
            solidPaths.push(d);
        } else {
            platformPaths.push(d);
        }
    }

    const layers: FloorplanLayer[] = [
        { fill: LOM_MAP_COLOURS.groundFloor, paths: [outerRect] },
    ];
    if (solidPaths.length > 0) {
        layers.push({
            fill: LOM_MAP_COLOURS.obstacleFill,
            stroke: LOM_MAP_COLOURS.wallStroke,
            strokeWidth: 1.8,
            paths: solidPaths,
        });
    }
    if (platformPaths.length > 0) {
        layers.push({
            fill: LOM_MAP_COLOURS.raisedFloor,
            stroke: LOM_MAP_COLOURS.platformStroke,
            strokeWidth: 1.6,
            paths: platformPaths,
        });
    }
    layers.push({
        stroke: LOM_MAP_COLOURS.wallStroke,
        strokeWidth: 2.4,
        paths: [outerRect],
    });

    return {
        fit,
        drawing: {
            width: VIEW_WIDTH,
            height: VIEW_WIDTH,
            layers,
        },
    };
}

function padNorthUpLandmarks(
    fit: LomNorthUpFit,
    pins: readonly MapLandmark[],
    tag: string,
): MapLandmark[] {
    const missing = Math.max(0, MIN_LANDMARKS - pins.length);
    if (missing === 0) return [...pins];
    const toWorld = (u: number, w: number): Vec3 => [
        (u - fit.dx) / fit.scale,
        0,
        (fit.dz - w) / fit.scale,
    ];
    const corners: Vec3[] = [
        toWorld(0, 0),
        toWorld(VIEW_WIDTH, 0),
        toWorld(0, VIEW_WIDTH),
    ];
    return [
        ...pins,
        ...corners.slice(0, missing).map(
            (world, i): MapLandmark => ({
                id: `cal_${tag}_${i}`,
                label: 'Map corner',
                world,
                kind: 'calibration',
            }),
        ),
    ];
}

function landmarksForLomRoom(
    landId: string,
    room: LomRoomFloorplan,
    findRoom: LomDiscIndex['findRoom'],
): MapLandmark[] {
    const pins: MapLandmark[] = [];
    room.exits.forEach((exit, idx) => {
        let label = 'Doorway';
        if (exit.targetSceneId === LOM_WORLD_MAP_TARGET) {
            label = "To Fa'Diel World Map";
        } else {
            const destRoom = findRoom(exit.targetSceneId);
            if (destRoom) {
                label =
                    destRoom.landLocationId !== landId
                        ? `To ${lomLocationName(destRoom.landLocationId)}`
                        : `To ${destRoom.roomLabel}`;
            } else {
                label = `To Scene ${exit.targetSceneId}`;
            }
        }
        pins.push({
            id: `exit_s${room.sceneId}_${idx}`,
            label,
            world: exit.position,
            kind: 'exit',
        });
    });

    room.chests.forEach((chest, idx) => {
        pins.push({
            id: `chest_s${room.sceneId}_${idx}`,
            label: 'Treasure Chest',
            world: chest.position,
            kind: 'poi',
            ...(chest.opened ? { collectedBy: { bit: { set: LOM_CHESTS_SET, ...chest.opened } } } : {}),
        });
    });
    return pins;
}

export function buildLomLandMap(
    opts: { id: string; name: string },
    rooms: readonly LomRoomFloorplan[],
    findRoom: LomDiscIndex['findRoom'],
): { drawings: Array<{ id: string; drawing: FloorplanDrawingOutput }>; location: LomLocationMeta } {
    if (rooms.length === 0) {
        throw new Error(`${opts.id}: no field scenes found on Legend of Mana disc`);
    }
    const sorted = [...rooms].sort((a, b) => a.sceneId - b.sceneId);
    const layerIdOf = (sceneId: number) =>
        sorted.length === 1 ? opts.id : `${opts.id}-s${sceneId}`;

    const built = sorted.map((room, index) => {
        const { fit, drawing } = lomRoomToDrawing(room);
        const id = layerIdOf(room.sceneId);
        return {
            id,
            drawing,
            layer: {
                id,
                name: `${opts.name} — ${room.roomLabel}`,
                priority: index + 1,
                rooms: [room.sceneId],
                svg: `maps/${id}.svg`,
                affine: lomAffineOf(fit),
                headingOffsetDeg: LOM_HEADING_OFFSET_DEG,
                headingSign: LOM_HEADING_SIGN,
                landmarks: padNorthUpLandmarks(
                    fit,
                    landmarksForLomRoom(opts.id, room, findRoom),
                    `s${room.sceneId}`,
                ),
            },
        };
    });

    return {
        drawings: built.map(({ id, drawing }) => ({ id, drawing })),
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

export function lomWorldMapCellToWorld(col: number, row: number): Vec3 {
    const clampedCol = Math.max(0, Math.min(LOM_WMAP_GRID_CELLS - 1, col));
    const clampedRow = Math.max(0, Math.min(LOM_WMAP_GRID_CELLS - 1, row));
    return [
        clampedCol * LOM_WMAP_CELL_SIZE + LOM_WMAP_CELL_SIZE / 2,
        0,
        (LOM_WMAP_GRID_CELLS - 1 - clampedRow) * LOM_WMAP_CELL_SIZE + LOM_WMAP_CELL_SIZE / 2,
    ];
}

export function buildLomWorldMapGrid(): {
    drawings: Array<{ id: string; drawing: FloorplanDrawingOutput }>;
    location: LomLocationMeta;
} {
    const span = LOM_WMAP_GRID_CELLS * LOM_WMAP_CELL_SIZE;
    const fit = fitBoundsNorthUp(0, span, 0, span);
    const cellPaths: string[] = [];
    for (let r = 0; r < LOM_WMAP_GRID_CELLS; r++) {
        for (let c = 0; c < LOM_WMAP_GRID_CELLS; c++) {
            const x0 = c * LOM_WMAP_CELL_SIZE;
            const z0 = (LOM_WMAP_GRID_CELLS - 1 - r) * LOM_WMAP_CELL_SIZE;
            cellPaths.push(
                rectPath(fit, x0, z0, x0 + LOM_WMAP_CELL_SIZE, z0 + LOM_WMAP_CELL_SIZE),
            );
        }
    }
    const outer = rectPath(fit, 0, 0, span, span);
    const drawing: FloorplanDrawingOutput = {
        width: VIEW_WIDTH,
        height: VIEW_WIDTH,
        layers: [
            { fill: LOM_MAP_COLOURS.groundFloor, paths: [outer] },
            {
                stroke: LOM_MAP_COLOURS.gridStroke,
                strokeWidth: 1.4,
                paths: cellPaths,
            },
            {
                stroke: LOM_MAP_COLOURS.wallStroke,
                strokeWidth: 2.6,
                paths: [outer],
            },
        ],
    };

    const pins: MapLandmark[] = [
        {
            id: 'wmap_nw',
            label: 'Grid A1 (NW)',
            world: lomWorldMapCellToWorld(0, 0),
            kind: 'poi',
        },
        {
            id: 'wmap_ne',
            label: 'Grid F1 (NE)',
            world: lomWorldMapCellToWorld(5, 0),
            kind: 'poi',
        },
        {
            id: 'wmap_sw',
            label: 'Grid A6 (SW)',
            world: lomWorldMapCellToWorld(0, 5),
            kind: 'poi',
        },
        {
            id: 'wmap_se',
            label: 'Grid F6 (SE)',
            world: lomWorldMapCellToWorld(5, 5),
            kind: 'poi',
        },
    ];

    const id = 'world-map';
    return {
        drawings: [{ id, drawing }],
        location: {
            name: "Fa'Diel World Map",
            map: {
                viewBox: [VIEW_WIDTH, VIEW_WIDTH],
                hysteresisMs: HYSTERESIS_MS,
                layers: [
                    {
                        id,
                        name: "Fa'Diel 6x6 Land Make Grid",
                        priority: 1,
                        rooms: [],
                        svg: `maps/${id}.svg`,
                        affine: lomAffineOf(fit),
                        headingOffsetDeg: LOM_HEADING_OFFSET_DEG,
                        headingSign: LOM_HEADING_SIGN,
                        landmarks: pins,
                    },
                ],
            },
        },
    };
}
