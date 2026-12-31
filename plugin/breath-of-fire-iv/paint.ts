import { VRAM_W } from '../psx-gpu.js';
import { BOF4_CELL, BOF4_TEXTURES, type Bof4Block, type Bof4Corner, type Bof4Face, type Bof4Floor } from './block.js';
import type { Bof4Figure } from './there.js';

/*
 * A floor of a map as it is seen from straight above, in its own textures and light. Over a cell one can stand in,
 * what is higher than a head is left out: the arch, the ceiling, the floor above. It runs in the core's sandbox, an
 * interpreter, so a row of pixels is stepped along and nothing is made for each.
 */
export interface Bof4Picture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

/** What is over the ground of a cell: how high is still drawn in it. */
export interface Bof4Ceiling {
    /** In cells. */
    readonly width: number;
    readonly heights: Float32Array;
}

/** The part of a floor that is drawn, in cells. */
export interface Bof4Window {
    readonly x: number;
    readonly z: number;
    readonly width: number;
    readonly height: number;
}

/** A cell's picture is this many pixels a side in the game's own textures. */
export const BOF4_CELL_PIXELS = 16;
const LIGHT_IS_ONE = 16;

interface Texture {
    readonly page: number;
    readonly clut: number;
    readonly is256: boolean;
    /** What is left of what lies behind, and how much of its own goes on it. */
    readonly mix: Mix;
}
type Mix = readonly [behind: number, own: number];
/** The console's four ways to draw something seen through. */
const MIXES = [[0.5, 0.5], [1, 1], [1, -1], [1, 0.25]] as const satisfies readonly Mix[];

class Painter {
    readonly pixels: Uint8Array;
    private readonly depth: Float32Array;
    private readonly scale: number;
    private readonly cellOf: Int32Array;

    constructor(private readonly vram: Uint16Array, private readonly ceiling: Bof4Ceiling, private readonly window: Bof4Window, readonly width: number, readonly height: number, cellPixels: number) {
        this.pixels = new Uint8Array(width * height * 4);
        this.depth = new Float32Array(width * height).fill(-Infinity);
        this.scale = cellPixels / BOF4_CELL;
        this.cellOf = Int32Array.from({ length: Math.max(width, height) }, (_, i) => Math.floor(i / cellPixels));
    }

    face({ corners: [a, b, c, d], isGlassy }: Bof4Face, texture: Texture): void {
        this.triangle(a, b, c, texture, isGlassy);
        this.triangle(c, b, d, texture, isGlassy);
    }

    private triangle(a: Bof4Corner, b: Bof4Corner, c: Bof4Corner, { page, clut, is256, mix: [behind, own] }: Texture, isGlassy: boolean): void {
        const { scale, width, height, vram, pixels, depth, cellOf, ceiling, window } = this;
        const [left0, top0] = [window.x * BOF4_CELL, window.z * BOF4_CELL];
        const [ax, ay, bx, by, cx, cy] = [(a.x - left0) * scale, (a.z - top0) * scale, (b.x - left0) * scale, (b.z - top0) * scale, (c.x - left0) * scale, (c.z - top0) * scale];
        if (Math.max(ax, bx, cx) <= 0 || Math.max(ay, by, cy) <= 0 || Math.min(ax, bx, cx) >= width || Math.min(ay, by, cy) >= height) return;
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        /* its back, or on its edge: a wall */
        if (area <= 0) return;
        const values = (p: Bof4Corner): number[] => [p.y, p.u, p.v, (p.light >> 10) & 31, (p.light >> 5) & 31, p.light & 31];
        const [from, second, third] = [values(a), values(b), values(c)];
        const [dx, dy, base]: [number[], number[], number[]] = [[], [], []];
        for (let i = 0; i < from.length; i++) {
            const start = from[i] ?? 0;
            const [p, q] = [(second[i] ?? 0) - start, (third[i] ?? 0) - start];
            const across = (p * (cy - ay) - q * (by - ay)) / area;
            const down = (q * (bx - ax) - p * (cx - ax)) / area;
            dx.push(across);
            dy.push(down);
            base.push(start + across * (0.5 - ax) + down * (0.5 - ay));
        }
        const [hx = 0, ux = 0, vx = 0, rx = 0, gx = 0, lx = 0] = dx;
        const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
        const bottom = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy) - 0.5) - 1);
        for (let y = top; y <= bottom; y++) {
            const at = y + 0.5;
            let [left, right] = [Infinity, -Infinity];
            if (ay !== by && at >= Math.min(ay, by) && at <= Math.max(ay, by)) { const x = ax + ((at - ay) / (by - ay)) * (bx - ax); left = Math.min(left, x); right = Math.max(right, x); }
            if (by !== cy && at >= Math.min(by, cy) && at <= Math.max(by, cy)) { const x = bx + ((at - by) / (cy - by)) * (cx - bx); left = Math.min(left, x); right = Math.max(right, x); }
            if (cy !== ay && at >= Math.min(cy, ay) && at <= Math.max(cy, ay)) { const x = cx + ((at - cy) / (ay - cy)) * (ax - cx); left = Math.min(left, x); right = Math.max(right, x); }
            const [x0, x1] = [Math.max(0, Math.ceil(left - 0.5)), Math.min(width - 1, Math.ceil(right - 0.5) - 1)];
            const start = (i: number): number => (base[i] ?? 0) + (dy[i] ?? 0) * y + (dx[i] ?? 0) * x0;
            let [h, u, v, r, g, l] = [start(0), start(1), start(2), start(3), start(4), start(5)];
            const row = ((cellOf[y] ?? 0) + window.z) * ceiling.width + window.x;
            for (let x = x0, i = y * width + x0; x <= x1; x++, i++, h += hx, u += ux, v += vx, r += rx, g += gx, l += lx) {
                if (h < (depth[i] ?? 0) || h > (ceiling.heights[row + (cellOf[x] ?? 0)] ?? Infinity)) continue;
                const line = page + (v & 255) * VRAM_W;
                const column = u & 255;
                const index = is256 ? ((vram[line + (column >> 1)] ?? 0) >> ((column & 1) << 3)) & 255 : ((vram[line + (column >> 2)] ?? 0) >> ((column & 3) << 2)) & 15;
                const texel = vram[clut + index] ?? 0;
                if (texel === 0) continue;
                const e = i << 2;
                let red = ((texel & 31) * 8 * r) / LIGHT_IS_ONE;
                let green = (((texel >> 5) & 31) * 8 * g) / LIGHT_IS_ONE;
                let blue = (((texel >> 10) & 31) * 8 * l) / LIGHT_IS_ONE;
                if (isGlassy && (texel & 0x8000) !== 0 && pixels[e + 3] !== 0) {
                    red = red * own + (pixels[e] ?? 0) * behind;
                    green = green * own + (pixels[e + 1] ?? 0) * behind;
                    blue = blue * own + (pixels[e + 2] ?? 0) * behind;
                }
                pixels[e] = red > 255 ? 255 : red < 0 ? 0 : red;
                pixels[e + 1] = green > 255 ? 255 : green < 0 ? 0 : green;
                pixels[e + 2] = blue > 255 ? 255 : blue < 0 ? 0 : blue;
                pixels[e + 3] = 255;
                depth[i] = h;
            }
        }
    }
}

export interface Bof4View {
    readonly ceiling: Bof4Ceiling;
    readonly window: Bof4Window;
    readonly cellPixels?: number;
    /** What stands there besides the map's own things. */
    readonly figures?: readonly Bof4Figure[];
}

/** A floor from above. Things seen through go last. */
export function paintBof4Floor(block: Bof4Block, vram: Uint16Array, floors: readonly Bof4Floor[], { ceiling, window, cellPixels = BOF4_CELL_PIXELS, figures = [] }: Bof4View): Bof4Picture {
    const [width, height] = [window.width * cellPixels, window.height * cellPixels];
    const painter = new Painter(vram, ceiling, window, width, height, cellPixels);
    const textures = Array.from({ length: BOF4_TEXTURES }, (_, i): Texture => {
        const { page, clut } = block.texture(i);
        return { page: ((page & 16) << 4) * VRAM_W + (page & 15) * 64, clut: (clut >> 6) * VRAM_W + (clut & 63) * 16, is256: (page & 0x80) !== 0, mix: MIXES[(page >> 5) & 3] ?? MIXES[0] };
    });
    const parts = floors.map(floor => ({ ...block.facesOf(floor), things: block.thingsOf(floor) }));
    const all = [...parts.flatMap(p => p.ground), ...parts.flatMap(p => p.faces), ...parts.flatMap(p => p.things), ...figures.flatMap(figure => block.figure(figure))];
    for (const isGlassy of [false, true])
        for (const face of all) {
            const texture = textures[face.texture];
            if (face.isGlassy === isGlassy && texture) painter.face(face, texture);
        }
    return { width, height, pixels: painter.pixels };
}
