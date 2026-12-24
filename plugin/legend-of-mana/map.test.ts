import fs from 'node:fs';
import path from 'node:path';
import { isValidAssetOutput, type AssetOutput, type InputFile } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { LOM_US_BUILD } from './addresses.js';
import { lomExtractor } from './assets.js';
import { LOM_ARTIFACTS, LOM_EVENTS, LOM_MANA_SPIRITS } from './items.js';
import {
    buildLomWorldMapGrid,
    LOM_HEADING_OFFSET_DEG,
    LOM_HEADING_SIGN,
    lomAffineOf,
    lomDirectionToHeadingDeg,
    lomWorldMapCellToWorld,
} from './map.js';
import { LOM_LANDS } from './places.js';
import { indexLomDiscScenes } from './skmap.js';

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
    it('aligns all 8 actor direction bearings with SVG screen displacement', () => {
        const fit = { scale: 2, dx: 500, dz: 500 };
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
            expect(arrowDeg).toBeCloseTo(moveDeg, 5);
        }
    });

    it("builds a valid 6x6 Fa'Diel Land Make World Map grid", () => {
        const { drawings, location } = buildLomWorldMapGrid();
        const outputs: AssetOutput[] = [
            ...drawings.map(
                (d): AssetOutput => ({ kind: 'floorplan', id: d.id, drawing: d.drawing }),
            ),
            { kind: 'location', id: 'world-map', location },
        ];
        assertAllValid(outputs, 'world-map');
        const nw = lomWorldMapCellToWorld(0, 0);
        const se = lomWorldMapCellToWorld(5, 5);
        expect(nw[0]).toBeLessThan(se[0]);
        expect(nw[2]).toBeGreaterThan(se[2]);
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
    }, 30_000);
});
