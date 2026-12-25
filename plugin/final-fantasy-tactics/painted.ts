import { paintFace, type PaintCanvas, type Point } from '../paint-from-above.js';
import { VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { SIDES } from './ground.js';
import type { FftFit } from './map.js';
import type { FftCorner, FftFace, FftScene } from './mesh.js';
import type { FftTacticalGrid, FftTacticalTile } from './terrain.js';
import { FFT_TILE_UNITS, STEP_UNITS, TILE_UNITS } from './units.js';

/*
 * FFT-18: a battlefield seen from straight above, in the frame its outline has. No line is drawn: the
 * Map has the outline's own, in the same frame. The faces are drawn by `paint-from-above.ts`; the
 * cells they are cut by are the battlefield's tiles.
 */
/** A picture's pixels a side. */
const SIZE = 1000;
/** How many steps over the highest place to stand on a tile are still drawn: a crate, a kerb. A roof over a street isn't. */
const HEAD_ROOM = 1;
/** How far the game's own light is evened out, 0 to 1: a wall's shadow would hide the tiles it falls on. */
const EASED = 0.4;
const DIMMEST = 0.03;

export interface PaintedField {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

/** The light at a corner, evened out; its colour stays. */
function litAt([r, g, b]: Vec3): Vec3 {
    const bright = Math.max(DIMMEST, (r * 0.3 + g * 0.59 + b * 0.11) / 128);
    const by = Math.pow(bright, -EASED) / 128;
    return [r * by, g * by, b * by];
}

/** The highest place on a tile a unit can stand, the water over it too; null where none can. */
function standing({ floors }: FftTacticalTile): { middle: number; highest: number } | null {
    const floor = floors[floors.length - 1];
    return floor ? { middle: floor.height + floor.depth, highest: floor.corners.reduce((a, b) => Math.max(a, b)) + floor.depth } : null;
}

/** The battlefield's tiles over the picture, with a border of one tile all round for what lies past them. */
class Tiles {
    readonly cols: number;
    readonly wide: number;
    readonly colOf: Int32Array;
    readonly rowOf: Int32Array;
    private readonly left: number;
    private readonly bottom: number;

    constructor(readonly grid: FftTacticalGrid, fit: FftFit, n: number) {
        const k = n / VIEW_WIDTH;
        const { width, depth } = grid;
        this.cols = width + 2;
        this.wide = FFT_TILE_UNITS * fit.scale * k;
        this.left = fit.dx * k;
        this.bottom = fit.dz * k;
        const inside = (v: number, most: number): number => Math.max(-1, Math.min(most, v)) + 1;
        this.colOf = Int32Array.from({ length: n }, (_, x) => inside(Math.floor((x + 0.5 - this.left) / this.wide), width));
        this.rowOf = Int32Array.from({ length: n }, (_, y) => inside(Math.floor((this.bottom - y - 0.5) / this.wide), depth) * this.cols);
    }

    /** a value for each cell: a tile's own, or what the border has */
    each(value: (tile: FftTacticalTile) => number, border: number): Float32Array {
        const out = new Float32Array(this.cols * (this.grid.depth + 2)).fill(border);
        for (const t of this.grid.tiles) out[(t.y + 1) * this.cols + t.x + 1] = value(t);
        return out;
    }

    /** where a place on the battlefield is in the picture, in tiles from its south west corner */
    at = (x: number, y: number): [number, number] => [this.left + x * this.wide, this.bottom - y * this.wide];
}

export function paintField(fit: FftFit, { faces, vram }: FftScene, grid: FftTacticalGrid): PaintedField {
    const n = SIZE;
    const tiles = new Tiles(grid, fit, n);
    const pixels = new Uint8Array(n * n * 4);
    const canvas: PaintCanvas = {
        n,
        vram,
        colOf: tiles.colOf,
        rowOf: tiles.rowOf,
        limit: tiles.each(t => ((standing(t)?.highest ?? Infinity) + HEAD_ROOM) * STEP_UNITS, Infinity),
        pixels,
        depth: new Float32Array(n * n).fill(-Infinity),
    };
    const pointOf = (c: FftCorner): Point => {
        const [x, y] = tiles.at(c.at[0] / TILE_UNITS, c.at[2] / TILE_UNITS);
        return { x, y, values: [c.at[1], c.u, c.v, ...litAt(c.rgb)] };
    };
    const top = (f: FftFace): number => f.corners.reduce((y, c) => Math.max(y, c.at[1]), -Infinity);
    /* the highest first, so what it covers is never coloured */
    const inOrder = faces.map(face => ({ face, y: top(face), corners: face.corners.map(pointOf) })).sort((p, q) => q.y - p.y);
    const draw = (): void => {
        for (const { face, corners } of inOrder) paintFace(canvas, { page: face.page, clut: face.clut, seeThrough: false }, corners);
    };
    draw();
    if (hasHole(tiles, pixels, n)) {
        /* what was cut away is drawn after all, only where there is nothing else: better than a hole */
        for (let i = 0; i < n * n; i++) if (pixels[i * 4 + 3] !== 0) canvas.depth[i] = Infinity;
        canvas.limit.fill(Infinity);
        draw();
    }
    clearOutside(tiles, pixels, n);
    shade(tiles, pixels, n);
    lift(pixels);
    return { width: n, height: n, pixels };
}

const SPOTS = [-0.3, 0, 0.3];

/** Whether a tile a unit can stand on shows the page at any of nine spots. */
const hasHole = (tiles: Tiles, pixels: Uint8Array, n: number): boolean =>
    tiles.grid.tiles.some(t => {
        if (t.floors.length === 0) return false;
        const [x, y] = tiles.at(t.x + 0.5, t.y + 0.5);
        return SPOTS.some(a => SPOTS.some(b => pixels[(Math.floor(y + b * tiles.wide) * n + Math.floor(x + a * tiles.wide)) * 4 + 3] === 0));
    });

/** The console's nearest to black, one step of one colour, as bright as its light can make it, of 255. */
const BLACK = 17;

const strongest = (pixels: Uint8Array, e: number): number => Math.max(pixels[e] ?? 0, pixels[e + 1] ?? 0, pixels[e + 2] ?? 0);

/**
 * The game closes a room off with plain black faces: seen from above they are a slab round it. What is
 * black from the picture's edge in, over tiles no unit can be on, is left clear (FFT-19).
 */
function clearOutside(tiles: Tiles, pixels: Uint8Array, n: number): void {
    const { colOf, rowOf } = tiles;
    const closed = tiles.each(t => (t.floors.length === 0 ? 1 : 0), 1);
    const seen = new Uint8Array(n * n);
    const next = new Int32Array(n * n);
    let count = 0;
    const visit = (x: number, y: number): void => {
        if (x < 0 || y < 0 || x >= n || y >= n) return;
        const i = y * n + x;
        if (seen[i] === 1) return;
        seen[i] = 1;
        if (pixels[i * 4 + 3] !== 0 && (closed[(rowOf[y] ?? 0) + (colOf[x] ?? 0)] !== 1 || strongest(pixels, i * 4) >= BLACK)) return;
        pixels[i * 4 + 3] = 0;
        next[count++] = i;
    };
    for (let i = 0; i < n; i++) {
        visit(i, 0);
        visit(i, n - 1);
        visit(0, i);
        visit(n - 1, i);
    }
    while (count > 0) {
        const i = next[--count] ?? 0;
        const [x, y] = [i % n, Math.floor(i / n)];
        visit(x - 1, y);
        visit(x + 1, y);
        visit(x, y - 1);
        visit(x, y + 1);
    }
}

const SHADOW_FULL_STEPS = 8;
const SHADOW_DARK = 0.5;
/** the longest shadow, of a tile */
const SHADOW_REACH = 0.5;

/** How far up the next tile is on a side they share; where one of them has no floor, by how high its ground is. */
function riseTo(tile: FftTacticalTile, next: FftTacticalTile, { ends, theirs }: (typeof SIDES)[number]): number {
    const [a, b] = [tile.floors.at(-1), next.floors.at(-1)];
    if (!a || !b) return (standing(next)?.middle ?? next.height) - (standing(tile)?.middle ?? tile.height);
    return Math.max(b.corners[theirs[0]] - a.corners[ends[0]], b.corners[theirs[1]] - a.corners[ends[1]]) + b.depth - a.depth;
}

/** A soft shadow on the low side of every drop of a step or more, wider and darker the bigger the drop. */
function shade(tiles: Tiles, pixels: Uint8Array, n: number): void {
    const { grid, wide } = tiles;
    for (const tile of grid.tiles) {
        const [south = 0, east = 0, north = 0, west = 0] = SIDES.map(side => {
            const [x, y] = [tile.x + side.beyond[0], tile.y + side.beyond[1]];
            const next = x < 0 || y < 0 || x >= grid.width || y >= grid.depth ? undefined : grid.tiles[y * grid.width + x];
            const rise = next ? riseTo(tile, next, side) : 0;
            return rise < 1 ? 0 : 0.3 + 0.7 * Math.min(1, rise / SHADOW_FULL_STEPS);
        });
        if (south + east + north + west > 0) shadeTile(pixels, n, { corner: tiles.at(tile.x, tile.y + 1), wide }, { south, east, north, west });
    }
}

interface Sides {
    readonly west: number;
    readonly east: number;
    readonly north: number;
    readonly south: number;
}

/** A tile's shadows, each side's from 0 to 1. */
function shadeTile(pixels: Uint8Array, n: number, { corner: [x0, y0], wide }: { corner: readonly [number, number]; wide: number }, { west, east, north, south }: Sides): void {
    const from = (away: number, side: number): number => (side === 0 ? 0 : side * (1 - away / (side * wide * SHADOW_REACH)));
    const first = (v: number): number => Math.max(0, Math.ceil(v - 0.5));
    const last = (v: number): number => Math.min(n, Math.ceil(v + wide - 0.5));
    for (let y = first(y0); y < last(y0); y++)
        for (let x = first(x0); x < last(x0); x++) {
            const [ax, ay] = [x + 0.5 - x0, y + 0.5 - y0];
            const near = Math.max(from(ax, west), from(wide - ax, east), from(ay, north), from(wide - ay, south));
            if (near <= 0) continue;
            const e = (y * n + x) * 4;
            for (let j = e; j < e + 3; j++) pixels[j] = (pixels[j] ?? 0) * (1 - SHADOW_DARK * near);
        }
}

const luma = (pixels: Uint8Array, e: number): number => 0.3 * (pixels[e] ?? 0) + 0.59 * (pixels[e + 1] ?? 0) + 0.11 * (pixels[e + 2] ?? 0);
/** How bright a pixel looks, 0 to 1: half its strongest colour, so a deep red isn't taken for a dark one. */
const brightness = (pixels: Uint8Array, e: number): number => (luma(pixels, e) + strongest(pixels, e)) / 510;
/** one pixel in so many is looked at for how bright the picture is */
const SAMPLE = 31;
/** the middle brightness a dark battlefield is raised to */
const BRIGHT = 0.38;
/* of 255: what is darker is raised no more than this, and no colour is raised past the second */
const DARK = 15;
const FULL = 215;
/** How strong a colour may be, 0 grey to 1 pure; what is over it is held to a share of it: a carpet mustn't shout over the units on it. */
const STRONG = 0.55;
const OVER_KEPT = 0.25;

/** A dark battlefield raised, by one curve for all of it, the darkest parts the most; and its strongest colours held back. */
function lift(pixels: Uint8Array): void {
    const seen: number[] = [];
    for (let e = 0; e < pixels.length; e += 4 * SAMPLE) if (pixels[e + 3] !== 0) seen.push(brightness(pixels, e));
    const middle = Math.max(DIMMEST, seen.sort((a, b) => a - b)[seen.length >> 1] ?? 1);
    const power = middle >= BRIGHT ? 1 : Math.max(0.4, Math.log(BRIGHT) / Math.log(middle));
    /* one gain for a pixel's three colours keeps its hue */
    const gains = Float32Array.from({ length: 256 }, (_, i) => Math.pow(Math.max(i, DARK) / 255, power - 1));
    for (let e = 0; e < pixels.length; e += 4) {
        const most = strongest(pixels, e);
        if (pixels[e + 3] === 0 || most < BLACK) continue;
        const gain = Math.min(Math.max(1, FULL / most), gains[Math.round(brightness(pixels, e) * 255)] ?? 1);
        const least = Math.min(pixels[e] ?? 0, pixels[e + 1] ?? 0, pixels[e + 2] ?? 0);
        const [grey, strength] = [luma(pixels, e), 1 - least / most];
        const held = STRONG + (strength - STRONG) * OVER_KEPT;
        /* how much of its colour, away from its own grey, leaves it exactly that strong */
        const kept = strength > STRONG ? (grey * held) / ((most - grey) * (1 - held) + grey - least) : 1;
        for (let j = e; j < e + 3; j++) pixels[j] = Math.min(255, (grey + ((pixels[j] ?? 0) - grey) * kept) * gain);
    }
}
