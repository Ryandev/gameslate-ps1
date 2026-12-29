/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import {
    extent,
    type FloorplanDrawingOutput,
    type FloorplanLayer,
    type LocalManifest,
    type MapLandmark,
} from '@gameslate/sdk';
import { doorsBySpot } from '../doors.js';
import { heightAt, onGround, shadeRoom, type GroundTriangle } from '../height-shading.js';
import { PADDING, VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { DOORWAY, countedRoomNames } from '../room-names.js';
import type { VsRoomFloorplan } from './mpd.js';
import { vsLocationForScene, vsLocationName } from './places.js';

/*
 * Top-down 2D walkmesh floorplans for Vagrant Story (`SLUS-01040`):
 * - Oriented with North (`+Z`) UP and East (`+X`) RIGHT (`affine = [+scale, 0, dx, 0, -scale, dz]`),
 *   matching Lea Monde's in-game compass (`MENU5.PRG`).
 * - Entity `facing` (`0..4095`, `headingDeg = facing * 360 / 4096`):
 *   0x800 (180°) = North (+Z, up = 0° CW), 0xC00 (270°) = East (+X, right = 90° CW),
 *   0x000 (0°)   = South (-Z, down = 180° CW), 0x400 (90°) = West (-X, left = 270° CW).
 *   Therefore `arrowDeg = +1 * headingDeg + 180`.
 */

export const VS_HEADING_SIGN: 1 | -1 = 1;
export const VS_HEADING_OFFSET_DEG = 180;
const TILE_UNITS = 128;
const HYSTERESIS_MS = 250;
const MIN_LANDMARKS = 3;
/** The height difference where the app's grey stops changing: a tile is 128, a ledge to climb 128 or more. */
export const VS_HEIGHTS_REACH = 1000;

export const VS_MAP_COLOURS = {
    lowerFloor: '#362c22',
    upperFloor: '#4d3f30',
    tileGrid: '#5e4e3c',
    walls: '#eadcc2',
    /** Round an upper tile with no ground of its own to shade. */
    upperEdge: '#bfa27a',
} as const;

export type VsLocationMeta = LocalManifest['locations'][string];

export interface VsNorthUpFit {
    readonly scale: number;
    readonly dx: number;
    readonly dz: number;
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

export const vsPxAt = (f: VsNorthUpFit, [x, , z]: Vec3): [number, number] => [
    x * f.scale + f.dx,
    -z * f.scale + f.dz,
];

const fmtAt = (f: VsNorthUpFit, v: Vec3): string => {
    const [u, w] = vsPxAt(f, v);
    return `${fmt(u)} ${fmt(w)}`;
};

export const vsAffineOf = (
    f: VsNorthUpFit,
): [number, number, number, number, number, number] => [f.scale, 0, f.dx, 0, -f.scale, f.dz];

/** Where a room lies in its drawing: its outline's and its picture's alike. */
export function fitNorthUp(room: VsRoomFloorplan): VsNorthUpFit {
    const pts: Vec3[] = [];
    for (const [tx, tz] of [...room.lowerTiles, ...room.upperTiles]) {
        pts.push([tx * TILE_UNITS, 0, tz * TILE_UNITS]);
        pts.push([(tx + 1) * TILE_UNITS, 0, (tz + 1) * TILE_UNITS]);
    }
    for (const d of room.doors) pts.push(d.position);
    for (const c of room.chests) pts.push(c.position);

    const xs = extent(
        pts.map(p => p[0]),
        'Vagrant Story room X bounds',
    );
    const zs = extent(
        pts.map(p => p[2]),
        'Vagrant Story room Z bounds',
    );
    const span = Math.max(TILE_UNITS, xs.max - xs.min, zs.max - zs.min);
    const scale = (VIEW_WIDTH - 2 * PADDING) / span;
    return {
        scale,
        dx: VIEW_WIDTH / 2 - scale * ((xs.min + xs.max) / 2),
        dz: VIEW_WIDTH / 2 + scale * ((zs.min + zs.max) / 2),
    };
}

function tileRectPath(fit: VsNorthUpFit, tx: number, tz: number): string {
    const x0 = tx * TILE_UNITS;
    const x1 = (tx + 1) * TILE_UNITS;
    const z0 = tz * TILE_UNITS;
    const z1 = (tz + 1) * TILE_UNITS;
    return `M${fmtAt(fit, [x0, 0, z0])}L${fmtAt(fit, [x1, 0, z0])}L${fmtAt(fit, [x1, 0, z1])}L${fmtAt(fit, [x0, 0, z1])}Z`;
}

export function vsRoomToDrawing(room: VsRoomFloorplan): {
    fit: VsNorthUpFit;
    drawing: FloorplanDrawingOutput;
    ground: readonly GroundTriangle[];
} {
    const fit = fitNorthUp(room);
    const ground = room.ground();
    const lowerPaths = room.lowerTiles.map(([tx, tz]) => tileRectPath(fit, tx, tz));
    const upperPaths = room.upperTiles.map(([tx, tz]) => tileRectPath(fit, tx, tz));
    /* a doorway is ground, shaded with the rest; an upper tile that isn't would show nothing */
    const middle = (tile: number): number => (tile + 0.5) * TILE_UNITS;
    const bareUpper = room.upperTiles
        .filter(([tx, tz]) => !ground.triangles.some(t => heightAt(t, middle(tx), middle(tz)) !== null))
        .map(([tx, tz]) => tileRectPath(fit, tx, tz));
    const wallPaths = room.wallSegments.map(
        ([a, b]) => `M${fmtAt(fit, a)}L${fmtAt(fit, b)}`,
    );

    const layers: FloorplanLayer[] = [];
    if (lowerPaths.length > 0) {
        layers.push({ fill: VS_MAP_COLOURS.lowerFloor, paths: lowerPaths });
    }
    if (upperPaths.length > 0) {
        layers.push({ fill: VS_MAP_COLOURS.upperFloor, paths: upperPaths });
    }
    const allTiles = [...lowerPaths, ...upperPaths];
    if (allTiles.length > 0) {
        layers.push({
            stroke: VS_MAP_COLOURS.tileGrid,
            strokeWidth: 0.8,
            strokeOpacity: 0.45,
            paths: allTiles,
        });
    }

    return {
        fit,
        ground: ground.triangles,
        drawing: {
            width: VIEW_WIDTH,
            height: VIEW_WIDTH,
            ...shadeRoom({
                at: v => vsPxAt(fit, v),
                ground: ground.triangles,
                edges: ground.edges,
                reach: VS_HEIGHTS_REACH,
                floor: layers,
                walls:
                    wallPaths.length > 0
                        ? [{ stroke: VS_MAP_COLOURS.walls, strokeWidth: 2.6, lineCap: 'round', paths: wallPaths }]
                        : [],
                over:
                    bareUpper.length > 0
                        ? [{ stroke: VS_MAP_COLOURS.upperEdge, strokeWidth: 1.6, paths: bareUpper }]
                        : [],
            }),
        },
    };
}

function padNorthUpLandmarks(
    fit: VsNorthUpFit,
    pins: readonly MapLandmark[],
    mpdId: number,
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
                id: `cal_m${mpdId}_${i}`,
                label: 'Map corner',
                world,
                kind: 'calibration',
            }),
        ),
    ];
}

function landmarksForRoom(
    areaId: string,
    room: VsRoomFloorplan,
    ground: readonly GroundTriangle[],
    sceneByMpd: ReadonlyMap<number, number>,
    roomTitles?: ReadonlyMap<number, string>,
): MapLandmark[] {
    const pins: MapLandmark[] = [];
    const doors = room.doors.map((door, idx) => {
        const destScene =
            door.destMpdId !== null ? sceneByMpd.get(door.destMpdId) : undefined;
        const destAreaId = destScene !== undefined ? vsLocationForScene(destScene) : areaId;
        const destRoomTitle =
            door.destMpdId !== null ? roomTitles?.get(door.destMpdId) : undefined;
        const baseLabel = door.connectingLabel
            ? door.connectingLabel
            : destAreaId !== null && destAreaId !== areaId && destAreaId !== 'cutscene'
              ? `To ${vsLocationName(destAreaId)}`
              : destRoomTitle
                ? `To ${destRoomTitle}`
                : DOORWAY;
        return { idx, label: baseLabel, world: onGround(ground, door.position), lock: door.lockLabel };
    });
    for (const { first, label, doors: behind } of doorsBySpot(doors)) {
        const locks = [...new Set(behind.flatMap(d => d.lock ?? []))];
        pins.push({
            id: `door_m${room.mpdId}_${first.idx}`,
            label: locks.length > 0 ? `${label} (${locks.join(', ')})` : label,
            world: first.world,
            kind: 'exit',
        });
    }
    room.chests.forEach((chest, idx) => {
        if (chest.chestFlagIndex < 0 || chest.chestFlagIndex >= 64) return;
        pins.push({
            id: `chest_m${room.mpdId}_${idx}`,
            label: 'Treasure Chest',
            world: onGround(ground, chest.position),
            kind: 'poi',
            collectedBy: { flag: `chest_${chest.chestFlagIndex}` },
        });
    });
    return pins;
}

export interface VsRoomDrawing {
    readonly id: string;
    readonly drawing: FloorplanDrawingOutput;
}

export const vsDrawingId = (areaId: string, rooms: readonly VsRoomFloorplan[], mpdId: number): string =>
    rooms.length === 1 ? areaId : `${areaId}-m${mpdId}`;

export function buildVsAreaMap(
    opts: { id: string; name: string },
    rooms: readonly VsRoomFloorplan[],
    sceneByMpd: ReadonlyMap<number, number>,
    roomTitles?: ReadonlyMap<number, string>,
): { drawings: VsRoomDrawing[]; location: VsLocationMeta } {
    if (rooms.length === 0) {
        throw new Error(`${opts.id}: no rooms found on Vagrant Story disc`);
    }
    const untitled = rooms.filter(room => !roomTitles?.get(room.mpdId));
    const names = countedRoomNames(untitled.map(room => (room.isWorkshop ? 'Workshop' : null)));
    const built = rooms.map((room, index) => {
        const { fit, drawing, ground } = vsRoomToDrawing(room);
        const id = vsDrawingId(opts.id, rooms, room.mpdId);
        const roomTitle = roomTitles?.get(room.mpdId);
        const suffix = roomTitle
            ? room.isWorkshop
                ? `${roomTitle} (Workshop)`
                : roomTitle
            : (names[untitled.indexOf(room)] ?? '');
        return {
            id,
            drawing,
            layer: {
                id,
                name:
                    rooms.length === 1 && !roomTitle
                        ? opts.name
                        : `${opts.name} — ${suffix}`,
                priority: index + 1,
                rooms: [room.mpdId],
                svg: `maps/${id}.svg`,
                affine: vsAffineOf(fit),
                headingOffsetDeg: VS_HEADING_OFFSET_DEG,
                headingSign: VS_HEADING_SIGN,
                landmarks: padNorthUpLandmarks(
                    fit,
                    landmarksForRoom(opts.id, room, ground, sceneByMpd, roomTitles),
                    room.mpdId,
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
