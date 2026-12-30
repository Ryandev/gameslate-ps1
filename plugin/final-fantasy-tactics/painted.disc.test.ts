import fs from 'node:fs';
import path from 'node:path';
import { guardNotNull, isValidAssetOutput, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { FFT_ADDR_TILES, FFT_TILE_BYTES, FFT_TILES_A_LEVEL, FFT_US_BUILD } from './addresses.js';
import { fftExtractor } from './assets.js';
import { readFftMapFiles, SLOT } from './gns.js';
import { isFftMapLit, readFftScene } from './mesh.js';
import { FFT_DEEP_DUNGEON_ID, FFT_INTERLUDE_MAP_IDS, FFT_WORLD_NODES } from './places.js';
import { fftSource } from './source.js';
import { parseFftTacticalGrid, type FftTacticalGrid } from './terrain.js';
import { FFT_STEP_UNITS, FFT_TILE_UNITS, STEP_UNITS, TILE_UNITS } from './units.js';

const romPath = process.env.FFT_ROM ?? '';
const snapshots = process.env.FFT_SNAPSHOTS ?? '';
/* room for a loaded machine: not a budget */
const TIMEOUT_MS = 300_000;
const MAPS = [...FFT_WORLD_NODES.flatMap(n => n.mapIds), ...FFT_INTERLUDE_MAP_IDS];
function found<T>(value: T | null | undefined, missing: string): T {
    guardNotNull(value, missing);
    return value;
}
/** south west, south east, north east, north west, as a floor's corners are */
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

describe.skipIf(!romPath)("Final Fantasy Tactics' pictures from the disc", () => {
    let fd = 0;
    let file: InputFile;
    let disc: PsxDisc;
    beforeAll(() => {
        fd = fs.openSync(romPath, 'r');
        file = {
            name: path.basename(romPath),
            size: fs.fstatSync(fd).size,
            read: (offset, length) => {
                const out = new Uint8Array(length);
                return out.subarray(0, fs.readSync(fd, out, 0, length, offset));
            },
        };
        disc = found(openPsxDisc(file), 'FFT_ROM is no PlayStation disc');
    });
    afterAll(() => fs.closeSync(fd));
    const gridOf = (mapId: number): FftTacticalGrid => parseFftTacticalGrid(disc, mapId, new Map());

    it("FFT-18, FFT-23: the slopes the game draws are the ones the outline has, on every map", () => {
        let agree = 0;
        const apart: string[] = [];
        for (const mapId of MAPS) {
            const grid = gridOf(mapId);
            const terrain = readFftMapFiles(disc, mapId).get(SLOT.terrain, 2 + 2 * FFT_TILES_A_LEVEL * FFT_TILE_BYTES);
            for (const { corners, tile } of readFftScene(disc, mapId).faces) {
                if (!tile || tile.x >= grid.width || tile.y >= grid.depth) continue;
                const place = tile.y * grid.width + tile.x;
                const slope = terrain[2 + (tile.level * FFT_TILES_A_LEVEL + place) * FFT_TILE_BYTES + 4];
                const floors = grid.tiles[place]?.floors ?? [];
                if (slope === 0 || floors.some(f => f.depth > 0)) continue;
                /* its corners that are the tile's own: a face cut smaller than its tile says nothing of them */
                const own = CORNERS.map(([x, y]) => corners.find(c => Math.hypot(c.at[0] / TILE_UNITS - tile.x - x, c.at[2] / TILE_UNITS - tile.y - y) < 0.05));
                if (floors.length === 0 || own.includes(undefined)) continue;
                const same = floors.some(f => own.every((c, i) => c && Math.abs(c.at[1] / STEP_UNITS - (f.corners[i] ?? NaN)) <= 0.5));
                if (same) agree++;
                else apart.push(`${mapId}:${tile.x},${tile.y}`);
            }
        }
        expect(agree).toBeGreaterThan(1000);
        /* a rock or a step laid on a slope */
        expect(apart.length).toBeLessThan(agree / 200);
    }, TIMEOUT_MS);

    it('FFT-21: the battlefields the game leaves unlit are the Deep Dungeon’s, and they have no picture', () => {
        const dungeon = FFT_WORLD_NODES.find(n => n.id === FFT_DEEP_DUNGEON_ID)?.mapIds;
        expect(MAPS.filter(m => !isFftMapLit(disc, m))).toEqual(dungeon);
    }, TIMEOUT_MS);

    it('FFT-20: every battlefield is read as it starts, those whose first mesh is another layout included', () => {
        const others: number[] = [];
        for (const mapId of MAPS) {
            const { name, lba } = found(disc.findFile(`MAP/MAP${String(mapId).padStart(3, '0')}.GNS`), `no map ${mapId}`);
            const rows = disc.readRange(lba, 2048);
            const first = Array.from({ length: 100 }, (_, i) => i * 20).find(o => [0x2e, 0x2f, 0x30].includes(rows[o + 5] ?? 0)) ?? 0;
            if ((rows[first + 2] ?? 0) + (rows[first + 3] ?? 0) !== 0) others.push(mapId);
            expect(gridOf(mapId).tiles.some(t => t.floors.length > 0), name).toBe(true);
        }
        expect(others).toContain(41);
    }, TIMEOUT_MS);

    it('FFT-18, FFT-19, FFT-22: a part’s pictures are valid, are its place’s outlines’ own, and are clear outside the map', () => {
        const extractor = fftExtractor();
        const parts = found(extractor.listAssets([file], 'folder'), 'the disc is not known').assets;
        const isPicture = (o: AssetOutput): o is Extract<AssetOutput, { kind: 'image' }> => o.kind === 'image';
        for (const place of ['ivalice-world-map', 'orbonne-monastery']) {
            const outlines = extractor.buildAsset(place, [file]);
            const pictures = parts.filter(p => p.id.startsWith(`picture-${place}`)).flatMap(p => extractor.buildAsset(p.id, [file]));
            expect(pictures.filter(o => !isValidAssetOutput(o))).toEqual([]);
            const plans = outlines.filter(o => o.kind === 'floorplan').map(o => o.id);
            const images = pictures.filter(isPicture);
            expect(images.map(o => o.id)).toEqual(plans);
            expect(pictures.filter(o => o.kind === 'location')[0]).toEqual(outlines.find(o => o.kind === 'location'));
            if (place === 'ivalice-world-map') {
                /* FFT-22: the parchment fills the outline's frame, to the pixel */
                const { pixels, width } = found(images[0], 'no World Map picture');
                let [west, east, north, south] = [Infinity, -Infinity, Infinity, -Infinity];
                for (let i = 0; i < width * width; i++) {
                    if (pixels[i * 4 + 3] === 0) continue;
                    const [x, y] = [i % width, Math.floor(i / width)];
                    [west, east, north, south] = [Math.min(west, x), Math.max(east, x + 1), Math.min(north, y), Math.max(south, y + 1)];
                }
                const plan = outlines.find(o => o.kind === 'floorplan');
                const frame = (plan?.drawing.layers.flatMap(l => l.paths).find(p => p.endsWith('Z')) ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
                const [xs, ys] = [0, 1].map(k => frame.filter((_, i) => i % 2 === k));
                [Math.min(...(xs ?? [])), Math.max(...(xs ?? [])), Math.min(...(ys ?? [])), Math.max(...(ys ?? []))].forEach((edge, i) =>
                    expect(Math.abs(edge - ([west, east, north, south][i] ?? NaN)), `side ${i}`).toBeLessThanOrEqual(1),
                );
            }
            for (const { pixels, width, height, id } of images) {
                const alpha = (x: number, y: number) => pixels[(y * width + x) * 4 + 3];
                let filled = 0;
                for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 0) filled++;
                expect(filled / (width * height), id).toBeGreaterThan(0.3);
                expect([alpha(0, 0), alpha(width - 1, height - 1)], id).toContain(0);
            }
        }
    }, TIMEOUT_MS);

    it.skipIf(!snapshots)('FFT-20, FFT-23: in every recorded battle sample the game’s own tiles are the disc’s, and every unit is on a drawn floor', () => {
        const maps = new Map<number, { grid: FftTacticalGrid; terrain: Uint8Array }>();
        const level = FFT_TILES_A_LEVEL * FFT_TILE_BYTES;
        const heights = (tiles: Uint8Array): Uint8Array => tiles.filter((_, i) => [2, 3, 4].includes(i % FFT_TILE_BYTES));
        let units = 0;
        for (const frame of fs.readdirSync(snapshots).sort()) {
            const file = path.join(snapshots, frame, 'ram.bin');
            if (!fs.existsSync(file)) continue;
            const psx = consolePsx(FFT_US_BUILD);
            psx.ram.set(fs.readFileSync(file));
            const state = fftSource.createSession(psx.memory)?.poll();
            const mapId = state?.position?.roomId;
            if (!state?.position || mapId === undefined) continue;
            const { grid, terrain } = maps.get(mapId) ?? { grid: gridOf(mapId), terrain: readFftMapFiles(disc, mapId).get(SLOT.terrain, 2 + 2 * level) };
            maps.set(mapId, { grid, terrain });
            const live = psx.ram.subarray(FFT_ADDR_TILES & 0x1fffffff);
            const size = grid.width * grid.depth * FFT_TILE_BYTES;
            for (const at of [0, level]) expect(Buffer.compare(heights(live.subarray(at, at + size)), heights(terrain.subarray(2 + at, 2 + at + size))), frame).toBe(0);
            for (const unit of [state.position, ...(state.npcs ?? []), ...(state.enemies ?? [])]) {
                units++;
                const x = found(unit.x, `${frame}: a unit with no x`);
                const z = found(unit.z, `${frame}: a unit with no z`);
                const tile = grid.tiles[Math.floor(z / FFT_TILE_UNITS) * grid.width + Math.floor(x / FFT_TILE_UNITS)];
                expect(tile?.floors.some(f => Math.abs(f.height * FFT_STEP_UNITS - (unit.y ?? NaN)) < 0.01), frame).toBe(true);
            }
        }
        expect(maps.size).toBe(2);
        expect(units).toBeGreaterThan(1000);
    }, TIMEOUT_MS);
});
