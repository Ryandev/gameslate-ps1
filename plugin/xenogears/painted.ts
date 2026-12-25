import type { GroundTriangle } from '../height-shading.js';
import { VRAM_W, type PsxVram } from '../psx-gpu.js';
import { VIEW_WIDTH, type Vec3 } from '../topdown.js';
import type { XgNorthUpFit } from './map.js';
import type { XgCorner, XgFace } from './mesh.js';

/*
 * XG-18: a field seen from straight above, in the frame its floorplan has. Faces whose backs are up
 * are the ceiling's, as the game's own camera culls them; what stands over the ground is cut away,
 * and so is what lies past its edge. No line is drawn: the Map has the outline's own, in the same
 * frame. It runs in the core's sandbox, an interpreter, some 700 times a build: a row of pixels is
 * stepped along, nothing is made per pixel or per row, and colours are worked out once each.
 */
export interface XgPainted {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

/** How far over the ground is still drawn, in the game's units: a step, a crate, a table. */
export const XG_HEAD_ROOM = 100;
/** How far past the ground's edge is still drawn, fading out: the foot of a wall. */
export const XG_REACH = 64;
/** How much of the ground has to have something drawn on it for the picture to say more than the outline. */
const ENOUGH = 0.5;
/** Ground that has nothing at its own height shows the lowest thing up to this far over the field's highest ground. */
const OVERHEAD = 1200;

/* a picture has a pixel for each of the textures' own on most floors, within these: more shows nothing more */
const UNITS_A_TEXEL = 2.8;
const SMALLEST = 480;
const BIGGEST = 1000;
const sizeFor = (fit: XgNorthUpFit): number => Math.round(Math.min(BIGGEST, Math.max(SMALLEST, VIEW_WIDTH / fit.scale / UNITS_A_TEXEL)));

/** Cells a side that the ground's height is known by. */
const CELLS = 250;
/** In `colours`, over a pixel's 15 bits of colour: something is drawn there. */
export const DRAWN = 0x8000;

/*
 * The rows a triangle covers, `first` to `last`, and on each the first and last pixel whose middles
 * are inside. Kept here and filled again for each triangle: hundreds of thousands are asked for.
 */
const from = new Int32Array(BIGGEST);
const to = new Int32Array(BIGGEST);
let first = 0;
let last = -1;

function cover(n: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void {
    /* top, middle and bottom corner */
    let [tx, ty, mx, my, lx, ly] = [ax, ay, bx, by, cx, cy];
    if (my < ty) [tx, ty, mx, my] = [mx, my, tx, ty];
    if (ly < ty) [tx, ty, lx, ly] = [lx, ly, tx, ty];
    if (ly < my) [mx, my, lx, ly] = [lx, ly, mx, my];
    first = Math.max(0, Math.ceil(ty - 0.5));
    last = Math.min(n - 1, Math.ceil(ly - 0.5) - 1);
    if (first > last) return;
    const long = (lx - tx) / (ly - ty);
    const upper = my > ty ? (mx - tx) / (my - ty) : 0;
    const lower = ly > my ? (lx - mx) / (ly - my) : 0;
    for (let y = first; y <= last; y++) {
        const at = y + 0.5;
        const p = tx + (at - ty) * long;
        const q = at < my ? tx + (at - ty) * upper : mx + (at - my) * lower;
        const left = Math.ceil((p < q ? p : q) - 0.5);
        const right = Math.ceil((p < q ? q : p) - 0.5) - 1;
        from[y] = left < 0 ? 0 : left;
        to[y] = right >= n ? n - 1 : right;
    }
}

/** The ground's height in each cell of the frame, the highest where floors stack; NaN where there is none. */
function groundHeights(fit: XgNorthUpFit, ground: readonly GroundTriangle[]): Float32Array {
    const at = new Float32Array(CELLS * CELLS).fill(NaN);
    const k = CELLS / VIEW_WIDTH;
    const across = (v: Vec3): number => (v[0] * fit.scale + fit.dx) * k;
    const down = (v: Vec3): number => (fit.dz - v[2] * fit.scale) * k;
    for (const [a, b, c] of ground) {
        const [ax, ay, bx, by, cx, cy] = [across(a), down(a), across(b), down(b), across(c), down(c)];
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (area === 0) continue;
        const [p, q] = [b[1] - a[1], c[1] - a[1]];
        const hx = (p * (cy - ay) - q * (by - ay)) / area;
        const hy = (q * (bx - ax) - p * (cx - ax)) / area;
        cover(CELLS, ax, ay, bx, by, cx, cy);
        for (let y = first; y <= last; y++)
            for (let x = from[y] ?? 0, end = to[y] ?? -1; x <= end; x++) {
                const h = a[1] + (x + 0.5 - ax) * hx + (y + 0.5 - ay) * hy;
                const i = y * CELLS + x;
                if (!(h <= (at[i] ?? NaN))) at[i] = h;
            }
    }
    return at;
}

/** Puts the nearest ground's height in the cells up to `reach` past its edge. */
function reachPast(at: Float32Array, reach: number): void {
    let edge: number[] = [];
    for (let i = 0; i < at.length; i++)
        if (!Number.isNaN(at[i] ?? NaN)) edge.push(i);
    for (let r = 1; r <= reach && edge.length > 0; r++) {
        const next: number[] = [];
        const step = (i: number, j: number): void => {
            if (!Number.isNaN(at[j] ?? NaN)) return;
            at[j] = at[i] ?? NaN;
            next.push(j);
        };
        for (const i of edge) {
            const col = i % CELLS;
            if (col > 0) step(i, i - 1);
            if (col < CELLS - 1) step(i, i + 1);
            if (i >= CELLS) step(i, i - CELLS);
            if (i < at.length - CELLS) step(i, i + CELLS);
        }
        edge = next;
    }
}

/** Each run of ground pixels, from its first to the one after its last: found by the engine's own search, as most of a frame is neither. */
function eachRun(walkable: Uint8Array, visit: (start: number, end: number) => void): void {
    for (let start = walkable.indexOf(1); start !== -1; ) {
        const next = walkable.indexOf(0, start);
        const end = next === -1 ? walkable.length : next;
        visit(start, end);
        start = walkable.indexOf(1, end);
    }
}

/**
 * The pixels past the ground's edge, those one away first, then those two away, up to `reach`.
 * Counted sideways and up or down, so it's never less than the real distance.
 */
function pixelsPast(walkable: Uint8Array, n: number, reach: number): number[][] {
    const seen = walkable.slice();
    let next: number[] = [];
    const step = (j: number): void => {
        if (seen[j] !== 0) return;
        seen[j] = 1;
        next.push(j);
    };
    const around = (i: number): void => {
        const x = i % n;
        if (x > 0) step(i - 1);
        if (x < n - 1) step(i + 1);
        step(i - n);
        step(i + n);
    };
    const rings: number[][] = [];
    if (reach < 1) return rings;
    eachRun(walkable, (start, end) => {
        if (start % n > 0) step(start - 1);
        if (end % n > 0) step(end);
        for (let i = start; i < end; i++) {
            if (walkable[i - n] === 0) step(i - n);
            if (walkable[i + n] === 0) step(i + n);
        }
    });
    while (next.length > 0 && rings.length < reach) {
        const ring = next;
        rings.push(ring);
        next = [];
        if (rings.length < reach) ring.forEach(around);
    }
    return rings;
}

/** The painting: what's drawn at each pixel so far, how high, and where a face may be drawn. */
class Painting {
    readonly colours: Uint16Array;
    private readonly depth: Float32Array;
    readonly k: number;
    /** a pixel's column of cells, and its row's first cell */
    readonly colOf: Int32Array;
    readonly rowOf: Int32Array;
    /** the highest a face may be in each cell */
    limit: Float32Array;
    private highest = -Infinity;
    /** the first and last pixel of each row where a face may be drawn at all */
    private readonly opens: Int32Array;
    private readonly closes: Int32Array;

    constructor(
        readonly n: number,
        private readonly fit: XgNorthUpFit,
        private readonly vram: PsxVram,
        limit: Float32Array,
    ) {
        this.k = n / VIEW_WIDTH;
        this.colours = new Uint16Array(n * n);
        this.depth = new Float32Array(n * n).fill(-Infinity);
        this.colOf = Int32Array.from({ length: n }, (_, i) => Math.floor(((i + 0.5) * CELLS) / n));
        this.rowOf = this.colOf.map(row => row * CELLS);
        this.opens = new Int32Array(n);
        this.closes = new Int32Array(n);
        this.limit = limit;
        this.allow(limit);
    }

    /** From here on faces are drawn up to these heights. */
    allow(limit: Float32Array): void {
        this.limit = limit;
        const [firstOf, lastOf] = [new Int32Array(CELLS).fill(CELLS), new Int32Array(CELLS).fill(-1)];
        this.highest = -Infinity;
        for (let i = 0; i < limit.length; i++) {
            const h = limit[i] ?? -Infinity;
            if (h === -Infinity) continue;
            if (h > this.highest) this.highest = h;
            const [row, col] = [Math.floor(i / CELLS), i % CELLS];
            if (lastOf[row] === -1) firstOf[row] = col;
            lastOf[row] = col;
        }
        const wide = this.n / CELLS;
        for (let y = 0; y < this.n; y++) {
            const row = this.colOf[y] ?? 0;
            this.opens[y] = Math.floor((firstOf[row] ?? 0) * wide);
            this.closes[y] = Math.min(this.n - 1, Math.ceil(((lastOf[row] ?? 0) + 1) * wide));
        }
    }

    /** Draws a face; `bareOnly` only where nothing is yet. */
    face(face: XgFace, bareOnly: boolean): void {
        const [a, b, c, d] = face.corners;
        if (a && b && c) this.triangle(face, a, b, c, bareOnly);
        if (b && c && d) this.triangle(face, b, d, c, bareOnly);
    }

    private triangle(face: XgFace, a: XgCorner, b: XgCorner, c: XgCorner, bareOnly: boolean): void {
        const { fit, k, n, vram, limit, depth, colours, colOf } = this;
        const [ah, bh, ch] = [a.at[1], b.at[1], c.at[1]];
        if (ah > this.highest && bh > this.highest && ch > this.highest) return;
        const wide = fit.scale * k;
        const [ax, ay] = [a.at[0] * wide + fit.dx * k, fit.dz * k - a.at[2] * wide];
        const [bx, by] = [b.at[0] * wide + fit.dx * k, fit.dz * k - b.at[2] * wide];
        const [cx, cy] = [c.at[0] * wide + fit.dx * k, fit.dz * k - c.at[2] * wide];
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        /* wound the other way round as seen from above: its back */
        if (area <= 0) return;
        if ((ax < 0 && bx < 0 && cx < 0) || (ax >= n && bx >= n && cx >= n)) return;
        cover(n, ax, ay, bx, by, cx, cy);
        if (first > last) return;
        const [acrossB, acrossC, downB, downC] = [(cy - ay) / area, (by - ay) / area, (cx - ax) / area, (bx - ax) / area];
        const [hx, hy] = [(bh - ah) * acrossB - (ch - ah) * acrossC, (ch - ah) * downC - (bh - ah) * downB];
        const [ux, uy] = [(b.u - a.u) * acrossB - (c.u - a.u) * acrossC, (c.u - a.u) * downC - (b.u - a.u) * downB];
        const [vx, vy] = [(b.v - a.v) * acrossB - (c.v - a.v) * acrossC, (c.v - a.v) * downC - (b.v - a.v) * downB];
        const { page, clut, colour, seeThrough } = face;
        const pageAt = ((page & 16) << 4) * VRAM_W + (page & 15) * 64;
        const clutAt = (clut >> 6) * VRAM_W + (clut & 63) * 16;
        const bits = (page >> 7) & 3;
        const mix = (page >> 5) & 3;
        const flat = colour === null ? 0 : (colour[0] >> 3) | ((colour[1] >> 3) << 5) | ((colour[2] >> 3) << 10);
        /* flat black is the game hiding what's behind: it covers, and shows nothing */
        const blank = colour !== null && flat === 0;
        for (let y = first; y <= last; y++) {
            let x = from[y] ?? 0;
            const opens = this.opens[y] ?? 0;
            if (x < opens) x = opens;
            const end = Math.min(to[y] ?? -1, this.closes[y] ?? -1);
            if (x > end) continue;
            const [ox, oy] = [x + 0.5 - ax, y + 0.5 - ay];
            let h = ah + ox * hx + oy * hy;
            let u = a.u + ox * ux + oy * uy;
            let v = a.v + ox * vx + oy * vy;
            const row = this.rowOf[y] ?? 0;
            for (let i = y * n + x; x <= end; x++, i++, h += hx, u += ux, v += vx) {
                const under = depth[i] ?? 0;
                if (bareOnly ? under !== -Infinity : h <= under) continue;
                if (h > (limit[row + (colOf[x] ?? 0)] ?? 0)) continue;
                let texel = flat;
                if (colour === null) {
                    const line = pageAt + (v & 255) * VRAM_W;
                    const column = u & 255;
                    texel =
                        (bits === 0
                            ? vram[clutAt + (((vram[line + (column >> 2)] ?? 0) >> ((column & 3) << 2)) & 15)]
                            : bits === 1
                              ? vram[clutAt + (((vram[line + (column >> 1)] ?? 0) >> ((column & 1) << 3)) & 255)]
                              : vram[line + column]) ?? 0;
                    if (texel === 0) continue;
                }
                if (seeThrough && (colour !== null || texel >= 0x8000)) {
                    colours[i] = mixed(mix, colours[i] ?? 0, texel);
                    continue;
                }
                colours[i] = blank ? 0 : texel | DRAWN;
                depth[i] = h;
            }
        }
    }
}

/** The console's four ways to lay a colour over another, in its own 15 bits. */
function mixed(mode: number, under: number, over: number): number {
    let colour = DRAWN;
    for (let shift = 0; shift < 15; shift += 5) {
        const [p, q] = [(under >> shift) & 31, (over >> shift) & 31];
        const sum = mode === 0 ? (p + q) >> 1 : mode === 1 ? p + q : mode === 2 ? p - q : p + (q >> 2);
        colour |= (sum < 0 ? 0 : sum > 31 ? 31 : sum) << shift;
    }
    return colour;
}

const highestCorner = ({ corners }: XgFace): number => corners.reduce((y, c) => Math.max(y, c.at[1]), -Infinity);

/** 1 where the outline has ground, to the pixel. */
function groundPixels({ n, k }: Painting, fit: XgNorthUpFit, ground: readonly GroundTriangle[]): Uint8Array {
    const walkable = new Uint8Array(n * n);
    const across = (v: Vec3): number => (v[0] * fit.scale + fit.dx) * k;
    const down = (v: Vec3): number => (fit.dz - v[2] * fit.scale) * k;
    for (const [a, b, c] of ground) {
        cover(n, across(a), down(a), across(b), down(b), across(c), down(c));
        for (let y = first; y <= last; y++) {
            const [left, right] = [from[y] ?? 0, to[y] ?? -1];
            if (left <= right) walkable.fill(1, y * n + left, y * n + right + 1);
        }
    }
    return walkable;
}

/** The field from above, or null when the game draws too little of its ground for a picture to help (XG-20). */
export function paintXgField(fit: XgNorthUpFit, faces: readonly XgFace[], vram: PsxVram, ground: readonly GroundTriangle[], size = sizeFor(fit)): XgPainted | null {
    const heights = groundHeights(fit, ground);
    /* the cells cover the reach whole; the picture is cut to it by the pixel */
    reachPast(heights, 1 + Math.ceil((XG_REACH * fit.scale * CELLS) / VIEW_WIDTH));
    const painting = new Painting(size, fit, vram, heights.map(h => (Number.isNaN(h) ? -Infinity : h + XG_HEAD_ROOM)));
    const byHeight = faces
        .map(face => ({ face, y: highestCorner(face) }))
        .sort((p, q) => q.y - p.y)
        .map(p => p.face);
    const [solid, clear] = [byHeight.filter(f => !f.seeThrough), byHeight.filter(f => f.seeThrough)];
    /* the highest first, so what it covers is never coloured */
    for (const face of solid) painting.face(face, false);

    const walkable = groundPixels(painting, fit, ground);
    if (!coverBare(painting, walkable, heights, solid.reverse())) return null;
    /* what can be seen through goes last, from below */
    painting.allow(heights.map(h => (Number.isNaN(h) ? -Infinity : h + XG_HEAD_ROOM)));
    for (const face of clear.reverse()) painting.face(face, false);
    return { width: size, height: size, pixels: finish(painting, walkable, Math.floor(XG_REACH * fit.scale * painting.k)) };
}

/**
 * Ground with nothing drawn at its own height (a platform's top, drawn far over it) gets the lowest
 * thing over it. False when most of the ground stays bare all the same.
 */
function coverBare(painting: Painting, walkable: Uint8Array, heights: Float32Array, lowestFirst: readonly XgFace[]): boolean {
    const { colours, n, colOf, rowOf } = painting;
    const over = heights.reduce((a, h) => (h > a ? h : a), -Infinity) + OVERHEAD;
    const open = new Float32Array(heights.length).fill(-Infinity);
    const bareGround = (): { all: number; bare: number } => {
        const count = { all: 0, bare: 0 };
        eachRun(walkable, (start, end) => {
            count.all += end - start;
            for (let i = start; i < end; i++)
                if (colours[i] === 0) {
                    count.bare++;
                    open[(rowOf[Math.floor(i / n)] ?? 0) + (colOf[i % n] ?? 0)] = over;
                }
        });
        return count;
    };
    const isEnough = ({ all, bare }: { all: number; bare: number }): boolean => bare <= all * (1 - ENOUGH);
    const count = bareGround();
    if (count.bare === 0) return true;
    painting.allow(open);
    for (const face of lowestFirst) painting.face(face, true);
    return isEnough(count) || isEnough(bareGround());
}

/* what a picture's middle brightness is raised to, of 255, and the most it's raised */
const WANTED = 100;
const MOST = 2.4;
/* past the ground's edge all stands back: where the ground ends is plain with no line drawn */
const SCENERY = 0.35;

/** Each of the console's colours as it goes in the picture: dark pictures raised by a curve that lifts the dark most and leaves white white. */
export function raisedColours(colours: Uint16Array): Uint8Array {
    const luma = (c: number): number => (((c & 31) * 77 + ((c >> 5) & 31) * 150 + ((c >> 10) & 31) * 29) * (255 / 31)) / 256;
    const seen = new Uint32Array(256);
    let all = 0;
    for (let i = 0; i < colours.length; i += 7) {
        const c = colours[i] ?? 0;
        if (c === 0) continue;
        const l = Math.floor(luma(c));
        seen[l] = (seen[l] ?? 0) + 1;
        all++;
    }
    let middle = 0;
    for (let sum = 0; middle < 255 && sum < all / 2; middle++) sum += seen[middle] ?? 0;
    const power = middle >= WANTED ? 1 : Math.log(WANTED / 255) / Math.log(Math.max(2, middle) / 255);
    const raised = new Uint8Array(DRAWN * 3);
    for (let c = 0, e = 0; c < DRAWN; c++, e += 3) {
        const l = Math.max(1, luma(c));
        const by = Math.min(MOST, (255 * (l / 255) ** power) / l);
        /* a dark colour raised is a loud one: the more it's raised, the more of its grey is mixed in */
        const own = 1 / Math.sqrt(by);
        for (let j = 0; j < 3; j++) raised[e + j] = Math.min(255, by * (l + (((c >> (j * 5)) & 31) * (255 / 31) - l) * own));
    }
    return raised;
}

function finish({ colours, n }: Painting, walkable: Uint8Array, reach: number): Uint8Array {
    const raised = raisedColours(colours);
    const pixels = new Uint8Array(n * n * 4);
    /* ground the game draws nothing on stays empty: the outline has its shape */
    eachRun(walkable, (start, end) => {
        for (let i = start; i < end; i++) {
            const colour = colours[i] ?? 0;
            if (colour === 0) continue;
            const e = i << 2;
            const c = (colour & 0x7fff) * 3;
            pixels[e] = raised[c] ?? 0;
            pixels[e + 1] = raised[c + 1] ?? 0;
            pixels[e + 2] = raised[c + 2] ?? 0;
            pixels[e + 3] = 255;
        }
    });
    pixelsPast(walkable, n, reach).forEach((ring, away) => {
        const solid = 255 * (1 - (away + 1) / (reach + 1));
        for (const i of ring) {
            const colour = colours[i] ?? 0;
            if (colour === 0) continue;
            const e = i << 2;
            const c = (colour & 0x7fff) * 3;
            pixels[e] = (raised[c] ?? 0) * SCENERY;
            pixels[e + 1] = (raised[c + 1] ?? 0) * SCENERY;
            pixels[e + 2] = (raised[c + 2] ?? 0) * SCENERY;
            pixels[e + 3] = solid;
        }
    });
    return pixels;
}
