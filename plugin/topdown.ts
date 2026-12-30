import { extent, type MapLandmark } from '@mabelguide/sdk';

/*
 * Top-down 2D map projection shared by PSX field/walkmesh extractors: world x runs right and z
 * down, scaled uniformly to fit a VIEW_WIDTH square with PADDING, and `affineOf` produces the
 * exact 2x3 transform that maps world (x, z) onto the drawn path coordinates.
 */

export type Vec3 = [number, number, number];

export const VIEW_WIDTH = 1000;
export const PADDING = 24;
const MIN_LANDMARKS = 3;

export interface TopDownFit {
    scale: number;
    dx: number;
    dz: number;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    width: number;
    height: number;
}

/** Uniformly centres and scales 3D points (x, y, z) onto a top-down (x, z) square of VIEW_WIDTH. */
export function fitTopDownSquare(points: readonly Vec3[]): TopDownFit {
    const x = extent(
        points.map(p => p[0]),
        'x values to frame the drawing on',
    );
    const z = extent(
        points.map(p => p[2]),
        'z values to frame the drawing on',
    );
    const span = Math.max(1, x.max - x.min, z.max - z.min);
    const scale = (VIEW_WIDTH - 2 * PADDING) / span;
    const dx = VIEW_WIDTH / 2 - scale * ((x.min + x.max) / 2);
    const dz = VIEW_WIDTH / 2 - scale * ((z.min + z.max) / 2);
    return {
        scale,
        dx,
        dz,
        minX: x.min,
        maxX: x.max,
        minZ: z.min,
        maxZ: z.max,
        width: VIEW_WIDTH,
        height: VIEW_WIDTH,
    };
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

export const pxAt = (f: TopDownFit, v: Vec3): [number, number] => [
    v[0] * f.scale + f.dx,
    v[2] * f.scale + f.dz,
];

export const svgAt = (f: TopDownFit, v: Vec3): string => {
    const [u, w] = pxAt(f, v);
    return `${fmt(u)} ${fmt(w)}`;
};

export const affineOf = (f: TopDownFit): [number, number, number, number, number, number] => [
    f.scale,
    0,
    f.dx,
    0,
    f.scale,
    f.dz,
];

/** Pads a layer's pins to the schema's 3-landmark minimum with calibration corners. */
export function padWithCalibration(
    f: TopDownFit,
    pins: readonly MapLandmark[],
    prefix = 'ref_corner',
): MapLandmark[] {
    const missing = Math.max(0, MIN_LANDMARKS - pins.length);
    if (missing === 0) return [...pins];
    const toWorld = (u: number, w: number): Vec3 => [(u - f.dx) / f.scale, 0, (w - f.dz) / f.scale];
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
