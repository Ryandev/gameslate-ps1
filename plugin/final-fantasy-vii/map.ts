import { extent, guardNotNull, type AssetOutput, type Camera, type FloorplanDrawingOutput, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import { edgePaths, outlineOf, shadeRoom, type GroundTriangle } from '../height-shading.js';
import { VIEW_WIDTH, type Vec3 } from '../topdown.js';
import type { Ff7Frame, Ff7Picture } from './background.js';
import { readFf7FieldFinds } from './field-finds.js';
import type { Ff7Camera, Ff7Field, FieldPoint } from './field-file.js';
import { ff7FindPins } from './find-pins.js';
import { FF7_REGISTRY_LOCATIONS, FF7_WORLD_ID, ff7IsWorldField } from './places.js';

/*
 * A field on the Map, seen as the game shows it: its painted picture, with the player, exits and notes
 * placed through the camera it was painted from (the layer's `camera`, FF7-04).
 *
 * The state's place is (x, height, y) of the game's own, so height is up. The camera takes a spot to
 * the screen as the console's own does: turned, moved, then `zoom` times across and down over how far
 * off it is, from the middle of the picture. That the picture's (0, 0) is that middle is the wiki's
 * word; only a disc can show it (README, "When the disc is there").
 *
 * `affine` is the field from above, y up the page. A facing counts from 0 down the page and against
 * the clock, 256 to a turn: worked out from how the decomp's `FieldEntityDirByVec` turns a step into
 * one, and to be seen on a run.
 */
export const FF7_HEADING_OFFSET_DEG = 180;
export const FF7_HEADING_SIGN = -1;
/** The height difference where the app's grey stops changing; to be looked at on real fields. */
const HEIGHTS_REACH = 600;
const FLOOR = '#1b3a4b';
const WALL = '#cfe8ef';
const WALL_WIDTH = 2.2;
const MIN_PINS = 3;
const PICTURE_QUALITY = 85;

/** The game's (x, y, z up) as the state gives a place. */
const placeOf = ([x, y, z]: FieldPoint): [number, number, number] => [x, z, y];

type Row = readonly [number, number, number, number];

/** The camera as the Map's layer carries it, for a drawing `scale` times the picture, its top left at (left, top). */
export function ff7CameraMatrix({ turn, move, zoom }: Ff7Camera, { scale, left, top }: { readonly scale: number; readonly left: number; readonly top: number }): Camera {
    /* the state's second number is the height, the game's third */
    const row = (i: 0 | 1 | 2): Row => [turn[i][0], turn[i][2], turn[i][1], move[i]];
    const far = row(2);
    const across = (own: Row, start: number): Row => {
        const at = (k: 0 | 1 | 2 | 3): number => scale * (zoom * own[k] - start * far[k]);
        return [at(0), at(1), at(2), at(3)];
    };
    return [...across(row(0), left), ...across(row(1), top), ...far];
}

/** Where a camera puts a place on the drawing; null behind it. */
export function seenThrough(camera: Camera, [x, y, z]: Vec3): [number, number] | null {
    const along = (i: 0 | 4 | 8): number => camera[i] * x + (camera[i + 1] ?? 0) * y + (camera[i + 2] ?? 0) * z + (camera[i + 3] ?? 0);
    const far = along(8);
    return far > 0 ? [along(0) / far, along(4) / far] : null;
}

/** Where a way out leads. The game gives a whole town one name, so a door within it can't go by the name alone. */
function wayOut(here: string, toField: number, nameOf: (field: number) => string): Pick<MapLandmark, 'label' | 'area'> {
    if (ff7IsWorldField(toField)) return { label: `To ${FF7_REGISTRY_LOCATIONS[FF7_WORLD_ID]}`, area: FF7_WORLD_ID };
    const there = nameOf(toField);
    return { label: there === here ? `Another part of ${here}` : `To ${there}`, area: `field-${toField}` };
}

function exitPins(field: number, exits: Ff7Field['exits'], nameOf: (field: number) => string): MapLandmark[] {
    return exits.map(({ slot, line: [a, b], toField }) => ({
        id: `exit_f${field}_${slot}`,
        /* its name waits until the player has been there */
        ...wayOut(nameOf(field), toField, nameOf),
        world: placeOf([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]),
        kind: 'exit',
    }));
}

/** The field from above, y up the page, in a square drawing; a floor needs one though it isn't drawn by it. */
function fromAbove(points: readonly Vec3[]): { affine: MapLayer['affine']; corners: Vec3[] } {
    const along = (axis: 0 | 2): ReturnType<typeof extent> => extent(points.map(p => p[axis]), "a field's corners");
    const [x, y] = [along(0), along(2)];
    const scale = VIEW_WIDTH / Math.max(1, x.max - x.min, y.max - y.min);
    return {
        affine: [scale, 0, 0 - scale * x.min, 0, 0 - scale, scale * y.max],
        corners: [[x.min, 0, y.min], [x.max, 0, y.min], [x.min, 0, y.max]],
    };
}

export interface Ff7Floor {
    readonly layer: MapLayer;
    readonly drawing: FloorplanDrawingOutput;
}

export const ff7PictureOutput = (number: number, { width, height, pixels }: Ff7Picture): AssetOutput => ({
    kind: 'image',
    id: `field-${number}`,
    purpose: 'map',
    encoding: { format: 'webp', quality: PICTURE_QUALITY },
    width,
    height,
    pixels,
});

/** One field's floor, framed as its picture is: the outline of where one can walk, and its pins. */
export function ff7Floor(number: number, field: Ff7Field, picture: Ff7Frame, nameOf: (field: number) => string = n => `Field ${n}`): Ff7Floor {
    const id = `field-${number}`;
    const scale = VIEW_WIDTH / Math.max(picture.width, picture.height);
    const viewBox: [number, number] = [scale * picture.width, scale * picture.height];
    const camera = ff7CameraMatrix(field.cameras[0], { scale, left: picture.left, top: picture.top });
    const all = field.triangles.map(([a, b, c]): GroundTriangle => [placeOf(a), placeOf(b), placeOf(c)]);
    /* ground behind the camera has no spot on the picture */
    const ground = all.filter(t => t.every(v => seenThrough(camera, v) !== null));
    const at = (v: Vec3): [number, number] => {
        const spot = seenThrough(camera, v);
        guardNotNull(spot, `${id} has ground behind its camera`);
        return spot;
    };
    const edges = outlineOf(ground);
    const tenth = (n: number): number => Math.round(n * 10) / 10;
    const outline = (t: GroundTriangle): string => `M${t.map(v => at(v).map(tenth).join(' ')).join('L')}Z`;
    const { affine, corners } = fromAbove(all.flat());
    const pins = [...exitPins(number, field.exits, nameOf), ...ff7FindPins(number, readFf7FieldFinds(field.script), placeOf)];
    const missing = Math.max(0, MIN_PINS - pins.length);
    return {
        layer: {
            id,
            name: nameOf(number),
            priority: 1,
            rooms: [number],
            svg: `maps/${id}.svg`,
            affine,
            viewBox,
            camera,
            headingOffsetDeg: FF7_HEADING_OFFSET_DEG,
            headingSign: FF7_HEADING_SIGN,
            landmarks: [
                ...pins,
                ...corners.slice(0, missing).map((world, i): MapLandmark => ({ id: `cal_f${number}_${i}`, label: 'Map corner', world, kind: 'calibration' })),
            ],
        },
        drawing: {
            width: viewBox[0],
            height: viewBox[1],
            ...shadeRoom({
                at,
                ground,
                edges,
                reach: HEIGHTS_REACH,
                floor: ground.length > 0 ? [{ fill: FLOOR, paths: ground.map(outline) }] : [],
                walls: edges.length > 0 ? [{ stroke: WALL, strokeWidth: WALL_WIDTH, lineCap: 'round', paths: edgePaths(at, edges) }] : [],
                over: [],
            }),
        },
    };
}
