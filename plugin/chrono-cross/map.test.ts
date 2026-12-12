import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkMissionLabels, type InputFile } from '@gameslate/sdk';
import { type Vec3 } from '../topdown.js';
import { validOutput } from '../valid-output.js';
import { CC_US_CD1_BUILD, CC_US_CD2_BUILD, ccExtractor } from './assets.js';
import {
    buildCcLocationMap,
    CC_HEADING_OFFSET_DEG,
    CC_HEADING_SIGN,
    ccAffineOf,
    ccPxAt,
    roomToDrawing,
} from './map.js';
import { ccPack } from './pack.js';
import { CC_MAP_LOCATIONS } from './places.js';
import type { RoomWalkmesh } from './walkmesh.js';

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

describe('Chrono Cross top-down walkmesh map & heading math', () => {
    it('projects North (+Z) up and rotates the map arrow along live (+cos theta, -sin theta) motion', () => {
        const room: RoomWalkmesh = {
            roomId: 27,
            vertices: [
                [-500, 0, -500],
                [500, 0, -500],
                [500, 0, 500],
                [-500, 0, 500],
            ],
            triangles: [
                {
                    v0: 0,
                    v1: 1,
                    v2: 2,
                    neighbors: [-1, -1, 1],
                    attrFlags: 0,
                    walkable: true,
                    conditional: false,
                },
                {
                    v0: 0,
                    v1: 2,
                    v2: 3,
                    neighbors: [0, -1, -1],
                    attrFlags: 0,
                    walkable: true,
                    conditional: false,
                },
            ],
            boundaryEdges: [
                [
                    [-500, 0, -500],
                    [500, 0, -500],
                ],
                [
                    [500, 0, -500],
                    [500, 0, 500],
                ],
            ],
            entrances: [{ index: 0, position: [0, 0, 0], level: 0 }],
            doorways: [{ destRoom: 252, destEntrance: 0, position: [450, 0, 0] }],
        };

        const { fit } = roomToDrawing(room);
        const [a, b, tx, c, d, ty] = ccAffineOf(fit);
        const start: Vec3 = [0, 0, 0];
        const [u0, w0] = ccPxAt(fit, start);
        expect(a * 250 + b * 125 + tx).toBeCloseTo(ccPxAt(fit, [250, 0, 125])[0], 6);
        expect(c * 250 + d * 125 + ty).toBeCloseTo(ccPxAt(fit, [250, 0, 125])[1], 6);

        /* Check every 45 deg around the compass, including the 4 live Room 22 walk bearings:
         * 270° -> North (+Z, arrow 0°), 0° -> East (+X, arrow 90°),
         * 90° -> South (-Z, arrow 180°), 180° -> West (-X, arrow 270°). */
        for (const thetaUnits of [0, 512, 1024, 1536, 2048, 2560, 3072, 3584]) {
            const rad = (thetaUnits * 2 * Math.PI) / 4096;
            const stepped: Vec3 = [Math.cos(rad) * 100, 0, -Math.sin(rad) * 100];
            const [u1, w1] = ccPxAt(fit, stepped);
            const du = u1 - u0;
            const dw = w1 - w0;
            const len = Math.hypot(du, dw);

            const headingDeg = (thetaUnits * 360) / 4096;
            const arrowDeg = (CC_HEADING_SIGN * headingDeg + CC_HEADING_OFFSET_DEG) % 360;
            const arrowRad = (arrowDeg * Math.PI) / 180;
            /* Screen vector of an arrow pointing up (0, -1) at 0 deg rotated CW by arrowDeg */
            const arrowU = Math.sin(arrowRad);
            const arrowW = -Math.cos(arrowRad);

            expect(du / len).toBeCloseTo(arrowU, 6);
            expect(dw / len).toBeCloseTo(arrowW, 6);
        }

        const built = buildCcLocationMap(
            { id: 'arni-village', name: 'Arni Village', discNumber: 1 },
            [room],
        );
        expect(built.drawings).toHaveLength(1);
        expect(
            validOutput({
                kind: 'floorplan',
                id: built.drawings[0]?.id ?? 'x',
                drawing: built.drawings[0]?.drawing ?? { width: 1, height: 1, layers: [] },
            }),
        ).toBe(true);
        expect(validOutput({ kind: 'location', id: 'arni-village', location: built.location })).toBe(
            true,
        );
        expect(built.location.map?.layers[0]?.landmarks[0]?.label).toBe(
            'To World Map (Home World)',
        );
    });

    const cd1Path = process.env.CC_CD1_ROM;
    const cd2Path = process.env.CC_CD2_ROM;
    it.runIf(Boolean(cd1Path && cd2Path))(
        'extracts all 36 Chrono Cross location maps and stbl chapter labels across US Disc 1 & Disc 2',
        () => {
            const inputs = [fileInput(cd1Path ?? ''), fileInput(cd2Path ?? '')];
            const extractor = ccExtractor();
            const listed = extractor.listAssets(inputs, 'folder');
            expect(listed.notes).toEqual([]);
            /* 1 icons asset + 1 chapters labels asset + all 36 playable map locations */
            expect(listed.assets).toHaveLength(2 + CC_MAP_LOCATIONS.length);

            let iconCount = 0;
            let capeHowlChestLabels: string[] = [];
            let worldMapLabels: string[] = [];

            for (const asset of listed.assets) {
                const outputs = extractor.buildAsset(asset.id, inputs);
                expect(outputs.length, asset.id).toBeGreaterThan(0);
                for (const out of outputs) {
                    expect(validOutput(out), `${asset.id} -> ${out.kind}:${out.id}`).toBe(true);
                    if (out.kind === 'image') {
                        iconCount += 1;
                        expect(out.width).toBe(64);
                        expect(out.height).toBe(64);
                    }
                    if (out.kind === 'labels') {
                        expect(() =>
                            checkMissionLabels(ccPack.catalogue, out.missions),
                        ).not.toThrow();
                        const stblValues = new Set(
                            Object.values(out.missions ?? {}).map(s => s.trim().toLowerCase()),
                        );
                        expect(Object.keys(out.missions ?? {}).length).toBe(
                            ccPack.catalogue.missions.length,
                        );
                        /* Committed fallback chapter titles never duplicate disc `stbl` prose */
                        for (const mission of ccPack.catalogue.missions) {
                            expect(
                                stblValues.has(mission.title.trim().toLowerCase()),
                                mission.id,
                            ).toBe(false);
                        }
                    }
                    if (out.kind === 'location' && out.id === 'cape-howl') {
                        capeHowlChestLabels = (out.location.map?.layers ?? []).flatMap(l =>
                            l.landmarks.filter(p => p.collectedBy !== undefined).map(p => p.label),
                        );
                    }
                    if (out.kind === 'location' && out.id === 'world-map-home') {
                        worldMapLabels = (out.location.map?.layers ?? []).flatMap(l =>
                            l.landmarks.map(p => p.label),
                        );
                    }
                }
            }

            /* One portrait per character the catalogue lists (and Lynx), one icon per Key Item */
            expect(iconCount).toBe(CC_CHARACTERS.length + 1 + CC_KEY_ITEMS.length);
            expect(capeHowlChestLabels.length).toBeGreaterThanOrEqual(2);
            expect(
                capeHowlChestLabels.every(label => label.startsWith('Chest: ') && label.length > 8),
            ).toBe(true);
            expect(worldMapLabels).toEqual(
                expect.arrayContaining(['Arni Village', 'Termina', 'Cape Howl', 'Fort Dragonia']),
            );
        },
    );

    it('reports helpful notes when no Chrono Cross US disc is supplied', () => {
        const extractor = ccExtractor();
        const res = extractor.listAssets(
            [
                {
                    name: 'readme.txt',
                    size: 4,
                    read: () => new Uint8Array([1, 2, 3, 4]),
                },
            ],
            'folder',
        );
        expect(res.assets).toEqual([]);
        expect(res.notes[0]).toMatch(/No Chrono Cross US disc/);
        expect(CC_US_CD1_BUILD).toBe('SLUS-01041.3d7086f2');
        expect(CC_US_CD2_BUILD).toBe('SLUS-01080.3d7086f2');
    });
});
