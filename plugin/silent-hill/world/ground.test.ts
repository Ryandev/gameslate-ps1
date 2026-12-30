import { describe, expect, it } from 'vitest';
import { shDrawnNear, type ShGround } from './ground.js';

/* A strip of 10 m, half a metre to a spot, drawn on either side of a channel. */
const ACROSS = 20;
const strip = (isDrawn: (column: number) => boolean): ShGround => ({
    left: 0, near: 0, across: ACROSS, down: 1, road: new Uint8Array(ACROSS), kind: Uint8Array.from({ length: ACROSS }, (_, i) => (isDrawn(i) ? 1 : 0)),
});
const seen = (ground: ShGround, gapM?: number): string => {
    const at = shDrawnNear(ground, gapM);
    return Array.from({ length: ACROSS }, (_, i) => (at(i / 2 + 0.25, 0.25) ? '#' : '.')).join('');
};

describe('where the game draws anything', () => {
    it('SH1-31: goes one step past a face, and no further', () => {
        expect(seen(strip(i => i < 4 || i > 15))).toBe('#####..........#####');
    });

    it('SH1-31: takes a gap for drawn that is no wider than it is asked to, and does not grow outwards', () => {
        const channel = (wide: number) => strip(i => (i >= 4 && i < 6) || (i >= 6 + wide && i < 8 + wide));
        expect(seen(channel(4), 1)).toBe('...##########.......');
        expect(seen(channel(8), 1)).toBe('...####......####...');
    });

    it('SH1-31: has nothing outside what it was asked of', () => {
        expect(shDrawnNear(strip(() => true))(-3, 0.25)).toBe(false);
    });
});
