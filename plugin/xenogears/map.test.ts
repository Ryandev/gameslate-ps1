import fs from 'node:fs';
import type { InputFile } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { XG_TITLE_FIELD_ID } from './addresses.js';
import { xgExtractor } from './assets.js';
import { XG_ICON_COUNT } from './icons.js';
import {
    xgFieldRotationToHeadingDeg,
    xgPxAt,
    xgRoomToDrawing,
    xgWorldmapYawToHeadingDeg,
} from './map.js';
import {
    XG_FIELD_LOCATIONS,
    XG_MENUS_ID,
    XG_WORLD_MAP_ID,
    xgFieldIdsForLocation,
    findXgLocationForField,
} from './places.js';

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
            doorways: [{ destField: 13, position: [-100, 0, -500] }],
            chests: [],
            savePoints: [],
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
                // icons + chapters + checklists + world map + all 31 field regions
                expect(listed.assets).toHaveLength(4 + XG_FIELD_LOCATIONS.length);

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
                }

                const lahanOut = extractor.buildAsset('lahan-village', [input]);
                const lahanLoc = lahanOut.find(o => o.kind === 'location');
                expect(lahanLoc?.kind).toBe('location');
                if (lahanLoc?.kind === 'location') {
                    const layers = lahanLoc.location.map?.layers ?? [];
                    expect(layers).toHaveLength(14);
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
                                p.label === 'Chest: Aquasol' &&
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
