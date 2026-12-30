import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkMissionLabels, decodeHeights, isValidAssetOutput, type FloorplanDrawingOutput, type InputFile } from '@mabelguide/sdk';
import { consolePsx } from '../fake-psx.js';
import { BRIDGE_OUTLINE } from '../height-shading.js';
import { type Vec3 } from '../topdown.js';
import { isTakenPin } from '../treasure-pins.js';
import { CC_US_CD1_BUILD, CC_US_CD2_BUILD, ccExtractor } from './assets.js';
import {
    buildCcLocationMap,
    CC_HEADING_OFFSET_DEG,
    CC_HEADING_SIGN,
    CC_HEIGHTS_REACH,
    CC_MAP_COLOURS,
    ccAffineOf,
    ccPxAt,
    roomToDrawing,
} from './map.js';
import { pointOnFloor } from './disc.fixtures.js';
import { ccPack } from './pack.js';
import { CC_BOSS_PICTURES } from './bosses.js';
import { CC_CHARACTERS } from './characters.js';
import { CC_KEY_ITEMS } from './items.js';
import { CC_MAP_LOCATIONS } from './places.js';
import { ccSource } from './source.js';
import type { RoomChest } from './walkmesh.js';
import { parseTriangles, type RoomWalkmesh } from './walkmesh.js';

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
            isValidAssetOutput({
                kind: 'floorplan',
                id: built.drawings[0]?.id ?? 'x',
                drawing: built.drawings[0]?.drawing ?? { width: 1, height: 1, layers: [] },
            }),
        ).toBe(true);
        expect(isValidAssetOutput({ kind: 'location', id: 'arni-village', location: built.location })).toBe(
            true,
        );
        expect(built.location.map?.layers[0]?.landmarks[0]?.label).toBe(
            'To World Map (Home World)',
        );
    });

    it('treats switchable walkmesh attrIndex 72..75 as conditional floor while keeping 0, 71, and 76 blocked', () => {
        const attrFlags = new Array<number>(83).fill(0);
        const blocked = 0x00800000;
        for (const idx of [0, 71, 72, 75, 76]) {
            attrFlags[idx] = blocked;
        }
        attrFlags[5] = 0x00200000; // ATTR_CONDITIONAL_MASK without blocked bit

        const testIndices = [0, 1, 5, 71, 72, 75, 76];
        const sub4 = new Uint8Array(4 + 14 * testIndices.length);
        const view = new DataView(sub4.buffer);
        view.setUint32(0, testIndices.length, true);
        testIndices.forEach((attrIndex, i) => {
            const off = 4 + 14 * i;
            view.setUint16(off + 0, 0, true);
            view.setUint16(off + 2, 1, true);
            view.setUint16(off + 4, 2, true);
            view.setInt16(off + 6, -1, true);
            view.setInt16(off + 8, -1, true);
            view.setInt16(off + 10, -1, true);
            view.setInt16(off + 12, attrIndex, true);
        });

        const tris = parseTriangles(sub4, 3, attrFlags);
        expect(
            tris.map((t, i) => ({
                attrIndex: testIndices[i],
                walkable: t.walkable,
                conditional: t.conditional,
            })),
        ).toEqual([
            { attrIndex: 0, walkable: false, conditional: false },
            { attrIndex: 1, walkable: true, conditional: false },
            { attrIndex: 5, walkable: true, conditional: true },
            { attrIndex: 71, walkable: false, conditional: false },
            { attrIndex: 72, walkable: true, conditional: true },
            { attrIndex: 75, walkable: true, conditional: true },
            { attrIndex: 76, walkable: false, conditional: false },
        ]);
    });

    it('HEIGHT-01, HEIGHT-04, HEIGHT-05: a room hands over its floors y up, a line round the switched one, and pins as high', () => {
        const tri = (v0: number, conditional: boolean, walkable = true): RoomWalkmesh['triangles'][number] => ({
            v0, v1: v0 + 1, v2: v0 + 2, neighbors: [-1, -1, -1], attrFlags: 0, walkable, conditional,
        });
        /* the game's y runs down: a floor 120 up, a switched one 300 up, a wall */
        const vertices: Vec3[] = [[0, -120, 0], [100, -120, 0], [0, -120, 100], [200, -300, 0], [300, -300, 0], [200, -300, 100], [0, 0, 0], [10, 0, 0], [0, -900, 0]];
        const room: RoomWalkmesh = {
            roomId: 27, vertices, triangles: [tri(0, false), tri(3, true), tri(3, true), tri(6, false, false)],
            boundaryEdges: [[vertices[0] ?? [0, 0, 0], vertices[1] ?? [0, 0, 0]]],
            entrances: [], worldNodes: [{ entityIndex: 2, destRoom: null, label: 'Isle', position: [60, -30, 20] }], doorways: [{ destRoom: 28, destEntrance: 0, position: [50, -120, 10] }],
            chests: [{ entityIndex: 1, position: [220, -300, 10], heightKnown: false, lootCodes: [], kind: 'gift', opened: null, absent: [] }],
        };
        const { fit, drawing } = roomToDrawing(room);
        expect(drawing.heights?.reach).toBe(CC_HEIGHTS_REACH);
        const { triangles, walls } = decodeHeights(drawing.heights?.data ?? new Uint8Array());
        const drawn = vertices.slice(0, 6).flatMap(v => [...ccPxAt(fit, v), -v[1]]);
        expect(triangles).toHaveLength(18);
        triangles.forEach((n, i) => expect(n).toBeCloseTo(drawn[i] ?? NaN, 2));
        expect([...walls].slice(4)).toEqual([120, 120]);
        const byStroke = (stroke: string) => drawing.layers.filter(l => l.stroke === stroke);
        expect(drawing.layers.filter(l => l.fill).map(l => l.ground)).toEqual([true, true]);
        expect(drawing.layers.filter(l => l.stroke && !l.walls).map(l => l.stroke)).not.toContain('#2d5c6e');
        expect(byStroke(CC_MAP_COLOURS.walls).map(l => l.walls)).toEqual([true]);
        const [switched] = byStroke(CC_MAP_COLOURS.conditionalEdge);
        expect(switched?.paths).toHaveLength(3);
        expect(switched?.ground ?? switched?.walls).toBeUndefined();
        const pins = buildCcLocationMap({ id: 'arni-village', name: 'Arni Village', discNumber: 1 }, [room]).location.map?.layers[0]?.landmarks;
        expect(pins?.filter(p => p.kind !== 'calibration').map(p => p.world)).toEqual([[60, 120, 20], [50, 120, 10], [220, 300, 10]]);
    });

    it("NEXT-01: a world's map marks the way in to the place Next names, and only in that world", () => {
        const pinsOf = (id: string, roomId: number) => buildCcLocationMap({ id, name: id, discNumber: 1 }, [{
            roomId, vertices: [[0, 0, 0], [100, 0, 0], [0, 0, 100]],
            triangles: [{ v0: 0, v1: 1, v2: 2, neighbors: [-1, -1, -1], attrFlags: 0, walkable: true, conditional: false }],
            boundaryEdges: [], entrances: [], chests: [],
            worldNodes: ['Termina', "Death's Door", 'Shadow Forest'].map((label, i) => ({ entityIndex: 2 + i, destRoom: 77, label, position: [30, 0, 10 + i] })),
            doorways: [{ destRoom: 262, destEntrance: 0, position: [20, 0, 10] }],
        }]).location.map?.layers[0]?.landmarks.filter(p => p.kind !== 'calibration').map(p => p.goal?.pinId);
        expect(pinsOf('world-map-home', 252)).toEqual(['way_in_home_termina', 'way_in_home_deaths-door', undefined, undefined]);
        expect(pinsOf('world-map-another', 253)).toEqual(['way_in_another_termina', undefined, undefined, 'way_in_another_world-map-another']);
        expect(pinsOf('termina', 77)).toEqual([undefined, undefined, undefined, undefined]);
    });

    it('CC-31: the World Map is called that, and no room or door goes by the number the game has for it', () => {
        const mapOf = (id: string, name: string, roomIds: readonly number[], doors: readonly number[]) =>
            buildCcLocationMap({ id, name, discNumber: 1 }, roomIds.map(roomId => ({
                roomId, vertices: [[0, 0, 0], [100, 0, 0], [0, 0, 100]],
                triangles: [{ v0: 0, v1: 1, v2: 2, neighbors: [-1, -1, -1], attrFlags: 0, walkable: true, conditional: false }],
                boundaryEdges: [], entrances: [], chests: [], worldNodes: [],
                doorways: doors.map((destRoom, i) => ({ destRoom, destEntrance: 0, position: [20, 0, i === 0 ? 5 : 10] })),
            }))).location.map?.layers ?? [];
        const doorsOf = (layers: ReturnType<typeof mapOf>) => layers[0]?.landmarks.filter(p => p.kind === 'exit').map(p => p.label);

        const world = mapOf('world-map-home', 'World Map (Home World)', [250, 252, 254, 256], [252, 256]);
        expect(world.map(l => l.name)).toEqual([
            'World Map (Sea)', 'World Map (Land)', 'World Map (Home World) (Area 1)', 'World Map (Home World) (Area 2)',
        ]);
        expect(doorsOf(world)).toEqual(['To World Map', 'Doorway']);

        /* one door has one pin, whichever room its script picks, and says the place where one of them is another place */
        const village = mapOf('arni-village', 'Arni Village', [27, 28, 29], [28, 28, 29, 252]);
        expect(village.map(l => l.name)).toEqual(['Arni Village (Area 1)', 'Arni Village (Area 2)', 'Arni Village (Area 3)']);
        expect(doorsOf(village)).toEqual(['Doorway', 'To World Map (Home World)']);
    });

    it('CC-34: a door names another place only where a door there leads back, so no scene that carries the player off is named', () => {
        const doorTo = (id: string, room: number, destRoom: number) => buildCcLocationMap({ id, name: id, discNumber: 1 }, [{
            roomId: room, vertices: [[0, 0, 0], [100, 0, 0], [0, 0, 100]],
            triangles: [{ v0: 0, v1: 1, v2: 2, neighbors: [-1, -1, -1], attrFlags: 0, walkable: true, conditional: false }],
            boundaryEdges: [], entrances: [], chests: [], worldNodes: [], doorways: [{ destRoom, destEntrance: 0, position: [20, 0, 5] }],
        }]).location.map?.layers[0]?.landmarks.find(p => p.kind === 'exit')?.label;
        const roomOf = (id: string) => CC_MAP_LOCATIONS.find(l => l.id === id)?.rooms[0] ?? 0;
        expect(doorTo('viper-manor', roomOf('viper-manor'), roomOf('viper-manor-sewers'))).toMatch(/^To /);
        /* and where the player walks in with no door back, but not the other way about */
        expect(doorTo('deaths-door', 410, 470)).toBe('To The Dead Sea');
        expect(doorTo('the-dead-sea', 470, 410)).toBe('Doorway');
        expect(doorTo('fort-dragonia', 368, 371)).toBe('Doorway');
        expect(doorTo('fort-dragonia-prologue', 26, 31)).toBe('Doorway');
        /* the ending's rooms, from Chronopolis */
        expect(doorTo('chronopolis', 477, 479)).toBe('Doorway');
    });

    it('HEIGHT-03: a floor over another is outlined, apart from the marked fills and walls', () => {
        const flat = { neighbors: [-1, -1, -1], attrFlags: 0, walkable: true, conditional: false } as const;
        const over: [Vec3, Vec3, Vec3] = [[200, -400, 200], [400, -400, 200], [200, -400, 400]];
        const { drawing } = roomToDrawing({
            roomId: 27, vertices: [[0, 0, 0], [2000, 0, 0], [0, 0, 2000], ...over],
            triangles: [{ ...flat, v0: 0, v1: 1, v2: 2 }, { ...flat, v0: 3, v1: 4, v2: 5 }],
            boundaryEdges: [[over[0], over[1]]], entrances: [], doorways: [], chests: [],
        });
        const outline = drawing.layers.filter(l => l.stroke === BRIDGE_OUTLINE);
        expect(outline).toHaveLength(1);
        expect(outline[0]?.paths.length).toBeGreaterThan(0);
        expect(outline[0]?.ground ?? outline[0]?.walls).toBeUndefined();
    });

    it('HEIGHT-03: a floor 150 over another is a bridge, one 149 over it is not', () => {
        for (const [up, outlined] of [[150, true], [149, false]] as const) {
            const over: [Vec3, Vec3, Vec3] = [[200, -up, 200], [400, -up, 200], [200, -up, 400]];
            const { drawing } = roomToDrawing({
                roomId: 27, vertices: [[0, 0, 0], [2000, 0, 0], [0, 0, 2000], ...over],
                triangles: [0, 3].map(v0 => ({ v0, v1: v0 + 1, v2: v0 + 2, neighbors: [-1, -1, -1], attrFlags: 0, walkable: true, conditional: false })),
                boundaryEdges: [[over[0], over[1]]], entrances: [], doorways: [], chests: [],
            });
            expect(drawing.layers.some(l => l.stroke === BRIDGE_OUTLINE), `${up}`).toBe(outlined);
        }
    });

    it('HEIGHT-07: a pin whose record holds no height is as high as the floor it is on', () => {
        const { location } = buildCcLocationMap({ id: 'arni-village', name: 'Arni Village', discNumber: 1 }, [{
            roomId: 27, vertices: [[0, -300, 0], [100, -300, 0], [0, -300, 100]],
            triangles: [{ v0: 0, v1: 1, v2: 2, neighbors: [-1, -1, -1], attrFlags: 0, walkable: true, conditional: false }],
            boundaryEdges: [], entrances: [],
            worldNodes: [{ entityIndex: 2, destRoom: null, label: 'Isle', position: [30, 0, 10] }],
            doorways: [{ destRoom: 28, destEntrance: 0, position: [20, 0, 10] }],
            chests: [{ entityIndex: 1, position: [10, 0, 10], heightKnown: false, lootCodes: [], kind: 'gift', opened: null, absent: [] }],
        }]);
        expect(location.map?.layers[0]?.landmarks.map(p => p.world[1])).toEqual([300, 300, 300]);
    });

    it('CC-21: a thing the game puts above or below the floor there keeps its own height', () => {
        const thing: Omit<RoomChest, 'entityIndex' | 'heightKnown'> = { lootCodes: [], kind: 'thing', opened: null, absent: [], position: [10, -340, 10] };
        const heightOf = (heightKnown: boolean) =>
            buildCcLocationMap({ id: 'arni-village', name: 'Arni Village', discNumber: 1 }, [{
                roomId: 27, vertices: [[0, -80, 0], [100, -80, 0], [0, -80, 100]],
                triangles: [{ v0: 0, v1: 1, v2: 2, neighbors: [-1, -1, -1], attrFlags: 0, walkable: true, conditional: false }],
                boundaryEdges: [], entrances: [], worldNodes: [], doorways: [],
                chests: [{ ...thing, entityIndex: 1, heightKnown }],
            }]).location.map?.layers[0]?.landmarks.find(p => p.kind !== 'calibration')?.world[1];
        expect(heightOf(true)).toBe(340);
        expect(heightOf(false)).toBe(80);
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
            const assets = listed.assets.filter(a => !a.id.startsWith('picture-'));
            expect(assets).toHaveLength(3 + CC_MAP_LOCATIONS.length);

            let iconCount = 0;
            let capeHowlChestLabels: string[] = [];
            let worldMapLabels: string[] = [];

            for (const asset of assets) {
                const outputs = extractor.buildAsset(asset.id, inputs);
                expect(outputs.length, asset.id).toBeGreaterThan(0);
                for (const out of outputs) {
                    expect(isValidAssetOutput(out), `${asset.id} -> ${out.kind}:${out.id}`).toBe(true);
                    /* HEIGHT-01: every room */
                    if (out.kind === 'floorplan') expect(out.drawing.heights, out.id).toBeDefined();
                    if (out.kind === 'image') {
                        iconCount += 1;
                        /* CC-12, CC-13: a boss fills about 128 high, a portrait is 64x96, a key item square */
                        const size = out.id.startsWith('boss_') ? [out.width, 128] : [64, out.id.startsWith('char_') ? 96 : 64];
                        expect([out.width, out.height], out.id).toEqual(size);
                        /* CC-13: no holes in a painting */
                        if (out.id.startsWith('char_')) expect(out.pixels.every((v, i) => i % 4 !== 3 || v === 255), out.id).toBe(true);
                    }
                    if (out.kind === 'labels') {
                        expect(() =>
                            checkMissionLabels(ccPack.catalogue, out.missions),
                        ).not.toThrow();
                        const stblValues = new Set(
                            Object.values(out.missions ?? {}).map(s => s.trim().toLowerCase()),
                        );
                        expect(Object.keys(out.missions ?? {}).length).toBe(
                            ccPack.catalogue.missions.filter(m => m.group === 'main').length,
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
                            l.landmarks.filter(isTakenPin).map(p => p.label),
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
            expect(iconCount).toBe(CC_CHARACTERS.length + 1 + CC_KEY_ITEMS.length + Object.keys(CC_BOSS_PICTURES).length);
            expect(capeHowlChestLabels.length).toBeGreaterThanOrEqual(2);
            expect(
                capeHowlChestLabels.every(label => /^(Treasure chest|Gift): ./.test(label)),
            ).toBe(true);
            expect(worldMapLabels).toEqual(
                expect.arrayContaining(['Arni Village', 'Termina', 'Cape Howl', 'Fort Dragonia']),
            );
        },
        /* not a budget: every room of both discs, on a loaded machine */
        300_000,
    );

    const parseDrawnTriangles = (
        drawing: FloorplanDrawingOutput,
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
            if (!locOut || locOut.kind !== 'location') throw new Error('missing fort-dragonia-prologue');
            /* The expectations come from the disc at test time, never from numbers written here:
               each room the location lists has a drawing, and the rooms with switchable floors
               (Room 22's elevator, Room 23's walkways) draw a conditional layer besides the main
               floor. Where the player stands is checked against the run's snapshots below: Room
               22 is; Room 23 waits on a run that reaches it. */
            for (const room of [22, 23]) {
                const layer = locOut.location.map?.layers.find(l => l.rooms?.includes(room));
                if (!layer) throw new Error(`missing layer for room ${room}`);
                const drawing = outputs.find(o => o.kind === 'floorplan' && o.id === layer.id);
                if (!drawing || drawing.kind !== 'floorplan') throw new Error(`missing drawing ${layer.id}`);
                const filled = drawing.drawing.layers.filter(l => l.fill && l.paths.length > 0);
                expect(
                    filled.map(l => l.fill),
                    `room ${room}`,
                ).toEqual(expect.arrayContaining([CC_MAP_COLOURS.floor, CC_MAP_COLOURS.conditionalFloor]));
            }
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
            const checkedRooms = new Set<number>();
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
                const roomId = state.position.roomId;
                const { layers, trisByLayerId } = getBuiltLocation(state.locationId);
                const layer = layers.find(l => l.rooms?.includes(roomId));
                if (!layer || !layer.affine) {
                    outsideSamples.push(`${frame}: missing layer for ${state.locationId} room ${state.position.roomId}`);
                    continue;
                }
                const tris = trisByLayerId.get(layer.id) ?? [];
                const [u, w] = pointOnFloor(layer, state.position);
                checkedSamples += 1;
                checkedRooms.add(roomId);
                if (!pointInsideDrawnFloor(u, w, tris)) {
                    outsideSamples.push(
                        `${frame}: ${state.locationId} r${state.position.roomId} (${state.position.x}, ${state.position.y}, ${state.position.z}) -> (${u.toFixed(1)}, ${w.toFixed(1)}) outside drawn floor`,
                    );
                }
            }

            expect(checkedSamples).toBeGreaterThan(0);
            /* Room 22's elevator arrival and the walk off it are in the run. The run never reaches
               Room 23, so no position there is checked: that waits on a run that walks into it
               (README, Verification), and then 23 joins this list */
            expect([...checkedRooms].sort((x, y) => x - y)).toEqual([22]);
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
