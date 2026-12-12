import {
    extent,
    type FloorplanDrawing,
    type FloorplanLayer,
    type LocalManifest,
    type MapLandmark,
} from '@gameslate/sdk';
import { PADDING, VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { locationIdForRoom, locationNameOf } from './places.js';
import type { RoomChest, RoomWalkmesh } from './walkmesh.js';

/*
 * Top-down 2D walkmesh floorplans for Chrono Cross:
 * - One `per_room` layer per Field / World-Map room (`rooms: [roomId]`), oriented North-up:
 *   world `+X` East (right) and `+Z` North (up, `affine = [+scale, 0, dx, 0, -scale, dz]`),
 *   matching El Nido geography (Earth Dragon Isle and Viper Manor lie North, the El Nido
 *   Triangle and Marbule South, Guldove West and the Dead Sea East).
 * - Live entity facing `theta` (`0..4095`, `headingDeg = theta * 360 / 4096`) moves along
 *   `(dx, dz) = (+cos(theta), -sin(theta))` (proven live in Room 22: North `+Z` = `270°`,
 *   East `+X` = `0°`, South `-Z` = `90°`, West `-X` = `180°`).
 *   Therefore `arrowDeg = (+1 * headingDeg + 90) % 360`.
 * - MAP-08: core ignores `background`, so walkable floor triangles are explicitly filled.
 */

export const CC_HEADING_SIGN: 1 | -1 = 1;
export const CC_HEADING_OFFSET_DEG = 90;
const HYSTERESIS_MS = 250;
const MIN_LANDMARKS = 3;

export const CC_MAP_COLOURS = {
    floor: '#1a3a47',
    conditionalFloor: '#275161',
    meshGrid: '#2d5c6e',
    walls: '#d9eef2',
} as const;

export type CcLocationMeta = LocalManifest['locations'][string];

export interface CcLootNameTables {
    /** SLUS_010.41 String Table 0: Equipment & Materials (`0x0001..0x00FF`). */
    readonly equipAndMats: readonly string[];
    /** SLUS_010.41 String Table 4: Elements & Consumables (`0x0200..0x03FF`). */
    readonly elements: readonly string[];
    /** SLUS_010.41 String Table 5: Key Items (`0x0401..0x043F`). */
    readonly keyItems: readonly string[];
    /** Extracted from `field.prg` `0xBB` (`ADD_ITEM_BY_UNIFIED_CODE`) MIPS immediate operands. */
    readonly consumableStackRule?:
        | {
              readonly minCode: number;
              readonly maxCode: number;
              readonly quantity: number;
          }
        | undefined;
}

export interface CcNorthUpFit {
    readonly scale: number;
    readonly dx: number;
    readonly dz: number;
    readonly width: number;
    readonly height: number;
}

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();

export const ccPxAt = (f: CcNorthUpFit, [x, , z]: Vec3): [number, number] => [
    x * f.scale + f.dx,
    -z * f.scale + f.dz,
];

const ccSvgAt = (f: CcNorthUpFit, v: Vec3): string => {
    const [u, w] = ccPxAt(f, v);
    return `${fmt(u)} ${fmt(w)}`;
};

export const ccAffineOf = (
    f: CcNorthUpFit,
): [number, number, number, number, number, number] => [f.scale, 0, f.dx, 0, -f.scale, f.dz];

function fitCcNorthUp(points: readonly Vec3[]): CcNorthUpFit {
    const x = extent(
        points.map(p => p[0]),
        'x values to frame the Chrono Cross room on',
    );
    const z = extent(
        points.map(p => p[2]),
        'z values to frame the Chrono Cross room on',
    );
    const span = Math.max(1, x.max - x.min, z.max - z.min);
    const scale = (VIEW_WIDTH - 2 * PADDING) / span;
    const dx = VIEW_WIDTH / 2 - scale * ((x.min + x.max) / 2);
    const dz = VIEW_WIDTH / 2 + scale * ((z.min + z.max) / 2);
    return { scale, dx, dz, width: VIEW_WIDTH, height: VIEW_WIDTH };
}

function padCcLandmarks(
    f: CcNorthUpFit,
    pins: readonly MapLandmark[],
    prefix: string,
): MapLandmark[] {
    const missing = Math.max(0, MIN_LANDMARKS - pins.length);
    if (missing === 0) return [...pins];
    const toWorld = (u: number, w: number): Vec3 => [(u - f.dx) / f.scale, 0, (f.dz - w) / f.scale];
    const corners: Vec3[] = [toWorld(0, 0), toWorld(f.width, 0), toWorld(0, f.height)];
    return [
        ...pins,
        ...corners.slice(0, missing).map(
            (world, i): MapLandmark => ({
                id: `${prefix}_${i}`,
                label: 'Map corner',
                world,
                kind: 'calibration',
            }),
        ),
    ];
}

function trianglePath(fit: CcNorthUpFit, vertices: readonly Vec3[], v0: number, v1: number, v2: number): string {
    const a = vertices[v0];
    const b = vertices[v1];
    const c = vertices[v2];
    if (!a || !b || !c) return '';
    return `M${ccSvgAt(fit, a)}L${ccSvgAt(fit, b)}L${ccSvgAt(fit, c)}Z`;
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
    for (const chest of room.chests ?? []) pts.push(chest.position);
    for (const node of room.worldNodes ?? []) pts.push(node.position);
    return pts;
}

export function roomToDrawing(room: RoomWalkmesh): { fit: CcNorthUpFit; drawing: FloorplanDrawing } {
    const fit = fitCcNorthUp(framingPointsOf(room));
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

    const wallPaths = room.boundaryEdges.map(([a, b]) => `M${ccSvgAt(fit, a)}L${ccSvgAt(fit, b)}`);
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

function resolveChestLabel(chest: RoomChest, lootNames?: CcLootNameTables): string {
    const code = chest.lootCode;
    if (code === null || !lootNames) return 'Treasure Chest';
    if (code >= 0x0001 && code < 0x0200) {
        const name = lootNames.equipAndMats[code];
        return name ? `Chest: ${name}` : 'Treasure Chest';
    }
    if (code >= 0x0200 && code < 0x0400) {
        const elemIdx = code - 0x0200;
        const name = lootNames.elements[elemIdx];
        if (!name) return 'Treasure Chest';
        const rule = lootNames.consumableStackRule;
        if (rule && code >= rule.minCode && code <= rule.maxCode) {
            return `Chest: ${name} x${rule.quantity}`;
        }
        return `Chest: ${name}`;
    }
    if (code >= 0x0401 && code < 0x0440) {
        const name = lootNames.keyItems[code - 0x0400];
        return name ? `Chest: ${name}` : 'Treasure Chest';
    }
    return 'Treasure Chest';
}

function roomLandmarks(
    locationId: string,
    room: RoomWalkmesh,
    discNumber: 1 | 2,
    lootNames?: CcLootNameTables,
): MapLandmark[] {
    const pins: MapLandmark[] = [];
    const coveredWorldCoords = new Set<string>();

    for (const [idx, node] of (room.worldNodes ?? []).entries()) {
        coveredWorldCoords.add(`${node.position[0]}:${node.position[2]}`);
        pins.push({
            id: `node_r${room.roomId}_${idx}`,
            label: node.label,
            world: node.position,
            kind: node.destRoom !== null ? 'exit' : 'poi',
        });
    }

    room.doorways.forEach((door, idx) => {
        if (coveredWorldCoords.has(`${door.position[0]}:${door.position[2]}`)) return;
        const destLocId = locationIdForRoom(door.destRoom, discNumber);
        const label =
            destLocId === null ||
            destLocId === locationId ||
            destLocId === 'cutscene' ||
            destLocId === 'menus'
                ? `To Room ${door.destRoom}`
                : `To ${locationNameOf(destLocId)}`;
        pins.push({
            id: `exit_r${room.roomId}_${idx}`,
            label,
            world: door.position,
            kind: 'exit',
        });
    });

    (room.chests ?? []).forEach((chest, idx) => {
        const baseLabel = resolveChestLabel(chest, lootNames);
        const tracked = chest.byteIndex !== null && chest.mask !== null;
        pins.push({
            id: `chest_r${room.roomId}_${idx}`,
            label: tracked ? baseLabel : `${baseLabel} (untracked)`,
            world: chest.position,
            kind: 'poi',
            ...(chest.byteIndex !== null && chest.mask !== null
                ? {
                      collectedBy: {
                          bit: {
                              set: 'scriptVars',
                              index: chest.byteIndex,
                              mask: chest.mask,
                          },
                      },
                  }
                : {}),
        });
    });

    return pins;
}

export function buildCcLocationMap(
    opts: { id: string; name: string; discNumber: 1 | 2; lootNames?: CcLootNameTables },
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
                affine: ccAffineOf(fit),
                headingOffsetDeg: CC_HEADING_OFFSET_DEG,
                headingSign: CC_HEADING_SIGN,
                landmarks: padCcLandmarks(
                    fit,
                    roomLandmarks(opts.id, room, opts.discNumber, opts.lootNames),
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
