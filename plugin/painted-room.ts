import { extent, guardNotNull, type AssetOutput, type Camera, type FloorplanDrawingOutput, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import { edgePaths, outlineOf, shadeRoom, type GroundTriangle } from './height-shading.js';
import { VIEW_WIDTH, type Vec3 } from './topdown.js';

/*
 * A place seen as the game shows it: a painted picture, with the player, ways out and things placed through the
 * camera it was painted from (the layer's `camera`). Final Fantasy VII and VIII both keep a field so. A place here
 * is (x, height, y), with height up.
 *
 * `affine` is the place from above, y up the page.
 */
const FLOOR = '#1b3a4b';
const WALL = '#cfe8ef';
const WALL_WIDTH = 2.2;
const MIN_PINS = 3;
const PICTURE_QUALITY = 85;

type Row = readonly [number, number, number, number];
/** Each row gives across, down or away from a place's (x, height, y, 1). */
export interface PaintedCamera {
    readonly rows: readonly [Row, Row, Row];
    readonly zoom: number;
}
/** Where a picture's top left is, from the spot its camera looks at, and its size. */
export interface PaintedFrame {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

/** The camera as the Map's layer carries it, for a drawing `scale` times the picture. It takes a spot to the screen as the console's own does: turned, moved, then `zoom` times across and down over how far off it is. */
export function paintedCameraMatrix({ rows: [right, down, far], zoom }: PaintedCamera, { scale, left, top }: { readonly scale: number; readonly left: number; readonly top: number }): Camera {
    const across = (own: Row, start: number): Row => {
        const at = (k: 0 | 1 | 2 | 3): number => scale * (zoom * own[k] - start * far[k]);
        return [at(0), at(1), at(2), at(3)];
    };
    return [...across(right, left), ...across(down, top), ...far];
}

/** Where a camera puts a place on the drawing; null behind it. */
export function seenThrough(camera: Camera, [x, y, z]: Vec3): [number, number] | null {
    const along = (i: 0 | 4 | 8): number => camera[i] * x + (camera[i + 1] ?? 0) * y + (camera[i + 2] ?? 0) * z + (camera[i + 3] ?? 0);
    const far = along(8);
    return far > 0 ? [along(0) / far, along(4) / far] : null;
}

/** The place from above, y up the page, in a square drawing; a floor needs one though it isn't drawn by it. */
function fromAbove(points: readonly Vec3[]): { affine: MapLayer['affine']; corners: Vec3[] } {
    const along = (axis: 0 | 2): ReturnType<typeof extent> => extent(points.map(p => p[axis]), "a field's corners");
    const [x, y] = [along(0), along(2)];
    const scale = VIEW_WIDTH / Math.max(1, x.max - x.min, y.max - y.min);
    return {
        affine: [scale, 0, 0 - scale * x.min, 0, 0 - scale, scale * y.max],
        corners: [[x.min, 0, y.min], [x.max, 0, y.min], [x.min, 0, y.max]],
    };
}

export interface PaintedFloor {
    readonly layer: MapLayer;
    readonly drawing: FloorplanDrawingOutput;
}

export interface PaintedRoom extends Pick<MapLayer, 'id' | 'name' | 'rooms' | 'headingOffsetDeg' | 'headingSign'> {
    readonly camera: PaintedCamera;
    readonly frame: PaintedFrame;
    readonly ground: readonly GroundTriangle[];
    readonly pins: readonly MapLandmark[];
    /** What the ids of the corners that make up for missing pins begin with. */
    readonly corner: string;
    /** The height difference where the app's grey stops changing. */
    readonly heightsReach: number;
}

/** One place's floor, framed as its picture is: the outline of where one can walk, and its pins. */
export function paintedFloor({ camera: own, frame, ground: all, pins, corner, heightsReach, ...named }: PaintedRoom): PaintedFloor {
    const scale = VIEW_WIDTH / Math.max(frame.width, frame.height);
    const viewBox: [number, number] = [scale * frame.width, scale * frame.height];
    const camera = paintedCameraMatrix(own, { scale, left: frame.left, top: frame.top });
    /* ground behind the camera has no spot on the picture */
    const ground = all.filter(t => t.every(v => seenThrough(camera, v) !== null));
    const at = (v: Vec3): [number, number] => {
        const spot = seenThrough(camera, v);
        guardNotNull(spot, `${named.id} has ground behind its camera`);
        return spot;
    };
    const edges = outlineOf(ground);
    const tenth = (n: number): number => Math.round(n * 10) / 10;
    const outline = (t: GroundTriangle): string => `M${t.map(v => at(v).map(tenth).join(' ')).join('L')}Z`;
    const { affine, corners } = fromAbove(all.flat());
    const missing = Math.max(0, MIN_PINS - pins.length);
    return {
        layer: {
            ...named,
            priority: 1,
            svg: `maps/${named.id}.svg`,
            affine,
            viewBox,
            camera,
            landmarks: [...pins, ...corners.slice(0, missing).map((world, i): MapLandmark => ({ id: `${corner}_${i}`, label: 'Map corner', world, kind: 'calibration' }))],
        },
        drawing: {
            width: viewBox[0],
            height: viewBox[1],
            ...shadeRoom({
                at,
                ground,
                edges,
                reach: heightsReach,
                floor: ground.length > 0 ? [{ fill: FLOOR, paths: ground.map(outline) }] : [],
                walls: edges.length > 0 ? [{ stroke: WALL, strokeWidth: WALL_WIDTH, lineCap: 'round', paths: edgePaths(at, edges) }] : [],
                over: [],
            }),
        },
    };
}

export const paintedPicture = (id: string, { width, height }: PaintedFrame, pixels: Uint8Array): AssetOutput => ({
    kind: 'image', id, purpose: 'map', encoding: { format: 'webp', quality: PICTURE_QUALITY }, width, height, pixels,
});
