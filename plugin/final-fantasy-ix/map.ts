import { extent, guardNotNull, type AssetOutput, type Camera, type FloorplanDrawingOutput, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import { edgePaths, outlineOf, shadeRoom, type GroundTriangle } from '../height-shading.js';
import { VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { treasurePins } from '../treasure-pins.js';
import { middleOf, onGround, type Ff9Exit, type Ff9Find, type Ff9Gift } from './finds.js';
import { FF9_ITEM_NAMES, FF9_KEY_ITEM_NAMES } from './names.js';
import { FF9_MARKS_SET, ff9FieldLocation, ff9Room, FF9_WORLD_ID } from './places.js';
import type { Ff9Camera, Ff9Frame, Ff9Row } from './scene.js';
import { PIN_CATEGORIES } from './pin-categories.js';

/*
 * A field on the Map, seen as the game shows it: its painted picture, with the player, ways out and things
 * placed through the camera it was painted from (the layer's `camera`). The state's place is (x, height, z)
 * with height up; the game's runs down, so its share of each row is turned.
 *
 * `affine` is the field from above, z up the page. The game's facing 0 is down the page and a quarter turn is
 * to the left: worked out from its own program, and to be seen on a run.
 */
export const FF9_HEADING_OFFSET_DEG = 180;
export const FF9_HEADING_SIGN = 1;
/** The height difference where the app's grey stops changing. */
const HEIGHTS_REACH = 1500;
const FLOOR = '#1b3a4b';
const WALL = '#cfe8ef';
const WALL_WIDTH = 2.2;
const MIN_PINS = 3;
/** How far out of a picture a pin may be and still belong to it, as a share of its size. */
const EDGE = 0.1;
const PICTURE_QUALITY = 85;
const FIND = 'Item';

/** The camera as the Map's layer carries it, for a drawing `scale` times the picture. */
export function ff9CameraMatrix({ rows: [right, down, away], zoom, middle }: Ff9Camera, { left, top }: Pick<Ff9Frame, 'left' | 'top'>, scale: number): Camera {
    const upright = (row: Ff9Row): Ff9Row => [row[0], 0 - row[1], row[2], row[3]];
    const [far, sides] = [upright(away), [upright(right), upright(down)] as const];
    const mixed = (own: Ff9Row, from: number): Ff9Row => {
        const at = (k: 0 | 1 | 2 | 3): number => scale * (zoom * own[k] + from * far[k]);
        return [at(0), at(1), at(2), at(3)];
    };
    return [...mixed(sides[0], middle[0] - left), ...mixed(sides[1], middle[1] - top), ...far];
}

/** Where a camera puts a place on the drawing; null behind it. */
export function seenThrough(camera: Camera, [x, y, z]: Vec3): [number, number] | null {
    const along = (i: 0 | 4 | 8): number => camera[i] * x + (camera[i + 1] ?? 0) * y + (camera[i + 2] ?? 0) * z + (camera[i + 3] ?? 0);
    const far = along(8);
    return far > 0 ? [along(0) / far, along(4) / far] : null;
}

/** How much of the ground a camera has in its picture, by the middle of each triangle. */
export function ff9GroundSeen(ground: readonly GroundTriangle[], camera: Ff9Camera, frame: Ff9Frame): number {
    const seen = ff9CameraMatrix(camera, frame, 1);
    return ground.filter(([a, b, c]) => {
        const spot = seenThrough(seen, [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
        return spot !== null && spot[0] >= 0 && spot[0] <= frame.width && spot[1] >= 0 && spot[1] <= frame.height;
    }).length;
}

/** One of the sides a field is painted from: 1 is the one shown first. */
export interface Ff9Side {
    readonly side: number;
    /** The cameras it is shown for: its own, and on the first those that show no ground. */
    readonly cameras: readonly number[];
}
/** Whether a camera has a place in its picture, or no further out of it than a way out lies. */
export function ff9Shows(camera: Ff9Camera, frame: Ff9Frame, world: Vec3): boolean {
    const spot = seenThrough(ff9CameraMatrix(camera, frame, 1), world);
    return spot !== null && [[spot[0], frame.width], [spot[1], frame.height]].every(([at = 0, size = 0]) => at >= 0 - EDGE * size && at <= (1 + EDGE) * size);
}

export interface Ff9FieldParts extends Ff9Side {
    readonly name: string;
    readonly ground: readonly GroundTriangle[];
    readonly camera: Ff9Camera;
    readonly frame: Ff9Frame;
    readonly exits: readonly Ff9Exit[];
    readonly finds: readonly Ff9Find[];
    /** Whether a pin there belongs on this side: on a field of several sides, what its picture doesn't show is left to the others. */
    readonly shows: (world: Vec3) => boolean;
}

function contentsOf({ kind, amount }: Ff9Gift): string | null {
    if (kind === 'gil') return `${amount} Gil`;
    if (kind === 'card') return 'a card';
    return (kind === 'item' ? FF9_ITEM_NAMES : FF9_KEY_ITEM_NAMES)[amount] ?? null;
}

/** Where a way out leads, named once the player has been there. The game writes "Town/Part": within a town the part says it. */
function wayOut(here: string, toField: number | null, nameOf: (field: number) => string): Pick<MapLandmark, 'label' | 'area'> {
    if (toField === null) return { label: 'To the World Map', area: FF9_WORLD_ID };
    const there = nameOf(toField);
    const [[town], [otherTown, ...part]] = [here.split('/'), there.split('/')];
    const within = part.join('/') || there;
    const label = there === here ? `Another part of ${within}` : `To ${otherTown === town ? within : there}`;
    return { label, area: ff9FieldLocation(toField) };
}

function pinsOf(number: number, { name, ground, exits, finds, shows, side }: Ff9FieldParts, nameOf: (field: number) => string): MapLandmark[] {
    const of = side === 1 ? '' : `_s${side}`;
    const ways = exits.flatMap(({ entry, stretch, toField }): MapLandmark[] => {
        const world = onGround(ground, middleOf(stretch));
        return world === null || !shows(world) ? [] : [{ id: `exit_f${number}_${entry}${of}`, ...wayOut(name, toField, nameOf), world, kind: 'exit' }];
    });
    const things = finds.flatMap(({ entry, spot: { x, z, height }, gift, mark }) => {
        const world = height === null ? onGround(ground, { x, z }) : ([x, height, z] satisfies Vec3);
        if (world === null || !shows(world)) return [];
        return treasurePins({
            id: `find_f${number}_${entry}${of}`, label: FIND, world, kind: 'poi', category: PIN_CATEGORIES.items, tint: 'yellow',
            collectedBy: { bit: { set: FF9_MARKS_SET, index: mark >> 3, mask: 1 << (mark & 7) } }, contents: contentsOf(gift),
        });
    });
    return [...ways, ...things];
}

/** The field from above, z up the page, in a square drawing; a floor needs one though it isn't drawn by it. */
function fromAbove(points: readonly Vec3[]): { affine: MapLayer['affine']; corners: Vec3[] } {
    const along = (axis: 0 | 2): ReturnType<typeof extent> => extent(points.map(p => p[axis]), 'a field’s corners');
    const [x, z] = [along(0), along(2)];
    const scale = VIEW_WIDTH / Math.max(1, x.max - x.min, z.max - z.min);
    return { affine: [scale, 0, 0 - scale * x.min, 0, 0 - scale, scale * z.max], corners: [[x.min, 0, z.min], [x.max, 0, z.min], [x.min, 0, z.max]] };
}

export interface Ff9Floor {
    readonly layer: MapLayer;
    readonly drawing: FloorplanDrawingOutput;
}

/** One field's floor, framed as its picture is: the outline of where one can walk, and its pins. */
export function ff9Floor(number: number, parts: Ff9FieldParts, nameOf: (field: number) => string): Ff9Floor {
    const { frame, side, cameras } = parts;
    const id = side === 1 ? ff9FieldLocation(number) : `${ff9FieldLocation(number)}-side-${side}`;
    const name = side === 1 ? parts.name : `${parts.name}, side ${side}`;
    const scale = VIEW_WIDTH / Math.max(frame.width, frame.height);
    const viewBox: [number, number] = [scale * frame.width, scale * frame.height];
    const camera = ff9CameraMatrix(parts.camera, frame, scale);
    /* ground behind the camera has no spot on the picture */
    const ground = parts.ground.filter(t => t.every(v => seenThrough(camera, v) !== null));
    const at = (v: Vec3): [number, number] => {
        const spot = seenThrough(camera, v);
        guardNotNull(spot, `${id} has ground behind its camera`);
        return spot;
    };
    const edges = outlineOf(ground);
    const tenth = (n: number): number => Math.round(n * 10) / 10;
    const { affine, corners } = fromAbove(parts.ground.flat());
    const pins = pinsOf(number, parts, nameOf);
    return {
        layer: {
            id, name, priority: side, rooms: cameras.map(camera => ff9Room(number, camera)), svg: `maps/${id}.svg`, affine, viewBox, camera,
            headingOffsetDeg: FF9_HEADING_OFFSET_DEG,
            headingSign: FF9_HEADING_SIGN,
            landmarks: [
                ...pins,
                ...corners.slice(0, Math.max(0, MIN_PINS - pins.length)).map((world, i): MapLandmark => ({ id: `cal_f${number}_${side}_${i}`, label: 'Map corner', world, kind: 'calibration' })),
            ],
        },
        drawing: {
            width: viewBox[0],
            height: viewBox[1],
            ...shadeRoom({
                at, ground, edges, reach: HEIGHTS_REACH,
                floor: ground.length > 0 ? [{ fill: FLOOR, paths: ground.map(t => `M${t.map(v => at(v).map(tenth).join(' ')).join('L')}Z`) }] : [],
                walls: edges.length > 0 ? [{ stroke: WALL, strokeWidth: WALL_WIDTH, lineCap: 'round', paths: edgePaths(at, edges) }] : [],
                over: [],
            }),
        },
    };
}

export const ff9PictureOutput = (id: string, { width, height }: Ff9Frame, pixels: Uint8Array): AssetOutput => ({
    kind: 'image', id, purpose: 'map', encoding: { format: 'webp', quality: PICTURE_QUALITY }, width, height, pixels,
});
