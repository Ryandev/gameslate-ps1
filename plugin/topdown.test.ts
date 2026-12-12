import { describe, expect, it } from 'vitest';
import { affineOf, fitTopDownSquare, padWithCalibration, pxAt, svgAt } from './topdown.js';

describe('topdown projection', () => {
    it('projects world (x, z) identically through pxAt and affineOf and pads landmarks to 3', () => {
        const fit = fitTopDownSquare([
            [-500, 0, -250],
            [500, 10, 250],
        ]);
        const [a, b, tx, c, d, ty] = affineOf(fit);
        const pt: [number, number, number] = [250, 5, -125];
        const [u, v] = pxAt(fit, pt);
        expect(a * pt[0] + b * pt[2] + tx).toBeCloseTo(u, 6);
        expect(c * pt[0] + d * pt[2] + ty).toBeCloseTo(v, 6);
        expect(svgAt(fit, [0, 0, 0])).toBe('500 500');
        expect(padWithCalibration(fit, [])).toHaveLength(3);
    });
});
