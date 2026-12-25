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
import { lomRoomNames } from './rooms.js';
import { LOM_DEPTH_PER_PX, type LomPicture } from './scene-picture.js';
import { LOM_WORLD_MAP_TARGET, lomFloorHeight, type LomDiscIndex, type LomRoomFloorplan, type LomWalkmeshPolygon } from './skmap.js';

/*
 * A room's map is the game's own painting of it, and its outline is drawn to match. The game looks
 * at the ground at a slant (`field_actor_camera.c`, `field_draw_scene_objects`): a pixel right is one
 * unit of x (east), a pixel up is two units of z (north) or one of height. So a room's affine is
 * `[+scale, 0, dx, 0, -scale / 2, dz]`, and what stands above the ground is put as far north as it is
 * painted (`lomPaintedZ`), as an affine knows no height.
 *
 * An actor's `direction` (`0..255` clockwise, `0 = East, 64 = South, 128 = West, 192 = North`) is of the
 * ground, so its bearing is the one the painting shows (`lomDirectionToHeadingDeg`), and
 * `headingSign = 1`, `headingOffsetDeg = 0`.
 */

export const LOM_HEADING_SIGN: 1 | -1 = 1;
export const LOM_HEADING_OFFSET_DEG = 0;
/** A room's map is as wide for its height as the game's screen, so a room of one screen fills it. */
const VIEW_HEIGHT = 700;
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
    /** units of z to one of x */
    readonly depthPerX: number;
}

/** A room's fit is in whole pixels of its painting, so each lands on the map as it is. */
export interface LomRoomFit extends LomNorthUpFit {
    /** the map's size, and where the painting's left and bottom edges are in it, in painting pixels */
    readonly width: number;
    readonly height: number;
    readonly left: number;
    readonly bottom: number;
}

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();

/** The bearing on a room's painting of a direction on its ground: the slant turns all but the four straight ones. */
export function lomDirectionToHeadingDeg(directionByte: number): number {
    const turn = ((directionByte & 0xff) * Math.PI) / 128;
    const bearing = (Math.atan2(Math.cos(turn), -Math.sin(turn) / LOM_DEPTH_PER_PX) * 180) / Math.PI;
    /* a hundredth of a degree: due south is 180, not 180 and a rounding error */
    return Math.round(((bearing + 360) % 360) * 100) / 100;
}

/** The z on the ground that is painted where a point this high above the ground is. */
export const lomPaintedZ = (z: number, height: number): number => z + height * LOM_DEPTH_PER_PX;

const onPainting = ([x, height, z]: Vec3): Vec3 => [x, height, lomPaintedZ(z, height)];

export const lomPxAt = (f: LomNorthUpFit, [x, , z]: Vec3): [number, number] => [
    x * f.scale + f.dx,
    (-z * f.scale) / f.depthPerX + f.dz,
];

const fmtAt = (f: LomNorthUpFit, v: Vec3): string => {
    const [u, w] = lomPxAt(f, v);
    return `${fmt(u)} ${fmt(w)}`;
};

export const lomAffineOf = (
    f: LomNorthUpFit,
): [number, number, number, number, number, number] => [f.scale, 0, f.dx, 0, -f.scale / f.depthPerX, f.dz];

function fitBoundsNorthUp(minX: number, maxX: number, minZ: number, maxZ: number): LomNorthUpFit {
    const span = Math.max(64, maxX - minX, maxZ - minZ);
    const scale = (VIEW_WIDTH - 2 * PADDING) / span;
    return {
        scale,
        dx: VIEW_WIDTH / 2 - scale * ((minX + maxX) / 2),
        dz: VIEW_WIDTH / 2 + scale * ((minZ + maxZ) / 2),
        depthPerX: 1,
    };
}

/* `room` in the middle of its map, with its doorways and its outline */
export function fitLomRoom(room: LomRoomFloorplan): LomRoomFit {
    const xs: number[] = [0, room.width];
    const ups: number[] = [0, room.depth / LOM_DEPTH_PER_PX];
    const add = (at: Vec3): void => {
        xs.push(at[0]);
        ups.push(onPainting(at)[2] / LOM_DEPTH_PER_PX);
    };
    for (const poly of room.polygons)
        for (const [x, z] of poly.points)
            /* a wall may run on far outside */
            if (x >= -64 && x <= room.width + 64 && z >= -64 && z <= room.depth + 64) add([x, 0, z]);
    for (const { position } of [...room.exits, ...room.chests]) add(position);
    const across = extent(xs, 'Legend of Mana room X bounds');
    const up = extent(ups, 'Legend of Mana room Z bounds');
    const [x0, y0] = [Math.floor(across.min), Math.floor(up.min)];
    const [w, h] = [Math.ceil(across.max) - x0, Math.ceil(up.max) - y0];
    const span = Math.max(64, w, (h * VIEW_WIDTH) / VIEW_HEIGHT);
    /* a multiple of ten, so the height is whole too */
    const width = Math.ceil((span * VIEW_WIDTH) / (VIEW_WIDTH - 2 * PADDING) / 10) * 10;
    const height = (width * VIEW_HEIGHT) / VIEW_WIDTH;
    const left = Math.floor((width - w) / 2) - x0;
    const bottom = height - Math.floor((height - h) / 2) + y0;
    const scale = VIEW_WIDTH / width;
    return { width, height, left, bottom, scale, dx: left * scale, dz: bottom * scale, depthPerX: LOM_DEPTH_PER_PX };
}

/* a small room's pixels are drawn double, so the map's smoothing keeps their edges; a large one's are not,
 * as a land's pictures share one part's output */
const DOUBLED_UP_TO_PX = 640;

/** A room's painting on its map, clear around it. */
export function lomPictureOnMap(picture: LomPicture, map: Pick<LomRoomFit, 'width' | 'height' | 'left' | 'bottom'>): LomPicture {
    const zoom = map.width <= DOUBLED_UP_TO_PX ? 2 : 1;
    const { width, height } = picture;
    const stride = map.width * zoom;
    const from = new Uint32Array(picture.pixels.buffer, picture.pixels.byteOffset, width * height);
    const to = new Uint32Array(stride * map.height * zoom);
    const row = new Uint32Array(width * zoom);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < row.length; x++) row[x] = from[y * width + Math.floor(x / zoom)] ?? 0;
        for (let copy = 0; copy < zoom; copy++) to.set(row, ((map.bottom - height + y) * zoom + copy) * stride + map.left * zoom);
    }
    return { width: stride, height: map.height * zoom, pixels: new Uint8Array(to.buffer) };
}

function rectPath(fit: LomNorthUpFit, x0: number, z0: number, x1: number, z1: number): string {
    return `M${fmtAt(fit, [x0, 0, z0])}L${fmtAt(fit, [x1, 0, z0])}L${fmtAt(fit, [x1, 0, z1])}L${fmtAt(fit, [x0, 0, z1])}Z`;
}

function polygonPath(fit: LomNorthUpFit, poly: LomWalkmeshPolygon): string {
    const { points } = poly;
    const parts: string[] = [];
    for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        if (!pt) continue;
        parts.push(`${i === 0 ? 'M' : 'L'}${fmtAt(fit, onPainting([pt[0], poly.solid ? 0 : lomFloorHeight(poly, pt), pt[1]]))}`);
    }
    parts.push('Z');
    return parts.join('');
}

export function lomRoomToDrawing(room: LomRoomFloorplan): {
    fit: LomRoomFit;
    drawing: FloorplanDrawingOutput;
} {
    const fit = fitLomRoom(room);
    const outerRect = rectPath(fit, 0, 0, room.width, room.depth);
    const solidPaths: string[] = [];
    const platformPaths: string[] = [];

    for (const poly of room.polygons) {
        const d = polygonPath(fit, poly);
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
            height: VIEW_HEIGHT,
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
        ((fit.dz - w) * fit.depthPerX) / fit.scale,
    ];
    const corners: Vec3[] = [
        toWorld(0, 0),
        toWorld(VIEW_WIDTH, 0),
        toWorld(0, VIEW_HEIGHT),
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
    names: ReadonlyMap<number, string>,
    findLand: LomDiscIndex['findLand'],
): MapLandmark[] {
    const pins: MapLandmark[] = [];
    const destination = (sceneId: number): string => {
        if (sceneId === LOM_WORLD_MAP_TARGET) return "To Fa'Diel World Map";
        const land = findLand(sceneId);
        if (land !== undefined && land !== landId) return `To ${lomLocationName(land)}`;
        const name = names.get(sceneId);
        /* a scene the build draws no room for has no name to give */
        return name === undefined ? 'Doorway' : `To ${name}`;
    };
    room.exits.forEach((exit, idx) => {
        pins.push({
            id: `exit_s${room.sceneId}_${idx}`,
            label: destination(exit.targetSceneId),
            world: onPainting(exit.position),
            kind: 'exit',
        });
    });

    room.chests.forEach((chest, idx) => {
        pins.push({
            id: `chest_s${room.sceneId}_${idx}`,
            label: 'Treasure Chest',
            world: onPainting(chest.position),
            kind: 'poi',
            ...(chest.opened ? { collectedBy: { bit: { set: LOM_CHESTS_SET, ...chest.opened } } } : {}),
        });
    });
    return pins;
}

export interface LomRoomDrawing {
    readonly id: string;
    readonly drawing: FloorplanDrawingOutput;
    readonly room: LomRoomFloorplan;
    readonly fit: LomRoomFit;
}

export function buildLomLandMap(
    opts: { id: string; name: string },
    rooms: readonly LomRoomFloorplan[],
    findLand: LomDiscIndex['findLand'],
): { drawings: LomRoomDrawing[]; location: LomLocationMeta } {
    if (rooms.length === 0) {
        throw new Error(`${opts.id}: no field scenes found on Legend of Mana disc`);
    }
    const sorted = [...rooms].sort((a, b) => a.sceneId - b.sceneId);
    const names = lomRoomNames(sorted);
    const layerIdOf = (sceneId: number) =>
        sorted.length === 1 ? opts.id : `${opts.id}-s${sceneId}`;

    const built = sorted.map((room, index) => {
        const { fit, drawing } = lomRoomToDrawing(room);
        const id = layerIdOf(room.sceneId);
        return {
            id,
            drawing,
            room,
            fit,
            layer: {
                id,
                name: `${opts.name} — ${names.get(room.sceneId)}`,
                priority: index + 1,
                rooms: [room.sceneId],
                svg: `maps/${id}.svg`,
                affine: lomAffineOf(fit),
                headingOffsetDeg: LOM_HEADING_OFFSET_DEG,
                headingSign: LOM_HEADING_SIGN,
                landmarks: padNorthUpLandmarks(
                    fit,
                    landmarksForLomRoom(opts.id, room, names, findLand),
                    `s${room.sceneId}`,
                ),
            },
        };
    });

    return {
        drawings: built.map(({ id, drawing, room, fit }) => ({ id, drawing, room, fit })),
        location: {
            name: opts.name,
            map: {
                viewBox: [VIEW_WIDTH, VIEW_HEIGHT],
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
