import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodeHeights, isValidAssetOutput, type InputFile } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';
import { VS_US_BUILD } from './addresses.js';
import { vsExtractor } from './assets.js';
import { CHECKLISTS_ASSET_ID } from './checklists.js';
import {
    buildVsAreaMap,
    VS_HEADING_OFFSET_DEG,
    VS_HEADING_SIGN,
    VS_HEIGHTS_REACH,
    VS_MAP_COLOURS,
    vsPxAt,
    vsRoomToDrawing,
} from './map.js';
import { VS_PEOPLE } from './manual-text.js';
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
            ground: () => ({ triangles: [], edges: [] }),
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

    it('HEIGHT-01, HEIGHT-04, HEIGHT-05: a room hands over its ground, and keeps a line round its upper tile', () => {
        const slope: [Vec3, Vec3, Vec3] = [[256, 64, 256], [384, 64, 256], [384, 112, 384]];
        const { fit, drawing } = vsRoomToDrawing({
            mpdId: 25, sceneId: 1, isWorkshop: false, width: 8, height: 8,
            lowerTiles: [[2, 2]], upperTiles: [[4, 3], [2, 2]],
            wallSegments: [[[256, 0, 256], [384, 0, 256]]],
            ground: () => ({ triangles: [slope], edges: [[slope[0], slope[1]]] }),
            doors: [], chests: [], items: [],
        });
        expect(drawing.heights?.reach).toBe(VS_HEIGHTS_REACH);
        const { triangles, walls } = decodeHeights(drawing.heights?.data ?? new Uint8Array());
        const drawn = slope.flatMap(v => [...vsPxAt(fit, v), v[1]]);
        expect(triangles).toHaveLength(9);
        triangles.forEach((n, i) => expect(n).toBeCloseTo(drawn[i] ?? NaN, 2));
        expect([...walls].slice(4)).toEqual([64, 64]);
        const layer = (find: (l: (typeof drawing.layers)[number]) => boolean) => drawing.layers.filter(find);
        expect(layer(l => l.fill !== undefined).every(l => l.ground)).toBe(true);
        expect(layer(l => l.stroke === VS_MAP_COLOURS.tileGrid).map(l => l.ground)).toEqual([true]);
        expect(layer(l => l.stroke === VS_MAP_COLOURS.walls).map(l => l.walls)).toEqual([true]);
        const [upper] = layer(l => l.stroke === VS_MAP_COLOURS.upperEdge);
        expect(upper?.paths).toHaveLength(1);
        expect(upper?.ground ?? upper?.walls).toBeUndefined();
    });

    it('VS-29: a door into another area says the area its own warp opens on, though the room behind has a title', () => {
        const { location } = buildVsAreaMap({ id: 'wine-cellar', name: 'Wine Cellar' }, [{
            mpdId: 9, sceneId: 1, isWorkshop: false, width: 8, height: 8,
            lowerTiles: [[0, 0]], upperTiles: [], wallSegments: [], ground: () => ({ triangles: [], edges: [] }),
            doors: [{ destMpdId: 10, position: [20, 0, 20], lockLabel: 'Latch' }], chests: [], items: [],
        }], new Map([[10, 3]]), new Map([[10, 'Titled Room']]));
        expect(location.map?.layers[0]?.landmarks.filter(p => p.kind === 'exit').map(p => p.label)).toEqual(['To Sanctum (Latch)']);
    });

    it('VS-28: a room or a door the disc has no title for never goes by its number', () => {
        const room = (mpdId: number, isWorkshop: boolean, doors: readonly number[], at: readonly number[] = []) => ({
            mpdId, sceneId: 9, isWorkshop, width: 8, height: 8,
            lowerTiles: [[0, 0]] as const, upperTiles: [], wallSegments: [],
            ground: () => ({ triangles: [], edges: [] }),
            doors: doors.map((destMpdId, i): { destMpdId: number; position: Vec3 } => ({ destMpdId, position: [at[i] ?? 0, 0, 20] })), chests: [], items: [],
        });
        const layers = buildVsAreaMap({ id: 'wine-cellar', name: 'Wine Cellar' },
            [room(9, false, [11, 10, 11], [20, 20, 60]), room(10, false, []), room(11, false, []), room(12, true, [])], new Map(), new Map([[10, 'Titled Room']]),
        ).location.map?.layers;
        expect(layers?.map(l => l.name)).toEqual(['Area 1', 'Titled Room', 'Area 2', 'Workshop'].map(n => `Wine Cellar — ${n}`));
        /* one door with two rooms behind it has one pin, named for the one with a title */
        expect(layers?.[0]?.landmarks.filter(p => p.kind === 'exit').map(p => [p.id, p.label])).toEqual([['door_m9_0', 'To Titled Room'], ['door_m9_2', 'Doorway']]);
    });

    it('HEIGHT-07: a door\'s and a chest\'s pins are as high as the ground they are on', () => {
        const at = (x: number, y: number): [Vec3, Vec3, Vec3] => [[x, y, 0], [x + 128, y, 0], [x, y, 128]];
        const { location } = buildVsAreaMap({ id: 'wine-cellar', name: 'Wine Cellar' }, [{
            mpdId: 9, sceneId: 9, isWorkshop: false, width: 8, height: 8,
            lowerTiles: [[0, 0]], upperTiles: [], wallSegments: [],
            ground: () => ({ triangles: [at(0, 640), at(256, 128)], edges: [] }),
            doors: [{ destMpdId: null, position: [20, 0, 20] }],
            chests: [{ chestFlagIndex: 3, position: [276, 0, 20] }], items: [],
        }], new Map());
        const pins = location.map?.layers[0]?.landmarks.filter(p => p.kind !== 'calibration');
        expect(pins?.map(p => p.world)).toEqual([[20, 640, 20], [276, 128, 20]]);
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

            let iconCount = 0;
            let wineCellarLayerNames: string[] = [];
            let wineCellarPinLabels: string[] = [];

            /* the rooms' pictures have a test of their own: painted.disc.test.ts */
            const besides = listed.assets.filter(a => !a.id.startsWith('picture-'));
            expect(besides).toHaveLength(3 + VS_AREAS.length);
            for (const asset of besides) {
                const outputs = extractor.buildAsset(asset.id, inputs);
                expect(outputs.length, asset.id).toBeGreaterThan(asset.id === CHECKLISTS_ASSET_ID ? 0 : 1);
                for (const out of outputs) {
                    expect(isValidAssetOutput(out), `${asset.id} -> ${out.kind}:${out.id}`).toBe(true);
                    /* HEIGHT-01: every room */
                    if (out.kind === 'floorplan') expect(out.drawing.heights, out.id).toBeDefined();
                    if (out.kind === 'image') {
                        iconCount += 1;
                        /* VS-11: a person stands 128 high, an icon is 64 square */
                        const side = out.id.startsWith('vs_person_') ? 128 : 64;
                        expect([out.width, out.height], out.id).toEqual([side, side]);
                    }
                    if (out.kind === 'location' && out.id === 'wine-cellar') {
                        wineCellarLayerNames = (out.location.map?.layers ?? []).map(l => l.name);
                        wineCellarPinLabels = (out.location.map?.layers ?? []).flatMap(l =>
                            l.landmarks.map(p => p.label),
                        );
                    }
                }
            }
            expect(iconCount).toBe(8 + VS_PEOPLE.length);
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
