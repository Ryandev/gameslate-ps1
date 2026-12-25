import type { PsxDisc } from '../psx-iso.js';
import { VRAM_H, VRAM_W } from '../psx-gpu.js';
import { VIEW_WIDTH } from '../topdown.js';
import { FFT_ADDR_WORLD_TILES, FFT_WLDCORE_LOAD_ADDR } from './addresses.js';
import type { FftFit } from './map.js';
import type { PaintedField } from './painted.js';

/*
 * FFT-22: the World Map's own painted parchment, in the frame the pack's World Map has. It holds no road:
 * the outline draws those. Format facts
 * from the decomp's names (README): `WORLD/WLDTEX.TM2` is sectors of rectangles for the console's
 * video memory (a count, then each one's place, size and pixels); `WLDCORE.BIN` points at a table of
 * 13 rows of 17 tiles (page x, page y, u, v, width, height), laid from (-256, -192), the units the
 * places and roads are in. A byte a pixel, one palette of 256 at (0, 480).
 */
const [ROWS, COLUMNS] = [13, 17];
const CLUT_AT = 480 * VRAM_W;
const SECTOR = 2048;

/** A picture's pixels a side: about twice the parchment's own. */
const SIZE = 1000;

export function paintWorld(disc: PsxDisc, fit: FftFit): PaintedField {
    const read = (name: string): DataView => {
        const entry = disc.findFile(name);
        if (!entry) throw new Error(`${name} missing on Final Fantasy Tactics disc`);
        const b = disc.readRange(entry.lba, entry.size);
        return new DataView(b.buffer, b.byteOffset, b.byteLength);
    };
    const vram = new Uint16Array(VRAM_W * VRAM_H);
    const texture = read('WORLD/WLDTEX.TM2');
    for (let sector = 0; sector < texture.byteLength; sector += SECTOR) {
        let at = sector + 4;
        for (let left = texture.getUint32(sector, true); left > 0; left--) {
            const [x = 0, y = 0, w = 0, h = 0] = [0, 2, 4, 6].map(o => texture.getUint16(at + o, true));
            if (x + w > VRAM_W || y + h > VRAM_H || at + 8 + w * h * 2 > sector + SECTOR) throw new Error('a World Map picture that is not where it should be');
            for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) vram[(y + r) * VRAM_W + x + c] = texture.getUint16(at + 8 + (r * w + c) * 2, true);
            at += 8 + w * h * 2;
        }
    }
    const core = read('WORLD/WLDCORE.BIN');
    const table = core.getUint32(FFT_ADDR_WORLD_TILES - FFT_WLDCORE_LOAD_ADDR, true) - FFT_WLDCORE_LOAD_ADDR;
    /* the whole picture, a pixel a unit */
    const [wide, high] = [512, 384];
    const map = new Uint16Array(wide * high);
    let [right, bottom] = [0, 0];
    for (let row = 0, y = 0; row < ROWS; row++) {
        let [x, tall] = [0, 0];
        for (let col = 0; col < COLUMNS; col++) {
            const [px = 0, py = 0, u = 0, v = 0, w = 0, h = 0] = Array.from({ length: 6 }, (_, i) => core.getInt32(table + ((row * COLUMNS + col) * 6 + i) * 4, true));
            for (let r = 0; r < h && y + r < high; r++)
                for (let c = 0; c < w && x + c < wide; c++) {
                    const word = vram[(py + ((v + r) & 255)) * VRAM_W + px + ((u + c) >> 1)] ?? 0;
                    map[(y + r) * wide + x + c] = vram[CLUT_AT + (((u + c) & 1) === 1 ? word >> 8 : word & 255)] ?? 0;
                }
            x += w;
            tall = Math.max(tall, h);
        }
        right = Math.max(right, x);
        y += tall;
        bottom = y;
    }
    const size = SIZE;
    const pixels = new Uint8Array(size * size * 4);
    const unit = VIEW_WIDTH / size / fit.scale;
    const five = (x: number, y: number, shift: number): number => ((map[Math.max(0, Math.min(bottom - 1, y)) * wide + Math.max(0, Math.min(right - 1, x))] ?? 0) >> shift) & 31;
    for (let py = 0; py < size; py++)
        for (let px = 0; px < size; px++) {
            const x = (px + 0.5) * unit - fit.dx / fit.scale + wide / 2;
            const y = (py + 0.5) * unit - fit.dz / fit.scale + high / 2;
            if (x < 0 || y < 0 || x >= right || y >= bottom) continue;
            const [x0, y0] = [Math.floor(x - 0.5), Math.floor(y - 0.5)];
            const [fx, fy] = [x - 0.5 - x0, y - 0.5 - y0];
            const e = (py * size + px) * 4;
            for (let j = 0; j < 3; j++) {
                const s = j * 5;
                const over = five(x0, y0, s) * (1 - fx) + five(x0 + 1, y0, s) * fx;
                const under = five(x0, y0 + 1, s) * (1 - fx) + five(x0 + 1, y0 + 1, s) * fx;
                pixels[e + j] = (over * (1 - fy) + under * fy) * 8.2;
            }
            pixels[e + 3] = 255;
        }
    return { width: size, height: size, pixels };
}
