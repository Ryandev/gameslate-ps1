import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isValidAssetOutput, type InputFile } from '@gameslate/sdk';
import type { Vec3 } from '../topdown.js';
import { VS_US_BUILD } from './addresses.js';
import { vsExtractor } from './assets.js';
import { CHECKLISTS_ASSET_ID } from './checklists.js';
import {
    buildVsAreaMap,
    VS_HEADING_OFFSET_DEG,
    VS_HEADING_SIGN,
    vsPxAt,
    vsRoomToDrawing,
} from './map.js';
import type { VsRoomFloorplan } from './mpd.js';
import { VS_AREAS } from './places.js';

function fileInput(filePath: string): InputFile {
    const fd = fs.openSync(filePath, 'r');
    const size = fs.fstatSync(fd).size;
    return {
        name: path.basename(filePath),
        size,
        read(offset, length) {
            const buf = new Uint8Array(length);
            const got = fs.readSync(fd, buf, 0, length, offset);
            return got === length ? buf : buf.subarray(0, got);
        },
    };
}

describe('Vagrant Story North-up walkmesh floorplan & heading math', () => {
    it('aligns North (+Z) up, East (+X) right, and rotates facing bearings accurately', () => {
        const room: VsRoomFloorplan = {
            mpdId: 25,
            sceneId: 1,
            isWorkshop: false,
            width: 8,
            height: 8,
            lowerTiles: [
                [2, 2],
                [3, 2],
                [2, 3],
                [3, 3],
            ],
            upperTiles: [[4, 3]],
            wallSegments: [
                [
                    [256, 0, 256],
                    [512, 0, 256],
                ],
            ],
            doors: [{ destMpdId: 26, position: [384, 0, 512] }],
            chests: [{ chestFlagIndex: 3, position: [320, 0, 320] }],
            items: [],
        };

        const { fit } = vsRoomToDrawing(room);
        const origin: Vec3 = [384, 0, 384];
        const [u0, w0] = vsPxAt(fit, origin);

        /* Verify all 8 compass bearings: 0x800=N(+Z), 0xC00=E(+X), 0x000=S(-Z), 0x400=W(-X) */
        for (const facing of [0x000, 0x200, 0x400, 0x600, 0x800, 0xa00, 0xc00, 0xe00]) {
            const theta = (facing * 2 * Math.PI) / 4096;
            /* Forward world vector from spec §5.3: (-sin(theta), -cos(theta)) */
            const stepped: Vec3 = [
                origin[0] - Math.sin(theta) * 128,
                0,
                origin[2] - Math.cos(theta) * 128,
            ];
            const [u1, w1] = vsPxAt(fit, stepped);
            const du = u1 - u0;
            const dw = w1 - w0;
            const len = Math.hypot(du, dw);

            const headingDeg = (facing * 360) / 4096;
            const arrowDeg = VS_HEADING_SIGN * headingDeg + VS_HEADING_OFFSET_DEG;
            const arrowRad = (arrowDeg * Math.PI) / 180;
            expect(du / len).toBeCloseTo(Math.sin(arrowRad), 6);
            expect(dw / len).toBeCloseTo(-Math.cos(arrowRad), 6);
        }

        const built = buildVsAreaMap(
            { id: 'wine-cellar', name: 'Wine Cellar' },
            [room],
            new Map([[26, 2]]),
        );
        expect(built.location.map?.layers[0]?.landmarks[0]?.label).toBe('To Catacombs');
        expect(built.location.map?.layers[0]?.landmarks[1]?.collectedBy).toEqual({
            flag: 'chest_3',
        });
        expect(isValidAssetOutput({ kind: 'location', id: 'wine-cellar', location: built.location })).toBe(
            true,
        );
    });

    /* reads the whole disc and builds 30 assets, synchronously: 5.8 s in a loaded full check
     * (2026-12-17), past vitest's 5 s. Room, not a budget (testing.md, "Time under load") */
    const VS_EXTRACT_TIMEOUT_MS = 60_000;
    const vsPath = process.env.VS_ROM;
    it.runIf(Boolean(vsPath))(
        'extracts all 29 Lea Monde area maps from retail Vagrant Story (SLUS-01040.130240e8)',
        () => {
            const inputs = [fileInput(vsPath ?? '')];
            const extractor = vsExtractor();
            const listed = extractor.listAssets(inputs, 'folder');
            expect(listed.notes).toEqual([]);
            expect(listed.assets).toHaveLength(2 + VS_AREAS.length);

            let iconCount = 0;
            let wineCellarLayerNames: string[] = [];
            let wineCellarPinLabels: string[] = [];

            for (const asset of listed.assets) {
                const outputs = extractor.buildAsset(asset.id, inputs);
                expect(outputs.length, asset.id).toBeGreaterThan(asset.id === CHECKLISTS_ASSET_ID ? 0 : 1);
                for (const out of outputs) {
                    expect(isValidAssetOutput(out), `${asset.id} -> ${out.kind}:${out.id}`).toBe(true);
                    if (out.kind === 'image') {
                        iconCount += 1;
                        expect(out.width).toBe(64);
                        expect(out.height).toBe(64);
                    }
                    if (out.kind === 'location' && out.id === 'wine-cellar') {
                        wineCellarLayerNames = (out.location.map?.layers ?? []).map(l => l.name);
                        wineCellarPinLabels = (out.location.map?.layers ?? []).flatMap(l =>
                            l.landmarks.map(p => p.label),
                        );
                    }
                }
            }
            expect(iconCount).toBe(8);
            expect(
                wineCellarLayerNames.some(
                    name => name.startsWith('Wine Cellar — ') && !name.includes('Room '),
                ),
            ).toBe(true);
            expect(
                wineCellarPinLabels.some(label => /^To .+ \(.+ Sigil\)$/.test(label)),
            ).toBe(true);
            expect(VS_US_BUILD).toBe('SLUS-01040.130240e8');
        },
        VS_EXTRACT_TIMEOUT_MS,
    );
});
