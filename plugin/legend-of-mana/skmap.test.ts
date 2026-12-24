/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import { describe, expect, it } from 'vitest';
import type { PsxDisc } from '../psx-iso.js';
import { CD_RES_FIELD_MAP_BASE, CD_RES_FIELD_SCENE_BASE, type LomCdIndex } from './decompress.js';
import { LOM_EVENTS } from './items.js';
import { LOM_LANDS } from './places.js';
import {
    extractLomEventLabels,
    indexLomDiscScenes,
    LOM_WORLD_MAP_TARGET,
    parseLomSceneFloorplan,
} from './skmap.js';

const SKMAP_BASE = 0x80180000;

const landPrefix = (id: string): string => {
    const land = LOM_LANDS.find(l => l.id === id);
    if (!land) throw new Error(`no land ${id}`);
    return land.scenePrefix;
};

function buildSyntheticSkmap(): Uint8Array {
    /*
     * Layout inside 256-byte SKmapDat buffer:
     * 0x00..0x23: header ("SKmapDat", +0x1C pointsPtr=0x30, +0x20 objectsPtr=0x28)
     * 0x28..0x2B: obj0Ptr = 0x50
     * 0x30..0x4F: 8 2D points (4 for solid obstacle, 4 for sloped platform)
     * 0x50..0x83: obj0 (+0x08 nodePtr=0x90, +0x0C edgePtr=0xF0, +0x10 spawnPtr=0x110, +0x30 width=400, +0x32 depth=300)
     * 0x90..0xAF: node 0 (solid obstacle, flags=0x84, next=0xB0, run: count=0x8004, firstIdx=0)
     * 0xB0..0xCF: node 1 (sloped platform, flags=0x81, next=0xD0, height0=0, height1=40, run: count=0x8004, firstIdx=4)
     * 0xD0..0xEF: node 2 (inactive surface, flags=0x04, next=0)
     * 0xF0..0x107: marker 0 (parallelogram exit at center (200, 300), label=0 -> World Map subroutine)
     * 0x110..0x11B: spawn 0 (sx=120, sy=-30 -> y=30, sz=240)
     */
    const buf = new Uint8Array(0x130);
    const view = new DataView(buf.buffer);
    for (let i = 0; i < 8; i++) buf[i] = 'SKmapDat'.charCodeAt(i);
    view.setUint32(0x1c, SKMAP_BASE + 0x30, true);
    view.setUint32(0x20, SKMAP_BASE + 0x28, true);
    view.setUint32(0x28, SKMAP_BASE + 0x50, true);

    const pts: ReadonlyArray<readonly [number, number]> = [
        [20, 20],
        [80, 20],
        [80, 80],
        [20, 80],
        [120, 100],
        [220, 100],
        [220, 180],
        [120, 180],
    ];
    pts.forEach(([x, z], idx) => {
        view.setInt16(0x30 + idx * 4, x, true);
        view.setInt16(0x30 + idx * 4 + 2, z, true);
    });

    /* obj0 @ 0x50 */
    view.setUint32(0x50 + 0x08, SKMAP_BASE + 0x90, true);
    view.setUint32(0x50 + 0x0c, SKMAP_BASE + 0xf0, true);
    view.setUint32(0x50 + 0x10, SKMAP_BASE + 0x110, true);
    view.setUint16(0x50 + 0x30, 400, true);
    view.setUint16(0x50 + 0x32, 300, true);

    /* node 0 @ 0x90: solid obstacle */
    view.setUint32(0x90, SKMAP_BASE + 0xb0, true);
    view.setInt32(0x90 + 0x04, 0x84, true);
    view.setUint16(0x90 + 0x18, 0x8004, true);
    view.setUint16(0x90 + 0x1a, 0, true);

    /* node 1 @ 0xB0: sloped platform */
    view.setUint32(0xb0, SKMAP_BASE + 0xd0, true);
    view.setInt32(0xb0 + 0x04, 0x81, true);
    view.setInt16(0xb0 + 0x10, 0, true);
    view.setInt16(0xb0 + 0x12, 40, true);
    view.setUint16(0xb0 + 0x18, 0x8004, true);
    view.setUint16(0xb0 + 0x1a, 4, true);

    /* node 2 @ 0xD0: inactive (bit 7 clear -> skipped) */
    view.setUint32(0xd0, 0, true);
    view.setInt32(0xd0 + 0x04, 0x04, true);

    /* marker 0 @ 0xF0: cx = (180 + 200 + 20)/2 = 200, cz = (280 + 300 + 20)/2 = 300, label = 0 */
    view.setUint32(0xf0, 0, true);
    view.setInt16(0xf0 + 4, 180, true);
    view.setInt16(0xf0 + 6, 280, true);
    view.setInt16(0xf0 + 8, 200, true);
    view.setInt16(0xf0 + 10, 300, true);
    view.setInt16(0xf0 + 12, 20, true);
    view.setInt16(0xf0 + 14, 20, true);
    view.setUint16(0xf0 + 20, 0, true);

    /* spawn 0 @ 0x110 */
    view.setUint32(0x110, 0, true);
    view.setInt16(0x110 + 4, 120, true);
    view.setInt16(0x110 + 6, -30, true);
    view.setInt16(0x110 + 8, 240, true);

    return buf;
}

function buildSyntheticSceneImg(mapId: number): Uint8Array {
    /*
     * `.IMG` sections:
     * 0x00..0x27: SceneHeader (layoutOff=0x30, eventOff=0x94, stringsOff=0xE8, actorsOff=0x28)
     * 0x28..0x2F: actors header (+4 u16 mapId)
     * 0x30..0x93: layout section: count=2 + 2 * 48-byte FieldLayoutRecords:
     *   - record 0: chest at (150, 140), control=0x70 (kind 7), source=5, slot 15 = 0x8001 (script 1)
     *   - record 1: cave doorway trigger at (310, 90), slot 0 = 0x8002 (script 2 -> scene 36)
     * 0x94..0xE7: event_scripts:
     *   - 3 scripts (offset table = 6 bytes: [6, 12, 36])
     *   - script 0 (6..12): `0x02 <s16 delta>` calling shared subroutine at offset 44 -> `0x85` World Map (nibble 10)
     *   - script 1 (12..36): 24-byte `COMMON_CHEST_INITIALIZER` signature
     *   - script 2 (36..44): direct `0x85` `change_scene` to scene 36 (`d0 = 0x81`, `d1 = 0x88`, u16 36, trailing 0x00)
     *   - shared subroutine (44..50): `0x85`, `d0 = 0x8A` (k0=10 => 0xFFFF, k1=8 => 0), `d1 = 0x88`, trailing 0x00
     */
    const buf = new Uint8Array(0xf0);
    const view = new DataView(buf.buffer);
    view.setUint32(0x00, 0x30, true);
    view.setUint32(0x04, 0x94, true);
    view.setUint32(0x08, 0xe8, true);
    view.setUint32(0x14, 0x28, true);
    view.setUint16(0x28 + 4, mapId, true);

    /* Layout records @ 0x30 */
    view.setUint32(0x30, 2, true);
    const r0 = 0x34;
    buf[r0 + 6] = 0x70;
    view.setUint32(r0 + 8, 150 | (140 << 16), true);
    buf[r0 + 12] = 0x05;
    view.setUint16(r0 + 16 + 15 * 2, 0x8001, true);

    const r1 = 0x34 + 48;
    view.setUint32(r1 + 8, 310 | (90 << 16), true);
    view.setUint16(r1 + 16, 0x8002, true);

    /* Event scripts @ 0x94 */
    const ev = buf.subarray(0x94, 0xe8);
    const evView = new DataView(ev.buffer, ev.byteOffset, ev.byteLength);
    evView.setUint16(0, 6, true);
    evView.setUint16(2, 12, true);
    evView.setUint16(4, 36, true);

    /* Script 0 @ 6: call subroutine at ev offset 44 (`6 + 3 + delta = 44` => `delta = 35`) */
    ev[6] = 0x02;
    evView.setInt16(7, 35, true);

    /* Script 1 @ 12: 24-byte COMMON_CHEST_INITIALIZER */
    ev.set(
        [
            0x40, 0x84, 0x20, 0xc0, 0x0c, 0x01, 0x02, 0xff,
            0x10, 0x00, 0x08, 0x40, 0x40, 0xe0, 0x0c, 0x01,
            0x02, 0xff, 0x10, 0x00, 0x09, 0x40, 0x50, 0xe0,
        ],
        12,
    );

    /* Script 2 @ 36: `0x85` direct scene 36 */
    ev.set([0x85, 0x81, 0x88, 36, 0, 0x00], 36);

    /* Shared subroutine @ 44: `0x85` World Map (`0xFFFF`) */
    ev.set([0x85, 0x8a, 0x88, 0x00], 44);

    return buf;
}

describe('Legend of Mana SKmapDat & .IMG room parser (disc-free)', () => {
    it('extracts obstacle & sloped polygons, parallelogram & actor doorways, spawns, and chests', () => {
        const skmap = buildSyntheticSkmap();
        const img = buildSyntheticSceneImg(7);
        const cdIndex: LomCdIndex = {
            getEntry: id =>
                id === CD_RES_FIELD_MAP_BASE + 7 ? { lba: 100, size: skmap.byteLength } : null,
            readResource: id => (id === CD_RES_FIELD_MAP_BASE + 7 ? skmap : null),
        };

        const room = parseLomSceneFloorplan(
            18,
            'MHM_RM00',
            'home',
            img,
            cdIndex,
            new Map<number, Uint8Array>(),
        );
        expect(room).not.toBeNull();
        expect(room?.roomLabel).toBe('House Interior (MHM_RM00)');
        expect(room?.width).toBe(400);
        expect(room?.depth).toBe(300);
        expect(room?.polygons).toHaveLength(2);
        expect(room?.polygons[0]).toMatchObject({ solid: true, slope: false });
        expect(room?.polygons[1]).toMatchObject({
            solid: false,
            slope: true,
            height0: 0,
            height1: 40,
        });
        expect(room?.spawns).toEqual([[120, 30, 240]]);
        expect(room?.chests).toEqual([{ position: [150, 0, 140] }]);
        expect(room?.exits).toEqual([
            { position: [200, 0, 300], targetSceneId: LOM_WORLD_MAP_TARGET },
            { position: [310, 0, 90], targetSceneId: 36 },
        ]);
    });

    it("LOM-05: reads a land's own scenes and those its doorways ask for, each once, and no other", () => {
        const skmap = buildSyntheticSkmap();
        /* a made-up disc: 18 is Home's, 40 too but cut short; 36 and 37 are Domina's */
        const scenes = [
            { id: 18, code: 'MHM_RM00', lba: 200, img: buildSyntheticSceneImg(7) },
            { id: 36, code: `${landPrefix('domina')}_ALL0`, lba: 201, img: buildSyntheticSceneImg(7) },
            { id: 37, code: `${landPrefix('domina')}_BZR0`, lba: 202, img: buildSyntheticSceneImg(7) },
            { id: 40, code: 'MHM_RM01', lba: 203, img: new Uint8Array(8) },
        ];
        const MAP_LBA = 300;
        const SKCD_LBA = 10;
        const skcd = new Uint8Array((Math.max(CD_RES_FIELD_MAP_BASE + 7, CD_RES_FIELD_SCENE_BASE + 40) + 1) * 8);
        const place = (resource: number, lba: number, size: number): void => {
            const bcd = (n: number): number => (Math.floor(n / 10) << 4) | (n % 10);
            const at = lba + 150;
            skcd.set([bcd(Math.floor(at / 4500)), bcd(Math.floor(at / 75) % 60), bcd(at % 75), 2], resource * 8);
            new DataView(skcd.buffer).setInt32(resource * 8 + 4, size, true);
        };
        for (const s of scenes) place(CD_RES_FIELD_SCENE_BASE + s.id, s.lba, s.img.length);
        place(CD_RES_FIELD_MAP_BASE + 7, MAP_LBA, skmap.length);
        const files = new Map<number, Uint8Array>([[SKCD_LBA, skcd], [MAP_LBA, skmap]]);
        for (const s of scenes) files.set(s.lba, s.img);
        const read: number[] = [];
        const disc: PsxDisc = {
            serial: 'SLUS-01013',
            buildId: 'SLUS-01013.00000000',
            volumeId: 'LOM',
            bootPath: 'SLUS_010.13',
            sectorCount: 400,
            exe: { loadAddress: 0x80010000, pc0: 0x80010000, textSize: 0, crc32: 0, bytes: new Uint8Array(0) },
            findFile: p =>
                p === 'SKCDPOSE.DAT' ? { name: p, lba: SKCD_LBA, size: skcd.length, isDirectory: false } : null,
            listDir: p =>
                p === 'ANA'
                    ? [{ name: 'X', lba: 20, size: 2048, isDirectory: true }]
                    : scenes.map(s => ({ name: `${s.code}.IMG`, lba: s.lba, size: s.img.length, isDirectory: false })),
            readSector: () => new Uint8Array(2048),
            readRange: lba => {
                read.push(lba);
                const bytes = files.get(lba);
                if (!bytes) throw new Error(`nothing at sector ${lba}`);
                return bytes;
            },
        };
        const index = indexLomDiscScenes(disc);
        expect(read).toEqual([SKCD_LBA]);
        /* the scene cut short draws no room, and isn't read again for it */
        expect(index.landRooms('home').map(r => r.sceneId)).toEqual([18]);
        expect(index.findRoom(40)).toBeUndefined();
        expect(index.findRoom(36)?.landLocationId).toBe('domina');
        expect(index.findRoom(99)).toBeUndefined();
        expect(read).toEqual([SKCD_LBA, 200, MAP_LBA, 203, 201]);
        expect(index.landRooms('domina').map(r => r.sceneId)).toEqual([36, 37]);
        expect(read).toEqual([SKCD_LBA, 200, MAP_LBA, 203, 201, 202]);
    });

    it('extracts Event mission labels from a synthetic BIN/MENU.BIN table and throws when truncated', () => {
        const menu = new Uint8Array(0x1e200);
        const view = new DataView(menu.buffer);
        /* Point every event slot at a synthetic encoded title at 0x1DF9C + 0x100 ("Quest A\0") */
        for (const ev of LOM_EVENTS) {
            view.setUint16(0x1df9c + ev.eventId * 2, 0x100, true);
        }
        const titleBytes = Uint8Array.from('Quest A\0', c => c.charCodeAt(0));
        menu.set(titleBytes, 0x1df9c + 0x100);

        const fakeDisc: PsxDisc = {
            serial: 'SLUS-01013',
            buildId: 'SLUS-01013.00000000',
            volumeId: 'LOM',
            bootPath: 'SLUS_010.13',
            sectorCount: 100,
            exe: {
                loadAddress: 0x80010000,
                pc0: 0x80010000,
                textSize: 0,
                crc32: 0,
                bytes: new Uint8Array(0),
            },
            findFile: p =>
                p.toUpperCase() === 'BIN/MENU.BIN'
                    ? { name: 'MENU.BIN', lba: 50, size: menu.length, isDirectory: false }
                    : null,
            listDir: () => [],
            readSector: () => new Uint8Array(2048),
            readRange: () => menu,
        };

        const labels = extractLomEventLabels(fakeDisc);
        expect(Object.keys(labels)).toHaveLength(LOM_EVENTS.length);
        expect(labels[LOM_EVENTS[0]?.id ?? '']).toBe('Quest A');

        const truncatedDisc: PsxDisc = {
            ...fakeDisc,
            readRange: () => new Uint8Array(64),
        };
        expect(() => extractLomEventLabels(truncatedDisc)).toThrow(/truncated/);
    });
});
