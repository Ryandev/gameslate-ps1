import { describe, expect, it } from 'vitest';
import type { GroundTriangle } from '../height-shading.js';
import type { Vec3 } from '../topdown.js';
import { waterInSight, type WaterShape } from './waterline.js';

const areaOf = (shapes: readonly WaterShape[]): number =>
    shapes.reduce((sum, shape) => sum + Math.abs(shape.reduce((so, [x, , z], i) => {
        const [nx, , nz] = shape[(i + 1) % shape.length] ?? [0, 0, 0];
        return so + x * nz - nx * z;
    }, 0)) / 2, 0);
const flat = (y: number, ...at: readonly [number, number][]): GroundTriangle => {
    const [a, b, c] = at.map(([x, z]): Vec3 => [x, y, z]);
    if (!a || !b || !c) throw new Error('three corners');
    return [a, b, c];
};
const pond = [flat(0, [0, 0], [10, 0], [0, 10]), flat(0, [10, 0], [10, 10], [0, 10])];

describe('Soul Reaver’s water in Outline', () => {
    it('SR-13: ground over the water takes its own shape out of it, and nothing else', () => {
        const bridge = [flat(2, [-5, 4], [15, 4], [15, 6]), flat(2, [-5, 4], [15, 6], [-5, 6])];
        expect(areaOf(waterInSight(pond, bridge))).toBeCloseTo(80, 6);
        const island = [flat(1, [2, 2], [4, 2], [2, 4])];
        expect(areaOf(waterInSight(pond, island))).toBeCloseTo(98, 6);
    });

    it('SR-13: the ground under it, or beside it, leaves it whole', () => {
        const [bed, bank] = [flat(-3, [0, 0], [10, 0], [0, 10]), flat(4, [10, 0], [20, 0], [10, 10])];
        expect(waterInSight(pond, [bed, bank])).toEqual(pond);
    });

    it('SR-13: water with ground over all of it isn’t seen', () => {
        expect(waterInSight(pond, [flat(5, [-20, -20], [50, -20], [-20, 50])])).toEqual([]);
    });
});
