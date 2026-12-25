import { heightAt } from '../height-shading.js';
import { psxBlend, VRAM_W, type PsxVram } from '../psx-gpu.js';
import { VIEW_WIDTH, type Vec3 } from '../topdown.js';
import type { VsGround } from './ground.js';
import type { VsNorthUpFit } from './map.js';
import type { MeshCorner, MeshFace } from './mesh.js';

/*
 * VS-14: a room seen from straight above, in the frame its floorplan has. Faces whose backs are up
 * are the ceiling's, as the game's own camera culls them; what stands over the ground is cut away, and so
 * is what lies past its edge. No line is drawn: the Map has the outline's own, in the same frame.
 * It runs in the core's sandbox, an interpreter: a row of pixels is stepped along, never asked for
 * one by one, and everything about the ground is worked out by the game's own cells of 32 units.
 */
/** A picture's pixels a side. */
const SIZE = 1000;
/** How far over the ground is still drawn, in the game's units: a step, a crate, a table. */
export const VS_HEAD_ROOM = 160;

export interface PaintedRoom {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

/* the light where the game has none, how much of its own is kept and added, and how much of its colour stays */
const DARKEST = 0.33;
const KEPT = 0.4;
const RAISED = 0.54;
const TINT = 0.6;

/** The game's light at a corner, raised most where there is least: near black in a mine, it would show no ground at all. */
function litAt({ rgb: [r, g, b] }: MeshCorner): Vec3 {
    const light: Vec3 = [r / 128, g / 128, b / 128];
    const bright = Math.max(0.02, light[0] * 0.3 + light[1] * 0.5 + light[2] * 0.2);
    /* a light of 128, the console's plain one, leaves a texture as it is: raised too, a bright floor or the forest's pale mist would drown the pins */
    const wanted = Math.min(Math.max(1, bright), bright * KEPT + DARKEST + RAISED * Math.sqrt(bright));
    const tinted = (c: number): number => wanted * (1 - TINT + (TINT * c) / bright);
    return [tinted(light[0]), tinted(light[1]), tinted(light[2])];
}

const CELL = 32;
const LEDGE = 64;
/* what can't be walked on, a pillar or the foot of a wall, is dark: where the ground ends is plain with no line drawn */
const SCENERY = 0.35;
/** How many cells past the ground's edge are drawn: the foot of a wall, and a pillar's top. */
const REACH = 2;
/** Ground the game draws nothing on, or only black: the bottom of a pit. */
const PIT_PIXEL = [38, 41, 54, 255] as const;

/** The room's cells over the whole frame: the ground's height in each, and the nearest ground's in those just past its edge. */
class Cells {
    readonly at: Float32Array;
    readonly near: Float32Array;
    private readonly x0: number;
    private readonly z0: number;
    readonly cols: number;
    readonly rows: number;
    /** each pixel's column, and row times the columns */
    readonly colOf: Int32Array;
    readonly rowOf: Int32Array;

    constructor(readonly fit: VsNorthUpFit, readonly k: number, size: number, { triangles }: VsGround) {
        this.x0 = Math.floor(-fit.dx / fit.scale / CELL);
        this.z0 = Math.floor((fit.dz - VIEW_WIDTH) / fit.scale / CELL);
        this.cols = Math.floor((VIEW_WIDTH - fit.dx) / fit.scale / CELL) - this.x0 + 1;
        this.rows = Math.floor(fit.dz / fit.scale / CELL) - this.z0 + 1;
        const unit = 1 / (fit.scale * k);
        this.colOf = Int32Array.from({ length: size }, (_, x) => Math.floor(((x + 0.5) * unit - fit.dx / fit.scale) / CELL) - this.x0);
        this.rowOf = Int32Array.from({ length: size }, (_, y) => (Math.floor((fit.dz / fit.scale - (y + 0.5) * unit) / CELL) - this.z0) * this.cols);
        this.at = new Float32Array(this.cols * this.rows).fill(NaN);
        for (const t of triangles) {
            const [a, b, c] = t;
            const cell = (v: number): number => Math.floor(v / CELL);
            const [fromX, toX] = [cell(Math.min(a[0], b[0], c[0])), cell(Math.max(a[0], b[0], c[0]) - 1)];
            const [fromZ, toZ] = [cell(Math.min(a[2], b[2], c[2])), cell(Math.max(a[2], b[2], c[2]) - 1)];
            for (let z = fromZ; z <= toZ; z++)
                for (let x = fromX; x <= toX; x++) {
                    const h = heightAt(t, (x + 0.5) * CELL, (z + 0.5) * CELL);
                    if (h !== null) this.at[(z - this.z0) * this.cols + x - this.x0] = h;
                }
        }
        this.near = Float32Array.from(this.at);
        let edge = [...this.at.keys()].filter(i => !Number.isNaN(this.at[i] ?? NaN));
        for (let ring = 0; ring < REACH; ring++) edge = edge.flatMap(i => this.beside(i).filter(j => this.reach(j, i)));
    }

    /** the cells beside one, corners too */
    private beside(i: number): number[] {
        const [col, row] = [i % this.cols, Math.floor(i / this.cols)];
        const out: number[] = [];
        for (let z = Math.max(0, row - 1); z <= Math.min(this.rows - 1, row + 1); z++)
            for (let x = Math.max(0, col - 1); x <= Math.min(this.cols - 1, col + 1); x++) if (x !== col || z !== row) out.push(z * this.cols + x);
        return out;
    }

    private reach(to: number, from: number): boolean {
        if (!Number.isNaN(this.near[to] ?? 0)) return false;
        this.near[to] = this.near[from] ?? 0;
        return true;
    }

    /** the pixel where a cell's west and north side are: a column's, or a row's */
    left = (col: number): number => ((col + this.x0) * CELL * this.fit.scale + this.fit.dx) * this.k;
    top = (row: number): number => (this.fit.dz - (row + this.z0 + 1) * CELL * this.fit.scale) * this.k;
}

interface Point {
    readonly x: number;
    readonly y: number;
    readonly values: readonly number[];
}

/** Each row of a triangle, and its first and last pixel whose middles are inside. */
function eachRow(a: Point, b: Point, c: Point, n: number, visit: (y: number, fromX: number, toX: number) => void): void {
    const fromY = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - 0.5));
    const toY = Math.min(n - 1, Math.floor(Math.max(a.y, b.y, c.y) - 0.5));
    for (let y = fromY; y <= toY; y++) {
        let [left, right] = [Infinity, -Infinity];
        const at = y + 0.5;
        const side = (p: Point, q: Point): void => {
            if (p.y === q.y || at < Math.min(p.y, q.y) || at > Math.max(p.y, q.y)) return;
            const x = p.x + ((at - p.y) / (q.y - p.y)) * (q.x - p.x);
            if (x < left) left = x;
            if (x > right) right = x;
        };
        side(a, b);
        side(b, c);
        side(c, a);
        const [fromX, toX] = [Math.max(0, Math.ceil(left - 0.5)), Math.min(n - 1, Math.floor(right - 0.5))];
        if (fromX <= toX) visit(y, fromX, toX);
    }
}

export function paintRoom(fit: VsNorthUpFit, faces: readonly MeshFace[], vram: PsxVram, ground: VsGround): PaintedRoom {
    const n = SIZE;
    const k = n / VIEW_WIDTH;
    const cells = new Cells(fit, k, n, ground);
    const { near, colOf, rowOf } = cells;
    const limit = near.map(h => h + VS_HEAD_ROOM);
    const highest = limit.reduce((a, b) => (b > a ? b : a), -Infinity);
    const depth = new Float32Array(n * n).fill(-Infinity);
    const pixels = new Uint8Array(n * n * 4);
    const pointOf = (c: MeshCorner): Point => ({
        x: (c.at[0] * fit.scale + fit.dx) * k,
        y: (fit.dz - c.at[2] * fit.scale) * k,
        values: [c.at[1], c.u, c.v, ...litAt(c)],
    });

    const triangle = (face: MeshFace, a: Point, b: Point, c: Point): void => {
        const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
        /* wound the other way round as seen from above: its back */
        if (area <= 0) return;
        const [dx, dy, base]: [number[], number[], number[]] = [[], [], []];
        a.values.forEach((from, i) => {
            const [p, q] = [(b.values[i] ?? 0) - from, (c.values[i] ?? 0) - from];
            const across = (p * (c.y - a.y) - q * (b.y - a.y)) / area;
            const down = (q * (b.x - a.x) - p * (c.x - a.x)) / area;
            dx.push(across);
            dy.push(down);
            base.push(from + across * (0.5 - a.x) + down * (0.5 - a.y));
        });
        const [hx = 0, ux = 0, vx = 0, rx = 0, gx = 0, bx = 0] = dx;
        const page = ((face.page & 16) << 4) * VRAM_W + (face.page & 15) * 64;
        const mixing = (face.page >> 5) & 3;
        const clut = (face.clut >> 6) * VRAM_W + (face.clut & 63) * 16;
        eachRow(a, b, c, n, (y, fromX, toX) => {
            const start = (i: number): number => (base[i] ?? 0) + (dy[i] ?? 0) * y + (dx[i] ?? 0) * fromX;
            let [h, u, v, r, g, l] = [start(0), start(1), start(2), start(3), start(4), start(5)];
            const row = rowOf[y] ?? 0;
            for (let x = fromX, i = y * n + fromX; x <= toX; x++, i++) {
                if (h > (depth[i] ?? 0) && h <= (limit[row + (colOf[x] ?? 0)] ?? 0)) {
                    const word = vram[page + (v & 255) * VRAM_W + ((u & 255) >> 2)] ?? 0;
                    const texel = vram[clut + ((word >> ((u & 3) << 2)) & 15)] ?? 0;
                    if (texel !== 0) {
                        const e = i << 2;
                        const [red, green, blue] = [(texel & 31) * 8.2 * r, ((texel >> 5) & 31) * 8.2 * g, ((texel >> 10) & 31) * 8.2 * l];
                        if (face.seeThrough && texel & 0x8000 && pixels[e + 3] !== 0) {
                            pixels[e] = Math.min(255, psxBlend(mixing, pixels[e] ?? 0, red));
                            pixels[e + 1] = Math.min(255, psxBlend(mixing, pixels[e + 1] ?? 0, green));
                            pixels[e + 2] = Math.min(255, psxBlend(mixing, pixels[e + 2] ?? 0, blue));
                        } else {
                            pixels[e] = red > 255 ? 255 : red;
                            pixels[e + 1] = green > 255 ? 255 : green;
                            pixels[e + 2] = blue > 255 ? 255 : blue;
                        }
                        pixels[e + 3] = 255;
                        depth[i] = h;
                    }
                }
                h += hx;
                u += ux;
                v += vx;
                r += rx;
                g += gx;
                l += bx;
            }
        });
    };

    const low = (f: MeshFace): number => f.corners.reduce((y, c) => Math.min(y, c.at[1]), Infinity);
    /* the highest first, so what it covers is never coloured; then what can be seen through, over that, the lowest first */
    const inOrder = faces
        .filter(face => !face.shared)
        .map(face => ({ face, y: low(face) }))
        .filter(({ y }) => y <= highest)
        .sort((p, q) => Number(p.face.seeThrough) - Number(q.face.seeThrough) || (p.face.seeThrough ? p.y - q.y : q.y - p.y));
    for (const { face } of inOrder) {
        const [a, b, c, d] = face.corners.map(pointOf);
        if (a && b && c) triangle(face, a, b, c);
        if (b && c && d) triangle(face, c, b, d);
    }
    const walkable = groundPixels(ground, ([x, , z]) => ({ x: (x * fit.scale + fit.dx) * k, y: (fit.dz - z * fit.scale) * k, values: [] }), n);
    finishGround(walkable, pixels);
    shade(cells, pixels, n);
    return { width: n, height: n, pixels };
}

/** 1 where the outline has ground, to the pixel: a slanting wall cuts a cell in two. */
function groundPixels({ triangles }: VsGround, pointOf: (at: Vec3) => Point, n: number): Uint8Array {
    const walkable = new Uint8Array(n * n);
    for (const [a, b, c] of triangles) eachRow(pointOf(a), pointOf(b), pointOf(c), n, (y, fromX, toX) => walkable.fill(1, y * n + fromX, y * n + toX + 1));
    return walkable;
}

/** Where there's ground there is something to see, a dark tint for a pit, never a hole in the page or plain black; past it, all stands back. */
function finishGround(walkable: Uint8Array, pixels: Uint8Array): void {
    for (let i = 0, e = 0; i < walkable.length; i++, e += 4) {
        if (walkable[i] === 0) dim(pixels, e, SCENERY);
        else if (pixels[e + 3] === 0 || (pixels[e] === 0 && pixels[e + 1] === 0 && pixels[e + 2] === 0)) pixels.set(PIT_PIXEL, e);
    }
}

/** The first pixel whose middle is past a line. */
const edgeOf = (v: number, n: number): number => Math.max(0, Math.min(n, Math.ceil(v - 0.5)));

function dim(pixels: Uint8Array, e: number, by: number): void {
    for (let j = e; j < e + 3; j++) pixels[j] = (pixels[j] ?? 0) * by;
}

/** A shadow on the low side of every ledge, longer the bigger the drop: height, wherever the player is. */
function shade(cells: Cells, pixels: Uint8Array, n: number): void {
    const { at, cols, rows } = cells;
    const wide = CELL * cells.fit.scale * cells.k;
    for (let i = 0; i < at.length; i++) {
        const [col, row] = [i % cols, Math.floor(i / cols)];
        const high = at[i] ?? NaN;
        if (Number.isNaN(high)) continue;
        const box: Box = { left: edgeOf(cells.left(col), n), right: edgeOf(cells.left(col + 1), n), top: edgeOf(cells.top(row), n), bottom: edgeOf(cells.top(row - 1), n) };
        const toward = (dx: number, dz: number): void => {
            if (col + dx < 0 || col + dx >= cols || row + dz < 0 || row + dz >= rows) return;
            const drop = high - (at[i + dx + dz * cols] ?? NaN);
            if (drop >= LEDGE) ledge(pixels, n, box, { dx, dy: 0 - dz, reach: Math.round(wide * Math.min(1, 0.35 + drop / 512)) });
        };
        toward(1, 0);
        toward(-1, 0);
        toward(0, 1);
        toward(0, -1);
    }
}

interface Box {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
}

/** The shadow under one cell's side, fading as it goes out. */
function ledge(pixels: Uint8Array, n: number, box: Box, { dx, dy, reach }: { dx: number; dy: number; reach: number }): void {
    const [from, to] = dx === 0 ? [box.left, box.right] : [box.top, box.bottom];
    const start = dx > 0 ? box.right : dx < 0 ? box.left - 1 : dy > 0 ? box.bottom : box.top - 1;
    for (let along = from; along < to; along++)
        for (let s = 0; s < reach; s++) {
            const out = start + s * (dx + dy);
            if (out < 0 || out >= n) continue;
            dim(pixels, (dx === 0 ? out * n + along : along * n + out) * 4, 1 - 0.55 * (1 - s / reach));
        }
}
