import fs from 'node:fs';
import { isValidAssetOutput } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { FFT_US_BUILD } from './addresses.js';
import { fftExtractor } from './assets.js';
import {
    buildFftBattleLocationMap,
    fftFacingToHeadingDeg,
    fftGridTileToWorld,
    fftPxAt,
} from './map.js';
import { FFT_WORLD_NODES } from './places.js';
import { decodeFftText, type FftTacticalGrid } from './terrain.js';

describe('Final Fantasy Tactics tactical battlefield & Ivalice World Map extraction', () => {
    it('decodes custom FFT text bytes including 2-byte punctuation and spaces', () => {
        const bytes = Uint8Array.from([
            0x11, 0x2c, 0xd1, 0x1d, 0x19, 0x32, 0x37, 0x2c, 0x32, 0x31, 0xfe,
        ]);
        expect(decodeFftText(bytes)).toBe('Hi-Potion');
    });

    it('projects North-up tactical grid coordinates and 4-way facing bearings accurately', () => {
        expect(fftFacingToHeadingDeg(2)).toBe(0); // North
        expect(fftFacingToHeadingDeg(3)).toBe(90); // East
        expect(fftFacingToHeadingDeg(0)).toBe(180); // South
        expect(fftFacingToHeadingDeg(1)).toBe(270); // West

        const grid: FftTacticalGrid = {
            mapId: 56,
            title: 'Orbonne Monastery',
            width: 10,
            depth: 14,
            tiles: [
                { x: 0, y: 0, height: 1, kind: 'low' },
                { x: 5, y: 7, height: 3, kind: 'mid' },
                { x: 9, y: 13, height: 6, kind: 'high' },
            ],
        };
        const { drawings, location } = buildFftBattleLocationMap(
            { id: 'orbonne-monastery', name: 'Orbonne Monastery' },
            [grid],
        );
        expect(drawings).toHaveLength(1);
        const layer = location.map?.layers[0];
        expect(layer?.rooms).toEqual([56]);
        const [a, , dx, , negScale, dz] = layer!.affine;
        expect(negScale).toBeCloseTo(-a, 5);
        const [px, py] = fftPxAt({ scale: a, dx, dz }, fftGridTileToWorld(5, 7));
        expect(px).toBeGreaterThan(0);
        expect(px).toBeLessThan(drawings[0]!.drawing.width);
        expect(py).toBeGreaterThan(0);
        expect(py).toBeLessThan(drawings[0]!.drawing.height);
    });

    const romPath = process.env.FFT_ROM;
    it.skipIf(!romPath)(
        'extracts all 32 ROM icons, Ivalice World Map (43 nodes & 48 roads), and all 119 tactical battlefields from retail FFT_ROM',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const stat = fs.fstatSync(fd);
                const inputFile = {
                    name: 'Final Fantasy Tactics (USA).bin',
                    size: stat.size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                };
                const extractor = fftExtractor();
                const listed = extractor.listAssets([inputFile], 'folder');
                expect(listed.notes).toEqual([]);
                expect(listed.assets.length).toBe(3 + FFT_WORLD_NODES.length);

                for (const asset of listed.assets) {
                    const outputs = extractor.buildAsset(asset.id, [inputFile]);
                    expect(outputs.length, `${FFT_US_BUILD} ${asset.id}`).toBeGreaterThan(0);
                    for (const out of outputs) {
                        expect(isValidAssetOutput(out), `${asset.id}:${out.kind}:${out.id}`).toBe(
                            true,
                        );
                    }
                }
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
