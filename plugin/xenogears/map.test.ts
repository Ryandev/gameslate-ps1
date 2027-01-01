import fs from 'node:fs';
import { decodeHeights, isValidAssetOutput, type InputFile } from '@mabelguide/sdk';
import { BRIDGE_OUTLINE } from '../height-shading.js';
import type { Vec3 } from '../topdown.js';
import { describe, expect, it } from 'vitest';
import { XG_TITLE_FIELD_ID } from './addresses.js';
import { xgExtractor } from './assets.js';
import { XG_ICON_COUNT } from './icons.js';
import {
    buildXgFieldLocationMap,
    buildXgWorldMap,
    XG_HEIGHTS_REACH,
    XG_MAP_COLOURS,
    xgFieldRotationToHeadingDeg,
    xgPxAt,
    xgRoomToDrawing,
    xgWorldmapYawToHeadingDeg,
} from './map.js';
import {
    XG_FIELD_LOCATIONS,
    XG_LATE_WAYS_IN,
    XG_MENUS_ID,
    XG_WAYS_IN,
    XG_WORLD_MAP_ID,
    xgFieldIdsForLocation,
    findXgLocationForField,
    xgLocationName,
} from './places.js';
import { xenogearsPack } from './pack.js';
import { parseWalkmeshBundle, type XgFieldWalkmesh } from './walkmesh.js';

const CD1_PATH = process.env['XG_CD1_ROM'] ?? '';
const CD2_PATH = process.env['XG_CD2_ROM'] ?? '';
const hasCd1 = CD1_PATH.length > 0 && fs.existsSync(CD1_PATH);
const hasCd2 = CD2_PATH.length > 0 && fs.existsSync(CD2_PATH);

function openInputFile(filePath: string): { fd: number; input: InputFile } {
    const fd = fs.openSync(filePath, 'r');
    const size = fs.fstatSync(fd).size;
    return {
        fd,
        input: {
            name: filePath,
            size,
            read(offset: number, length: number): Uint8Array {
                const buf = new Uint8Array(length);
                const read = fs.readSync(fd, buf, 0, length, offset);
                return read === length ? buf : buf.subarray(0, read);
            },
        },
    };
}

describe('xenogears field partition & map math', () => {
    it('partitions all 730 Field IDs (0..729) with zero overlaps and 490 reserved for Title', () => {
        const seen = new Map<number, string>();
        for (const loc of XG_FIELD_LOCATIONS) {
            for (const fid of xgFieldIdsForLocation(loc)) {
                expect(seen.has(fid), `duplicate Field ID ${fid}`).toBe(false);
                seen.set(fid, loc.id);
            }
        }
        expect(seen.has(XG_TITLE_FIELD_ID)).toBe(false);
        expect(findXgLocationForField(XG_TITLE_FIELD_ID)).toBe(XG_MENUS_ID);
        expect(seen.size).toBe(729);
        for (let fid = 0; fid < 730; fid++) {
            if (fid === XG_TITLE_FIELD_ID) continue;
            expect(findXgLocationForField(fid)).not.toBe(XG_MENUS_ID);
        }
    });

    it('converts Field and World Map 4096-step rotations into North-up clockwise degrees', () => {
        expect(xgFieldRotationToHeadingDeg(3072)).toBe(0); // North
        expect(xgFieldRotationToHeadingDeg(3584)).toBe(45); // North-East
        expect(xgFieldRotationToHeadingDeg(0)).toBe(90); // East
        expect(xgFieldRotationToHeadingDeg(512)).toBe(135); // South-East
        expect(xgFieldRotationToHeadingDeg(1024)).toBe(180); // South
        expect(xgFieldRotationToHeadingDeg(1536)).toBe(225); // South-West
        expect(xgFieldRotationToHeadingDeg(2048)).toBe(270); // West

        expect(xgWorldmapYawToHeadingDeg(0)).toBe(0); // North
        expect(xgWorldmapYawToHeadingDeg(1024)).toBe(90); // East
        expect(xgWorldmapYawToHeadingDeg(2048)).toBe(180); // South
        expect(xgWorldmapYawToHeadingDeg(3072)).toBe(270); // West
    });

    it('projects synthetic 3D walkmesh triangles into bounded 1000x1000 North-up viewBox space', () => {
        const { fit, drawing } = xgRoomToDrawing({
            fieldId: 14,
            vertices: [
                [-200, 0, -500],
                [200, 0, -500],
                [200, 0, 300],
                [-200, 0, 300],
            ],
            triangles: [
                { v0: 0, v1: 1, v2: 2, walkable: true, jumpLedge: false },
                { v0: 0, v1: 2, v2: 3, walkable: true, jumpLedge: true },
            ],
            boundaryEdges: [
                [
                    [-200, 0, -500],
                    [200, 0, -500],
                ],
            ],
            groundEdges: [],
            doorways: [{ destField: 13, position: [-100, 0, -500] }],
            chests: [],
            savePoints: [], sells: null,
        });

        expect(drawing.width).toBe(1000);
        expect(drawing.height).toBe(1000);
        expect(drawing.layers.length).toBeGreaterThanOrEqual(3);
        const [px, pz] = xgPxAt(fit, [-100, 0, -500]);
        expect(px).toBeGreaterThan(0);
        expect(px).toBeLessThan(1000);
        expect(pz).toBeGreaterThan(0);
        expect(pz).toBeLessThan(1000);
    });

    it('XG-31: a room goes by what the disc says it is, and no door or room by the number the game has for it', () => {
        const at: Vec3 = [0, 0, 0];
        const room = (fieldId: number, over: Partial<XgFieldWalkmesh>): XgFieldWalkmesh => ({
            fieldId,
            vertices: [at, [100, 0, 0], [0, 0, 100]],
            triangles: [{ v0: 0, v1: 1, v2: 2, walkable: true, jumpLedge: false }],
            boundaryEdges: [], groundEdges: [], doorways: [], chests: [], savePoints: [], sells: null,
            ...over,
        });
        const loc = XG_FIELD_LOCATIONS.find(l => xgFieldIdsForLocation(l).includes(14));
        if (!loc) throw new Error('no place holds field 14');
        const [first = 0, ...others] = xgFieldIdsForLocation(loc);
        const [shop = 0, cube = 0, plain = 0] = others;
        type Door = XgFieldWalkmesh['doorways'][number];
        const other = XG_FIELD_LOCATIONS.find(l => l.id === 'nisan-sanctuary');
        const elsewhere = other ? (xgFieldIdsForLocation(other)[0] ?? 0) : 0;
        const doors: Door[] = [
            { destField: -1, position: [10, 0, 0] },
            { destField: shop, position: [20, 0, 0] },
            /* one door, whose script picks the room by the story: nameless ones, one with a name too, two names */
            ...[plain, others[3] ?? 0, others[4] ?? 0].map((destField): Door => ({ destField, position: [30, 0, 0] })),
            ...[plain, cube].map((destField): Door => ({ destField, position: [40, 0, 0] })),
            ...[elsewhere, plain, -1].map((destField): Door => ({ destField, position: [50, 0, 0] })),
        ];
        const layers = buildXgFieldLocationMap(loc, [
            room(first, { doorways: doors }),
            room(shop, { sells: 'shop' }),
            room(cube, { savePoints: [{ position: at }] }),
            room(plain, {}),
            room(others[3] ?? 0, {}),
            /* a room out on the World Map can hold a Memory Cube too, as the Yggdrasil's bridge does */
            room(others[4] ?? 0, { doorways: [{ destField: -1, position: at }], savePoints: [{ position: at }] }),
        ]).location.map?.layers;
        expect(layers?.map(l => l.name)).toEqual(['Area 1', 'Shop', 'Memory Cube', 'Area 2', 'Area 3', 'Area 4'].map(n => `${loc.name} (${n})`));
        const [world, nisan] = [xgLocationName(XG_WORLD_MAP_ID), xgLocationName('nisan-sanctuary')];
        const exits = layers?.[0]?.landmarks?.filter(p => p.kind === 'exit');
        expect(exits?.map(p => [p.id, p.label])).toEqual([
            [`f${first}_exit_0`, `To ${world}`], [`f${first}_exit_1`, 'To the shop'], [`f${first}_exit_2`, 'Doorway'],
            [`f${first}_exit_5`, 'To the Memory Cube'], [`f${first}_exit_7`, `To ${nisan} or ${world}`],
        ]);
        /* WAYS-01, WAYS-02: the one with a single place behind it opens its map; no other does */
        expect(exits?.map(p => p.opensPlace ?? p.area)).toEqual([XG_WORLD_MAP_ID, undefined, undefined, undefined, undefined]);
    });

    it('XG-35, WAYS-01: a door into a place the story reaches much later waits for it, on a pin of its own', () => {
        const at: Vec3 = [0, 0, 0];
        const nisan = XG_FIELD_LOCATIONS.find(l => l.id === 'nisan-sanctuary');
        if (!nisan) throw new Error('no Nisan');
        const fieldOf = (id: string) => xgFieldIdsForLocation(XG_FIELD_LOCATIONS.find(l => l.id === id) ?? nisan)[0] ?? 0;
        const [room = 0] = xgFieldIdsForLocation(nisan);
        const pins = buildXgFieldLocationMap(nisan, [{
            fieldId: room, vertices: [at, [100, 0, 0], [0, 0, 100]],
            triangles: [{ v0: 0, v1: 1, v2: 2, walkable: true, jumpLedge: false }],
            boundaryEdges: [], groundEdges: [], chests: [], savePoints: [], sells: null,
            doorways: [fieldOf('ft-jasper'), fieldOf('yggdrasil')].map(destField => ({ destField, position: at })),
        }]).location.map?.layers[0]?.landmarks.filter(p => p.kind === 'exit');
        expect(pins?.map(p => [p.label, p.opensPlace, p.revealWhen])).toEqual([
            [`To ${xgLocationName('yggdrasil')}`, 'yggdrasil', undefined],
            [`To ${xgLocationName('ft-jasper')}`, 'ft-jasper', { counter: 'storyProgress', gte: 187 }],
        ]);
    });

    it('XG-31, WAYS-01: two ways in on one spot of the World Map have one pin, with Next\'s mark for either', () => {
        const nisan = XG_FIELD_LOCATIONS.find(l => l.id === 'nisan-sanctuary');
        const pins = buildXgWorldMap({
            id: XG_WORLD_MAP_ID, cols: 1, rows: 1, cellStepX: 256, cellStepZ: 256, cells: ['land'],
            exits: ['Aria', 'Nisan', 'Bram'].map((label, i) => ({
                destField: nisan ? (xgFieldIdsForLocation(nisan)[0] ?? 0) : 0, label, wx: i < 2 ? 8 : 90, wz: 8, isDungeon: false,
            })),
        }).location.map?.layers[0]?.landmarks.filter(p => p.kind === 'exit');
        expect(pins?.map(p => [p.id, p.label, p.opensPlace, p.area, p.goal?.locationId])).toEqual([
            ['wm_exit_0', 'Aria or Nisan', 'nisan-sanctuary', undefined, 'nisan-sanctuary'],
            ['wm_exit_2', 'Bram', undefined, 'nisan-sanctuary', undefined],
        ]);
    });

    it('XG-29: a World Map spot with a Disc 2 place and another behind it stops the build', () => {
        const fieldOf = (id: string) => XG_FIELD_LOCATIONS.filter(l => l.id === id).flatMap(xgFieldIdsForLocation)[0] ?? 0;
        const build = (...places: string[]) => () => buildXgWorldMap({
            id: XG_WORLD_MAP_ID, cols: 1, rows: 1, cellStepX: 256, cellStepZ: 256, cells: ['land'],
            exits: places.map(place => ({ destField: fieldOf(place), label: place, wx: 8, wz: 8, isDungeon: false })),
        });
        expect(build('deus', 'deus')).not.toThrow();
        expect(build('nisan-sanctuary', 'lahan-village')).not.toThrow();
        expect(build('nisan-sanctuary', 'deus')).toThrow('leads to a Disc 2 place and to another');
    });

    it('XG-32: the World Map names the Lighthouse and Duneman Isle no earlier than Side Quests does', () => {
        const fieldOf = (id: string) => xgFieldIdsForLocation(XG_FIELD_LOCATIONS.find(l => l.id === id) ?? { id, name: id, region: id, fieldRanges: [] })[0] ?? 0;
        const pins = buildXgWorldMap({
            id: XG_WORLD_MAP_ID, cols: 1, rows: 1, cellStepX: 256, cellStepZ: 256, cells: ['land'],
            exits: [['zeboim-dig-site', "'Ethos' Dig Site"], ['zeboim-dig-site', 'Lighthouse'], ['dazil-desert', 'Duneman Isle']]
                .map(([place = '', label = ''], i) => ({ destField: fieldOf(place), label, wx: i, wz: i, isDungeon: false })),
        }).location.map?.layers[0]?.landmarks;
        const missions = xenogearsPack.catalogue.missions ?? [];
        for (const [label, quest] of [['Lighthouse', 'sq_zeboim_lighthouse'], ['Duneman Isle', 'sq_duneman_isle']] as const) {
            const waits = missions.find(m => m.id === quest)?.revealWhen;
            expect(waits, quest).toBeDefined();
            expect(pins?.find(p => p.label === label)?.revealWhen, label).toEqual(waits);
        }
        expect(pins?.filter(p => p.revealWhen).map(p => p.label)).toEqual(['Lighthouse', 'Duneman Isle']);
    });

    it('HEIGHT-01, HEIGHT-04, HEIGHT-05: a field hands over its floors y up, a line round the ledge, and pins as high', () => {
        const vertices: Vec3[] = [[0, -40, 0], [100, -40, 0], [0, 20, 100], [200, -90, 0], [300, -90, 0], [200, -90, 100]];
        const edge: readonly [Vec3, Vec3] = [[0, -40, 0], [0, 20, 100]];
        const room: XgFieldWalkmesh = {
            fieldId: 14, vertices,
            triangles: [
                { v0: 0, v1: 1, v2: 2, walkable: true, jumpLedge: false },
                { v0: 3, v1: 4, v2: 5, walkable: true, jumpLedge: true },
                { v0: 3, v1: 4, v2: 5, walkable: true, jumpLedge: true },
                { v0: 0, v1: 4, v2: 5, walkable: false, jumpLedge: false },
            ],
            boundaryEdges: [], groundEdges: [edge],
            doorways: [{ destField: 13, position: [10, -40, 10] }],
            chests: [{ position: [210, -90, 10], itemCode: null, goldAmount: 5, isChest: false, opened: null }],
            savePoints: [{ position: [0, 20, 90] }], sells: null,
        };
        const { fit, drawing } = xgRoomToDrawing(room);
        expect(drawing.heights?.reach).toBe(XG_HEIGHTS_REACH);
        const { triangles, walls } = decodeHeights(drawing.heights?.data ?? new Uint8Array());
        const drawn = vertices.flatMap(v => [...xgPxAt(fit, v), -v[1]]);
        expect(triangles).toHaveLength(18);
        triangles.forEach((n, i) => expect(n).toBeCloseTo(drawn[i] ?? NaN, 2));
        expect([...walls].slice(4)).toEqual([-20, 40]);
        expect(drawing.layers.filter(l => l.fill).map(l => l.ground)).toEqual([true, true]);
        const [ledge] = drawing.layers.filter(l => l.stroke === XG_MAP_COLOURS.jumpEdge);
        expect(ledge?.paths).toHaveLength(3);
        expect(ledge?.ground ?? ledge?.walls).toBeUndefined();
        const loc = XG_FIELD_LOCATIONS.find(l => xgFieldIdsForLocation(l).includes(14));
        if (!loc) throw new Error('no place holds field 14');
        const pins = buildXgFieldLocationMap(loc, [room]).location.map?.layers[0]?.landmarks;
        expect(pins?.map(p => p.world)).toEqual([[10, 34, 10], [210, 90, 10], [0, -14, 90]]);
    });

    it('HEIGHT-03: a floor over another is outlined, apart from the marked fills and walls', () => {
        const over: [Vec3, Vec3, Vec3] = [[200, -400, 200], [400, -400, 200], [200, -400, 400]];
        const { drawing } = xgRoomToDrawing({
            fieldId: 14, vertices: [[0, 0, 0], [2000, 0, 0], [0, 0, 2000], ...over],
            triangles: [{ v0: 0, v1: 1, v2: 2, walkable: true, jumpLedge: false }, { v0: 3, v1: 4, v2: 5, walkable: true, jumpLedge: false }],
            boundaryEdges: [], groundEdges: [[over[0], over[1]]], doorways: [], chests: [], savePoints: [], sells: null,
        });
        const outline = drawing.layers.filter(l => l.stroke === BRIDGE_OUTLINE);
        expect(outline).toHaveLength(1);
        expect(outline[0]?.paths.length).toBeGreaterThan(0);
        expect(outline[0]?.ground ?? outline[0]?.walls).toBeUndefined();
    });

    it('HEIGHT-03: a floor 80 over another is a bridge, one 79 over it is not', () => {
        for (const [up, outlined] of [[80, true], [79, false]] as const) {
            const over: [Vec3, Vec3, Vec3] = [[200, -up, 200], [400, -up, 200], [200, -up, 400]];
            const { drawing } = xgRoomToDrawing({
                fieldId: 14, vertices: [[0, 0, 0], [2000, 0, 0], [0, 0, 2000], ...over],
                triangles: [0, 3].map(v0 => ({ v0, v1: v0 + 1, v2: v0 + 2, walkable: true, jumpLedge: false })),
                boundaryEdges: [], groundEdges: [[over[0], over[1]]], doorways: [], chests: [], savePoints: [], sells: null,
            });
            expect(drawing.layers.some(l => l.stroke === BRIDGE_OUTLINE), `${up}`).toBe(outlined);
        }
    });

    it('HEIGHT-07: a pin whose record holds no height is as high as the floor it is on', () => {
        const loc = XG_FIELD_LOCATIONS.find(l => xgFieldIdsForLocation(l).includes(14));
        if (!loc) throw new Error('no place holds field 14');
        const { location } = buildXgFieldLocationMap(loc, [{
            fieldId: 14, vertices: [[0, -300, 0], [100, -300, 0], [0, -300, 100]],
            triangles: [{ v0: 0, v1: 1, v2: 2, walkable: true, jumpLedge: false }],
            boundaryEdges: [], groundEdges: [],
            doorways: [{ destField: 13, position: [20, 0, 10] }],
            chests: [{ position: [10, 0, 10], itemCode: null, goldAmount: 5, isChest: false, opened: null }],
            savePoints: [{ position: [30, 0, 10] }], sells: null,
        }]);
        expect(location.map?.layers[0]?.landmarks.map(p => p.world[1])).toEqual([300, 300, 300]);
    });

    it('XG-23: the outline has no line along the seam of two triangles of level ground, only round them', () => {
        const [west, east]: [Vec3, Vec3] = [[0, 0, 100], [100, 0, 0]];
        const corners: Vec3[] = [[0, 0, 0], east, west, [100, 0, 100]];
        const sides: [Vec3, Vec3][] = [[0, 1], [1, 3], [3, 2], [2, 0]].map(([a = 0, b = 0]) => [corners[a] ?? west, corners[b] ?? west]);
        const { fit, drawing } = xgRoomToDrawing({
            fieldId: 14, vertices: corners,
            triangles: [{ v0: 0, v1: 1, v2: 2, walkable: true, jumpLedge: false }, { v0: 1, v1: 3, v2: 2, walkable: true, jumpLedge: false }],
            boundaryEdges: sides, groundEdges: sides, doorways: [], chests: [], savePoints: [], sells: null,
        });
        const places = (path: string): number[][] => [...path.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
        const near = (p: readonly number[], q: readonly number[]): boolean => Math.hypot((p[0] ?? 0) - (q[0] ?? 0), (p[1] ?? 0) - (q[1] ?? 0)) < 0.2;
        const [from, to] = [xgPxAt(fit, west), xgPxAt(fit, east)];
        const stroked = drawing.layers.filter(l => l.stroke !== undefined).flatMap(l => l.paths);
        expect(stroked.length).toBeGreaterThan(0);
        const alongSeam = stroked.filter(path => {
            const at = places(path);
            return at.some((p, i) => { const q = at[(i + 1) % at.length] ?? p; return (near(p, from) && near(q, to)) || (near(p, to) && near(q, from)); });
        });
        expect(alongSeam).toEqual([]);
    });

    it('HEIGHT-01: the ground ends where a triangle has no neighbour, and at impassable ground', () => {
        /* one mesh of ground: a walkable triangle beside another, and an impassable one */
        const tris = [
            [0, 1, 2, 1, -1, 2, 0],
            [1, 0, 3, 0, 2, 2, 0],
            [0, 2, 3, 0, -1, -1, 1],
            [3, 0, 2, 2, -1, -1, 0],
        ];
        const [materialsAt, trianglesAt] = [0x28, 0x30];
        const verticesAt = trianglesAt + tris.length * 14;
        const bytes = new Uint8Array(verticesAt + 4 * 8);
        const view = new DataView(bytes.buffer);
        const words: Array<[number, number]> = [[0, 2], [4, tris.length * 14], [0x14, materialsAt], [0x18, trianglesAt], [0x1c, verticesAt], [materialsAt, 0], [materialsAt + 4, 0x0080_0000]];
        for (const [at, n] of words) view.setUint32(at, n, true);
        tris.forEach((t, i) => t.forEach((n, k) => view.setInt16(trianglesAt + i * 14 + k * 2, n, true)));
        [[0, 0, 0], [10, 0, 0], [0, 5, 10], [10, 0, -10]].forEach((v, i) =>
            v.forEach((n, k) => view.setInt16(verticesAt + i * 8 + k * 2, n, true)),
        );
        const { boundaryEdges, groundEdges } = parseWalkmeshBundle(bytes);
        const key = (e: readonly (readonly number[])[]) => e.map(v => v.join()).join(' to ');
        expect(boundaryEdges.map(key)).toEqual(['10,0,0 to 0,5,10', '0,0,0 to 0,5,10', '0,5,10 to 10,0,-10']);
        expect(groundEdges.map(key)).toEqual(['10,0,0 to 0,5,10', '0,5,10 to 0,0,0', '0,0,0 to 10,0,-10', '10,0,-10 to 10,0,0', '10,0,-10 to 0,0,0', '0,0,0 to 0,5,10', '0,5,10 to 10,0,-10']);
    });
});

describe.skipIf(!hasCd1)('xenogears retail CD1 ROM asset extraction', () => {
    it(
        'extracts 28 ROM icons, 68 chapter labels, World Map, Lahan Village, Mountain Path Memory Cube & chests, and Bledavik auto-hiding chests',
        () => {
            const { fd, input } = openInputFile(CD1_PATH);
            const extractor = xgExtractor();
            try {
                const listed = extractor.listAssets([input], 'folder');
                expect(listed.notes).toEqual([]);
                // icons + portraits + Gears + chapters + checklists + world map + all 31 field regions
                expect(listed.assets.filter(a => !a.id.startsWith('picture-'))).toHaveLength(6 + XG_FIELD_LOCATIONS.length);

                const icons = extractor.buildAsset('icons', [input]);
                expect(icons).toHaveLength(XG_ICON_COUNT);
                expect(icons.some(a => a.kind === 'image' && a.id === 'icon_fei')).toBe(true);
                expect(icons.some(a => a.kind === 'image' && a.id === 'icon_compass_ring')).toBe(
                    true,
                );

                const [chapters] = extractor.buildAsset('chapters', [input]);
                expect(chapters?.kind).toBe('labels');
                if (chapters?.kind === 'labels') {
                    expect(Object.keys(chapters.missions)).toHaveLength(68);
                    const first = chapters.missions['chapter_00'] ?? '';
                    const last = chapters.missions['chapter_67'] ?? '';
                    expect(first.length).toBeGreaterThan(3);
                    expect(first).not.toBe('Chapter 1');
                    expect(last.length).toBeGreaterThan(3);
                    expect(last).not.toBe('Chapter 68');
                }

                const wmOut = extractor.buildAsset(XG_WORLD_MAP_ID, [input]);
                const wmLoc = wmOut.find(o => o.kind === 'location');
                expect(wmLoc?.kind).toBe('location');
                if (wmLoc?.kind === 'location') {
                    const pins = wmLoc.location.map?.layers[0]?.landmarks ?? [];
                    expect(pins.some(p => p.label === 'Lahan Village')).toBe(true);
                    expect(pins.some(p => p.label === 'Bledavik (Aveh)')).toBe(true);
                    expect(pins.some(p => p.label === 'Deus')).toBe(true);
                    /* XG-29: a name of Disc 2 waits until the player has been there */
                    const held = pins.filter(p => p.area !== undefined).map(p => p.label);
                    expect(held).toEqual(expect.arrayContaining(['SnowfieldHideout', "Taura's House"]));
                    expect(held).not.toContain('Lahan Village');
                    /* XG-32: by the names the disc has */
                    expect(pins.filter(p => p.revealWhen).map(p => p.label).sort()).toEqual(Object.keys(XG_LATE_WAYS_IN).sort());
                    /* NEXT-01: each way in listed is one entrance of the disc's */
                    const marked = pins.flatMap(p => p.goal?.locationId ?? []);
                    expect(marked.sort()).toEqual(Object.keys(XG_WAYS_IN).sort());
                }

                const lahanOut = extractor.buildAsset('lahan-village', [input]);
                const lahanLoc = lahanOut.find(o => o.kind === 'location');
                expect(lahanLoc?.kind).toBe('location');
                if (lahanLoc?.kind === 'location') {
                    const layers = lahanLoc.location.map?.layers ?? [];
                    /* the village, and its meadow a second time (XG-34) */
                    expect(layers).toHaveLength(15);
                    const f14 = layers.find(l => l.rooms.includes(14));
                    expect(f14?.landmarks.some(p => p.kind === 'exit')).toBe(true);
                }

                const mtnOut = extractor.buildAsset('mountain-path', [input]);
                const mtnLoc = mtnOut.find(o => o.kind === 'location');
                expect(mtnLoc?.kind).toBe('location');
                if (mtnLoc?.kind === 'location') {
                    const f15 = mtnLoc.location.map?.layers.find(l => l.rooms.includes(15));
                    const pins = f15?.landmarks ?? [];
                    expect(pins.some(p => p.category === 'save_points')).toBe(true);
                    expect(
                        pins.some(
                            p =>
                                p.category === 'chests' &&
                                p.label === 'Treasure chest: Aquasol' &&
                                p.collectedBy !== undefined,
                        ),
                    ).toBe(true);
                }
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});

describe.skipIf(!hasCd2)('xenogears retail CD2 standalone ROM asset extraction', () => {
    it.runIf(hasCd1)(
        'HEIGHT-01: every field of both discs hands over its heights',
        () => {
            const discs = [openInputFile(CD1_PATH), openInputFile(CD2_PATH)];
            try {
                for (const inputs of [discs.map(d => d.input), discs.slice(0, 1).map(d => d.input), discs.slice(1).map(d => d.input)]) {
                    const extractor = xgExtractor();
                    const listed = extractor.listAssets(inputs, 'folder').assets.map(a => a.id);
                    const places = XG_FIELD_LOCATIONS.filter(l => listed.includes(l.id));
                    expect(places.length).toBeGreaterThan(0);
                    for (const { id } of places) {
                        const plans = extractor.buildAsset(id, inputs).filter(o => o.kind === 'floorplan');
                        expect(plans.length, id).toBeGreaterThan(0);
                        for (const plan of plans) {
                            expect(isValidAssetOutput(plan), plan.id).toBe(true);
                            expect(plan.kind === 'floorplan' && plan.drawing.heights, plan.id).toBeTruthy();
                        }
                    }
                }
            } finally {
                for (const { fd } of discs) fs.closeSync(fd);
            }
        },
        /* every field of two discs, three times over: room for a loaded machine, not a budget */
        300_000,
    );

    it(
        'extracts icons, chapters, World Map, and Disc 2 Deus walkmeshes from Disc 2 alone',
        () => {
            const { fd, input } = openInputFile(CD2_PATH);
            const extractor = xgExtractor();
            try {
                const listed = extractor.listAssets([input], 'folder');
                expect(listed.notes).toEqual([]);
                expect(listed.assets.some(a => a.id === 'deus')).toBe(true);
                expect(listed.assets.some(a => a.id === XG_WORLD_MAP_ID)).toBe(true);

                const deusOut = extractor.buildAsset('deus', [input]);
                expect(deusOut.some(o => o.kind === 'floorplan')).toBe(true);
            } finally {
                fs.closeSync(fd);
            }
        },
        30_000,
    );
});
