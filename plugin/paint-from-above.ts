import { psxBlend, VRAM_W, type PsxVram } from './psx-gpu.js';

/*
 * The console's textured faces painted from straight above, for the games whose Map shows their own
 * ground (VS-14, FFT-18). It runs in the core's sandbox, an interpreter: a row of pixels is stepped
 * along, never asked for one by one. The game's own part says where a corner lands, how it is lit and
 * how high is still drawn; this only draws.
 */
export interface Point {
    readonly x: number;
    readonly y: number;
    /** what is worked out along the face: its height, u, v, and the light's red, green and blue (1 is the texture as it is) */
    readonly values: readonly number[];
}

/** A face's texture page and colours, as the console names them. */
export interface PaintedFace {
    readonly page: number;
    readonly clut: number;
    /** mixed with what is under it, where its colours say so */
    readonly seeThrough: boolean;
}

export interface PaintCanvas {
    /** pixels a side */
    readonly n: number;
    readonly vram: PsxVram;
    /** the highest still drawn in each cell of the ground; higher is cut away */
    readonly limit: Float32Array;
    /** each pixel's column of cells, and its row's first cell */
    readonly colOf: Int32Array;
    readonly rowOf: Int32Array;
    readonly pixels: Uint8Array;
    /** the height drawn so far in each pixel */
    readonly depth: Float32Array;
}

/** Each row of a triangle, and its first and last pixel whose middles are inside. */
export function eachRow(a: Point, b: Point, c: Point, n: number, visit: (y: number, fromX: number, toX: number) => void): void {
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

/** A face of three corners or four, in the console's order: 0 1 2, then 2 1 3. */
export function paintFace(canvas: PaintCanvas, face: PaintedFace, [a, b, c, d]: readonly Point[]): void {
    if (a && b && c) triangle(canvas, face, a, b, c);
    if (b && c && d) triangle(canvas, face, c, b, d);
}

function triangle({ n, vram, limit, colOf, rowOf, pixels, depth }: PaintCanvas, face: PaintedFace, ...[a, b, c]: readonly [Point, Point, Point]): void {
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    /* wound the other way round as seen from above: its back, which the console's games don't draw */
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
}
