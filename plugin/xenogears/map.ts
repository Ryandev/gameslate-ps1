/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import {
    append,
    type Condition,
    extent,
    type FloorplanDrawingOutput,
    type FloorplanLayer,
    guard,
    type LocalManifest,
    type MapLandmark,
} from '@mabelguide/sdk';
import { doorsBySpot, onlyPlaceBehind, waysOpening, type DoorOnMap, type WayOut } from '../doors.js';
import { distinctTriangles, edgePaths, onGround, outlineOf, shadeRoom, yUp, type GroundTriangle } from '../height-shading.js';
import { PADDING, VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { isTakenPin, treasurePins } from '../treasure-pins.js';
import { wayInGoal } from '../ways-in.js';
import { DOORWAY, countedRoomNames } from '../room-names.js';
import { XG_CHESTS_SET, XG_CHEST_FLAGS_START } from './addresses.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import {
    XG_DISC_2_PLACES,
    XG_LATE_BEYOND,
    XG_LATE_WAYS_IN,
    XG_MENUS_ID,
    XG_WAYS_IN,
    XG_WORLD_MAP_ID,
    findXgLocationForField,
    xgLocationName,
    type XgLocationSpec,
} from './places.js';
import {
    resolveXgGlobalItemName,
    type XgFieldChest,
    type XgFieldWalkmesh,
    type XgItemNameTables,
    type XgWorldMapData,
    type XgWorldTerrainCell,
} from './walkmesh.js';

/*
 * 2D North-Up vector floorplans & World Map for Xenogears (`SLUS-00664` / `SLUS-00669`):
 * - Field walkmeshes (`sWalkMeshBundle`) and live `sFieldScriptEntity` positions share PS1 GTE
 *   world space `[vx >> 16, vy >> 16, vz >> 16]` with `+X` East and `+Z` North (verified live against
 *   the on-screen N/E/S/W compass in Field 14).
 * - Field 2D sprite yaw (`sFieldScriptEntity + 0x108`, `0..4095`: `3072` = North `0°`, `0` = East
 *   `90°`, `1024` = South `180°`, `2048` = West `270°`, verified across Field 14 walkmesh movement)
 *   maps via `xgFieldRotationToHeadingDeg` to clockwise degrees from North (`headingSign = 1`,
 *   `headingOffsetDeg = 0`).
 * - World Map (`Dir 0x24`) uses `[wx, 0, -wz]` (`wx, wz in 0..32767`, `+X` East, `-wz` North); its
 *   yaw already runs clockwise from North (`0` = North, `1024` = East), on foot and in a Gear.
 */

export const XG_HEADING_SIGN: 1 | -1 = 1;
export const XG_HEADING_OFFSET_DEG = 0;
const HYSTERESIS_MS = 220;
const MIN_LANDMARKS = 3;
/** The height difference where the app's grey stops changing: half the fields climb under 180. */
export const XG_HEIGHTS_REACH = 600;
/** A floor this far over another is a bridge: room to walk under it. */
const BRIDGE = { clearance: 80, stretch: 40 } as const;

export const XG_MAP_COLOURS = {
    floor: '#231c35',
    jumpFloor: '#342952',
    /** Round the ledges to jump to, over the ground shaded or not. */
    jumpEdge: '#a48fe0',
    walls: '#e8dff5',
    wmOcean: '#12263a',
    wmCoast: '#1f415c',
    wmLand: '#3a5944',
    wmHighland: '#635348',
    wmBorder: '#dfd3f2',
} as const;

export type XgLocationMeta = LocalManifest['locations'][string];

export interface XgNorthUpFit {
    readonly scale: number;
    readonly dx: number;
    readonly dz: number;
}

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();

export function xgFieldRotationToHeadingDeg(rot4096: number): number {
    const r = rot4096 & 0x0fff;
    return ((r * 360) / 4096 + 90) % 360;
}

export function xgWorldmapYawToHeadingDeg(yaw4096: number): number {
    return ((yaw4096 & 0x0fff) * 360) / 4096;
}

export function xgWorldmapToWorld(wx: number, wz: number): Vec3 {
    return [wx, 0, -wz];
}

export const xgPxAt = (f: XgNorthUpFit, [x, , z]: Vec3): [number, number] => [
    x * f.scale + f.dx,
    -z * f.scale + f.dz,
];

const svgAt = (f: XgNorthUpFit, v: Vec3): string => {
    const [u, w] = xgPxAt(f, v);
    return `${fmt(u)} ${fmt(w)}`;
};

export const xgAffineOf = (
    f: XgNorthUpFit,
): [number, number, number, number, number, number] => [f.scale, 0, f.dx, 0, -f.scale, f.dz];

function fitNorthUpPoints(points: readonly Vec3[]): XgNorthUpFit {
    const x = extent(
        points.map(p => p[0]),
        'x values to frame the Xenogears field room on',
    );
    const z = extent(
        points.map(p => p[2]),
        'z values to frame the Xenogears field room on',
    );
    const span = Math.max(64, x.max - x.min, z.max - z.min);
    const scale = (VIEW_WIDTH - 2 * PADDING) / span;
    const dx = VIEW_WIDTH / 2 - scale * ((x.min + x.max) / 2);
    const dz = VIEW_WIDTH / 2 + scale * ((z.min + z.max) / 2);
    return { scale, dx, dz };
}

function fitWorldBounds(minX: number, maxX: number, minZ: number, maxZ: number): XgNorthUpFit {
    const span = Math.max(64, maxX - minX, maxZ - minZ);
    const scale = (VIEW_WIDTH - 2 * PADDING) / span;
    return {
        scale,
        dx: VIEW_WIDTH / 2 - scale * ((minX + maxX) / 2),
        dz: VIEW_WIDTH / 2 + scale * ((minZ + maxZ) / 2),
    };
}

function padCalibrationLandmarks(
    fit: XgNorthUpFit,
    pins: readonly MapLandmark[],
    prefix: string,
): MapLandmark[] {
    const missing = Math.max(0, MIN_LANDMARKS - pins.filter(p => !isTakenPin(p)).length);
    if (missing === 0) return [...pins];
    const toWorld = (u: number, w: number): Vec3 => [
        Math.round((u - fit.dx) / fit.scale),
        0,
        Math.round((fit.dz - w) / fit.scale),
    ];
    const corners: Vec3[] = [
        toWorld(PADDING, PADDING),
        toWorld(VIEW_WIDTH - PADDING, PADDING),
        toWorld(PADDING, VIEW_WIDTH - PADDING),
    ];
    return [
        ...pins,
        ...corners.slice(0, missing).map(
            (world, idx): MapLandmark => ({
                id: `${prefix}_${idx}`,
                label: 'Map corner',
                world,
                kind: 'calibration',
            }),
        ),
    ];
}

function trianglePath(
    fit: XgNorthUpFit,
    vertices: readonly Vec3[],
    v0: number,
    v1: number,
    v2: number,
): string {
    const a = vertices[v0];
    const b = vertices[v1];
    const c = vertices[v2];
    if (!a || !b || !c) return '';
    return `M${svgAt(fit, a)}L${svgAt(fit, b)}L${svgAt(fit, c)}Z`;
}

/** A triangle's corners, y up; none when one is missing. */
function cornersOf(vertices: readonly Vec3[], t: XgFieldWalkmesh['triangles'][number]): GroundTriangle[] {
    const [a, b, c] = [vertices[t.v0], vertices[t.v1], vertices[t.v2]];
    return a && b && c ? [[yUp(a), yUp(b), yUp(c)]] : [];
}

function framingPoints(room: XgFieldWalkmesh): Vec3[] {
    const pts: Vec3[] = [];
    for (const tri of room.triangles) {
        if (!tri.walkable) continue;
        const a = room.vertices[tri.v0];
        const b = room.vertices[tri.v1];
        const c = room.vertices[tri.v2];
        if (a && b && c) pts.push(a, b, c);
    }
    if (pts.length === 0) {
        for (const v of room.vertices) pts.push(v);
    }
    for (const door of room.doorways) pts.push(door.position);
    for (const chest of room.chests) pts.push(chest.position);
    for (const save of room.savePoints) pts.push(save.position);
    return pts;
}

/** What of a room someone can stand on: all of it, in a scene's field with nowhere to stand. */
const walkSourceOf = (room: XgFieldWalkmesh): XgFieldWalkmesh['triangles'] =>
    room.triangles.some(t => t.walkable) ? room.triangles.filter(t => t.walkable) : room.triangles;

const groundOf = (room: XgFieldWalkmesh, tris: XgFieldWalkmesh['triangles']): GroundTriangle[] =>
    distinctTriangles(tris.flatMap(t => cornersOf(room.vertices, t)));

/** The frame a room's outline and its picture share, and its ground. */
export function xgRoomGround(room: XgFieldWalkmesh): { fit: XgNorthUpFit; ground: readonly GroundTriangle[] } {
    return { fit: fitNorthUpPoints(framingPoints(room)), ground: groundOf(room, walkSourceOf(room)) };
}

export function xgRoomToDrawing(room: XgFieldWalkmesh): {
    fit: XgNorthUpFit;
    drawing: FloorplanDrawingOutput;
    ground: readonly GroundTriangle[];
} {
    const { fit, ground } = xgRoomGround(room);
    const walkSource = walkSourceOf(room);

    const floorPaths: string[] = [];
    const jumpPaths: string[] = [];
    for (const tri of walkSource) {
        const p = trianglePath(fit, room.vertices, tri.v0, tri.v1, tri.v2);
        if (!p) continue;
        if (tri.jumpLedge) jumpPaths.push(p);
        else floorPaths.push(p);
    }

    const wallPaths = room.boundaryEdges.map(([a, b]) => `M${svgAt(fit, a)}L${svgAt(fit, b)}`);
    const at = (v: Vec3) => xgPxAt(fit, v);
    const layers: FloorplanLayer[] = [];
    if (floorPaths.length > 0) {
        layers.push({ fill: XG_MAP_COLOURS.floor, paths: floorPaths });
    }
    if (jumpPaths.length > 0) {
        layers.push({ fill: XG_MAP_COLOURS.jumpFloor, paths: jumpPaths });
    }
    const jumps = outlineOf(groundOf(room, walkSource.filter(t => t.jumpLedge)));

    return {
        fit,
        ground,
        drawing: {
            width: VIEW_WIDTH,
            height: VIEW_WIDTH,
            ...shadeRoom({
                at,
                ground,
                edges: room.groundEdges.map(([a, b]) => [yUp(a), yUp(b)]),
                bridge: BRIDGE,
                reach: XG_HEIGHTS_REACH,
                floor: layers,
                walls:
                    wallPaths.length > 0
                        ? [{ stroke: XG_MAP_COLOURS.walls, strokeWidth: 2.4, lineCap: 'round', paths: wallPaths }]
                        : [],
                over:
                    jumps.length > 0
                        ? [{ stroke: XG_MAP_COLOURS.jumpEdge, strokeWidth: 1.4, strokeOpacity: 0.6, paths: edgePaths(at, jumps) }]
                        : [],
            }),
        },
    };
}

function contentsOf(chest: XgFieldChest, itemTables?: XgItemNameTables): string | null {
    if (chest.goldAmount !== null && chest.goldAmount > 0) return `${chest.goldAmount} G`;
    return chest.itemCode === null ? null : resolveXgGlobalItemName(chest.itemCode, itemTables);
}

/**
 * What a room is, where the disc says so: it names no room. One that opens on the World Map has no word:
 * the way out is one of its doors, and its Memory Cube, where it has one, isn't all it is.
 */
function roomWord(room: XgFieldWalkmesh): string | null {
    if (room.sells !== null) return room.sells === 'shop' ? 'Shop' : 'Gear shop';
    if (room.doorways.some(d => d.destField === -1)) return null;
    return room.savePoints.length > 0 ? 'Memory Cube' : null;
}

/** A place with a map to open: the title's menus have none. */
const onMap = (place: string | undefined): string | undefined => (place === XG_MENUS_ID ? undefined : place);

/** The doors on each spot. A late one has a pin of its own, on a spot it shares too: its name waits, and the other's doesn't. */
function spotsOf<D extends DoorOnMap & { readonly lateFrom: Condition | undefined }>(doors: readonly D[]): ReturnType<typeof doorsBySpot<D>> {
    return [
        ...doorsBySpot(doors.filter(door => door.lateFrom === undefined)),
        ...doors.filter(door => door.lateFrom).map(door => ({ first: door, label: door.label, doors: [door] })),
    ];
}

function buildRoomLandmarks(
    locationId: string,
    room: XgFieldWalkmesh,
    rooms: readonly XgFieldWalkmesh[],
    ground: readonly GroundTriangle[],
    itemTables?: XgItemNameTables,
): MapLandmark[] {
    const pins: MapLandmark[] = [];

    const doors = room.doorways.map((door, idx) => {
        const destLocId =
            door.destField === -1 ? XG_WORLD_MAP_ID : findXgLocationForField(door.destField);
        const crossLocation =
            destLocId !== undefined && destLocId !== locationId && destLocId !== XG_MENUS_ID;
        const beyond = rooms.find(r => r.fieldId === door.destField);
        const word = beyond ? roomWord(beyond) : null;
        const label =
            door.destField === -1
                ? `To ${xgLocationName(XG_WORLD_MAP_ID)}`
                : crossLocation
                  ? `To ${xgLocationName(destLocId)}`
                  : word !== null
                    ? `To the ${word === 'Memory Cube' ? word : word.toLowerCase().replace('gear', 'Gear')}`
                    : DOORWAY;
        return {
            idx,
            label,
            world: onGround(ground, yUp(door.position)),
            to: crossLocation ? destLocId : undefined,
            lateFrom: crossLocation ? XG_LATE_BEYOND[destLocId] : undefined,
        };
    });
    const ways: WayOut[] = [];
    for (const { first, label, doors: behind } of spotsOf(doors)) {
        ways.push({ to: onlyPlaceBehind(behind), pin: {
            id: `f${room.fieldId}_exit_${first.idx}`,
            label,
            world: first.world,
            kind: 'exit',
            category: PIN_CATEGORIES.exits,
            ...(first.lateFrom ? { revealWhen: first.lateFrom } : {}),
        } });
    }
    append(pins, waysOpening(ways));

    room.chests.forEach((chest, idx) => {
        const treasure = treasurePins({
            id: `f${room.fieldId}_chest_${idx}`,
            /* a person or a spot that gives something is called no chest (XG-10) */
            label: chest.isChest ? 'Treasure chest' : 'Gift',
            contents: contentsOf(chest, itemTables),
            world: onGround(ground, yUp(chest.position)),
            kind: 'poi',
            category: PIN_CATEGORIES.chests,
            ...(chest.opened
                ? {
                      collectedBy: {
                          bit: {
                              set: XG_CHESTS_SET,
                              index: chest.opened.byteIndex - XG_CHEST_FLAGS_START,
                              mask: chest.opened.mask,
                          },
                      },
                  }
                : {}),
        });
        append(pins, treasure);
    });

    room.savePoints.forEach((save, idx) => {
        pins.push({
            id: `f${room.fieldId}_save_${idx}`,
            label: 'Memory Cube (Save Point)',
            world: onGround(ground, yUp(save.position)),
            kind: 'poi',
            category: PIN_CATEGORIES.save_points,
        });
    });

    return pins;
}

/** A room's drawing, its outline's and its picture's. */
export const xgDrawingId = (locationId: string, rooms: readonly XgFieldWalkmesh[], fieldId: number): string =>
    rooms.length === 1 ? locationId : `${locationId}-f${fieldId}`;

export function buildXgFieldLocationMap(
    loc: XgLocationSpec,
    rooms: readonly XgFieldWalkmesh[],
    itemTables?: XgItemNameTables,
): {
    /** worked out only when asked for: a place's pictures need the rest without them */
    drawings: () => Array<{ id: string; drawing: FloorplanDrawingOutput }>;
    location: XgLocationMeta;
} {
    if (rooms.length === 0) {
        throw new Error(`${loc.id}: no extractable Xenogears field walkmeshes found on disc`);
    }

    const names = countedRoomNames(rooms.map(roomWord));
    const built = rooms.map((room, index) => {
        const { fit, ground } = xgRoomGround(room);
        const id = xgDrawingId(loc.id, rooms, room.fieldId);
        const rawPins = buildRoomLandmarks(loc.id, room, rooms, ground, itemTables);
        return {
            layer: {
                id,
                name: rooms.length === 1 ? loc.name : `${loc.name} (${names[index] ?? ''})`,
                priority: index + 1,
                rooms: [room.fieldId],
                svg: `maps/${id}.svg`,
                affine: xgAffineOf(fit),
                headingOffsetDeg: XG_HEADING_OFFSET_DEG,
                headingSign: XG_HEADING_SIGN,
                landmarks: padCalibrationLandmarks(fit, rawPins, `f${room.fieldId}_cal`),
            },
        };
    });

    return {
        drawings: () => rooms.map(room => ({ id: xgDrawingId(loc.id, rooms, room.fieldId), drawing: xgRoomToDrawing(room).drawing })),
        location: {
            name: loc.name,
            map: {
                viewBox: [VIEW_WIDTH, VIEW_WIDTH],
                hysteresisMs: HYSTERESIS_MS,
                layers: built.map(b => b.layer),
            },
        },
    };
}

function rectPath(fit: XgNorthUpFit, x0: number, z0: number, x1: number, z1: number): string {
    return `M${svgAt(fit, [x0, 0, z0])}L${svgAt(fit, [x1, 0, z0])}L${svgAt(fit, [x1, 0, z1])}L${svgAt(fit, [x0, 0, z1])}Z`;
}

function mergeTerrainRects(
    wm: XgWorldMapData,
    target: XgWorldTerrainCell,
    fit: XgNorthUpFit,
): string[] {
    const paths: string[] = [];
    let active = new Map<string, { x0: number; x1: number; y0: number; y1: number }>();

    for (let y = 0; y < wm.rows; y++) {
        const next = new Map<string, { x0: number; x1: number; y0: number; y1: number }>();
        let x = 0;
        while (x < wm.cols) {
            if (wm.cells[y * wm.cols + x] !== target) {
                x++;
                continue;
            }
            const xStart = x;
            while (x < wm.cols && wm.cells[y * wm.cols + x] === target) x++;
            const key = `${xStart}:${x}`;
            const prev = active.get(key);
            if (prev) {
                active.delete(key);
                next.set(key, { x0: prev.x0, x1: prev.x1, y0: prev.y0, y1: y + 1 });
            } else {
                next.set(key, { x0: xStart, x1: x, y0: y, y1: y + 1 });
            }
        }
        for (const r of active.values()) {
            const wx0 = r.x0 * wm.cellStepX;
            const wx1 = r.x1 * wm.cellStepX;
            const wz0 = -(r.y1 * wm.cellStepZ);
            const wz1 = -(r.y0 * wm.cellStepZ);
            paths.push(rectPath(fit, wx0, wz0, wx1, wz1));
        }
        active = next;
    }

    for (const r of active.values()) {
        const wx0 = r.x0 * wm.cellStepX;
        const wx1 = r.x1 * wm.cellStepX;
        const wz0 = -(r.y1 * wm.cellStepZ);
        const wz1 = -(r.y0 * wm.cellStepZ);
        paths.push(rectPath(fit, wx0, wz0, wx1, wz1));
    }

    return paths;
}

/** The frame the World Map is drawn in. */
export const xgWorldFit = (wm: XgWorldMapData): XgNorthUpFit =>
    fitWorldBounds(0, wm.cols * wm.cellStepX, -wm.rows * wm.cellStepZ, 0);

export function buildXgWorldMap(wm: XgWorldMapData): {
    drawings: Array<{ id: string; drawing: FloorplanDrawingOutput }>;
    location: XgLocationMeta;
} {
    const maxW = wm.cols * wm.cellStepX;
    const maxH = wm.rows * wm.cellStepZ;
    const fit = xgWorldFit(wm);

    const oceanPaths = mergeTerrainRects(wm, 'ocean', fit);
    const coastPaths = mergeTerrainRects(wm, 'coast', fit);
    const landPaths = mergeTerrainRects(wm, 'land', fit);
    const highlandPaths = mergeTerrainRects(wm, 'highland', fit);

    const layers: FloorplanLayer[] = [];
    if (oceanPaths.length > 0) layers.push({ fill: XG_MAP_COLOURS.wmOcean, paths: oceanPaths });
    if (coastPaths.length > 0) layers.push({ fill: XG_MAP_COLOURS.wmCoast, paths: coastPaths });
    if (landPaths.length > 0) layers.push({ fill: XG_MAP_COLOURS.wmLand, paths: landPaths });
    if (highlandPaths.length > 0) {
        layers.push({ fill: XG_MAP_COLOURS.wmHighland, paths: highlandPaths });
    }
    layers.push({
        stroke: XG_MAP_COLOURS.wmBorder,
        strokeWidth: 2,
        paths: [rectPath(fit, 0, -maxH, maxW, 0)],
    });

    const ways = wm.exits.map((ex, idx) => ({
        ...ex,
        idx,
        world: xgWorldmapToWorld(ex.wx, ex.wz),
        to: onMap(findXgLocationForField(ex.destField)),
        lateFrom: XG_LATE_WAYS_IN[ex.label],
    }));
    const spots = spotsOf(ways);
    /* its pin waits for one place to be visited (XG-29), and a spot with several has none to wait for */
    const mixed = spots.find(({ doors }) => doors.some(d => d.to !== undefined && XG_DISC_2_PLACES.has(d.to)) && onlyPlaceBehind(doors) === undefined);
    guard(mixed === undefined, () => `xenogears: "${mixed?.label}" on the World Map leads to a Disc 2 place and to another`);
    const pins = waysOpening(spots.map(({ first, label, doors }): WayOut => ({
        to: onlyPlaceBehind(doors),
        pin: {
            id: `wm_exit_${first.idx}`,
            label,
            world: first.world,
            kind: 'exit',
            ...(first.isDungeon ? { category: PIN_CATEGORIES.dungeons } : { category: PIN_CATEGORIES.towns }),
            ...(first.to !== undefined && XG_DISC_2_PLACES.has(first.to) ? { area: first.to } : {}),
            ...(first.lateFrom ? { revealWhen: first.lateFrom } : {}),
            /* Next's mark goes by a way in's own name, not by the one it shares */
            ...doors.map(d => (d.to === undefined ? {} : wayInGoal(XG_WAYS_IN, d.to, d.label))).find(way => 'goal' in way),
        },
    })));

    const name = xgLocationName(XG_WORLD_MAP_ID);
    return {
        drawings: [
            {
                id: XG_WORLD_MAP_ID,
                drawing: {
                    width: VIEW_WIDTH,
                    height: VIEW_WIDTH,
                    layers,
                },
            },
        ],
        location: {
            name,
            map: {
                viewBox: [VIEW_WIDTH, VIEW_WIDTH],
                hysteresisMs: HYSTERESIS_MS,
                layers: [
                    {
                        id: XG_WORLD_MAP_ID,
                        name,
                        priority: 1,
                        rooms: [],
                        svg: `maps/${XG_WORLD_MAP_ID}.svg`,
                        affine: xgAffineOf(fit),
                        headingOffsetDeg: XG_HEADING_OFFSET_DEG,
                        headingSign: XG_HEADING_SIGN,
                        landmarks: padCalibrationLandmarks(fit, pins, 'wm_cal'),
                    },
                ],
            },
        },
    };
}
