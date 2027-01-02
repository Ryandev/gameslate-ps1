/*
 * Draws a small 3D model as a still picture, for the games whose people and monsters have no
 * painted portrait on the disc. Flat projection, one texel a sample, no lighting: the texture's own
 * colours, as the PlayStation shows an unlit model. Pure maths, run in the sandbox on the player's
 * own files.
 */

export type Vec3 = readonly [x: number, y: number, z: number];
/** Row-major 3x3 turn, then a move. */
export interface Placement {
    readonly turn: readonly number[];
    readonly at: Vec3;
}

const FULL_TURN = 4096;

export const HOME: Placement = { turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], at: [0, 0, 0] };

export function placePoint({ turn, at }: Placement, [x, y, z]: Vec3): Vec3 {
    const row = (r: number): number => (turn[r * 3] ?? 0) * x + (turn[r * 3 + 1] ?? 0) * y + (turn[r * 3 + 2] ?? 0) * z;
    return [row(0) + at[0], row(1) + at[1], row(2) + at[2]];
}

export function multiplyTurns(a: readonly number[], b: readonly number[]): number[] {
    const out: number[] = [];
    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
            out.push((a[r * 3] ?? 0) * (b[c] ?? 0) + (a[r * 3 + 1] ?? 0) * (b[3 + c] ?? 0) + (a[r * 3 + 2] ?? 0) * (b[6 + c] ?? 0));
        }
    }
    return out;
}

/** `child`, given in `parent`'s own space, in the space `parent` is given in. */
export const placeIn = (parent: Placement, child: Placement): Placement => ({
    turn: multiplyTurns(parent.turn, child.turn),
    at: placePoint(parent, child.at),
});

/** A turn about each axis in the PlayStation's 4096ths, X first, then Y, then Z. */
export function turnXyz([x, y, z]: Vec3): number[] {
    const [cx, sx] = cosSin(x);
    const [cy, sy] = cosSin(y);
    const [cz, sz] = cosSin(z);
    return multiplyTurns(
        [cz, -sz, 0, sz, cz, 0, 0, 0, 1],
        multiplyTurns([cy, 0, sy, 0, 1, 0, -sy, 0, cy], [1, 0, 0, 0, cx, -sx, 0, sx, cx]),
    );
}

function cosSin(angle: number): [number, number] {
    const rad = (angle * 2 * Math.PI) / FULL_TURN;
    return [Math.cos(rad), Math.sin(rad)];
}

export interface ModelCorner {
    readonly point: Vec3;
    readonly u: number;
    readonly v: number;
    /** The light on this corner, red, green and blue, where the model has its own: `PLAIN` leaves the texture's colour as it is, and twice that doubles it. */
    readonly light?: Vec3;
}
export const PLAIN = 128;
export interface ModelFace {
    readonly corners: readonly [ModelCorner, ModelCorner, ModelCorner];
    /** The texture's colour (0xAABBGGRR, 0 clear) at a texel. */
    readonly texel: (u: number, v: number) => number;
}

interface Bounds {
    readonly left: number;
    readonly top: number;
    readonly scale: number;
}

const SAMPLES = 3;
const NOTHING = -Infinity;
/** Two faces nearer each other than this lie on each other: the first drawn stays, or rounding would speckle them. */
const SAME_DEPTH = 0.01;

interface Frame {
    readonly width: number;
    readonly height: number;
    readonly margin: number;
    /** How much of the model's height is in the picture, from the top: all of it unless given. */
    readonly shown?: number | undefined;
}

/**
 * The faces seen along +Z with Y down, filling a `width` x `height` picture but for `margin`
 * pixels. Only faces wound clockwise on the picture are drawn.
 */
export function renderFaces(faces: readonly ModelFace[], { width, height, margin, shown }: Frame): Uint8Array {
    const w = width * SAMPLES;
    const h = height * SAMPLES;
    const colours = new Uint32Array(w * h);
    const depths = new Float64Array(w * h).fill(NOTHING);
    const fit = fitBounds(faces, { width: w, height: h, margin: margin * SAMPLES, shown });
    for (const face of faces) drawFace(face, { colours, depths, w, h, fit });
    return shrink(colours, width, height);
}

function fitBounds(faces: readonly ModelFace[], { width, height, margin, shown = 1 }: Frame): Bounds {
    let [y0, y1] = [Infinity, -Infinity];
    for (const { corners } of faces) {
        for (const { point } of corners) [y0, y1] = [Math.min(y0, point[1]), Math.max(y1, point[1])];
    }
    if (shown < 1) y1 = y0 + (y1 - y0) * shown;
    let [x0, x1] = [Infinity, -Infinity];
    for (const { corners } of faces) {
        for (const { point } of corners) if (point[1] <= y1) [x0, x1] = [Math.min(x0, point[0]), Math.max(x1, point[0])];
    }
    if (!(x1 > x0 && y1 > y0)) throw new Error('the model has nothing to draw');
    /* a figure cut off at the waist goes on to the picture's foot */
    const foot = shown < 1 ? 0 : margin;
    const scale = Math.min((width - margin * 2) / (x1 - x0), (height - margin - foot) / (y1 - y0));
    const top = shown < 1 ? y0 - margin / scale : (y0 + y1) / 2 - height / 2 / scale;
    return { scale, left: (x0 + x1) / 2 - width / 2 / scale, top };
}

interface Canvas {
    readonly colours: Uint32Array;
    readonly depths: Float64Array;
    readonly w: number;
    readonly h: number;
    readonly fit: Bounds;
}

function drawFace({ corners, texel }: ModelFace, { colours, depths, w, h, fit }: Canvas): void {
    const [a, b, c] = corners;
    const px = (k: ModelCorner): number => (k.point[0] - fit.left) * fit.scale;
    const py = (k: ModelCorner): number => (k.point[1] - fit.top) * fit.scale;
    const [ax, ay, bx, by, cx, cy] = [px(a), py(a), px(b), py(b), px(c), py(c)];
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    /* the console leaves out a face seen from behind */
    if (area <= 0) return;
    const yEnd = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)));
    const xEnd = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx)));
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= yEnd; y++) {
        for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= xEnd; x++) {
            const [sx, sy] = [x + 0.5, y + 0.5];
            const kb = ((sx - ax) * (cy - ay) - (cx - ax) * (sy - ay)) / area;
            const kc = ((bx - ax) * (sy - ay) - (sx - ax) * (by - ay)) / area;
            const ka = 1 - kb - kc;
            if (ka < 0 || kb < 0 || kc < 0) continue;
            /* nearer is smaller z */
            const depth = -(ka * a.point[2] + kb * b.point[2] + kc * c.point[2]);
            const at = y * w + x;
            if (depth <= (depths[at] ?? NOTHING) + SAME_DEPTH) continue;
            const colour = texel(Math.floor(ka * a.u + kb * b.u + kc * c.u), Math.floor(ka * a.v + kb * b.v + kc * c.v));
            if (colour === 0) continue;
            colours[at] = a.light && b.light && c.light ? lit(colour, [a.light, b.light, c.light], [ka, kb, kc]) : colour;
            depths[at] = depth;
        }
    }
}

/** A texel under the light between three corners, by how near each one is. */
function lit(colour: number, [a, b, c]: readonly [Vec3, Vec3, Vec3], [ka, kb, kc]: Vec3): number {
    const part = (i: 0 | 1 | 2): number => Math.min(255, Math.round((((colour >>> (8 * i)) & 0xff) * (ka * a[i] + kb * b[i] + kc * c[i])) / PLAIN));
    return ((colour & 0xff000000) | (part(2) << 16) | (part(1) << 8) | part(0)) >>> 0;
}

/** One pixel from each block of samples, the clear ones thinning its alpha and not darkening it. */
function shrink(colours: Uint32Array, width: number, height: number): Uint8Array {
    const out = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            let [r, g, b, n] = [0, 0, 0, 0];
            for (let k = 0; k < SAMPLES * SAMPLES; k++) {
                const colour = colours[(y * SAMPLES + Math.floor(k / SAMPLES)) * width * SAMPLES + x * SAMPLES + (k % SAMPLES)] ?? 0;
                if (colour === 0) continue;
                r += colour & 0xff;
                g += (colour >>> 8) & 0xff;
                b += (colour >>> 16) & 0xff;
                n++;
            }
            if (n > 0) out.set([Math.round(r / n), Math.round(g / n), Math.round(b / n), Math.round((n * 255) / (SAMPLES * SAMPLES))], (y * width + x) * 4);
        }
    }
    return out;
}

export interface Picture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

const FIGURE_MARGIN = 2;

/** Models side by side, left to right, then the next row, each filling its own cell. */
export function renderFigures(models: readonly (readonly ModelFace[])[], { size, columns, turned, shown }: { size: number; columns: number; turned: number; shown?: number }): Picture {
    const rows = Math.ceil(models.length / columns);
    /* people stand taller than wide, monsters fill a square */
    const cell = { width: Math.floor((size * (rows > 1 ? 1.5 : 1)) / columns), height: Math.floor(size / rows), margin: FIGURE_MARGIN, shown };
    const [width, height] = [cell.width * columns, cell.height * rows];
    const pixels = new Uint8Array(width * height * 4);
    const view = { turn: turnXyz([0, turned, 0]), at: [0, 0, 0] } as const;
    models.forEach((faces, i) => {
        const drawn = renderFaces(
            faces.map(({ corners: [a, b, c], texel }): ModelFace => ({
                texel,
                corners: [{ ...a, point: placePoint(view, a.point) }, { ...b, point: placePoint(view, b.point) }, { ...c, point: placePoint(view, c.point) }],
            })),
            cell,
        );
        const [left, top] = [(i % columns) * cell.width, Math.floor(i / columns) * cell.height];
        for (let y = 0; y < cell.height; y++) pixels.set(drawn.subarray(y * cell.width * 4, (y + 1) * cell.width * 4), ((top + y) * width + left) * 4);
    });
    return { width, height, pixels };
}
