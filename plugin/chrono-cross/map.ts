import type {
    FloorplanDrawing,
    FloorplanLayer,
    LocalManifest,
    MapLandmark,
} from '@gameslate/sdk';
import {
    affineOf,
    fitTopDownSquare,
    padWithCalibration,
    svgAt,
    VIEW_WIDTH,
    type TopDownFit,
    type Vec3,
} from '../topdown.js';
import { locationIdForRoom, locationNameOf } from './places.js';
import type { RoomWalkmesh } from './walkmesh.js';

/*
 * Top-down 2D walkmesh floorplans for Chrono Cross:
 * - One `per_room` layer per Field / World-Map room (`rooms: [roomId]`), world +X right and +Z down.
 * - Facing angle `theta` (0..4095, `headingDeg = theta * 360 / 4096`) moves along
 *   `(dx, dz) = (-cos(theta), +sin(theta))`:
 *   theta = 0° (-X, left) -> 270° CW from up; theta = 90° (+Z, down) -> 180° CW from up;
 *   theta = 180° (+X, right) -> 90° CW from up; theta = 270° (-Z, up) -> 0° CW from up.
 *   Therefore `arrowDeg = -1 * headingDeg + 270`.
 * - MAP-08: core ignores `background`, so walkable floor triangles are explicitly filled.
 */

export const CC_HEADING_SIGN: -1 = -1;
export const CC_HEADING_OFFSET_DEG = 270;
const HYSTERESIS_MS = 250;

export const CC_MAP_COLOURS = {
    floor: '#1a3a47',
    conditionalFloor: '#275161',
    meshGrid: '#2d5c6e',
    walls: '#d9eef2',
} as const;

export type CcLocationMeta = LocalManifest['locations'][string];

function trianglePath(fit: TopDownFit, vertices: readonly Vec3[], v0: number, v1: number, v2: number): string {
    const a = vertices[v0];
    const b = vertices[v1];
    const c = vertices[v2];
    if (!a || !b || !c) return '';
    return `M${svgAt(fit, a)}L${svgAt(fit, b)}L${svgAt(fit, c)}Z`;
}

function framingPointsOf(room: RoomWalkmesh): Vec3[] {
    const walkablePts: Vec3[] = [];
    for (const tri of room.triangles) {
        if (!tri.walkable) continue;
        const a = room.vertices[tri.v0];
        const b = room.vertices[tri.v1];
        const c = room.vertices[tri.v2];
        if (a && b && c) walkablePts.push(a, b, c);
    }
    const pts = walkablePts.length > 0 ? walkablePts : [...room.vertices];
    for (const door of room.doorways) pts.push(door.position);
    return pts;
}

export function roomToDrawing(room: RoomWalkmesh): { fit: TopDownFit; drawing: FloorplanDrawing } {
    const fit = fitTopDownSquare(framingPointsOf(room));
    const walkSource = room.triangles.some(t => t.walkable)
        ? room.triangles.filter(t => t.walkable)
        : room.triangles;

    const mainFloorPaths: string[] = [];
    const conditionalPaths: string[] = [];
    for (const tri of walkSource) {
        const path = trianglePath(fit, room.vertices, tri.v0, tri.v1, tri.v2);
        if (!path) continue;
        if (tri.conditional) conditionalPaths.push(path);
        else mainFloorPaths.push(path);
    }

    const wallPaths = room.boundaryEdges.map(([a, b]) => `M${svgAt(fit, a)}L${svgAt(fit, b)}`);
    const layers: FloorplanLayer[] = [];
    if (mainFloorPaths.length > 0) {
        layers.push({ fill: CC_MAP_COLOURS.floor, paths: mainFloorPaths });
    }
    if (conditionalPaths.length > 0) {
        layers.push({ fill: CC_MAP_COLOURS.conditionalFloor, paths: conditionalPaths });
    }
    const allFloor = [...mainFloorPaths, ...conditionalPaths];
    if (allFloor.length > 0) {
        layers.push({
            stroke: CC_MAP_COLOURS.meshGrid,
            strokeWidth: 0.9,
            strokeOpacity: 0.45,
            paths: allFloor,
        });
    }
    if (wallPaths.length > 0) {
        layers.push({
            stroke: CC_MAP_COLOURS.walls,
            strokeWidth: 2.6,
            lineCap: 'round',
            paths: wallPaths,
        });
    }

    return {
        fit,
        drawing: {
            width: VIEW_WIDTH,
            height: VIEW_WIDTH,
            layers,
        },
    };
}

function doorLandmarks(
    locationId: string,
    room: RoomWalkmesh,
    discNumber: 1 | 2,
): MapLandmark[] {
    return room.doorways.map((door, idx): MapLandmark => {
        const destLocId = locationIdForRoom(door.destRoom, discNumber);
        const label =
            destLocId === locationId
                ? `To Room ${door.destRoom}`
                : `To ${locationNameOf(destLocId)}`;
        return {
            id: `exit_r${room.roomId}_${idx}`,
            label,
            world: door.position,
            kind: 'exit',
        };
    });
}

export function buildCcLocationMap(
    opts: { id: string; name: string; discNumber: 1 | 2 },
    rooms: readonly RoomWalkmesh[],
): { drawings: Array<{ id: string; drawing: FloorplanDrawing }>; location: CcLocationMeta } {
    if (rooms.length === 0) {
        throw new Error(`${opts.id}: no extractable rooms found on disc`);
    }
    const layerIdOf = (roomId: number) =>
        rooms.length === 1 ? opts.id : `${opts.id}-r${roomId}`;

    const built = rooms.map((room, index) => {
        const { fit, drawing } = roomToDrawing(room);
        const id = layerIdOf(room.roomId);
        return {
            id,
            drawing,
            layer: {
                id,
                name: rooms.length === 1 ? opts.name : `${opts.name} (Room ${room.roomId})`,
                priority: index + 1,
                rooms: [room.roomId],
                svg: `maps/${id}.svg`,
                affine: affineOf(fit),
                headingOffsetDeg: CC_HEADING_OFFSET_DEG,
                headingSign: CC_HEADING_SIGN,
                landmarks: padWithCalibration(
                    fit,
                    doorLandmarks(opts.id, room, opts.discNumber),
                    `cal_r${room.roomId}`,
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
