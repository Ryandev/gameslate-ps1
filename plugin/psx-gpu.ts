/*
 * The PlayStation's drawing commands, enough to draw what a game's own code asks for from its
 * textures: textured and shaded quads and triangles, sprites, tiles and lines, with the
 * console's colour tables, texture windows, shading and four ways of mixing. Written from the
 * console's public command set. It draws on a canvas of ours, at one pixel a console pixel.
 */

export const VRAM_W = 1024;
export const VRAM_H = 512;
/** Halfwords of the PlayStation's video memory, 1024 x 512. */
export type PsxVram = Uint16Array;

/** An RGBA picture drawn on, its alpha never touched. */
export interface PsxCanvas {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

/** PlayStation semi-transparency: the four ways a pixel mixes with what's under it. */
export function psxBlend(mode: number, under: number, over: number): number {
    if (mode === 0) return (under + over) >> 1;
    if (mode === 1) return Math.min(255, under + over);
    if (mode === 2) return Math.max(0, under - over);
    return Math.min(255, under + (over >> 2));
}

export class PsxGpuError extends Error {
    override name = 'PsxGpuError';
}

interface Vertex {
    x: number;
    y: number;
    u: number;
    v: number;
    r: number;
    g: number;
    b: number;
}

/* how a shape's pixels are found and laid down */
interface Paint {
    readonly textured: boolean;
    /** the texture's own colours, unshaded */
    readonly raw: boolean;
    readonly semi: boolean;
    readonly mode: number;
    readonly pageX: number;
    readonly pageY: number;
    /** 0: 4-bit, 1: 8-bit, 2 and 3: direct colour */
    readonly depth: number;
    readonly clutAt: number;
}

const s11 = (n: number): number => (n << 21) >> 21;
const CMD_GOURAUD = 0x10;
const CMD_QUAD = 0x08;
const CMD_TEXTURED = 0x04;
const CMD_SEMI = 0x02;
const CMD_RAW = 0x01;
/* the longest edge the console draws */
const MAX_W = 1024;
const MAX_H = 512;

/* the console's screen in its video memory: what's drawn past it is a texture in the making */
const SCREEN_W = 256;
const SCREEN_H = 240;
interface Box {
    readonly left: number;
    readonly top: number;
    /** the last column and row drawn, as the console counts them */
    readonly right: number;
    readonly bottom: number;
}
const SCREEN: Box = { left: 0, top: 0, right: SCREEN_W - 1, bottom: SCREEN_H - 1 };
const isWholeScreen = (b: Box): boolean => b.left <= 0 && b.top <= 0 && b.right >= SCREEN.right && b.bottom >= SCREEN.bottom;
const channel5 = (n: number): number => n >> 3;

/** Draws command packets on `canvas` from `vram`, holding the drawing mode between them. */
export class PsxGpu {
    /* the drawing mode command (0xE1): texture page, mixing and depth */
    private mode = 0;
    private windowMaskX = 0;
    private windowMaskY = 0;
    private windowX = 0;
    private windowY = 0;
    /* where commands draw in the console's video memory (0xE3, 0xE4) and from what corner (0xE5) */
    private area = SCREEN;
    private originX = 0;
    private originY = 0;
    /** added to every place on the screen, so a shape drawn for a screen lands on its part of the canvas */
    offsetX = 0;
    offsetY = 0;

    constructor(
        private readonly canvas: PsxCanvas,
        private readonly vram: PsxVram,
        /** the part of the canvas drawn on: left, top, right, bottom, the last two outside it */
        private readonly clip: readonly [number, number, number, number],
    ) {}

    /** Draws one packet: its command words, which may hold several commands. */
    draw(words: readonly number[]): void {
        let i = 0;
        while (i < words.length) i += this.command(words, i);
    }

    private command(words: readonly number[], at: number): number {
        const w = (k: number): number => {
            const v = words[at + k];
            if (v === undefined) throw new PsxGpuError(`command 0x${(words[at] ?? 0).toString(16)} cut short`);
            return v;
        };
        const first = w(0);
        const op = first >>> 24;
        if (op === 0) return 1;
        if (op >= 0x20 && op < 0x40) return this.polygon(op, w);
        if (op >= 0x40 && op < 0x60) return this.line(op, w);
        if (op >= 0x60 && op < 0x80) return this.rectangle(op, w);
        if (op === 0xe1) {
            this.mode = first & 0xffff;
            return 1;
        }
        if (op === 0xe2) {
            this.windowMaskX = (first & 31) << 3;
            this.windowMaskY = ((first >> 5) & 31) << 3;
            this.windowX = ((first >> 10) & 31) << 3;
            this.windowY = ((first >> 15) & 31) << 3;
            return 1;
        }
        if (op === 0xe3) {
            this.area = { ...this.area, left: first & 1023, top: (first >> 10) & 511 };
            return 1;
        }
        if (op === 0xe4) {
            this.area = { ...this.area, right: first & 1023, bottom: (first >> 10) & 511 };
            return 1;
        }
        if (op === 0xe5) {
            this.originX = s11(first);
            this.originY = s11(first >> 11);
            return 1;
        }
        /* the mask bit's setting: every pixel here is drawn over whatever is there */
        if (op === 0xe6) return 1;
        throw new PsxGpuError(`drawing command 0x${op.toString(16)}`);
    }

    private offscreen(): boolean {
        return this.area.top >= SCREEN_H || this.area.left >= SCREEN_W;
    }

    private place(at: number): { x: number; y: number } {
        const onto = this.offscreen() ? { x: 0, y: 0 } : { x: this.offsetX, y: this.offsetY };
        return { x: s11(at) + this.originX + onto.x, y: s11(at >> 16) + this.originY + onto.y };
    }

    /* the part of the target drawn on: left, top, right, bottom, the last two outside it */
    private bounds(): readonly [number, number, number, number] {
        const { left, top, right, bottom } = this.area;
        if (this.offscreen()) return [left, top, Math.min(right + 1, VRAM_W), Math.min(bottom + 1, VRAM_H)];
        if (isWholeScreen(this.area)) return this.clip;
        const [x0, y0, x1, y1] = this.clip;
        return [
            Math.max(x0, left + this.offsetX),
            Math.max(y0, top + this.offsetY),
            Math.min(x1, right + 1 + this.offsetX),
            Math.min(y1, bottom + 1 + this.offsetY),
        ];
    }

    private paint(op: number, page: number, clut: number): Paint {
        return {
            textured: (op & CMD_TEXTURED) !== 0,
            raw: (op & CMD_RAW) !== 0,
            semi: (op & CMD_SEMI) !== 0,
            mode: (page >> 5) & 3,
            pageX: (page & 15) * 64,
            pageY: (page & 16) !== 0 ? 256 : 0,
            depth: (page >> 7) & 3,
            clutAt: ((clut >> 6) & 511) * VRAM_W + (clut & 63) * 16,
        };
    }

    private polygon(op: number, w: (k: number) => number): number {
        const gouraud = (op & CMD_GOURAUD) !== 0;
        const textured = (op & CMD_TEXTURED) !== 0;
        const count = (op & CMD_QUAD) !== 0 ? 4 : 3;
        const vs: Vertex[] = [];
        let page = this.mode;
        let clut = 0;
        let k = 0;
        let colour = w(0);
        for (let n = 0; n < count; n++) {
            if (n === 0 || gouraud) colour = w(k++);
            const place = w(k++);
            const uv = textured ? w(k++) : 0;
            if (textured && n === 0) clut = uv >>> 16;
            if (textured && n === 1) page = uv >>> 16;
            vs.push({
                ...this.place(place),
                u: uv & 0xff,
                v: (uv >> 8) & 0xff,
                r: colour & 0xff,
                g: (colour >> 8) & 0xff,
                b: (colour >> 16) & 0xff,
            });
        }
        /* a textured shape's page also sets the mode for what follows */
        if (textured) this.mode = (this.mode & ~0x1ff) | (page & 0x1ff);
        const paint = this.paint(op, page, clut);
        const [a, b, c, d] = vs;
        if (!a || !b || !c) throw new PsxGpuError('a shape short of its corners');
        if (d && this.upright(a, b, c, d, paint)) return k;
        this.triangle(a, b, c, paint);
        if (d) this.triangle(b, c, d, paint);
        return k;
    }

    /* an upright quad of one colour with its texture laid straight: most of a game's sprites */
    private upright(a: Vertex, b: Vertex, c: Vertex, d: Vertex, paint: Paint): boolean {
        if (a.y !== b.y || c.y !== d.y || a.x !== c.x || b.x !== d.x) return false;
        if (a.v !== b.v || c.v !== d.v || a.u !== c.u || b.u !== d.u) return false;
        const flat = (p: Vertex): boolean => p.r === a.r && p.g === a.g && p.b === a.b;
        if (!flat(b) || !flat(c) || !flat(d)) return false;
        const w = b.x - a.x;
        const h = c.y - a.y;
        if (Math.abs(w) >= MAX_W || Math.abs(h) >= MAX_H) return true;
        if (w === 0 || h === 0) return true;
        const du = (b.u - a.u) / w;
        const dv = (c.v - a.v) / h;
        const left = Math.min(a.x, b.x);
        const top = Math.min(a.y, c.y);
        this.fill(left, top, Math.abs(w), Math.abs(h), a.u + du * (left - a.x), a.v + dv * (top - a.y), du, dv, a, paint);
        return true;
    }

    private rectangle(op: number, w: (k: number) => number): number {
        const textured = (op & CMD_TEXTURED) !== 0;
        const colour = w(0);
        const place = w(1);
        let k = 2;
        const uv = textured ? w(k++) : 0;
        const kind = (op >> 3) & 3;
        const size = kind === 0 ? w(k++) : kind === 1 ? 0x00010001 : kind === 2 ? 0x00080008 : 0x00100010;
        const corner: Vertex = {
            ...this.place(place),
            u: uv & 0xff,
            v: (uv >> 8) & 0xff,
            r: colour & 0xff,
            g: (colour >> 8) & 0xff,
            b: (colour >> 16) & 0xff,
        };
        this.fill(corner.x, corner.y, size & 0x3ff, (size >> 16) & 0x1ff, corner.u, corner.v, 1, 1, corner, this.paint(op, this.mode, uv >>> 16));
        return k;
    }

    private fill(x: number, y: number, w: number, h: number, u: number, v: number, du: number, dv: number, colour: Vertex, paint: Paint): void {
        const [left, top, right, bottom] = this.bounds();
        const x0 = Math.max(x, left);
        const x1 = Math.min(x + w, right);
        const y0 = Math.max(y, top);
        const y1 = Math.min(y + h, bottom);
        const { r, g, b } = colour;
        const plain = !paint.textured;
        for (let py = y0; py < y1; py++) {
            const tv = v + dv * (py - y);
            for (let px = x0; px < x1; px++) {
                if (plain) this.lay(px, py, r, g, b, paint.semi, paint.mode);
                else this.texel(px, py, u + du * (px - x), tv, r, g, b, paint);
            }
        }
    }

    private triangle(a: Vertex, b: Vertex, c: Vertex, paint: Paint): void {
        const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
        if (area === 0) return;
        const minX = Math.min(a.x, b.x, c.x);
        const maxX = Math.max(a.x, b.x, c.x);
        const minY = Math.min(a.y, b.y, c.y);
        const maxY = Math.max(a.y, b.y, c.y);
        if (maxX - minX >= MAX_W || maxY - minY >= MAX_H) return;
        const [left, top, right, bottom] = this.bounds();
        const vs = [a, b, c, a];
        for (let y = Math.max(minY, top); y < Math.min(maxY, bottom); y++) {
            /* where the row meets the triangle's edges: its left end drawn, its right end not */
            let from = Infinity;
            let to = -Infinity;
            for (let e = 0; e < 3; e++) {
                const p = vs[e] ?? a;
                const q = vs[e + 1] ?? a;
                if (p.y === q.y || y < Math.min(p.y, q.y) || y > Math.max(p.y, q.y)) continue;
                const x = p.x + ((q.x - p.x) * (y - p.y)) / (q.y - p.y);
                from = Math.min(from, x);
                to = Math.max(to, x);
            }
            if (from > to) continue;
            const x0 = Math.max(Math.ceil(from), left);
            const x1 = Math.min(Math.ceil(to), right);
            for (let x = x0; x < x1; x++) {
                const wb = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / area;
                const wc = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / area;
                const wa = 1 - wb - wc;
                const r = a.r * wa + b.r * wb + c.r * wc;
                const g = a.g * wa + b.g * wb + c.g * wc;
                const bl = a.b * wa + b.b * wb + c.b * wc;
                if (paint.textured) this.texel(x, y, a.u * wa + b.u * wb + c.u * wc + 1e-6, a.v * wa + b.v * wb + c.v * wc + 1e-6, r, g, bl, paint);
                else this.lay(x, y, r, g, bl, paint.semi, paint.mode);
            }
        }
    }

    private line(op: number, w: (k: number) => number): number {
        const gouraud = (op & CMD_GOURAUD) !== 0;
        if ((op & CMD_QUAD) !== 0) throw new PsxGpuError('a line of many points');
        const c0 = w(0);
        const p0 = w(1);
        const c1 = gouraud ? w(2) : c0;
        const p1 = w(gouraud ? 3 : 2);
        const { x: x0, y: y0 } = this.place(p0);
        const end = this.place(p1);
        const dx = end.x - x0;
        const dy = end.y - y0;
        const steps = Math.max(Math.abs(dx), Math.abs(dy));
        const semi = (op & CMD_SEMI) !== 0;
        const mode = (this.mode >> 5) & 3;
        const [left, top, right, bottom] = this.bounds();
        const between = (shift: number, t: number): number => ((c0 >> shift) & 0xff) * (1 - t) + ((c1 >> shift) & 0xff) * t;
        for (let i = 0; i <= steps; i++) {
            const t = steps === 0 ? 0 : i / steps;
            const x = Math.round(x0 + dx * t);
            const y = Math.round(y0 + dy * t);
            if (x >= left && x < right && y >= top && y < bottom) this.lay(x, y, between(0, t), between(8, t), between(16, t), semi, mode);
        }
        return gouraud ? 4 : 3;
    }

    private texel(x: number, y: number, uAt: number, vAt: number, r: number, g: number, b: number, paint: Paint): void {
        const u = (uAt & 0xff & ~this.windowMaskX) | (this.windowX & this.windowMaskX);
        const v = (vAt & 0xff & ~this.windowMaskY) | (this.windowY & this.windowMaskY);
        const row = (paint.pageY + v) * VRAM_W + paint.pageX;
        let colour: number;
        if (paint.depth === 0) {
            const word = this.vram[row + (u >> 2)] ?? 0;
            colour = this.vram[paint.clutAt + ((word >> ((u & 3) * 4)) & 15)] ?? 0;
        } else if (paint.depth === 1) {
            const word = this.vram[row + (u >> 1)] ?? 0;
            colour = this.vram[paint.clutAt + ((word >> ((u & 1) * 8)) & 255)] ?? 0;
        } else {
            colour = this.vram[row + u] ?? 0;
        }
        /* colour 0 is a hole */
        if (colour === 0) return;
        let tr = (colour & 31) << 3;
        let tg = ((colour >> 5) & 31) << 3;
        let tb = ((colour >> 10) & 31) << 3;
        if (!paint.raw) {
            /* 128 is the texture's own colour, up to twice as bright */
            tr = Math.min(255, (tr * r) >> 7);
            tg = Math.min(255, (tg * g) >> 7);
            tb = Math.min(255, (tb * b) >> 7);
        }
        this.lay(x, y, tr, tg, tb, paint.semi && (colour & 0x8000) !== 0, paint.mode);
    }

    private lay(x: number, y: number, r: number, g: number, b: number, semi: boolean, mode: number): void {
        if (this.offscreen()) {
            this.layInVram(y * VRAM_W + x, [r, g, b], semi, mode);
            return;
        }
        const { pixels, width } = this.canvas;
        const o = (y * width + x) * 4;
        if (semi) {
            pixels[o] = psxBlend(mode, pixels[o] ?? 0, r);
            pixels[o + 1] = psxBlend(mode, pixels[o + 1] ?? 0, g);
            pixels[o + 2] = psxBlend(mode, pixels[o + 2] ?? 0, b);
        } else {
            pixels[o] = r;
            pixels[o + 1] = g;
            pixels[o + 2] = b;
        }
    }

    private layInVram(o: number, rgb: readonly number[], semi: boolean, mode: number): void {
        const under = this.vram[o] ?? 0;
        let pixel = 0;
        rgb.forEach((over, i) => {
            const mixed = semi ? psxBlend(mode, ((under >> (i * 5)) & 31) << 3, over) : over;
            pixel |= channel5(mixed) << (i * 5);
        });
        this.vram[o] = pixel;
    }
}
