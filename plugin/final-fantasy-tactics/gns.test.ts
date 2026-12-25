import { describe, expect, it } from 'vitest';
import { ISO_SECTOR_BYTES } from '../psx-iso.js';
import { readFftMapFiles, SLOT } from './gns.js';
import { parseFftTacticalGrid } from './terrain.js';

interface Row {
    readonly type: number;
    readonly state?: number;
    readonly lba: number;
}
const GNS_LBA = 1;
const MESH_BYTES = 6000;
const TERRAIN_AT = 1000;

/** A disc with one battlefield: its rows, and a mesh file of its own at each sector named, whose one tile is so high. */
function discOf(rows: readonly Row[], heights: Readonly<Record<number, number>>, terrainAt = TERRAIN_AT) {
    const gns = new Uint8Array(rows.length * 20 + 20);
    const view = new DataView(gns.buffer);
    rows.forEach(({ type, state = 0, lba }, i) => {
        view.setUint16(i * 20 + 2, state, true);
        gns[i * 20 + 5] = type;
        view.setUint32(i * 20 + 8, lba, true);
        view.setUint32(i * 20 + 12, MESH_BYTES, true);
    });
    const files = new Map([[GNS_LBA, gns]]);
    for (const [lba, height] of Object.entries(heights)) {
        const mesh = new Uint8Array(MESH_BYTES);
        new DataView(mesh.buffer).setUint32(SLOT.terrain * 4, terrainAt, true);
        mesh.set([1, 1, 0, 0, height], TERRAIN_AT);
        files.set(Number(lba), mesh);
    }
    return {
        findFile: (name: string) => (name === 'MAP/MAP041.GNS' ? { name, lba: GNS_LBA, size: gns.length, isDirectory: false } : null),
        readRange: (lba: number, length: number, at = 0) => (files.get(lba) ?? new Uint8Array(ISO_SECTOR_BYTES)).subarray(at, at + length),
    };
}
const [TEXTURE, MESH, REPLACED, OTHER] = [0x17, 0x2e, 0x2f, 0x30];
const terrainHeight = (disc: ReturnType<typeof discOf>): number | undefined => readFftMapFiles(disc, 41).get(SLOT.terrain, 8)[4];

describe("a battlefield's files", () => {
    it('FFT-20: the map is the one it starts as, though another layout’s mesh is listed first', () => {
        const texture = { type: TEXTURE, lba: 9 };
        for (const first of [{ type: OTHER, state: 1, lba: 50 }, { type: REPLACED, state: 2, lba: 50 }, { type: MESH, state: 0x8000, lba: 50 }])
            expect(terrainHeight(discOf([texture, first, { type: MESH, lba: 60 }], { 50: 3, 60: 7 })), JSON.stringify(first)).toBe(7);
        const disc = discOf([texture, { type: OTHER, state: 1, lba: 50 }, { type: MESH, lba: 60 }], { 50: 3, 60: 7 });
        expect(parseFftTacticalGrid({ ...disc } as never, 41, new Map()).tiles[0]?.height).toBe(7);
    });

    it('FFT-20: what replaces part of the map as it starts takes its place, wherever it is listed', () => {
        expect(terrainHeight(discOf([{ type: REPLACED, lba: 50 }, { type: TEXTURE, lba: 9 }, { type: MESH, lba: 60 }], { 50: 3, 60: 7 }))).toBe(3);
    });

    it('fails on a map that is missing, has no mesh or texture as it starts, or is cut short', () => {
        const whole = [{ type: TEXTURE, lba: 9 }, { type: MESH, lba: 60 }];
        expect(() => readFftMapFiles(discOf(whole, { 60: 1 }), 42)).toThrow(/MAP042.GNS missing/);
        expect(() => readFftMapFiles(discOf(whole.slice(1), { 60: 1 }), 41)).toThrow(/no texture/);
        expect(() => readFftMapFiles(discOf([{ type: TEXTURE, lba: 9 }, { type: MESH, state: 1, lba: 60 }], { 60: 1 }), 41)).toThrow(/no mesh/);
        expect(() => readFftMapFiles(discOf(whole, { 60: 1 }, MESH_BYTES), 41)).toThrow(/past the end/);
        expect(() => readFftMapFiles(discOf(whole, { 60: 1 }), 41).get(SLOT.light)).toThrow(/no mesh part 0x19/);
        expect(readFftMapFiles(discOf(whole, { 60: 1 }), 41).find(SLOT.light)).toBeUndefined();
    });
});
