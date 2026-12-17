import { describe, expect, it } from 'vitest';
import { assetProblems, validOutput } from './valid-output.js';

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

describe('assetProblems', () => {
    const drawing = { width: 10, height: 10, layers: [{ fill: '#283440', paths: ['M0 0L1 0L1 1Z'] }] };
    const layer = (id: string, svg: string) => ({
        id,
        name: id,
        priority: 1,
        rooms: [],
        svg,
        affine: [1, 0, 0, 0, 1, 0] as [number, number, number, number, number, number],
        headingOffsetDeg: 0,
        headingSign: 1 as const,
        /* the schema wants three pins a layer */
        landmarks: [0, 1, 2].map(i => ({
            id: `pin_${i}`,
            label: 'Pin',
            world: [i, 0, 0] as [number, number, number],
            kind: 'poi' as const,
        })),
    });
    const location = (...layers: ReturnType<typeof layer>[]) => ({
        kind: 'location' as const,
        id: 'zone',
        location: { name: 'Zone', map: { viewBox: [10, 10] as [number, number], hysteresisMs: 200, layers } },
    });

    it('passes a location whose every layer draws a floorplan of the same asset', () => {
        expect(
            assetProblems([
                { kind: 'floorplan', id: 'zone', drawing },
                { kind: 'floorplan', id: 'whole', drawing },
                location(layer('zone', 'maps/zone.svg'), layer('zone-whole', 'maps/whole.svg')),
            ]),
        ).toEqual([]);
    });

    it("names a layer drawing a floorplan another asset builds, as the core's writer refuses it", () => {
        expect(
            assetProblems([
                { kind: 'floorplan', id: 'zone', drawing },
                location(layer('zone', 'maps/zone.svg'), layer('zone-whole', 'maps/whole.svg')),
            ]),
        ).toEqual(["zone: layer zone-whole names maps/whole.svg, which this asset doesn't build"]);
    });

    it('names an output that fails the schema', () => {
        expect(assetProblems([{ kind: 'floorplan', id: 'Not An Id!', drawing }])).toHaveLength(1);
    });
});
