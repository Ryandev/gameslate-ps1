import { describe, expect, it } from 'vitest';
import { VRAM_H, VRAM_W } from '../psx-gpu.js';
import { fieldOf, type TileSpec } from './battlefield.fixtures.js';
import { fftTacticalGridToDrawing } from './map.js';
import { CLUT_Y, type FftCorner, type FftFace } from './mesh.js';
import { paintField } from './painted.js';
import { STEP_UNITS, TILE_UNITS } from './units.js';

/* the console's colours: five bits each of red, green and blue */
const [RED, GREEN, BLUE, BLACK] = [31, 31 << 5, 31 << 10, 1 << 10];

/** A flat square over one tile, so many steps up, in one colour. */
interface Sheet {
    readonly tile: number;
    readonly steps: number;
    readonly colour: number;
}

function paint(width: number, tiles: readonly TileSpec[], sheets: readonly Sheet[]) {
    const grid = fieldOf(width, tiles);
    const vram = new Uint16Array(VRAM_W * VRAM_H);
    const faces = sheets.map(({ tile, steps, colour }, i): FftFace => {
        vram[CLUT_Y * VRAM_W + i * 16] = colour;
        const [x, z] = [tile % width, Math.floor(tile / width)];
        const corners = ([[0, 0], [0, 1], [1, 0], [1, 1]] as const).map(([dx, dz]): FftCorner => ({
            at: [(x + dx) * TILE_UNITS, steps * STEP_UNITS, (z + dz) * TILE_UNITS],
            u: 0,
            v: 0,
            rgb: [128, 128, 128],
        }));
        return { corners, page: 0, clut: (CLUT_Y << 6) | i, tile: null };
    });
    const { fit } = fftTacticalGridToDrawing(grid);
    const { pixels, width: n } = paintField(fit, { faces, vram }, grid);
    /* the colour in a tile's middle, clear of any small shadow at its sides, or at another spot of it */
    return (tile: number, [right, up]: readonly [number, number] = [0.5, 0.5]): readonly number[] => {
        const k = n / 1000;
        const [x, y] = [(((tile % width) + right) * 100 * fit.scale + fit.dx) * k, (fit.dz - (Math.floor(tile / width) + up) * 100 * fit.scale) * k];
        const e = (Math.floor(y) * n + Math.floor(x)) * 4;
        return [...pixels.subarray(e, e + 4)];
    };
}
const strongest = ([r = 0, g = 0, b = 0, a = 0]: readonly number[]): string => (a === 0 ? 'clear' : r > g && r > b ? 'red' : g > b ? 'green' : 'blue');

describe('a battlefield painted from above (FFT-18, FFT-19)', () => {
    it('FFT-18: a roof over the ground a unit stands on is cut away; one it can stand on is drawn', () => {
        const both = [{ tile: 0, steps: 2, colour: GREEN }, { tile: 0, steps: 9, colour: RED }];
        expect(strongest(paint(1, [{ height: 2 }], both)(0))).toBe('green');
        expect(strongest(paint(1, [{ height: 9 }], both)(0))).toBe('red');
        expect(strongest(paint(1, [{ height: 2, over: { height: 9 } }], both)(0))).toBe('red');
        expect(strongest(paint(1, [{ height: 2, blocked: true }], both)(0))).toBe('red');
    });

    it('FFT-18: water over the ground is drawn, not cut away', () => {
        const pool = [{ tile: 0, steps: 2, colour: GREEN }, { tile: 0, steps: 5, colour: BLUE }];
        expect(strongest(paint(1, [{ height: 2, depth: 3 }], pool)(0))).toBe('blue');
    });

    it('FFT-18: what would be cut is drawn where the ground would have a hole, and only there', () => {
        const at = paint(2, [{ height: 2 }, { height: 2 }], [{ tile: 0, steps: 9, colour: RED }, { tile: 1, steps: 2, colour: GREEN }, { tile: 1, steps: 9, colour: RED }]);
        expect([at(0), at(1)].map(strongest)).toEqual(['red', 'green']);
    });

    it('FFT-19: the black round a room is clear; black a unit can stand on stays, and so does black shut in by the room', () => {
        const blocked = { height: 2, blocked: true };
        const floor = { height: 2 };
        const tiles = [blocked, floor, floor, floor, blocked, floor, floor, floor, floor];
        const at = paint(3, tiles, tiles.map((_, tile) => ({ tile, steps: 2, colour: tile === 0 || tile === 1 || tile === 4 ? BLACK : GREEN })));
        expect(strongest(at(0))).toBe('clear');
        expect(at(1)[3]).toBe(255);
        expect(at(4)[3]).toBe(255);
    });

    it('FFT-19: a pure red is held back, a plain colour is not', () => {
        const saturation = (c: readonly number[]): number => 1 - Math.min(...c.slice(0, 3)) / Math.max(...c.slice(0, 3));
        const at = (colour: number) => paint(1, [{ height: 2 }], [{ tile: 0, steps: 2, colour }])(0);
        expect(saturation(at(RED))).toBeLessThan(0.8);
        expect(strongest(at(RED))).toBe('red');
        const plain = at(20 | (16 << 5) | (12 << 10));
        expect(saturation(plain)).toBeCloseTo(0.4, 1);
    });

    it('FFT-18: a dark battlefield is raised, and a bright one left as it is', () => {
        const grey = (v: number) => paint(1, [{ height: 2 }], [{ tile: 0, steps: 2, colour: v | (v << 5) | (v << 10) }])(0)[0] ?? 0;
        expect(grey(4)).toBeGreaterThan(4 * 8.2 * 1.8);
        expect(grey(20)).toBeCloseTo(20 * 8.2, -1);
    });

    it('FFT-18: a shadow lies under a drop, and none where a slope runs on into the next tile', () => {
        const flat = (tiles: readonly TileSpec[]) => paint(2, tiles, [{ tile: 0, steps: 1, colour: GREEN }, { tile: 1, steps: 1, colour: GREEN }]);
        const byTheSide = (tiles: readonly TileSpec[]) => flat(tiles)(0, [0.95, 0.5])[1] ?? 0;
        const [plain, slope, drop] = [byTheSide([{ height: 1 }, { height: 1 }]), byTheSide([{ height: 1, rise: 2, slope: 0x52 }, { height: 3 }]), byTheSide([{ height: 1 }, { height: 3 }])];
        expect(slope).toBe(plain);
        expect(drop).toBeLessThan(plain * 0.9);
        /* the same middles, but the sides that meet are two steps apart */
        expect(byTheSide([{ height: 1, rise: 2, slope: 0x58 }, { height: 1, rise: 2, slope: 0x58 }])).toBeLessThan(plain * 0.9);
    });
});
