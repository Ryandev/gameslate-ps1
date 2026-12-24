/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
import { describe, expect, it } from 'vitest';
import { VS_EXE_ZONE_MAP_FILE_OFFSET } from './addresses.js';
import {
    parseVsArmRoomTitles,
    parseVsMenu5DoorTables,
    parseVsMpdRoom,
    readVsZoneMapLookup,
} from './mpd.js';

/** Encodes simple ASCII letters and spaces into Vagrant Story `vsString` bytes (`0xE7` terminator). */
function encodeVsString(text: string): Uint8Array {
    const bytes: number[] = [];
    for (let i = 0; i < text.length; i++) {
        const ch = text.charCodeAt(i);
        if (ch >= 0x30 && ch <= 0x39) bytes.push(ch - 0x30);
        else if (ch >= 0x41 && ch <= 0x5a) bytes.push(0x0a + (ch - 0x41));
        else if (ch >= 0x61 && ch <= 0x7a) bytes.push(0x24 + (ch - 0x61));
        else if (ch === 0x20) bytes.push(0x8f);
        else if (ch === 0x2d) bytes.push(0x98);
    }
    bytes.push(0xe7);
    return new Uint8Array(bytes);
}

function buildSyntheticMpd(opts: {
    colSec: Uint8Array;
    tileSec?: Uint8Array;
    doorSec?: Uint8Array;
    secB?: Uint8Array;
    secF?: Uint8Array;
    chestSec?: Uint8Array;
}): Uint8Array {
    const subs = Array.from({ length: 24 }, () => new Uint8Array(0));
    subs[1] = opts.colSec;
    subs[2] = opts.tileSec ?? new Uint8Array(0);
    subs[3] = opts.doorSec ?? new Uint8Array(0);
    if (opts.secB) {
        subs[10] = opts.secB;
    } else {
        const b = new Uint8Array(0x52);
        b[0x30] = 1; // isWorkshop
        new DataView(b.buffer).setInt16(0x50, 1, true); // sceneId = 1
        subs[10] = b;
    }
    subs[14] = opts.secF ?? new Uint8Array(0);
    subs[18] = opts.chestSec ?? new Uint8Array(0);

    const payloadBytes = subs.reduce((sum, s) => sum + s.length, 0);
    const roomLen = 24 * 4 + payloadBytes;
    const out = new Uint8Array(0x30 + roomLen);
    const view = new DataView(out.buffer);
    view.setUint32(0, 0x30, true);
    view.setUint32(4, roomLen, true);
    let cursor = 0x30 + 24 * 4;
    subs.forEach((s, idx) => {
        view.setUint32(0x30 + idx * 4, s.length, true);
        out.set(s, cursor);
        cursor += s.length;
    });
    return out;
}

describe('Vagrant Story MPD, ARM, and MENU5 parsers (disc-free)', () => {
    it('ignores znd === 0 dummy sentinel slots in vs_main_locationZoneMapIds', () => {
        const exe = new Uint8Array(VS_EXE_ZONE_MAP_FILE_OFFSET + 1024);
        /* Slot 0: sentinel (znd=0, mpd=160); Slot 25: real room (znd=9, mpd=15) */
        exe[VS_EXE_ZONE_MAP_FILE_OFFSET + 0] = 0;
        exe[VS_EXE_ZONE_MAP_FILE_OFFSET + 1] = 160;
        exe[VS_EXE_ZONE_MAP_FILE_OFFSET + 25 * 2] = 9;
        exe[VS_EXE_ZONE_MAP_FILE_OFFSET + 25 * 2 + 1] = 15;

        const lookup = readVsZoneMapLookup(exe);
        expect(lookup.resolveMpdId(0, 160)).toBeNull();
        expect(lookup.resolveMpdId(9, 15)).toBe(25);
        expect(lookup.resolveMpdId(9, 99)).toBeNull();
        expect(lookup.activeMpdIds).toEqual([25]);
    });

    it('parses SMALL/SCENxxx.ARM room titles and MENU/MENU5.PRG door lock tables', () => {
        const exe = new Uint8Array(VS_EXE_ZONE_MAP_FILE_OFFSET + 1024);
        exe[VS_EXE_ZONE_MAP_FILE_OFFSET + 25 * 2] = 9;
        exe[VS_EXE_ZONE_MAP_FILE_OFFSET + 25 * 2 + 1] = 15;
        const lookup = readVsZoneMapLookup(exe);

        /* Synthetic ARM: 1 room, gfxLen = 4, zndId = 9, map1Based = 16 (15 + 1), 36-byte info record */
        const arm = new Uint8Array(4 + 12 + 4 + 36);
        const armView = new DataView(arm.buffer);
        armView.setUint32(0, 1, true);
        armView.setUint32(4 + 4, 4, true);
        armView.setUint16(4 + 8, 9, true);
        armView.setUint16(4 + 10, 16, true);
        arm.set(encodeVsString('West Hall'), 4 + 12 + 4);

        const titles = parseVsArmRoomTitles(arm, lookup);
        expect(titles.get(25)).toBe('West Hall');

        /* Synthetic MENU5.PRG word-offset string tables at 0x5E30 and 0x60B0 */
        const menu5 = new Uint8Array(0x6200);
        const m5View = new DataView(menu5.buffer);
        /* Table at 0x5E30: 2 entries (wordOff[0] = 2 -> +4 bytes, wordOff[1] = 8 -> +16 bytes) */
        m5View.setUint16(0x5e30, 2, true);
        m5View.setUint16(0x5e32, 8, true);
        menu5.set(encodeVsString('Unknown'), 0x5e30 + 4);
        menu5.set(encodeVsString('North Keep'), 0x5e30 + 16);

        /* Table at 0x60B0: 2 entries (wordOff[0] = 2 -> 'Oneway', wordOff[1] = 8 -> 'Iron Key') */
        m5View.setUint16(0x60b0, 2, true);
        m5View.setUint16(0x60b2, 8, true);
        menu5.set(encodeVsString('Oneway'), 0x60b0 + 4);
        menu5.set(encodeVsString('Iron Key'), 0x60b0 + 16);

        const tables = parseVsMenu5DoorTables(menu5);
        expect(tables.connectingAreas).toEqual(['Unknown', 'North Keep']);
        expect(tables.doorLocks).toEqual(['Oneway', 'Iron Key']);
    });

    it('extracts lower & upper walkable tiles, blocked shapes, locked doors, and chests from an MPD buffer', () => {
        const exe = new Uint8Array(VS_EXE_ZONE_MAP_FILE_OFFSET + 1024);
        exe[VS_EXE_ZONE_MAP_FILE_OFFSET + 30 * 2] = 9;
        exe[VS_EXE_ZONE_MAP_FILE_OFFSET + 30 * 2 + 1] = 16;
        const lookup = readVsZoneMapLookup(exe);

        /*
         * 2x2 tile room, numBlocks = 2:
         * - block 0: solid floor (16 zero bytes, bit 7 clear)
         * - block 1: void (16 bytes of 0x80)
         * Lower layer: (0,0)=floor, (1,0)=floor (blocked by tileMap shape 5), (0,1)=void, (1,1)=void
         * Upper layer: (0,1)=floor (bridge), others void
         */
        const width = 2;
        const height = 2;
        const colSec = new Uint8Array(8 + width * height * 4 + 2 * 16);
        const colView = new DataView(colSec.buffer);
        colView.setInt16(0, width, true);
        colView.setInt16(2, height, true);
        colView.setInt16(6, 2, true);
        /* Default all cells to block 1 (void) */
        for (let i = 0; i < width * height * 2; i++) {
            colView.setUint16(8 + i * 2, 1, true);
        }
        colView.setUint16(8 + 0 * 2, 0, true); // lower (0,0) = block 0
        colView.setUint16(8 + 1 * 2, 0, true); // lower (1,0) = block 0 (will be blocked by shape 5)
        colView.setUint16(8 + (4 + 2) * 2, 0, true); // upper (0,1) = block 0
        const poolBase = 8 + width * height * 4;
        colSec.fill(0x00, poolBase, poolBase + 16); // block 0 = floor
        colSec.fill(0x80, poolBase + 16, poolBase + 32); // block 1 = void

        /* tileMap: block lower (1,0) with shape 5 (`5 << 10`) */
        const tileSec = new Uint8Array(width * height * 4);
        new DataView(tileSec.buffer).setUint32(1 * 4, 5 << 10, true);

        /* doorSection: 1 warp at tile (0, 0) -> (znd=9, map=16 => mpdId 30), doorId = 0 */
        const doorSec = new Uint8Array(12);
        doorSec[0] = 9;
        doorSec[1] = 16;
        new DataView(doorSec.buffer).setUint16(2, 0, true);
        doorSec[8] = 0;

        /* sectionF: 1 room, gfx0Len = 28 (nv=0, 4 zero blocks, numPoints=1 -> pointId=1, flags=0x04, lock=2) */
        const secF = new Uint8Array(4 + 12 + 28);
        const secFView = new DataView(secF.buffer);
        secFView.setUint32(0, 1, true);
        secFView.setUint32(8, 28, true);
        secFView.setUint32(16 + 20, 1, true); // numPoints = 1
        secF[16 + 24 + 1] = 1; // pointId = 1 ('North Keep')
        secF[16 + 24 + 2] = 0x04; // ARM_POINT_CROSS_AREA_FLAG
        secF[16 + 24 + 3] = 2; // lock = 2 -> doorLocks[1] ('Iron Key')

        /* section13: 1 chest (0x234 bytes) at tile (0, 1), chestFlagIndex = 7 */
        const chestSec = new Uint8Array(0x234);
        const chestView = new DataView(chestSec.buffer);
        chestView.setInt16(0, 0, true);
        chestView.setInt16(2, 1, true);
        chestView.setInt16(0x10, 7, true);

        const mpd = buildSyntheticMpd({ colSec, tileSec, doorSec, secF, chestSec });
        const room = parseVsMpdRoom(25, mpd, lookup, {
            connectingAreas: ['Unknown', 'North Keep'],
            doorLocks: ['Oneway', 'Iron Key'],
        });

        expect(room).not.toBeNull();
        expect(room?.mpdId).toBe(25);
        expect(room?.sceneId).toBe(1);
        expect(room?.isWorkshop).toBe(true);
        expect(room?.lowerTiles).toEqual([[0, 0]]);
        expect(room?.upperTiles).toEqual([[0, 1]]);
        /* the ground is the same lower floor: the blocked tile and the ceiling's are not in it */
        expect(room?.ground().triangles.flat().map(([x, y, z]) => [x, y, z].join()).sort()).toEqual(
            ['0,0,0', '0,0,0', '0,0,128', '128,0,0', '128,0,128', '128,0,128'].sort(),
        );
        /* a doorway, blocked on the floor's layer and open on the upper one, is ground at the floor's height */
        const doorTiles = new Uint8Array(tileSec);
        new DataView(doorTiles.buffer).setUint32(2 * 4, 5 << 10, true);
        const doorCol = new Uint8Array(colSec);
        new DataView(doorCol.buffer).setUint16(8 + 2 * 2, 1 << 11, true); // lower (0,1) = block 0, 4 steps up
        const withDoor = parseVsMpdRoom(25, buildSyntheticMpd({ colSec: doorCol, tileSec: doorTiles, doorSec, secF, chestSec }), lookup);
        expect(withDoor?.upperTiles).toEqual([[0, 1]]);
        expect(withDoor?.ground().triangles.filter(t => t.every(([, y, z]) => y === 64 && z >= 128))).toHaveLength(2);
        /* a half tile's shape reaches the ground: nothing past its diagonal */
        new DataView(tileSec.buffer).setUint32(0, 1 << 10, true);
        const halved = parseVsMpdRoom(25, buildSyntheticMpd({ colSec, tileSec, doorSec, secF, chestSec }), lookup);
        const corners = halved?.ground().triangles.flat() ?? [];
        expect(corners.length).toBeGreaterThan(0);
        expect(corners.filter(([x, , z]) => x + z > 128)).toEqual([]);
        /* 1x2 column of tiles has 6 outer perimeter wall segments */
        expect(room?.wallSegments).toHaveLength(6);
        expect(room?.doors).toEqual([
            {
                destMpdId: 30,
                position: [64, 0, 64],
                connectingLabel: 'North Keep',
                lockLabel: 'Iron Key',
            },
        ]);
        expect(room?.chests).toEqual([{ chestFlagIndex: 7, position: [64, 0, 192] }]);
    });

    it("reads what a room's chest and foes hold: sure, or a chance", () => {
        const lookup = readVsZoneMapLookup(new Uint8Array(VS_EXE_ZONE_MAP_FILE_OFFSET + 1024));
        /* one walkable tile */
        const colSec = new Uint8Array(8 + 4 + 16);
        const colView = new DataView(colSec.buffer);
        [1, 1, 0, 1].forEach((v, i) => colView.setInt16(2 * i, v, true));
        const room = buildSyntheticMpd({ colSec });

        const loot = new Uint8Array(0x220);
        const lootView = new DataView(loot.buffer);
        /* held; no difficulty drops it; none of it */
        [[401, 3, 1], [402, 0, 1], [403, 3, 0]].forEach(([id = 0, difficulty = 0, count = 0], i) => {
            lootView.setUint16(0x214 + 4 * i, id, true);
            loot[0x216 + 4 * i] = difficulty;
            loot[0x217 + 4 * i] = count;
        });
        const foe = (type: number, items: number[], rate: number) => {
            const b = new Uint8Array(0x28);
            b[0] = type;
            items.forEach((id, i) => new DataView(b.buffer).setUint16(0x1a + 2 * i, id, true));
            b[0x22] = rate;
            return b;
        };
        /* an object (type 1) has other fields where a foe's items are */
        const foes = [foe(0, [410, 411, 412], 8), foe(0, [0, 0, 413], 255), foe(1, [414, 414, 414], 255)];

        const mpd = new Uint8Array(room.length + 3 * 0x28 + loot.length);
        mpd.set(room);
        foes.forEach((f, i) => mpd.set(f, room.length + i * 0x28));
        mpd.set(loot, room.length + 3 * 0x28);
        const view = new DataView(mpd.buffer);
        view.setUint32(0x20, room.length, true);
        view.setUint32(0x24, 3 * 0x28, true);
        view.setUint32(0x28, room.length + 3 * 0x28, true);
        view.setUint32(0x2c, loot.length, true);

        expect(parseVsMpdRoom(1, mpd, lookup)?.items).toEqual([
            { itemId: 401, from: 'chest' },
            { itemId: 410, from: 'foe' },
            { itemId: 411, from: 'foe' },
            { itemId: 412, from: 'foe-sometimes' },
            { itemId: 413, from: 'foe' },
        ]);
        expect(parseVsMpdRoom(1, room, lookup)?.items).toEqual([]);
        view.setUint32(0x2c, loot.length + 1, true);
        expect(() => parseVsMpdRoom(1, mpd, lookup)).toThrow(/runs past its end/);
        view.setUint32(0x2c, 0x100, true);
        expect(() => parseVsMpdRoom(1, mpd, lookup)).toThrow(/loot is 256 bytes/);
    });

    it('throws loudly on truncated collisionMapSection or out-of-range MPD tile dimensions', () => {
        const exe = new Uint8Array(VS_EXE_ZONE_MAP_FILE_OFFSET + 1024);
        const lookup = readVsZoneMapLookup(exe);

        expect(() =>
            parseVsMpdRoom(1, buildSyntheticMpd({ colSec: new Uint8Array(4) }), lookup),
        ).toThrow(/collisionMapSection truncated/);

        const badDims = new Uint8Array(16);
        new DataView(badDims.buffer).setInt16(0, 80, true);
        new DataView(badDims.buffer).setInt16(2, 10, true);
        expect(() => parseVsMpdRoom(1, buildSyntheticMpd({ colSec: badDims }), lookup)).toThrow(
            /invalid tile dimensions/,
        );
    });
});
