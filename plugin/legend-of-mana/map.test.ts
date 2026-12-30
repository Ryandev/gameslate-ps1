import fs from 'node:fs';
import path from 'node:path';
import { isValidAssetOutput, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { LOM_US_BUILD } from './addresses.js';
import { lomExtractor } from './assets.js';
import { LOM_ARTIFACTS, LOM_EVENTS, LOM_MANA_SPIRITS } from './items.js';
import {
    buildLomLandMap,
    LOM_HEADING_OFFSET_DEG,
    LOM_HEADING_SIGN,
    lomAffineOf,
    lomDirectionToHeadingDeg,
    LOM_MAP_COLOURS,
    lomPaintedZ,
    lomPictureOnMap,
    type LomNames,
} from './map.js';
import { lomPack } from './pack.js';
import { LOM_LANDS } from './places.js';
import { indexLomDiscScenes, type LomRoomFloorplan } from './skmap.js';

const LOM_ROM_PATH = process.env.LOM_ROM;

function openNodeInputFile(filePath: string): { file: InputFile; close: () => void } {
    const fd = fs.openSync(filePath, 'r');
    const size = fs.fstatSync(fd).size;
    return {
        file: {
            name: path.basename(filePath),
            size,
            read(offset: number, length: number): Uint8Array {
                const buf = new Uint8Array(length);
                const got = fs.readSync(fd, buf, 0, length, offset);
                return got === length ? buf : buf.subarray(0, got);
            },
        },
        close: () => fs.closeSync(fd),
    };
}

function assertAllValid(outputs: readonly AssetOutput[], label: string): void {
    for (const out of outputs) {
        expect(isValidAssetOutput(out), `${label} -> ${out.kind}:${out.id}`).toBe(true);
    }
}

describe('Legend of Mana North-up map projection & compass heading', () => {
    it('LOM-15: aligns all 8 actor direction bearings with the way the painting shows a step in each', () => {
        const fit = { scale: 2, dx: 500, dz: 500, depthPerX: 2 };
        const [a, b, tx, c, d, ty] = lomAffineOf(fit);
        const project = (wx: number, wz: number): [number, number] => [
            a * wx + b * wz + tx,
            c * wx + d * wz + ty,
        ];

        const cases: ReadonlyArray<{ dir: number; dx: number; dz: number }> = [
            { dir: 192, dx: 0, dz: 10 },
            { dir: 224, dx: 10, dz: 10 },
            { dir: 0, dx: 10, dz: 0 },
            { dir: 32, dx: 10, dz: -10 },
            { dir: 64, dx: 0, dz: -10 },
            { dir: 96, dx: -10, dz: -10 },
            { dir: 128, dx: -10, dz: 0 },
            { dir: 160, dx: -10, dz: 10 },
        ];

        const [u0, v0] = project(0, 0);
        for (const tc of cases) {
            const [u1, v1] = project(tc.dx, tc.dz);
            const moveDeg = ((Math.atan2(u1 - u0, -(v1 - v0)) * 180) / Math.PI + 360) % 360;
            const headingDeg = lomDirectionToHeadingDeg(tc.dir);
            const arrowDeg =
                ((LOM_HEADING_SIGN * headingDeg + LOM_HEADING_OFFSET_DEG) % 360 + 360) % 360;
            expect(arrowDeg).toBeCloseTo(moveDeg, 2);
        }
    });

    const NAMES: LomNames = { findLand: () => undefined, itemName: item => `Item ${item}` };
    const ROOM: LomRoomFloorplan = {
        sceneId: 18,
        sceneCode: 'MHM_RM00',
        landLocationId: 'home',
        mapId: 7,
        roomOfMap: 0,
        width: 40,
        depth: 60,
        polygons: [
            { solid: false, slope: false, height0: 10, height1: 0, corners: null, points: [[0, 0], [20, 0], [20, 20]] },
        ],
        exits: [{ position: [40, 30, 0], targetSceneIds: [99] }],
        chests: [{ number: 0, position: [10, 10, 20], opened: { index: 0, mask: 1 }, gives: { item: 7 } }],
        spawns: [],
    };

    it('LOM-15: a pin, the outline and the painting meet on the map, a height a pixel up for each unit', () => {
        const { drawings, location } = buildLomLandMap({ id: 'home', name: 'Home' }, [ROOM], NAMES);
        const layer = location.map?.layers[0];
        const fit = drawings[0]?.fit;
        if (!layer || !fit) throw new Error('no map');
        const [a, b, tx, c, d, ty] = layer.affine;
        const chest = layer.landmarks.find(l => l.id.startsWith('chest_'));
        expect(chest?.world).toEqual([10, 10, 40]);
        expect(lomPaintedZ(20, 10)).toBe(40);

        /* a painting of one marked pixel: the chest's, 10 in and 20 / 2 + 10 up from its bottom left */
        const picture = { width: 40, height: 30, pixels: new Uint8Array(40 * 30 * 4) };
        picture.pixels.fill(255, (9 * 40 + 10) * 4, (9 * 40 + 11) * 4);
        const onMap = lomPictureOnMap(picture, fit);
        const lit = new Uint32Array(onMap.pixels.buffer).indexOf(0xffffffff);
        const perPx = 1000 / onMap.width;
        const [x = 0, , z = 0] = chest?.world ?? [];
        /* the pixel's bottom left corner is the point's place */
        expect(a * x + b * z + tx).toBeCloseTo((lit % onMap.width) * perPx, 6);
        expect(c * x + d * z + ty).toBeCloseTo((Math.floor(lit / onMap.width) + 2) * perPx, 6);
        /* the raised floor's first corner, 10 up */
        const raised = drawings[0]?.drawing.layers.find(l => l.fill === LOM_MAP_COLOURS.raisedFloor)?.paths[0];
        const [mx = NaN, my = NaN] = (raised ?? '').slice(1).split(/[ L]/).map(Number);
        expect([mx, my]).toEqual([tx, d * 20 + ty].map(n => Math.round(n * 10) / 10));
    });

    it('LOM-17: a doorway to a room the build draws nothing for says no number', () => {
        const { location } = buildLomLandMap({ id: 'home', name: 'Home' }, [ROOM], NAMES);
        const layer = location.map?.layers[0];
        expect(layer?.name).toBe('Home — Downstairs');
        expect(layer?.landmarks.find(l => l.kind === 'exit')?.label).toBe('Doorway');
    });

    it('LOM-27: a room’s way into a Land it doesn’t open on is no way out, and the Orchard behind the house is', () => {
        const lands: Record<number, string> = { 22: 'orchard', 505: 'ss-buccaneer', 21: 'home' };
        const exits = [[505], [22], [21], [0xffff], [505, 21], [505, 0xffff]].map((targetSceneIds, i): LomRoomFloorplan['exits'][number] => ({ position: [i, 0, 0], targetSceneIds }));
        const { location } = buildLomLandMap({ id: 'home', name: 'Home' }, [{ ...ROOM, exits }], { ...NAMES, findLand: id => lands[id] });
        expect(location.map?.layers[0]?.landmarks.filter(p => p.kind === 'exit').map(p => [p.id, p.label])).toEqual([
            ['exit_s18_1', 'To Orchard'], ['exit_s18_2', 'Doorway'], ['exit_s18_3', "To Fa'Diel World Map"],
            /* one whose script asks the story which way it goes: the way that is a door */
            ['exit_s18_4', 'Doorway'], ['exit_s18_5', "To Fa'Diel World Map"],
        ]);
    });

    it('LOM-25: a chest has a chest’s mark, opened or not, and a doorway a door’s', () => {
        const icons = new Map(lomPack.catalogue.pinCategories?.map(c => [c.id, c.icon]));
        const pins = buildLomLandMap({ id: 'home', name: 'Home' }, [ROOM], NAMES).location.map?.layers[0]?.landmarks ?? [];
        const chests = pins.filter(p => p.id.startsWith('chest_'));
        expect(chests.map(p => icons.get(p.category ?? ''))).toEqual(['bonus', 'bonus']);
        expect(pins.filter(p => p.kind === 'exit').map(p => icons.get(p.category ?? ''))).toEqual(['door']);
    });

    it('LOM-14: a small room is drawn at twice its size, a large one as it is, clear around it', () => {
        const drawn = { width: 4, height: 2, pixels: new Uint8Array(32).fill(255) };
        const small = lomPictureOnMap(drawn, { width: 10, height: 7, left: 3, bottom: 6 });
        expect([small.width, small.height]).toEqual([20, 14]);
        const lit = (p: { width: number; pixels: Uint8Array }) => [...new Uint32Array(p.pixels.buffer)].flatMap((w, i) => (w === 0 ? [] : [[i % p.width, Math.floor(i / p.width)]]));
        expect([lit(small).length, lit(small)[0], lit(small).at(-1)]).toEqual([32, [6, 8], [13, 11]]);
        const large = lomPictureOnMap(drawn, { width: 700, height: 490, left: 3, bottom: 6 });
        expect([large.width, large.height]).toEqual([700, 490]);
        expect([lit(large).length, lit(large)[0], lit(large).at(-1)]).toEqual([8, [3, 4], [6, 5]]);
    });
});

describe.skipIf(!LOM_ROM_PATH)('Legend of Mana retail US disc extraction (LOM_ROM)', () => {
    it("extracts all 37 WebP icons, 68 Event titles, World Map, and all 27 Fa'Diel Land floorplans", () => {
        const handle = openNodeInputFile(LOM_ROM_PATH ?? '');
        try {
            const disc = openPsxDisc(handle.file);
            expect(disc?.buildId).toBe(LOM_US_BUILD);

            const extractor = lomExtractor();
            const listed = extractor.listAssets([handle.file], 'folder');
            expect(listed.notes).toEqual([]);
            expect(listed.assets.length).toBe(4 + LOM_LANDS.length);

            /* 1. Icons (26 Artifacts + 8 Mana Spirits + 3 HUD tab icons = 37 WebP icons) */
            const icons = extractor.buildAsset('icons', [handle.file]);
            assertAllValid(icons, 'icons');
            expect(icons).toHaveLength(LOM_ARTIFACTS.length + LOM_MANA_SPIRITS.length + 3);

            /* 2. Official Event quest titles (68 quests from BIN/MENU.BIN, zero literals in git) */
            const eventAssets = extractor.buildAsset('events', [handle.file]);
            assertAllValid(eventAssets, 'events');
            const firstEventAsset = eventAssets[0];
            expect(firstEventAsset?.kind).toBe('labels');
            if (firstEventAsset?.kind === 'labels') {
                const titles = Object.values(firstEventAsset.missions ?? {});
                expect(titles).toHaveLength(LOM_EVENTS.length);
                expect(titles.every(t => t.length >= 3 && t.length <= 32)).toBe(true);
                expect(new Set(titles).size).toBe(LOM_EVENTS.length);
            }

            /* 3. World Map + all 27 Fa'Diel Lands pass SDK schema validation */
            for (const asset of listed.assets) {
                if (asset.id === 'icons' || asset.id === 'events') continue;
                const outputs = extractor.buildAsset(asset.id, [handle.file]);
                assertAllValid(outputs, asset.id);
                if (!LOM_LANDS.some(l => l.id === asset.id)) continue;
                /* LOM-14: each room has its painting and its outline, filed under its layer */
                const idsOf = (kind: AssetOutput['kind']) => outputs.flatMap(o => (o.kind === kind ? [o.id] : []));
                const layers = outputs.flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : []));
                expect(idsOf('image')).toEqual(layers.map(l => l.id));
                expect(idsOf('floorplan')).toEqual(idsOf('image'));
                /* far under what one part may hand back (256 MB) */
                expect(outputs.reduce((sum, o) => sum + (o.kind === 'image' && 'pixels' in o ? o.pixels.length : 0), 0)).toBeLessThan(230e6);
            }

            /* 4. Spot-check verified rooms, exits, and chests from SKmapDat + .IMG */
            if (!disc) throw new Error('expected Legend of Mana PsxDisc');
            const index = indexLomDiscScenes(disc);
            const roomOf = (landId: string, sceneId: number) =>
                index.landRooms(landId).find(r => r.sceneId === sceneId);
            const homeYard = roomOf('home', 16);
            /* Structure only: sizes and positions come from the disc, never from this file */
            const insideRoom = (
                room: { width: number; depth: number } | undefined,
                [x, , z]: readonly [number, number, number],
            ) => room !== undefined && x >= 0 && x <= room.width && z >= 0 && z <= room.depth;
            expect(homeYard?.landLocationId).toBe('home');
            expect(homeYard?.width).toBeGreaterThan(0);
            expect(homeYard?.depth).toBeGreaterThan(0);
            expect(homeYard?.exits.length).toBeGreaterThan(0);

            const homeBedroom = roomOf('home', 18);
            expect(homeBedroom?.chests).toHaveLength(1);
            for (const chest of homeBedroom?.chests ?? []) {
                expect(insideRoom(homeBedroom, chest.position)).toBe(true);
            }

            const dominaTown = roomOf('domina', 36);
            expect(dominaTown?.landLocationId).toBe('domina');
            expect(dominaTown?.exits.length).toBeGreaterThan(0);

            const gatoCliff = roomOf('gato-grottoes', 289);
            expect(gatoCliff?.landLocationId).toBe('gato-grottoes');
            expect(gatoCliff?.chests).toHaveLength(1);
            for (const chest of gatoCliff?.chests ?? []) {
                expect(insideRoom(gatoCliff, chest.position)).toBe(true);
            }
        } finally {
            handle.close();
        }
        /* not a budget: every room of the disc is read and painted */
    }, 300_000);
});
