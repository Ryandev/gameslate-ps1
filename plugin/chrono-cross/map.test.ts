import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkMissionLabels, type FloorplanDrawing, type InputFile } from '@gameslate/sdk';
import { consolePsx } from '../fake-psx.js';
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
import { ccSource } from './source.js';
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
        30_000,
    );

    const parseDrawnTriangles = (
        drawing: FloorplanDrawing,
    ): Array<readonly [[number, number], [number, number], [number, number]]> => {
        const tris: Array<readonly [[number, number], [number, number], [number, number]]> = [];
        const re = /^M(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)L(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)L(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)Z$/;
        for (const layer of drawing.layers) {
            if (!layer.fill) continue;
            for (const p of layer.paths) {
                const m = re.exec(p);
                if (!m) continue;
                tris.push([
                    [Number(m[1]), Number(m[2])],
                    [Number(m[3]), Number(m[4])],
                    [Number(m[5]), Number(m[6])],
                ]);
            }
        }
        return tris;
    };

    const pointInsideDrawnFloor = (
        u: number,
        w: number,
        tris: ReadonlyArray<readonly [[number, number], [number, number], [number, number]]>,
    ): boolean => {
        /* 0.5 SVG-unit tolerance accounts for `fmt()` 0.1-px vertex rounding on shared edges */
        const eps = 0.5;
        return tris.some(([a, b, c]) => {
            const d1 = (u - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (w - b[1]);
            const d2 = (u - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (w - c[1]);
            const d3 = (u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (w - a[1]);
            const hasNeg = d1 < -eps || d2 < -eps || d3 < -eps;
            const hasPos = d1 > eps || d2 > eps || d3 > eps;
            return !(hasNeg && hasPos);
        });
    };

    it.runIf(Boolean(cd1Path))(
        'draws the switchable multi-level floor groups (attr 72..75) of the prologue rooms as conditional floor',
        () => {
            const extractor = ccExtractor();
            const outputs = extractor.buildAsset('fort-dragonia-prologue', [fileInput(cd1Path ?? '')]);
            const locOut = outputs.find(o => o.kind === 'location');
            expect(locOut?.kind).toBe('location');
            if (!locOut || locOut.kind !== 'location') throw new Error('missing fort-dragonia-prologue');

            const drawingsById = new Map<string, FloorplanDrawing>();
            for (const out of outputs) {
                if (out.kind === 'floorplan') drawingsById.set(out.id, out.drawing);
            }

            /* Fort Dragonia Room 23: live PC position `(x: 0, y: 0, z: 0, roomId: 23)` */
            const r23Layer = locOut.location.map?.layers.find(l => l.rooms?.includes(23));
            const r23Drawing = drawingsById.get('fort-dragonia-prologue-r23');
            expect(r23Layer).toBeDefined();
            expect(r23Drawing).toBeDefined();
            const r23Tris = parseDrawnTriangles(r23Drawing!);
            /* 0 main floor + 0 conditional + 0 switchable (`attr[72..75]`) = 0 triangles */
            expect(r23Tris).toHaveLength(0);
            const [a23, b23, tx23, c23, d23, ty23] = r23Layer!.affine;
            const u23 = a23 * 0 + b23 * 0 + tx23;
            const w23 = c23 * 0 + d23 * 0 + ty23;
            expect(pointInsideDrawnFloor(u23, w23, r23Tris)).toBe(true);

            /* Fort Dragonia Room 22: crystal arrival elevator `(x: 0, y: 0, z: 0, roomId: 22)` */
            const r22Layer = locOut.location.map?.layers.find(l => l.rooms?.includes(22));
            const r22Drawing = drawingsById.get('fort-dragonia-prologue-r22');
            const r22Tris = parseDrawnTriangles(r22Drawing!);
            const [a22, b22, tx22, c22, d22, ty22] = r22Layer!.affine;
            expect(pointInsideDrawnFloor(a22 * 0 + b22 * 0 + tx22, c22 * 0 + d22 * 0 + ty22, r22Tris)).toBe(
                true,
            );
        },
    );

    const ccSnapshotsDir = process.env.CC_SNAPSHOTS;
    it.runIf(Boolean(cd1Path && ccSnapshotsDir))(
        'places every live replay in_stage position sample inside its drawn room floorplan',
        () => {
            const inputs = [
                fileInput(cd1Path ?? ''),
                ...(cd2Path ? [fileInput(cd2Path)] : []),
            ];
            const extractor = ccExtractor();
            const builtLocations = new Map<
                string,
                {
                    layers: NonNullable<
                        Extract<ReturnType<typeof extractor.buildAsset>[number], { kind: 'location' }>['location']['map']
                    >['layers'];
                    trisByLayerId: Map<
                        string,
                        Array<readonly [[number, number], [number, number], [number, number]]>
                    >;
                }
            >();

            const getBuiltLocation = (locId: string) => {
                let cached = builtLocations.get(locId);
                if (!cached) {
                    const outs = extractor.buildAsset(locId, inputs);
                    const loc = outs.find(o => o.kind === 'location');
                    if (!loc || loc.kind !== 'location' || !loc.location.map) {
                        throw new Error(`missing map for ${locId}`);
                    }
                    const trisByLayerId = new Map<
                        string,
                        Array<readonly [[number, number], [number, number], [number, number]]>
                    >();
                    for (const o of outs) {
                        if (o.kind === 'floorplan') {
                            trisByLayerId.set(o.id, parseDrawnTriangles(o.drawing));
                        }
                    }
                    cached = { layers: loc.location.map.layers, trisByLayerId };
                    builtLocations.set(locId, cached);
                }
                return cached;
            };

            const frames = fs
                .readdirSync(ccSnapshotsDir ?? '')
                .filter(f => fs.existsSync(path.join(ccSnapshotsDir ?? '', f, 'ram.bin')))
                .sort();
            let checkedSamples = 0;
            const outsideSamples: string[] = [];

            for (const frame of frames) {
                const psx = consolePsx(CC_US_CD1_BUILD);
                psx.ram.set(fs.readFileSync(path.join(ccSnapshotsDir ?? '', frame, 'ram.bin')));
                const state = ccSource.createSession(psx.memory)?.poll();
                if (
                    !state ||
                    state.phase !== 'in_stage' ||
                    !state.position ||
                    state.position.roomId === undefined ||
                    state.locationId === 'menus' ||
                    state.locationId === 'cutscene'
                ) {
                    continue;
                }
                const { layers, trisByLayerId } = getBuiltLocation(state.locationId);
                const layer = layers.find(l => l.rooms?.includes(state.position!.roomId!));
                if (!layer || !layer.affine) {
                    outsideSamples.push(`${frame}: missing layer for ${state.locationId} room ${state.position.roomId}`);
                    continue;
                }
                const tris = trisByLayerId.get(layer.id) ?? [];
                const [a, b, tx, c, d, ty] = layer.affine;
                const u = a * state.position.x + b * state.position.z + tx;
                const w = c * state.position.x + d * state.position.z + ty;
                checkedSamples += 1;
                if (!pointInsideDrawnFloor(u, w, tris)) {
                    outsideSamples.push(
                        `${frame}: ${state.locationId} r${state.position.roomId} (${state.position.x}, ${state.position.y}, ${state.position.z}) -> (${u.toFixed(1)}, ${w.toFixed(1)}) outside drawn floor`,
                    );
                }
            }

            expect(checkedSamples).toBeGreaterThan(0);
            expect(outsideSamples).toEqual([]);
        },
        30_000,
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
