/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import { describe, expect, it } from 'vitest';
import type { PsxDisc } from '../psx-iso.js';
import { CD_RES_FIELD_MAP_BASE, CD_RES_FIELD_SCENE_BASE, type LomCdIndex } from './decompress.js';
import { LOM_EVENTS } from './items.js';
import { buildLomLandMap } from './map.js';
import { LOM_LANDS } from './places.js';
import {
    extractLomEventLabels,
    indexLomDiscScenes,
    LOM_WORLD_MAP_TARGET,
    lomRoomByCode, lomRoomsOfMaps,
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
     * 0x2C..0x2F: obj1Ptr = 0x130, 0x130..0x163: obj1, a bare second room (width=220, depth=500)
     */
    const buf = new Uint8Array(0x164);
    const view = new DataView(buf.buffer);
    for (let i = 0; i < 8; i++) buf[i] = 'SKmapDat'.charCodeAt(i);
    view.setUint32(0x1c, SKMAP_BASE + 0x30, true);
    view.setUint32(0x20, SKMAP_BASE + 0x28, true);
    view.setUint32(0x28, SKMAP_BASE + 0x50, true);
    view.setUint32(0x2c, SKMAP_BASE + 0x130, true);
    view.setUint16(0x130 + 0x30, 220, true);
    view.setUint16(0x130 + 0x32, 500, true);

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
    /* its height runs from its left side to its right one */
    [4, 5, 6].forEach((corner, i) => view.setUint16(0xb0 + 0x0a + i * 2, corner, true));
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
    view.setInt16(0xf0 + 16, -16, true);
    view.setUint16(0xf0 + 20, 0, true);

    /* spawn 0 @ 0x110 */
    view.setUint32(0x110, 0, true);
    view.setInt16(0x110 + 4, 120, true);
    view.setInt16(0x110 + 6, -30, true);
    view.setInt16(0x110 + 8, 240, true);

    return buf;
}

interface SyntheticChest {
    readonly x: number;
    readonly z: number;
    /** the flag its script sets */
    readonly flag: number;
    /** what the game places it by; its own flag at 0 unless given */
    readonly placedWhile?: { readonly flag: number; readonly min: number; readonly max: number };
    /** the opcode its script gives with, and what it's given: item 0x89 unless said */
    readonly gives?: readonly [opcode: number, operand: number];
}

const CHEST: SyntheticChest = { x: 150, z: 140, flag: 0xb00 };

function buildSyntheticSceneImg(mapId: number, chest: SyntheticChest = CHEST): Uint8Array {
    /*
     * `.IMG` sections:
     * 0x00..0x27: SceneHeader (layoutOff=0x30, eventOff=0x94, stringsOff=0xE8, actorsOff=0x28)
     * 0x28..0x2F: actors header (+4 u16 mapId)
     * 0x30..0x93: layout section: count=2 + 2 * 48-byte FieldLayoutRecords:
     *   - record 0: chest at (150, 140), kind 0, placed while its flag is 0, source=5, slot 0 = 0x8003 (script 3), slot 4 = what it holds, slot 5 = its flag, slot 15 = 0x8001 (script 1)
     *   - record 1: cave doorway trigger at (310, 90), slot 0 = 0x8002 (script 2 -> scene 36)
     * 0x94..0xE7: event_scripts:
     *   - 4 scripts (offset table = 8 bytes: [8, 12, 36, 52])
     *   - script 0 (8..12): `0x02 <s16 delta>` calling shared subroutine at offset 44 -> `0x85` World Map (nibble 10)
     *   - script 1 (12..36): 24-byte `COMMON_CHEST_INITIALIZER` signature
     *   - script 2 (36..44): direct `0x85` `change_scene` to scene 36 (`d0 = 0x81`, `d1 = 0x88`, u16 36, trailing 0x00)
     *   - script 3 (52..61): the opcode that gives what a chest holds, between the bytes the disc has round it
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
    const { flag, min, max } = chest.placedWhile ?? { flag: chest.flag, min: 0, max: 0 };
    view.setUint16(r0 + 4, flag, true);
    buf.set([min, max], r0 + 6);
    view.setUint32(r0 + 8, chest.x | (chest.z << 16), true);
    const [giveOpcode, given] = chest.gives ?? [0x13, 0x89];
    view.setUint16(r0 + 16, 0x8003, true);
    view.setUint16(r0 + 16 + 4 * 2, given, true);
    /* bit 15 is which way the chest faces */
    view.setUint16(r0 + 16 + 5 * 2, 0x8000 | chest.flag, true);
    buf[r0 + 12] = 0x05;
    view.setUint16(r0 + 16 + 15 * 2, 0x8001, true);

    const r1 = 0x34 + 48;
    view.setUint32(r1 + 8, 310 | (90 << 16), true);
    view.setUint16(r1 + 16, 0x8002, true);

    /* Event scripts @ 0x94 */
    const ev = buf.subarray(0x94, 0xe8);
    const evView = new DataView(ev.buffer, ev.byteOffset, ev.byteLength);
    evView.setUint16(0, 8, true);
    evView.setUint16(2, 12, true);
    evView.setUint16(4, 36, true);
    evView.setUint16(6, 52, true);

    /* Script 0 @ 8: call subroutine at ev offset 44 (`8 + 3 + delta = 44` => `delta = 33`) */
    ev[8] = 0x02;
    evView.setInt16(9, 33, true);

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

    /* Script 3 @ 52 */
    ev.set([0x44, 0x00, 0x4a, 0x1e, 0x44, 0x30, giveOpcode, 0x40, 0xe0], 52);

    /* Shared subroutine @ 44: `0x85` World Map (`0xFFFF`) */
    ev.set([0x85, 0x8a, 0x88, 0x00], 44);

    return buf;
}

const u16 = (n: number): number[] => [n & 0xff, n >> 8];

/** A scene whose one script is a door into a room of another's map, as the disc's doors are written. */
function buildDoorImg(mapId: number, to: { scene: number; roomOfMap: number }, keepsNoSecondSong = true): Uint8Array {
    const img = buildSyntheticSceneImg(mapId);
    const ev = img.subarray(0x94, 0xe8);
    ev.fill(0);
    ev.set([2, 0, 0x85, 0x01, 0x82, ...u16(to.scene), to.roomOfMap, 0xff, 0xff, keepsNoSecondSong ? 0xff : 0x0a, 0x00]);
    return img;
}

interface SyntheticScene {
    readonly id: number;
    readonly code: string;
    readonly lba: number;
    readonly img: Uint8Array;
}

const MAP_LBA = 300;
const SKCD_LBA = 10;

/** A made-up disc of these scenes, all on map 7, and the sectors read from it. */
function discOf(scenes: readonly SyntheticScene[]): { disc: PsxDisc; read: number[] } {
    const skmap = buildSyntheticSkmap();
    const skcd = new Uint8Array((Math.max(CD_RES_FIELD_MAP_BASE + 7, ...scenes.map(s => CD_RES_FIELD_SCENE_BASE + s.id)) + 1) * 8);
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
    return { disc, read };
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
            0,
        );
        expect(room).not.toBeNull();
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
        /* LOM-15: the chest stands on the slope, and the door as high as its marker says */
        expect(room?.chests).toEqual([{ number: 0, position: [150, 12, 140], opened: { index: 0, mask: 1 }, gives: { item: 0x89 } }]);
        expect(room?.exits).toEqual([
            { position: [200, 16, 300], targetSceneIds: [LOM_WORLD_MAP_TARGET] },
            { position: [310, 0, 90], targetSceneIds: [36, LOM_WORLD_MAP_TARGET] },
        ]);
    });

    it("LOM-05: reads a land's own scenes, each once, and no other land's for a doorway's name", () => {
        /* a made-up disc: 18 is Home's, 40 too but cut short; 36 and 37 are Domina's */
        const scenes = [
            { id: 18, code: 'MHM_RM00', lba: 200, img: buildSyntheticSceneImg(7) },
            { id: 36, code: `${landPrefix('domina')}_ALL0`, lba: 201, img: buildSyntheticSceneImg(7) },
            { id: 37, code: `${landPrefix('domina')}_BZR0`, lba: 202, img: buildSyntheticSceneImg(7) },
            { id: 40, code: 'MHM_RM01', lba: 203, img: new Uint8Array(8) },
        ];
        const { disc, read } = discOf(scenes);
        const index = indexLomDiscScenes(disc);
        expect(read).toEqual([SKCD_LBA]);
        /* the scene cut short draws no room, and isn't read again for it */
        expect(index.landRooms('home').map(r => r.sceneId)).toEqual([18]);
        expect(index.landRooms('home')).toHaveLength(1);
        expect(index.findLand(36)).toBe('domina');
        expect(index.findLand(99)).toBeUndefined();
        expect(read).toEqual([SKCD_LBA, 200, 203, MAP_LBA]);
        expect(index.landRooms('domina').map(r => r.sceneId)).toEqual([36, 37]);
        expect(read).toEqual([SKCD_LBA, 200, 203, MAP_LBA, 201, 202, MAP_LBA]);
    });

    it("LOM-09: a scene is drawn as the room of its map its land's doors name, and the first where none does", () => {
        const { disc } = discOf([
            { id: 18, code: 'MHM_RM00', lba: 200, img: buildDoorImg(7, { scene: 40, roomOfMap: 1 }) },
            { id: 40, code: 'MHM_RM01', lba: 201, img: buildSyntheticSceneImg(7, { x: 60, z: 450, flag: 0xb01 }) },
            /* the bytes of a door inside something else: its second song is no door's */
            { id: 41, code: 'MHM_RM02', lba: 202, img: buildDoorImg(7, { scene: 18, roomOfMap: 1 }, false) },
        ]);
        const rooms = indexLomDiscScenes(disc).landRooms('home');
        expect(rooms.map(r => [r.sceneId, r.width, r.depth])).toEqual([[18, 400, 300], [40, 220, 500], [41, 400, 300]]);
        /* past the first room's edge, so it was dropped while each scene drew that one */
        expect(rooms[1]?.chests.map(c => c.position)).toEqual([[60, 0, 450]]);
    });

    it('LOM-09: a room whose land was asked first is still drawn as the room its own land names', () => {
        const { disc } = discOf([
            { id: 18, code: 'MHM_RM00', lba: 200, img: buildDoorImg(7, { scene: 40, roomOfMap: 1 }) },
            { id: 40, code: 'MHM_RM01', lba: 201, img: buildSyntheticSceneImg(7) },
        ]);
        const index = indexLomDiscScenes(disc);
        expect(index.findLand(40)).toBe('home');
        expect(index.landRooms('home').map(r => [r.sceneId, r.width])).toEqual([[18, 400], [40, 220]]);
    });

    it.each([
        ['CV1_B042', 3],
        ['CV1_B051', undefined],
        ['TWR_RA10', 1],
        ['TWR_I130', 3],
        ['TWR_ALL0', undefined],
        ['SHP_R170', undefined],
        ['CV1_BF04', undefined],
    ])('LOM-09: the code %s says which room of its map it is, or nothing', (code, room) => {
        expect(lomRoomByCode(code, c => (c === 'CV1_BF04' ? 3 : undefined))).toBe(room);
    });

    it('LOM-09: a scene no door leads to is the room its code says', () => {
        const scene = (id: number, code: string, img: Uint8Array) => ({ id, code, lba: 180 + id, img });
        const { disc } = discOf([
            scene(18, 'MHM_RM00', buildDoorImg(7, { scene: 40, roomOfMap: 1 })),
            scene(40, 'MHM_BF04', buildSyntheticSceneImg(7)),
            scene(41, 'MHM_B042', buildSyntheticSceneImg(7)),
        ]);
        expect(indexLomDiscScenes(disc).landRooms('home').map(r => r.width)).toEqual([400, 220, 220]);
    });

    it('LOM-09: doors that name two rooms of a map for one scene stop the build', () => {
        const imgs = [0, 1].map(roomOfMap => buildDoorImg(7, { scene: 40, roomOfMap }));
        expect(() => lomRoomsOfMaps(imgs)).toThrow(/scene 40: doors name both room 0 and 1/);
    });

    const chestsOf = (chest: SyntheticChest) => {
        const { disc } = discOf([{ id: 18, code: 'MHM_RM00', lba: 200, img: buildSyntheticSceneImg(7, chest) }]);
        return indexLomDiscScenes(disc).landRooms('home')[0]?.chests ?? [];
    };

    it('LOM-24: a chest gives what its own script hands over: an item by its number, or Lucre', () => {
        const givenBy = (...gives: [number, number]) => chestsOf({ ...CHEST, gives }).map(c => c.gives);
        expect(givenBy(0x13, 0x64)).toEqual([{ item: 0x64 }]);
        expect(givenBy(0x39, 0x64)).toEqual([{ lucre: 0x64 }]);
        expect(() => givenBy(0x14, 0x64)).toThrow(/unknown opcode 0x14/);
        expect(() => givenBy(0x13, 0x100)).toThrow(/gives 256/);
    });

    it('LOM-24: an item is named by the row of the disc’s list that has its number', () => {
        const [list, rows] = [0x17f58, 256];
        const menu = new Uint8Array(list + rows * 2 + rows * 8);
        const view = new DataView(menu.buffer);
        for (let row = 0; row < rows; row++) {
            const at = rows * 2 + row * 8;
            view.setUint16(list + row * 2, at, true);
            menu.set(Uint8Array.from(`Row ${row}`, c => c.charCodeAt(0)), list + at);
        }
        const MENU_LBA = 50;
        const { disc } = discOf([{ id: 18, code: 'MHM_RM00', lba: 200, img: buildSyntheticSceneImg(7, { ...CHEST, gives: [0x13, 0x89] }) }]);
        const index = indexLomDiscScenes({
            ...disc,
            findFile: p => (p === 'BIN/MENU.BIN' ? { name: 'MENU.BIN', lba: MENU_LBA, size: menu.length, isDirectory: false } : disc.findFile(p)),
            readRange: (lba, size) => (lba === MENU_LBA ? menu : disc.readRange(lba, size)),
        });
        expect([0, 0x89, 255].map(index.itemName)).toEqual(['Row 0', 'Row 137', 'Row 255']);
        const pins = buildLomLandMap({ id: 'home', name: 'Home' }, index.landRooms('home'), index).location.map?.layers[0]?.landmarks ?? [];
        expect(pins.filter(p => p.id.startsWith('chest_')).map(p => p.label)).toEqual(['Treasure Chest', 'Treasure Chest: Row 137']);
    });

    it('LOM-08: a chest keeps its number when the one before it isn’t drawn, so a player’s own tick stays on it', () => {
        /* an Event's chest first, and a chest of the room's own in the place of the cave doorway */
        const img = buildSyntheticSceneImg(7, { ...CHEST, flag: 0xff, placedWhile: { flag: 0x11ec, min: 7, max: 7 } });
        img.set(buildSyntheticSceneImg(7).subarray(0x34, 0x34 + 48), 0x34 + 48);
        const { disc } = discOf([{ id: 18, code: 'MHM_RM00', lba: 200, img }]);
        const rooms = indexLomDiscScenes(disc).landRooms('home');
        const { location } = buildLomLandMap({ id: 'home', name: 'Home' }, rooms, { findLand: () => undefined, itemName: () => 'Thing' });
        const pins = location.map?.layers[0]?.landmarks ?? [];
        expect(pins.map(p => p.id).filter(id => id.startsWith('chest_'))).toEqual(['chest_s18_1', 'chest_s18_1_taken']);
    });

    it('LOM-07: a chest is opened by the one flag its script sets and the game places it by', () => {
        const openedBy = (chest: SyntheticChest) => chestsOf(chest).map(c => c.opened);
        expect(openedBy({ ...CHEST, flag: 0xb0a })).toEqual([{ index: 1, mask: 0x04 }]);
        expect(openedBy({ ...CHEST, flag: 0xbe0 })).toEqual([{ index: 28, mask: 0x01 }]);
        /* LOM-08: placed by something else, as the Event's chest is, it isn't drawn */
        expect(openedBy({ ...CHEST, flag: 0xff, placedWhile: { flag: 0x11ec, min: 7, max: 7 } })).toEqual([]);
        expect(openedBy({ ...CHEST, placedWhile: { flag: 0xb01, min: 0, max: 0 } })).toEqual([]);
        expect(openedBy({ ...CHEST, placedWhile: { flag: 0xb00, min: 0x10, max: 0x10 } })).toEqual([]);
        /* the words that are cleared on leaving a land are not the chests' */
        expect(() => openedBy({ ...CHEST, flag: 0xff })).toThrow(/outside the chests' bytes/);
        expect(() => openedBy({ ...CHEST, flag: 0xc00 })).toThrow(/outside the chests' bytes/);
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
