import {
    append,
    extent,
    type Condition,
    type FloorplanDrawingOutput,
    type FloorplanLayer,
    type LocalManifest,
    type MapLandmark,
} from '@gameslate/sdk';
import { distinctTriangles, edgePaths, onGround, outlineOf, shadeRoom, yUp, type GroundTriangle } from '../height-shading.js';
import { PADDING, VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { isTakenPin, treasurePins } from '../treasure-pins.js';
import { CC_CHEST_FLAGS, CC_CHESTS_SET } from './addresses.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { locationIdForRoom, locationNameOf } from './places.js';
import type { BitState, TreasureKind } from './treasures.js';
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
/** The height difference where the app's grey stops changing: a flight of steps is about 120. */
export const CC_HEIGHTS_REACH = 1200;
/** A floor this far over another is a bridge: room to walk under it. */
const BRIDGE = { clearance: 150, stretch: 60 } as const;

export const CC_MAP_COLOURS = {
    floor: '#1a3a47',
    conditionalFloor: '#275161',
    meshGrid: '#2d5c6e',
    /** Round the floors a script switches, over the ground shaded or not. */
    conditionalEdge: '#6fb3c9',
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
    const missing = Math.max(0, MIN_LANDMARKS - pins.filter(p => !isTakenPin(p)).length);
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

/** A triangle's corners, y up; none when one is missing. */
function cornersOf(vertices: readonly Vec3[], t: RoomWalkmesh['triangles'][number]): GroundTriangle[] {
    const [a, b, c] = [vertices[t.v0], vertices[t.v1], vertices[t.v2]];
    return a && b && c ? [[yUp(a), yUp(b), yUp(c)]] : [];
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

export function roomToDrawing(room: RoomWalkmesh): {
    fit: CcNorthUpFit;
    drawing: FloorplanDrawingOutput;
    ground: readonly GroundTriangle[];
} {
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
    const at = (v: Vec3) => ccPxAt(fit, v);
    const groundOf = (tris: typeof walkSource): GroundTriangle[] =>
        distinctTriangles(tris.flatMap(t => cornersOf(room.vertices, t)));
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
    const ground = groundOf(walkSource);
    const switched = outlineOf(groundOf(walkSource.filter(t => t.conditional)));

    return {
        fit,
        ground,
        drawing: {
            width: VIEW_WIDTH,
            height: VIEW_WIDTH,
            ...shadeRoom({
                at,
                ground,
                edges: room.boundaryEdges.map(([a, b]) => [yUp(a), yUp(b)]),
                bridge: BRIDGE,
                reach: CC_HEIGHTS_REACH,
                floor: layers,
                walls:
                    wallPaths.length > 0
                        ? [{ stroke: CC_MAP_COLOURS.walls, strokeWidth: 2.6, lineCap: 'round', paths: wallPaths }]
                        : [],
                over:
                    switched.length > 0
                        ? [{ stroke: CC_MAP_COLOURS.conditionalEdge, strokeWidth: 1.6, strokeOpacity: 0.7, paths: edgePaths(at, switched) }]
                        : [],
            }),
        },
    };
}

function itemName(code: number, lootNames: CcLootNameTables): string | undefined {
    if (code >= 0x0001 && code < 0x0200) return lootNames.equipAndMats[code];
    if (code >= 0x0200 && code < 0x0400) {
        const name = lootNames.elements[code - 0x0200];
        const rule = lootNames.consumableStackRule;
        return name && rule && code >= rule.minCode && code <= rule.maxCode ? `${name} x${rule.quantity}` : name;
    }
    return code >= 0x0401 && code < 0x0440 ? lootNames.keyItems[code - 0x0400] : undefined;
}

/** The one name of all it can give (the game lists some things in two tables); none for a choice of things. */
function lootName(codes: readonly number[], lootNames?: CcLootNameTables): string | undefined {
    if (!lootNames) return undefined;
    const names = new Set(codes.map(code => itemName(code, lootNames)));
    const [name] = names;
    /* one named after a character starts with a code for their name, which the player chose: half a name is none */
    return names.size === 1 && !name?.startsWith('-') ? name : undefined;
}

/* what a pin says it is: a person or a spot that gives something is called no chest (CC-08) */
const TREASURE_PINS: Readonly<Record<TreasureKind, Pick<MapLandmark, 'label' | 'category'>>> = {
    chest: { label: 'Treasure chest', category: PIN_CATEGORIES.chests },
    thing: { label: 'Item', category: PIN_CATEGORIES.things },
    gift: { label: 'Gift', category: PIN_CATEGORIES.gifts },
};

const bitSet = ({ byteIndex, mask }: Omit<BitState, 'isSet'>): Condition => ({
    bit: { set: CC_CHESTS_SET, index: byteIndex - CC_CHEST_FLAGS.start, mask },
});

/** When a treasure is taken, and when its pin waits because the game hasn't put it there (CC-17). */
function treasureConditions({ opened, absent }: RoomChest): { collectedBy?: Condition; hiddenWhen?: Condition } {
    const taken = opened ? bitSet(opened) : undefined;
    const ways = absent.map((way): Condition[] => way.map(bit => (bit.isSet ? bitSet(bit) : { not: bitSet(bit) })));
    /* one taken stays on the Map, ticked, whatever its script asks later */
    const untaken: Condition[] = taken ? [{ not: taken }] : [];
    const hiddenWhen = ways.map((way): Condition => ({ all: [...untaken, ...way] }));
    return {
        ...(taken ? { collectedBy: taken } : {}),
        ...(hiddenWhen.length > 0 ? { hiddenWhen: { any: hiddenWhen } } : {}),
    };
}

function roomLandmarks(
    locationId: string,
    room: RoomWalkmesh,
    ground: readonly GroundTriangle[],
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
            world: onGround(ground, yUp(node.position)),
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
            world: onGround(ground, yUp(door.position)),
            kind: 'exit',
        });
    });

    for (const chest of room.chests ?? []) {
        const treasure = treasurePins({
            /* named by its entity: a place in the list would move as more are found, and take a player's own tick along */
            id: `chest_r${room.roomId}_e${chest.entityIndex}`,
            ...TREASURE_PINS[chest.kind],
            contents: lootName(chest.lootCodes, lootNames),
            world: onGround(ground, yUp(chest.position)),
            kind: 'poi',
            ...treasureConditions(chest),
        });
        append(pins, treasure);
    }

    return pins;
}

export function buildCcLocationMap(
    opts: { id: string; name: string; discNumber: 1 | 2; lootNames?: CcLootNameTables },
    rooms: readonly RoomWalkmesh[],
): { drawings: Array<{ id: string; drawing: FloorplanDrawingOutput }>; location: CcLocationMeta } {
    if (rooms.length === 0) {
        throw new Error(`${opts.id}: no extractable rooms found on disc`);
    }
    const layerIdOf = (roomId: number) =>
        rooms.length === 1 ? opts.id : `${opts.id}-r${roomId}`;

    const built = rooms.map((room, index) => {
        const { fit, drawing, ground } = roomToDrawing(room);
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
                    roomLandmarks(opts.id, room, ground, opts.discNumber, opts.lootNames),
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
