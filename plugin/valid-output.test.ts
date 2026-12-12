import { describe, expect, it } from 'vitest';
import { validOutput } from './valid-output.js';

describe('validOutput', () => {
    it('validates floorplan and raw RGBA image outputs the way the core sandbox does', () => {
        expect(
            validOutput({
                kind: 'floorplan',
                id: 'room-1',
                drawing: {
                    width: 1000,
                    height: 1000,
                    layers: [{ fill: '#283440', paths: ['M0 0L100 0L100 100Z'] }],
                },
            }),
        ).toBe(true);
        expect(
            validOutput({
                kind: 'image',
                id: 'icon_1',
                purpose: 'icon',
                width: 4,
                height: 3,
                pixels: new Uint8Array(48),
            }),
        ).toBe(true);
        expect(
            validOutput({
                kind: 'image',
                id: 'icon_1',
                purpose: 'icon',
                width: 4,
                height: 3,
                pixels: new Uint8Array(8),
            }),
        ).toBe(false);
    });
});
