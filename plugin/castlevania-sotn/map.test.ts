import fs from 'node:fs';
import { isValidAssetOutput } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_US_BUILD } from './addresses.js';
import { sotnExtractor } from './assets.js';
import { buildSotnCastleOverview, buildSotnZoneMap, sotnCastlePxToWorld, sotnPxAt } from './map.js';
import { SOTN_ZONES } from './places.js';
import {
    classifyCollisionByte,
    parseSotnCastleBlueprint,
    parseSotnZone,
    type SotnParsedZone,
} from './stage.js';

describe('Castlevania: Symphony of the Night map & icon extraction', () => {
    it('classifies foreground collision bytes across air, slopes, platforms, water, hazards, and solid blocks', () => {
        expect(classifyCollisionByte(0x00)).toBe(0); // air
        expect(classifyCollisionByte(0x04)).toBe(0); // non-solid low flags
        expect(classifyCollisionByte(0x01)).toBe(1); // low-bit solid
        expect(classifyCollisionByte(0x02)).toBe(1); // low-bit solid
        expect(classifyCollisionByte(0x80 | 0x12)).toBe(1); // slope <= 0x27
        expect(classifyCollisionByte(0x80 | 0x65)).toBe(2); // jump-through platform
        expect(classifyCollisionByte(0x80 | 0x68)).toBe(2); // drop-through platform
        expect(classifyCollisionByte(0x80 | 0x6a)).toBe(3); // water
        expect(classifyCollisionByte(0x80 | 0x6d)).toBe(3); // water
        expect(classifyCollisionByte(0x80 | 0x79)).toBe(3); // water
        expect(classifyCollisionByte(0x80 | 0x74)).toBe(4); // floor spikes
        expect(classifyCollisionByte(0x80 | 0x78)).toBe(4); // mist grate
        expect(classifyCollisionByte(0x80 | 0x70)).toBe(1); // half/full solid block
        expect(classifyCollisionByte(0x80 | 0x7f)).toBe(1); // full solid block
        expect(classifyCollisionByte(0x80 | 0x40)).toBe(0); // unassigned special -> air

        /* Malformed or truncated extra stage overlay throws loud instead of silently dropping rooms */
        const zoneSpec = SOTN_ZONES[1];
        if (!zoneSpec) throw new Error('missing zone spec');
        expect(() =>
            parseSotnZone(
                {
                    buildId: SOTN_US_BUILD,
                    serial: 'SLUS-00067',
                    volumeId: 'CASTLEVANIA',
                    bootPath: 'SLUS_000.67',
                    sectorCount: 100,
                    exe: {
                        pc0: 0x80010000,
                        loadAddress: 0x80010000,
                        textSize: 1,
                        crc32: 0xf9c90ea5,
                        bytes: new Uint8Array(1),
                    },
                    findFile: () => ({ name: 'NP3.BIN', lba: 10, size: 16, isDirectory: false }),
                    listDir: () => [],
                    readSector: () => new Uint8Array(2048),
                    readRange: () => new Uint8Array(16),
                },
                new Uint8Array(0x4000),
                zoneSpec,
            ),
        ).toThrow(/truncated/);
    });

    it('projects room-local and castle coordinates inside the extracted SVG viewBox', () => {
        const zoneSpec = SOTN_ZONES[1];
        if (!zoneSpec) throw new Error('missing zone spec');
        const fakeZone: SotnParsedZone = {
            spec: zoneSpec,
            rooms: [
                {
                    roomIndex: 0,
                    left: 2,
                    top: 38,
                    right: 5,
                    bottom: 38,
                    isSaveRoom: false,
                    isTransitionRoom: false,
                    isHiddenRoom: false,
                    isWarpRoom: false,
                    solidSpans: [{ x0: 512, y0: 9952, x1: 1536, y1: 9984 }],
                    platformSpans: [{ x0: 768, y0: 9856, x1: 1024, y1: 9872 }],
                    waterSpans: [],
                    hazardSpans: [],
                },
                {
                    roomIndex: 1,
                    left: 6,
                    top: 38,
                    right: 6,
                    bottom: 38,
                    isSaveRoom: true,
                    isTransitionRoom: false,
                    isHiddenRoom: false,
                    isWarpRoom: false,
                    solidSpans: [{ x0: 1536, y0: 9952, x1: 1792, y1: 9984 }],
                    platformSpans: [],
                    waterSpans: [],
                    hazardSpans: [],
                },
            ],
            exits: [
                {
                    castleX: 1792,
                    castleY: 9856,
                    destZoneId: 'alchemy-laboratory',
                    destZoneName: 'Alchemy Laboratory',
                },
            ],
            relics: [
                {
                    relicIndex: 10, // Cube of Zoe
                    castleX: 900,
                    castleY: 9880,
                },
            ],
        };

        const { drawing, location } = buildSotnZoneMap(fakeZone);
        expect(drawing.layers.length).toBeGreaterThan(2);
        const layer = location.map?.layers[0];
        expect(layer).toBeDefined();
        if (!layer) return;
        const [a, , dx, , negScale, dz] = layer.affine;
        const playerWorld = sotnCastlePxToWorld(2 * 256 + 128, 38 * 256 + 160);
        const [px, py] = sotnPxAt({ scale: a, dx, dz }, playerWorld);
        expect(negScale).toBeCloseTo(-a, 5);
        expect(px).toBeCloseTo((2 * 256 + 128) * a + dx, 5);
        expect(py).toBeCloseTo((38 * 256 + 160) * a + dz, 5);
        expect(px).toBeGreaterThan(0);
        expect(px).toBeLessThan(drawing.width);
        expect(py).toBeGreaterThan(0);
        expect(py).toBeLessThan(drawing.height);
        expect(layer.landmarks.some(p => p.id === 'pin_relic_cube_of_zoe')).toBe(true);
        expect(layer.landmarks.some(p => p.label === 'Save Room')).toBe(true);
        expect(layer.landmarks.some(p => p.label === 'To Alchemy Laboratory')).toBe(true);

        /* SOTN-12: pins wait for their area and, a relic's, for its cell on the game's own map */
        const pin = (id: string) => layer.landmarks.find(p => p.id === id);
        expect(pin('pin_relic_cube_of_zoe')).toMatchObject({
            area: zoneSpec.id,
            revealWhen: { bit: { set: 'castleMap', index: (3 >> 2) + 38 * 16, mask: 0b11 } },
        });
        expect(layer.landmarks.find(p => p.label === 'To Alchemy Laboratory')?.area).toBe('alchemy-laboratory');
        expect(pin(`unexplored_${zoneSpec.id}_r0`)).toMatchObject({
            category: 'unexplored',
            hiddenWhen: {
                all: [2, 3, 4, 5].map(x => ({
                    bit: { set: 'castleMap', index: (x >> 2) + 38 * 16, mask: 1 << ((3 - (x & 3)) * 2) },
                })),
            },
        });
    });

    it('mirrors the Inverted Castle blueprint and keeps its extra room cells, without a disc', () => {
        /* A hand-made F_MAP.BIN: one lit 4x4 cell at tile (10, 20), open to its right */
        const fmap = new Uint8Array(0x8000);
        const setPx = (px: number, py: number, v: number) => {
            const i = py * 128 + (px >>> 1);
            fmap[i] = (px & 1) === 0 ? ((fmap[i] ?? 0) & 0xf0) | v : ((fmap[i] ?? 0) & 0x0f) | (v << 4);
        };
        setPx(10 * 4 + 2, 20 * 4 + 2, 1);
        setPx(10 * 4 + 4, 20 * 4 + 2, 1);

        const normal = parseSotnCastleBlueprint(fmap, false);
        expect(normal).toEqual([
            expect.objectContaining({ tileX: 10, tileY: 20, kind: 1, openRight: true, openLeft: false }),
        ]);

        /* Inverted: the same cell turned half a turn, its right opening now on the left */
        const extra = { tileX: 40, tileY: 5 };
        const inverted = parseSotnCastleBlueprint(fmap, true, [extra]);
        expect(inverted).toEqual([
            expect.objectContaining({ tileX: 40, tileY: 5, kind: 1 }),
            expect.objectContaining({ tileX: 53, tileY: 43, kind: 1, openLeft: true, openRight: false }),
        ]);
        /* Without the zone's room cells the dark cell isn't drawn */
        expect(parseSotnCastleBlueprint(fmap, true).map(c => `${c.tileX},${c.tileY}`)).toEqual(['53,43']);
        expect(() => parseSotnCastleBlueprint(fmap.slice(0, 100), true)).toThrow(/truncated/);
    });

    it("pins each relic at its disc placement on the castle overview, and only those", () => {
        const cells = [
            { tileX: 0, tileY: 0, kind: 1 as const, openTop: false, openBottom: false, openLeft: false, openRight: true },
            { tileX: 1, tileY: 0, kind: 4 as const, openTop: false, openBottom: false, openLeft: true, openRight: false },
        ];
        const overview = buildSotnCastleOverview(cells, true, [
            { relicIndex: 10, castleX: 300, castleY: 120 } /* Cube of Zoe */,
            { relicIndex: 23, castleX: 40, castleY: 40 } /* Sprite Card: unused in play */,
        ]);
        expect(overview.id).toBe('sotn-inverted-castle');
        /* SOTN-02: the layer switch names no second castle */
        expect(overview.name).toBe('Whole castle');
        const relicPins = overview.landmarks.filter(l => l.label.startsWith('Relic: '));
        expect(relicPins).toEqual([
            expect.objectContaining({
                id: 'ov_relic_cube_of_zoe',
                world: sotnCastlePxToWorld(300, 120),
                collectedBy: { has: 'relic_cube_of_zoe' },
            }),
        ]);
        expect(overview.landmarks.filter(l => l.label === 'Save Room')).toHaveLength(1);
        /* A relic with no placement on the disc gets no pin, rather than a guessed one */
        expect(buildSotnCastleOverview(cells, false).landmarks.some(l => l.label.startsWith('Relic: '))).toBe(
            false,
        );
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        'extracts valid icons, 64x64 castle overviews, and all 32 zone floorplans from retail SOTN_ROM',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const stat = fs.fstatSync(fd);
                const inputFile = {
                    name: 'Castlevania - Symphony of the Night (USA) (Track 1).bin',
                    size: stat.size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                };
                const extractor = sotnExtractor();
                const listed = extractor.listAssets([inputFile], 'folder');
                expect(listed.notes).toEqual([]);
                expect(listed.assets.length).toBe(2 + SOTN_ZONES.length);

                for (const asset of listed.assets) {
                    const outputs = extractor.buildAsset(asset.id, [inputFile]);
                    expect(outputs.length, `${SOTN_US_BUILD} ${asset.id}`).toBeGreaterThan(0);
                    for (const out of outputs) {
                        expect(isValidAssetOutput(out), `${asset.id}:${out.kind}:${out.id}`).toBe(
                            true,
                        );
                    }
                }
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
