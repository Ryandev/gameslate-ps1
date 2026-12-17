import { describe, expect, it } from 'vitest';
import { SOTN_US_BUILD, SOTN_STAGE_OVERLAY_ADDR } from './addresses.js';
import { SOTN_ZONES } from './places.js';
import { parseSotnZone } from './stage.js';

/* A made-up stage overlay: one room of two cells (3..4, row 5), its foreground a one-cell layout
 * at cell 4 (right of the room's first cell) and its background another; nothing from the game. */
const ROOMS = 0x40;
const ROOM_DEFS = 0x60;
const FG_DEF = 0x80;
const BG_DEF = 0x90;
const FG_TILE_DEF = 0xa0;
const BG_TILE_DEF = 0xb0;
const COLLISION = 0xc0;
const FG_LAYOUT = 0x100;
const BG_LAYOUT = FG_LAYOUT + 512;
const SIZE = BG_LAYOUT + 512;
const SOLID = 0x03;

const rect = (l: number, t: number, r: number, b: number, params = 0): number =>
    (l | (t << 6) | (r << 12) | (b << 18) | (params << 24)) >>> 0;

function stageBin(): Uint8Array {
    const buf = new Uint8Array(SIZE);
    const view = new DataView(buf.buffer);
    const ptr = (at: number, off: number) => view.setUint32(at, SOTN_STAGE_OVERLAY_ADDR + off, true);
    ptr(0x10, ROOMS);
    ptr(0x20, ROOM_DEFS);
    buf.set([3, 5, 4, 5, 0, 0, 0, 0xff], ROOMS);
    buf[ROOMS + 8] = 0x40;
    ptr(ROOM_DEFS, FG_DEF);
    ptr(ROOM_DEFS + 4, BG_DEF);
    const layerDef = (at: number, layout: number, tileDef: number, r: number, z: number, flags: number) => {
        ptr(at, layout);
        ptr(at + 4, tileDef);
        view.setUint32(at + 8, r, true);
        view.setUint16(at + 12, z, true);
        view.setUint16(at + 14, flags, true);
    };
    layerDef(FG_DEF, FG_LAYOUT, FG_TILE_DEF, rect(4, 5, 4, 5), 0x60, 0x203);
    layerDef(BG_DEF, BG_LAYOUT, BG_TILE_DEF, rect(0, 0, 0, 0, 1), 0x20, 0x1003);
    for (const td of [FG_TILE_DEF, BG_TILE_DEF]) for (let k = 0; k < 4; k++) ptr(td + k * 4, COLLISION);
    buf[COLLISION + 1] = SOLID;
    /* the foreground's top row of tiles is solid */
    for (let tx = 0; tx < 16; tx++) view.setUint16(FG_LAYOUT + tx * 2, 1, true);
    return buf;
}

function discWith(bin: Uint8Array): Parameters<typeof parseSotnZone>[0] {
    return {
        buildId: SOTN_US_BUILD,
        serial: 'SLUS-00067',
        volumeId: 'CASTLEVANIA',
        bootPath: 'SLUS_000.67',
        sectorCount: 100,
        exe: { pc0: 0x80010000, loadAddress: 0x80010000, textSize: 1, crc32: 0, bytes: new Uint8Array(1) },
        findFile: path => ({ name: path, lba: 10, size: bin.length, isDirectory: false }),
        listDir: () => [],
        readSector: () => new Uint8Array(2048),
        readRange: () => bin,
    };
}

describe('SOTN-17: a room\'s tile layers, read from its stage', () => {
    const spec = SOTN_ZONES[1];
    if (!spec) throw new Error('no zone');
    const bin = stageBin();
    const zone = parseSotnZone(discWith(bin), new Uint8Array(0x4000), spec);
    const [room] = zone.rooms;

    it('reads the foreground and background LayerDefs apart, with their rects and flags', () => {
        expect(room).toBeDefined();
        expect(room?.fg).toEqual({
            layoutOff: FG_LAYOUT, tileDefOff: FG_TILE_DEF, left: 4, top: 5, right: 4, bottom: 5,
            params: 0, zPriority: 0x60, flags: 0x203,
        });
        expect(room?.bg).toEqual({
            layoutOff: BG_LAYOUT, tileDefOff: BG_TILE_DEF, left: 0, top: 0, right: 0, bottom: 0,
            params: 1, zPriority: 0x20, flags: 0x1003,
        });
        expect(zone.stageBins.get(spec.stageDir)).toBe(bin);
    });

    it("lays the foreground's walls at its own cells, as the picture does, not from the room's corner", () => {
        /* the layout's top row is solid, at cell 4: castle x 1024..1280, nothing over cell 3 */
        expect(room?.solidSpans).toEqual([{ x0: 4 * 256, y0: 5 * 256, x1: 5 * 256, y1: 5 * 256 + 16 }]);
    });

    it('fails a LayerDef pointer outside the overlay', () => {
        const broken = stageBin();
        new DataView(broken.buffer).setUint32(ROOM_DEFS + 4, SOTN_STAGE_OVERLAY_ADDR + SIZE, true);
        expect(() => parseSotnZone(discWith(broken), new Uint8Array(0x4000), spec)).toThrow('outside the overlay');
    });
});
