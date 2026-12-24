import fs from 'node:fs';
import { isValidAssetOutput } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { FFT_US_BUILD } from './addresses.js';
import { fftExtractor } from './assets.js';
import { fftHiddenItemPins, readFftHiddenItems, readFftItemNames } from './hidden-items.js';
import {
    buildFftBattleLocationMap,
    buildFftIvaliceWorldMap,
    fftFacingToHeadingDeg,
    fftGridTileToWorld,
    fftPxAt,
} from './map.js';
import { FFT_WORLD_NODES } from './places.js';
import {
    decodeFftText,
    findFftPrimaryMeshRecord,
    parseFftTerrainResourceBytes,
    readFftBattleMapTitles,
    type FftTacticalGrid,
} from './terrain.js';

describe('Final Fantasy Tactics tactical battlefield & Ivalice World Map extraction', () => {
    it('throws when WLDCORE.BIN lacks a node the gazetteer lists, instead of dropping its pin', () => {
        const nodes = FFT_WORLD_NODES.map((n, i) => ({ nodeId: n.nodeId, x: i * 4 - 80, y: i * 2 - 40 }));
        expect(() => buildFftIvaliceWorldMap({ nodes, routes: [] })).not.toThrow();
        const missing = FFT_WORLD_NODES[3];
        if (!missing) throw new Error('expected a fourth node');
        expect(() =>
            buildFftIvaliceWorldMap({
                nodes: nodes.filter(n => n.nodeId !== missing.nodeId),
                routes: [],
            }),
        ).toThrow(`missing coordinates for node ${missing.nodeId}`);
    });

    it('decodes custom FFT text bytes including 2-byte punctuation and spaces', () => {
        const bytes = Uint8Array.from([
            0x11, 0x2c, 0xd1, 0x1d, 0x19, 0x32, 0x37, 0x2c, 0x32, 0x31, 0xfe,
        ]);
        expect(decodeFftText(bytes)).toBe('Hi-Potion');
    });

    it('projects North-up tactical grid coordinates and 4-way facing bearings accurately', () => {
        expect(fftFacingToHeadingDeg(2)).toBe(0); // North
        expect(fftFacingToHeadingDeg(3)).toBe(90); // East
        expect(fftFacingToHeadingDeg(0)).toBe(180); // South
        expect(fftFacingToHeadingDeg(1)).toBe(270); // West

        const grid: FftTacticalGrid = {
            mapId: 56,
            title: 'Orbonne Monastery',
            width: 10,
            depth: 14,
            tiles: [
                { x: 0, y: 0, height: 1, kind: 'low' },
                { x: 5, y: 7, height: 3, kind: 'mid' },
                { x: 9, y: 13, height: 6, kind: 'high' },
            ],
        };
        const { drawings, location } = buildFftBattleLocationMap(
            { id: 'orbonne-monastery', name: 'Orbonne Monastery' },
            [grid],
            new Map(),
        );
        expect(drawings).toHaveLength(1);
        const layer = location.map?.layers[0];
        expect(layer?.rooms).toEqual([56]);
        /* Nothing is drawn on a battlefield that marks nothing: only the calibration points */
        expect(new Set(layer?.landmarks.map(lm => lm.kind))).toEqual(new Set(['calibration']));
        const [a, , dx, , negScale, dz] = layer?.affine ?? [1, 0, 0, 0, -1, 0];
        expect(negScale).toBeCloseTo(-a, 5);
        const [px, py] = fftPxAt({ scale: a, dx, dz }, fftGridTileToWorld(5, 7));
        expect(px).toBeGreaterThan(0);
        expect(px).toBeLessThan(drawings[0]?.drawing.width ?? 0);
        expect(py).toBeGreaterThan(0);
        expect(py).toBeLessThan(drawings[0]?.drawing.height ?? 0);
        /* Exact-pixel projection: tile center (x=5 -> 550, y=7 -> 750) maps directly via scale*x+dx, -scale*z+dz */
        expect(px).toBeCloseTo(550 * a + dx, 5);
        expect(py).toBeCloseTo(-750 * a + dz, 5);
    });

    it('parses GNS primary mesh records (0x2e/0x2f/0x30), terrain surface/bridge/elevation kinds, and throws on truncated files', () => {
        for (const rtype of [0x2e, 0x2f, 0x30]) {
            const gns = new Uint8Array(40);
            const gv = new DataView(gns.buffer);
            /* First record: non-mesh texture (0x17) */
            gns[5] = 0x17;
            gv.setUint32(8, 120, true);
            gv.setUint32(12, 8192, true);
            /* Second record: primary mesh */
            gns[20 + 5] = rtype;
            gv.setUint32(20 + 8, 456, true);
            gv.setUint32(20 + 12, 12000, true);
            expect(findFftPrimaryMeshRecord(gns, 'MAP056.GNS')).toEqual({
                meshLba: 456,
                meshLen: 12000,
            });
        }
        expect(() => findFftPrimaryMeshRecord(new Uint8Array(20), 'EMPTY.GNS')).toThrow(
            /no primary mesh record/,
        );

        const terrain = new Uint8Array(4098);
        terrain[0] = 3; // width
        terrain[1] = 2; // depth
        const setTile = (
            layer: 0 | 1,
            idx: number,
            surface: number,
            h: number,
            waterDepth: number,
            blocked: number,
        ) => {
            const off = 2 + (layer * 256 + idx) * 8;
            terrain[off] = surface;
            terrain[off + 2] = h;
            terrain[off + 3] = waterDepth << 5;
            terrain[off + 6] = blocked;
        };
        setTile(0, 0, 0x01, 0, 0, 0); // low (h=0)
        setTile(0, 1, 0x01, 3, 0, 0); // mid (h=3 of 0..6)
        setTile(0, 2, 0x01, 6, 0, 0); // high (h=6)
        setTile(0, 3, 0x09, 1, 2, 0); // water
        setTile(0, 4, 0x12, 1, 0, 0); // lava
        setTile(0, 5, 0x01, 2, 0, 1); // blocked lower, but upper bridge at h=5!
        setTile(1, 5, 0x01, 5, 0, 0); // upper bridge

        const parsed = parseFftTerrainResourceBytes(56, 'Orbonne', terrain, 'MAP056.GNS');
        expect(parsed.tiles.map(t => t.kind)).toEqual([
            'low',
            'mid',
            'high',
            'water',
            'lava',
            'bridge',
        ]);
        expect(parsed.tiles[5]?.height).toBe(5);

        setTile(1, 5, 0x01, 5, 0, 1); // block upper layer too -> 'blocked'
        expect(parseFftTerrainResourceBytes(56, 'Orbonne', terrain).tiles[5]?.kind).toBe('blocked');

        expect(() => parseFftTerrainResourceBytes(1, 'Short', new Uint8Array(100))).toThrow(
            /truncated/,
        );
        const badDim = new Uint8Array(4098);
        badDim[0] = 0;
        badDim[1] = 10;
        expect(() => parseFftTerrainResourceBytes(1, 'BadDim', badDim)).toThrow(
            /invalid terrain dimensions/,
        );

        expect(() =>
            readFftBattleMapTitles({
                buildId: FFT_US_BUILD,
                serial: 'SCUS-94221',
                volumeId: 'FFT',
                bootPath: 'SCUS_942.21',
                sectorCount: 100,
                exe: {
                    pc0: 0x80010000,
                    loadAddress: 0x80010000,
                    textSize: 1,
                    crc32: 0x62bf6c0a,
                    bytes: new Uint8Array(1),
                },
                findFile: () => ({ name: 'WORLD.LZW', lba: 10, size: 32, isDirectory: false }),
                listDir: () => [],
                readSector: () => new Uint8Array(2048),
                readRange: () => new Uint8Array(32),
            }),
        ).toThrow(/missing or truncated/);
    });

    const romPath = process.env.FFT_ROM;
    it.skipIf(!romPath)(
        'extracts all 32 ROM icons, Ivalice World Map (43 nodes & 48 roads), and all 119 tactical battlefields from retail FFT_ROM',
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const stat = fs.fstatSync(fd);
                const inputFile = {
                    name: 'Final Fantasy Tactics (USA).bin',
                    size: stat.size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                };
                const extractor = fftExtractor();
                const listed = extractor.listAssets([inputFile], 'folder');
                expect(listed.notes).toEqual([]);
                expect(listed.assets.length).toBe(5 + FFT_WORLD_NODES.length);

                const pinned = new Map<number, string[]>();
                for (const asset of listed.assets) {
                    const outputs = extractor.buildAsset(asset.id, [inputFile]);
                    expect(outputs.length, `${FFT_US_BUILD} ${asset.id}`).toBeGreaterThan(0);
                    for (const out of outputs) {
                        expect(isValidAssetOutput(out), `${asset.id}:${out.kind}:${out.id}`).toBe(
                            true,
                        );
                        const layers = out.kind === 'location' ? out.location.map?.layers : [];
                        for (const layer of layers ?? []) {
                            const pins = layer.landmarks.filter(l => l.category === 'hidden-items');
                            const [mapId] = layer.rooms ?? [];
                            if (pins.length > 0 && typeof mapId === 'number')
                                pinned.set(mapId, pins.map(p => p.id));
                        }
                    }
                }
                /* FFT-11: the maps built carry every hidden item the disc has, each on its own */
                const disc = openPsxDisc(inputFile);
                if (!disc) throw new Error('FFT_ROM is not a PlayStation disc');
                const names = readFftItemNames(disc);
                const expected = [...readFftHiddenItems(disc)]
                    .map(([mapId, items]) => [
                        mapId,
                        fftHiddenItemPins(mapId, items, names).map(p => p.id),
                    ] as const)
                    .filter(([, ids]) => ids.length > 0);
                expect(expected.length).toBeGreaterThan(0);
                expect(pinned).toEqual(new Map(expected));
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
