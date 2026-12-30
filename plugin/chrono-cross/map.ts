import {
    append,
    extent,
    type Camera,
    type Condition,
    type FloorplanDrawingOutput,
    type FloorplanLayer,
    type LocalManifest,
    type MapLandmark,
} from '@mabelguide/sdk';
import { doorsBySpot } from '../doors.js';
import { distinctTriangles, edgePaths, onGround, outlineOf, shadeRoom, yUp, type GroundTriangle } from '../height-shading.js';
import { PADDING, VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { isTakenPin, treasurePins } from '../treasure-pins.js';
import { wayInGoal } from '../ways-in.js';
import { DOORWAY, countedRoomNames } from '../room-names.js';
import { CC_CHEST_FLAGS, CC_CHESTS_SET } from './addresses.js';
import { cameraMatrix, throughCamera, type CcCamera, type CcFrame, type CcView } from './backdrop.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { CC_JOINED_PLACES, CC_MAP_LOCATIONS, CC_ONE_WAY_DOORS, CC_WAYS_IN, locationIdForRoom, locationNameOf, type CcWorld } from './places.js';
import type { BitState, TreasureKind } from './treasures.js';
import type { RoomChest, RoomWalkmesh } from './walkmesh.js';

/*
 * Walkmesh floorplans for Chrono Cross:
 * - One `per_room` layer per Field / World-Map room (`rooms: [roomId]`). A painted room's outline is
 *   drawn on its own picture, through the camera it was painted for (`throughRoomCamera`, CC-18),
 *   and the layer carries that camera, so the app places the player, residents, pins and notes
 *   there itself. All of those stay in the room's own units.
 * - `affine` is the room seen from above, North-up, and so is a room with no picture:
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
const OUT_OF_FRAME = 10_000;
/** A floor this far over another is a bridge: room to walk under it. */
const BRIDGE = { clearance: 150, stretch: 60 } as const;
/** The same where the ground is in a picture's pixels, not the room's units. */
const BRIDGE_ON_PICTURE = { clearance: 150, stretch: 8 } as const;

export const CC_MAP_COLOURS = {
    floor: '#1a3a47',
    conditionalFloor: '#275161',
    /** Round the floors a script switches, over the ground shaded or not. */
    conditionalEdge: '#6fb3c9',
    walls: '#d9eef2',
} as const;

type LocationMeta = LocalManifest['locations'][string];
type MapMeta = NonNullable<LocationMeta['map']>;
/** A place as the map build writes it: always with a map. */
type CcLocationMeta = LocationMeta & { readonly map: MapMeta };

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

function fitCcNorthUp(points: readonly Vec3[], width = VIEW_WIDTH, height = VIEW_WIDTH): CcNorthUpFit {
    const x = extent(
        points.map(p => p[0]),
        'x values to frame the Chrono Cross room on',
    );
    const z = extent(
        points.map(p => p[2]),
        'z values to frame the Chrono Cross room on',
    );
    const scale = Math.min((width - 2 * PADDING) / Math.max(1, x.max - x.min), (height - 2 * PADDING) / Math.max(1, z.max - z.min));
    const dx = width / 2 - scale * ((x.min + x.max) / 2);
    const dz = height / 2 + scale * ((z.min + z.max) / 2);
    return { scale, dx, dz, width, height };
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

/** A room as its camera sees it: x and z are the backdrop's own pixels (z up), the heights stay the room's. */
interface SeenRoom {
    readonly room: RoomWalkmesh;
    readonly fit: CcNorthUpFit;
    readonly camera: Camera;
}

/** The room placed on its own picture (CC-18). A spot behind the camera is put far out of the frame. */
function throughRoomCamera(room: RoomWalkmesh, camera: CcCamera, frame: CcFrame): SeenRoom {
    const place = ([x, y, z]: Vec3): Vec3 => {
        const at = throughCamera(camera, [x, y, z]);
        return at ? [at[0], y, -at[1]] : [-OUT_OF_FRAME, y, OUT_OF_FRAME];
    };
    const inFrame = (v: Vec3 | undefined): boolean => v !== undefined && throughCamera(camera, v) !== null;
    const scale = VIEW_WIDTH / Math.max(frame.width, frame.height);
    const [left, top] = [0 - scale * frame.left, 0 - scale * frame.top];
    return {
        room: {
            ...room,
            vertices: room.vertices.map(place),
            triangles: room.triangles.filter(t => [t.v0, t.v1, t.v2].every(v => inFrame(room.vertices[v]))),
            boundaryEdges: room.boundaryEdges.filter(([p, q]) => inFrame(p) && inFrame(q)).map(([p, q]) => [place(p), place(q)]),
        },
        fit: { scale, dx: left, dz: top, width: scale * frame.width, height: scale * frame.height },
        camera: cameraMatrix(camera, { scale, left, top }),
    };
}

const walkedOf = (room: RoomWalkmesh): RoomWalkmesh['triangles'] =>
    room.triangles.some(t => t.walkable) ? room.triangles.filter(t => t.walkable) : room.triangles;

const groundOf = (room: RoomWalkmesh, tris: RoomWalkmesh['triangles'] = walkedOf(room)): GroundTriangle[] =>
    distinctTriangles(tris.flatMap(t => cornersOf(room.vertices, t)));

export function roomToDrawing(room: RoomWalkmesh, onPicture?: CcNorthUpFit): {
    fit: CcNorthUpFit;
    drawing: FloorplanDrawingOutput;
} {
    const fit = onPicture ?? fitCcNorthUp(framingPointsOf(room));
    const walkSource = walkedOf(room);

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
    const layers: FloorplanLayer[] = [];
    if (mainFloorPaths.length > 0) {
        layers.push({ fill: CC_MAP_COLOURS.floor, paths: mainFloorPaths });
    }
    if (conditionalPaths.length > 0) {
        layers.push({ fill: CC_MAP_COLOURS.conditionalFloor, paths: conditionalPaths });
    }
    const ground = groundOf(room);
    const switched = outlineOf(groundOf(room, walkSource.filter(t => t.conditional)));

    return {
        fit,
        drawing: {
            width: fit.width,
            height: fit.height,
            ...shadeRoom({
                at,
                ground,
                edges: room.boundaryEdges.map(([a, b]) => [yUp(a), yUp(b)]),
                bridge: onPicture ? BRIDGE_ON_PICTURE : BRIDGE,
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

const WORLD_OF_MAP: Readonly<Record<string, CcWorld>> = { 'world-map-home': 'home', 'world-map-another': 'another' };

/** What a pin of a world's map adds as the way in to a place: Next's mark, when Next is a step there (NEXT-01). */
function wayInOn(locationId: string, label: string): Pick<MapLandmark, 'goal'> {
    const world = WORLD_OF_MAP[locationId];
    if (world === undefined) return {};
    const ways = CC_WAYS_IN[world];
    const placeId = Object.keys(ways).find(id => ways[id] === label);
    return placeId === undefined ? {} : wayInGoal(ways, placeId, label, world);
}

/** The World Map's own rooms: the main island up close, walked, and all the islands, sailed. */
const WORLD_MAP_VIEWS: ReadonlyMap<number, string> = new Map([[250, 'Sea'], [251, 'Sea'], [252, 'Land'], [253, 'Land']]);
const WORLD_MAP = 'World Map';

/** Whether a door may name the place behind it: on a World Map or out to one, or where a door leads back (CC-34). */
const isNamedFrom = (locationId: string, dest: string): boolean =>
    dest in WORLD_OF_MAP ||
    (locationId in WORLD_OF_MAP && CC_MAP_LOCATIONS.some(l => l.id === dest)) ||
    CC_JOINED_PLACES.some(pair => pair.includes(locationId) && pair.includes(dest)) ||
    CC_ONE_WAY_DOORS.some(([from, to]) => from === locationId && to === dest);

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
            ...wayInOn(locationId, node.label),
        });
    }

    const doors = room.doorways.flatMap((door, idx) => {
        if (coveredWorldCoords.has(`${door.position[0]}:${door.position[2]}`)) return [];
        const destLocId = locationIdForRoom(door.destRoom, discNumber);
        const label =
            destLocId !== null && destLocId !== locationId && isNamedFrom(locationId, destLocId)
                ? `To ${locationNameOf(destLocId)}`
                : WORLD_MAP_VIEWS.has(door.destRoom)
                  ? `To ${WORLD_MAP}`
                  : DOORWAY;
        return [{ idx, label, world: onGround(ground, yUp(door.position)) }];
    });
    for (const { first, label, doors: behind } of doorsBySpot(doors)) {
        pins.push({
            id: `exit_r${room.roomId}_${first.idx}`,
            label,
            world: first.world,
            kind: 'exit',
            /* Next's mark goes by a door's own name, not by the one it shares */
            ...behind.map(d => wayInOn(locationId, d.label)).find(way => way.goal),
        });
    }

    for (const chest of room.chests ?? []) {
        const treasure = treasurePins({
            /* named by its entity: a place in the list would move as more are found, and take a player's own tick along */
            id: `chest_r${room.roomId}_e${chest.entityIndex}`,
            ...TREASURE_PINS[chest.kind],
            contents: lootName(chest.lootCodes, lootNames),
            /* a thing on a shelf or a ledge stays at the game's own height, whatever floor is under it (CC-21) */
            world: chest.heightKnown ? yUp(chest.position) : onGround(ground, yUp(chest.position)),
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
    /** how each room's camera sees it; one without a picture is drawn from above */
    viewOf: (roomId: number) => CcView | null = () => null,
): { drawings: Array<{ id: string; drawing: FloorplanDrawingOutput }>; location: CcLocationMeta } {
    if (rooms.length === 0) {
        throw new Error(`${opts.id}: no extractable rooms found on disc`);
    }
    const layerIdOf = (roomId: number) =>
        rooms.length === 1 ? opts.id : `${opts.id}-r${roomId}`;

    const counted = countedRoomNames(rooms.filter(r => !WORLD_MAP_VIEWS.has(r.roomId)).map(() => null));
    const built = rooms.map((room, index) => {
        const worldView = WORLD_MAP_VIEWS.get(room.roomId);
        const name = worldView === undefined ? `${opts.name} (${counted.shift() ?? ''})` : `${WORLD_MAP} (${worldView})`;
        const view = viewOf(room.roomId);
        const seen = view?.frame ? throughRoomCamera(room, view.camera, view.frame) : null;
        const { drawing } = seen ? roomToDrawing(seen.room, seen.fit) : roomToDrawing(room);
        const fit = fitCcNorthUp(framingPointsOf(room), drawing.width, drawing.height);
        const pins = roomLandmarks(opts.id, room, groundOf(room), opts.discNumber, opts.lootNames);
        const id = layerIdOf(room.roomId);
        return {
            id,
            drawing,
            layer: {
                id,
                name: rooms.length === 1 ? opts.name : name,
                priority: index + 1,
                rooms: [room.roomId],
                svg: `maps/${id}.svg`,
                affine: ccAffineOf(fit),
                /* the picture's own shape, so a door past the painted edge is held at the edge and not in a band beside it */
                ...(seen ? { camera: seen.camera, viewBox: [seen.fit.width, seen.fit.height] satisfies [number, number] } : {}),
                headingOffsetDeg: CC_HEADING_OFFSET_DEG,
                headingSign: CC_HEADING_SIGN,
                landmarks: padCcLandmarks(
                    fit,
                    pins,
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
