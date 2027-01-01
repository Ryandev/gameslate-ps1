import fs from 'node:fs';
import { CollectibleEntrySchema, isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CT_RAM, CT_US_BUILD } from './addresses.js';
import { ctExtractor } from './assets.js';
import { CT_CHESTS_KEY, CT_TECH_COUNT, CT_TECHS_KEY } from './checklists.js';
import {
    buildCtFieldLocationMap,
    buildCtOverworldMap,
    ctFacingToHeadingDeg,
    ctFieldTileToWorld,
    ctPxAt,
} from './map.js';
import { CT_ERA_WORLDS, CT_FIELD_LOCATIONS, CT_WAYS_IN } from './places.js';
import type { CtFieldRoomGrid } from './terrain.js';

describe('Chrono Trigger Field floorplan, Era Overworld & ROM icon extraction', () => {
    it('projects North-up Field coordinates, 4-way facing bearings, and collectedBy chest pins accurately', () => {
        expect(ctFacingToHeadingDeg(0)).toBe(0); // North
        expect(ctFacingToHeadingDeg(3)).toBe(90); // East
        expect(ctFacingToHeadingDeg(1)).toBe(180); // South
        expect(ctFacingToHeadingDeg(2)).toBe(270); // West

        const room: CtFieldRoomGrid = {
            mapId: 0x070,
            title: 'Truce Canyon Gate',
            fullWidth: 32,
            fullHeight: 32,
            minX: 0,
            minY: 0,
            maxX: 15,
            maxY: 15,
            tiles: new Array<'floor'>(256).fill('floor'),
            chests: [
                {
                    chestIndex: 27,
                    mapId: 0x070,
                    tileX: 6,
                    tileY: 5,
                    contents: 'Tonic',
                },
            ],
            pickups: [],
            exits: [
                {
                    exitIndex: 0,
                    srcMapId: 0x070,
                    tileX: 8,
                    tileY: 15,
                    tiles: [[8, 15]],
                    destMapId: 0x1f1,
                    destTileX: 55,
                    destTileY: 27,
                    label: 'To 600 A.D. — Middle Ages',
                    toLocationId: '600-ad',
                },
            ],
        };

        const { drawings, location } = buildCtFieldLocationMap(
            { id: 'truce-canyon', name: 'Truce Canyon' },
            [room],
        );
        expect(drawings).toHaveLength(1);
        const layer = location.map?.layers[0];
        expect(layer?.rooms).toEqual([0x070]);
        expect(layer?.landmarks).toHaveLength(6);
        const chestPin = layer?.landmarks.find(l => l.id === 'chest_27');
        expect(chestPin?.collectedBy).toEqual({
            bit: { set: 'chests', index: 3, mask: 1 << 3 },
        });

        const firstDrawing = drawings[0];
        if (!layer || !firstDrawing) throw new Error('expected layer and drawing');
        const [a, , dx, , negScale, dz] = layer.affine;
        expect(negScale).toBeCloseTo(-a, 5);
        const [px, py] = ctPxAt({ scale: a, dx, dz }, ctFieldTileToWorld(6, 5));
        expect(px).toBeGreaterThan(0);
        expect(px).toBeLessThan(firstDrawing.drawing.width);
        expect(py).toBeGreaterThan(0);
        expect(py).toBeLessThan(firstDrawing.drawing.height);
    });

    it('WAYS-01: a way out of a room, and every way in on an era’s map, opens its place', () => {
        const exit = { srcMapId: 1, tileX: 1, tileY: 1, tiles: [[1, 1] as [number, number]], destMapId: 2, destTileX: 1, destTileY: 1 };
        const room: CtFieldRoomGrid = {
            mapId: 1, title: 'Room', fullWidth: 4, fullHeight: 4, minX: 0, minY: 0, maxX: 3, maxY: 3, tiles: new Array<'floor'>(16).fill('floor'), chests: [], pickups: [],
            exits: [{ ...exit, exitIndex: 0, label: 'Out', toLocationId: '600-ad' }, { ...exit, exitIndex: 1, label: 'Upstairs', toLocationId: 'truce-canyon' }],
        };
        const waysOf = (location: ReturnType<typeof buildCtFieldLocationMap>['location']) =>
            location.map?.layers[0]?.landmarks.filter(p => p.kind === 'exit').map(p => [p.label, p.opensPlace, p.area, p.links]);
        expect(waysOf(buildCtFieldLocationMap({ id: 'truce-canyon', name: 'Truce Canyon' }, [room]).location)).toEqual([['Out', '600-ad', undefined, undefined], ['Upstairs', undefined, undefined, undefined]]);
        const era = buildCtOverworldMap({
            mapId: 0, id: '1000-ad', name: '1000 A.D.', widthMetatiles: 1, heightMetatiles: 1, tiles: ['land'],
            entrances: ['Inn', 'Shop'].map((label, i) => ({ index: i, eraMapId: 0, fieldMapId: 2, tile8X: i, tile8Y: 0, label, toLocationId: 'truce-town', kind: 'town' as const })),
        });
        expect(waysOf(era.location)).toEqual([['Inn', 'truce-town', undefined, undefined], ['Shop', undefined, 'truce-town', undefined]]);
    });

    it("places an objective pin at its room's extracted centre, not at a committed game tile", () => {
        const room = (minX: number, minY: number, maxX: number, maxY: number): CtFieldRoomGrid => ({
            mapId: 0x10c,
            title: 'Geno Dome core',
            fullWidth: 64,
            fullHeight: 64,
            minX,
            minY,
            maxX,
            maxY,
            tiles: new Array<'floor'>((maxX - minX + 1) * (maxY - minY + 1)).fill('floor'),
            chests: [],
            pickups: [],
            exits: [],
        });
        const pinFor = (r: CtFieldRoomGrid) =>
            buildCtFieldLocationMap({ id: 'geno-dome', name: 'Geno Dome' }, [r]).location.map
                ?.layers[0]?.landmarks.find(l => l.id === 'obj_mother_brain');
        /* Two room shapes, two positions: the pin follows the player's disc */
        expect(pinFor(room(0, 0, 10, 20))?.world).toEqual(ctFieldTileToWorld(5, 10));
        expect(pinFor(room(4, 2, 30, 12))?.world).toEqual(ctFieldTileToWorld(17, 7));
    });

    const romPath = process.env.CT_ROM;
    it.skipIf(!romPath)(
        'extracts all 7 portraits, 26 chapter labels, 8 Era World Maps, and all 41 Field places (496 rooms) from retail CT_ROM',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const stat = fs.fstatSync(fd);
                const inputFile = {
                    name: 'Final Fantasy Chronicles - Chrono Trigger (USA) (Rev 1).bin',
                    size: stat.size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                };
                const extractor = ctExtractor();
                const listed = extractor.listAssets([inputFile], 'folder');
                expect(listed.notes).toEqual([]);
                expect(listed.assets.filter(a => !a.id.startsWith('picture-'))).toHaveLength(
                    4 + CT_ERA_WORLDS.length + CT_FIELD_LOCATIONS.length,
                );
                /* every plan is listed before any picture, so the Map never waits for one */
                const kinds = listed.assets.map(a => a.id.startsWith('picture-'));
                expect(kinds.indexOf(true)).toBeGreaterThan(kinds.lastIndexOf(false));

                /* CT-06, CT-07: every Tech and every chest on the disc has a row and a name */
                const [lists] = extractor.buildAsset('checklists', [inputFile]);
                if (lists?.kind !== 'notes') throw new Error('expected the checklists file');
                const rows = z
                    .record(z.string(), z.array(CollectibleEntrySchema))
                    .parse(JSON.parse(lists.json));
                expect(rows[CT_TECHS_KEY]).toHaveLength(CT_TECH_COUNT);
                expect(rows[CT_CHESTS_KEY]).toHaveLength(CT_RAM.chestCount - 1);

                const marked: string[] = [];
                for (const asset of listed.assets) {
                    const outputs = extractor.buildAsset(asset.id, [inputFile]);
                    expect(outputs.length, `${CT_US_BUILD} ${asset.id}`).toBeGreaterThan(0);
                    for (const out of outputs) {
                        if (out.kind === 'location')
                            for (const layer of out.location.map?.layers ?? [])
                                for (const pin of layer.landmarks) if (pin.goal) marked.push(pin.goal.locationId);
                        expect(isValidAssetOutput(out), `${asset.id}:${out.kind}:${out.id}`).toBe(
                            true,
                        );
                    }
                }
                /* NEXT-01: each way in listed is one entrance of the disc's */
                expect(marked.sort()).toEqual(Object.keys(CT_WAYS_IN).sort());
            } finally {
                fs.closeSync(fd);
            }
        },
        300_000, // every room is drawn, on a loaded machine; not a budget
    );
});
