import type { AssetOutput, FloorplanDrawingOutput, MapLandmark } from '@mabelguide/sdk';
import { VIEW_WIDTH, type Vec3 } from './topdown.js';

/*
 * A map that a game itself lays out in squares, seen from above: its picture a pixel for a pixel, and the outline of its
 * cells. The state's place is (x, 0, y) in those cells, so a layer only makes it larger.
 */
const WALL = '#e6d9b8';
const WALL_WIDTH = 2.2;
const MIN_PINS = 3;
/** A small screen's pixels are drawn double, so the app's own smoothing keeps their edges. */
const DOUBLED_UP_TO_PX = 640;

export interface TilePicture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}
export interface Frame {
    readonly scale: number;
    readonly viewBox: [number, number];
}
export const frameOf = (width: number, height: number): Frame => {
    const scale = VIEW_WIDTH / Math.max(width, height);
    return { scale, viewBox: [width * scale, height * scale] };
};
const tenth = (n: number): number => Math.round(n * 10) / 10;

/** The cells that are 1, as one drawing: each row's runs filled, and a line wherever one ends. */
export function outlineOf(cells: Uint8Array, width: number, height: number, scale: number): { fill: string[]; edges: string[] } {
    const isIn = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height && cells[y * width + x] === 1;
    const point = (x: number, y: number): string => `${tenth(x * scale)} ${tenth(y * scale)}`;
    /** The stretches of a line of `count` where `test` holds. */
    const runs = (count: number, test: (i: number) => boolean): [number, number][] => {
        const found: [number, number][] = [];
        for (let i = 0, from = -1; i <= count; i++) {
            const holds = i < count && test(i);
            if (holds && from < 0) from = i;
            if (!holds && from >= 0) {
                found.push([from, i]);
                from = -1;
            }
        }
        return found;
    };
    const rows = Array.from({ length: height + 1 }, (_, y) => y);
    const columns = Array.from({ length: width + 1 }, (_, x) => x);
    return {
        fill: rows.flatMap(y => runs(width, x => isIn(x, y)).map(([from, to]) => `M${point(from, y)}L${point(to, y)}L${point(to, y + 1)}L${point(from, y + 1)}Z`)),
        edges: [
            ...rows.flatMap(y => runs(width, x => isIn(x, y) !== isIn(x, y - 1)).map(([from, to]) => `M${point(from, y)}L${point(to, y)}`)),
            ...columns.flatMap(x => runs(height, y => isIn(x, y) !== isIn(x - 1, y)).map(([from, to]) => `M${point(x, from)}L${point(x, to)}`)),
        ],
    };
}

export function drawingOf(cells: Uint8Array, width: number, height: number, { scale, viewBox }: Frame, fill: string): FloorplanDrawingOutput {
    const outline = outlineOf(cells, width, height, scale);
    const isEmpty = outline.fill.length === 0;
    return {
        width: viewBox[0], height: viewBox[1],
        layers: isEmpty ? [{ stroke: WALL, strokeWidth: WALL_WIDTH, paths: [`M0 0L${viewBox[0]} 0L${viewBox[0]} ${viewBox[1]}L0 ${viewBox[1]}Z`] }]
            : [{ fill, paths: outline.fill }, { stroke: WALL, strokeWidth: WALL_WIDTH, lineCap: 'round', paths: outline.edges }],
    };
}

export const cornersFor = (id: string, pins: readonly MapLandmark[], width: number, height: number): MapLandmark[] => {
    const corners: Vec3[] = [[0, 0, 0], [width, 0, 0], [0, 0, height]];
    return corners.slice(0, Math.max(0, MIN_PINS - pins.length)).map((world, i): MapLandmark => ({ id: `cal_${id}_${i}`, label: 'Map corner', world, kind: 'calibration' }));
};

export function tilePictureOutput(id: string, picture: TilePicture): AssetOutput {
    const { width, height, pixels } = Math.max(picture.width, picture.height) <= DOUBLED_UP_TO_PX ? doubled(picture) : picture;
    return { kind: 'image', id, purpose: 'map', encoding: { format: 'webp', lossless: true }, width, height, pixels };
}

function doubled({ width, height, pixels }: TilePicture): TilePicture {
    const from = new Uint32Array(pixels.buffer, pixels.byteOffset, width * height);
    const to = new Uint32Array(4 * width * height);
    for (let y = 0; y < 2 * height; y++) for (let x = 0; x < 2 * width; x++) to[y * 2 * width + x] = from[(y >> 1) * width + (x >> 1)] ?? 0;
    return { width: 2 * width, height: 2 * height, pixels: new Uint8Array(to.buffer) };
}
