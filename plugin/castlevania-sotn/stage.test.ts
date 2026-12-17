import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import {
    SOTN_RELIC_CONTAINER,
    SOTN_STAGE_LAYOUT_TABLE_OFF,
    SOTN_STAGE_OVERLAY_ADDR,
    SOTN_US_BUILD,
} from './addresses.js';
import { SOTN_RELICS, SOTN_RELICS_NOT_PLACED } from './items.js';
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

/*
 * SOTN-36: a stage's placed relics, from wherever its rooms' entities are listed. A made-up stage:
 * one room whose entity list holds one entity, at a table the test places.
 */
const ENTITY_ROOMS = 0x40;
const LIST = 0x60;
const BIG = 0x1000;

function stageWithEntity(eid: number, params: number, table: number | 'header'): Uint8Array {
    const buf = new Uint8Array(BIG);
    const view = new DataView(buf.buffer);
    const ptr = (at: number, off: number) => view.setUint32(at, SOTN_STAGE_OVERLAY_ADDR + off, true);
    const tableOff = table === 'header' ? 0x50 : table;
    ptr(0x10, ENTITY_ROOMS);
    if (table === 'header') ptr(0x1c, tableOff);
    ptr(0x20, 0x200);
    /* room at cell (3, 5), no tile layout of its own, its entities layout 0 */
    buf.set([3, 5, 3, 5, 0, 0, 0, 0], ENTITY_ROOMS);
    buf[ENTITY_ROOMS + 8] = 0x40;
    ptr(tableOff, LIST);
    view.setInt16(LIST, -2, true);
    view.setInt16(LIST + 10, 40, true);
    view.setInt16(LIST + 12, 60, true);
    view.setUint16(LIST + 14, eid, true);
    view.setUint16(LIST + 18, params, true);
    view.setInt16(LIST + 20, -1, true);
    /* the glass case's table: params 2 and 3 name relics 0x12 and 0x06 here (made up) */
    view.setUint16(SOTN_RELIC_CONTAINER.relicTableOff + 4, 0x12, true);
    view.setUint16(SOTN_RELIC_CONTAINER.relicTableOff + 6, 0x06, true);
    return buf;
}

const zoneOf = (stageDir: string) => {
    const z = SOTN_ZONES.find(s => s.stageDir === stageDir);
    if (!z) throw new Error(`no zone ${stageDir}`);
    return z;
};
const relicsOf = (stageDir: string, bin: Uint8Array) =>
    parseSotnZone(discWith(bin), new Uint8Array(0x4000), zoneOf(stageDir)).relics;

describe('SOTN-36: every placed relic is found, wherever its stage lists it', () => {
    const ORB = 0x0b;
    it('reads a Relic Orb from the table the header points at', () => {
        expect(relicsOf('NP3', stageWithEntity(ORB, 10, 'header'))).toEqual([
            { relicIndex: 10, castleX: 3 * 256 + 40, castleY: 5 * 256 + 60 },
        ]);
    });

    it("reads a stage with a NULL header pointer from its own pinned table", () => {
        const table = SOTN_STAGE_LAYOUT_TABLE_OFF.NZ1;
        if (table === undefined) throw new Error('NZ1 not pinned');
        expect(relicsOf('NZ1', stageWithEntity(ORB, 1, table)).map(r => r.relicIndex)).toEqual([1]);
    });

    it('fails a stage with a NULL header pointer and no pinned table, rather than lose its orbs', () => {
        expect(() => relicsOf('NP3', stageWithEntity(ORB, 1, 0x50))).toThrow(/no entity layout table/);
    });

    it.each([
        [2, [0x12]],
        [3, [0x06]],
        /* 0 and 1 hold items, not relics */
        [0, []],
        [1, []],
    ])("reads the Alchemy Laboratory's glass case of params %i as the relic its table names", (params, relics) => {
        const bin = stageWithEntity(SOTN_RELIC_CONTAINER.entityId, params, 'header');
        expect(relicsOf('NZ0', bin).map(r => r.relicIndex)).toEqual(relics);
    });

    it('reads that entity id as no case in any other stage', () => {
        expect(relicsOf('NP3', stageWithEntity(SOTN_RELIC_CONTAINER.entityId, 2, 'header'))).toEqual([]);
    });

    it("fails a case's params past its table", () => {
        const bin = stageWithEntity(SOTN_RELIC_CONTAINER.entityId, SOTN_RELIC_CONTAINER.entries, 'header');
        expect(() => relicsOf('NZ0', bin)).toThrow(/past its 4-entry table/);
    });

    const decompDir = process.env.SOTN_DECOMP;
    it.skipIf(!decompDir)("pins each NULL-header stage's table at its e_laydef, as every header's pointer is", () => {
        const root = path.join(decompDir ?? '', 'src/st');
        const laydef = (stage: string): number | null => {
            const yaml = path.join(decompDir ?? '', `config/splat.us.st${stage}.yaml`);
            if (!fs.existsSync(yaml)) return null;
            const m = /- \[(0x[0-9A-F]+), \.data, gen\/e_laydef\]/i.exec(fs.readFileSync(yaml, 'utf8'));
            return m?.[1] ? Number(m[1]) : null;
        };
        const nullHeaders = SOTN_ZONES.flatMap(z => [z.stageDir, ...(z.extraStageDirs ?? [])]).filter(dir => {
            const folder = path.join(root, dir.toLowerCase());
            return fs
                .readdirSync(folder)
                .filter(f => f.endsWith('.c'))
                .some(f => /\.objLayoutHorizontal = NULL/.test(fs.readFileSync(path.join(folder, f), 'utf8')));
        });
        expect(Object.keys(SOTN_STAGE_LAYOUT_TABLE_OFF).sort()).toEqual([...new Set(nullHeaders)].sort());
        for (const [dir, off] of Object.entries(SOTN_STAGE_LAYOUT_TABLE_OFF))
            expect([dir, off]).toEqual([dir, laydef(dir.toLowerCase())]);
    });

    it.skipIf(!decompDir)("pins the glass case's entity id and relic table from the decomp", () => {
        const nz0 = path.join(decompDir ?? '', 'src/st/nz0');
        const header = fs.readFileSync(path.join(nz0, 'nz0.h'), 'utf8');
        expect(header).toMatch(new RegExp(`/\\* 0x${SOTN_RELIC_CONTAINER.entityId.toString(16).toUpperCase()} \\*/ E_RELIC_CONTAINER,`));
        const source = fs.readFileSync(path.join(nz0, 'e_blue_flame_table.c'), 'utf8');
        const table = new RegExp(
            `static u16 D_80180${SOTN_RELIC_CONTAINER.relicTableOff.toString(16).toUpperCase()}\\[\\] = \\{([^}]*)\\}`,
        ).exec(source);
        expect(table?.[1]?.split(',').filter(s => s.trim()).length).toBe(SOTN_RELIC_CONTAINER.entries);
        expect(source).toContain(`if (self->params > 0x${(SOTN_RELIC_CONTAINER.firstRelicParams - 1).toString(16)}) {`);
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        "pins every relic the game places on the player's disc, in its own zone; only the bought and the boss's are not",
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const size = fs.fstatSync(fd).size;
                const disc = openPsxDisc({
                    name: 'Castlevania - Symphony of the Night (USA) (Track 1).bin',
                    size,
                    read(offset: number, length: number): Uint8Array {
                        const b = Buffer.alloc(length);
                        const n = fs.readSync(fd, b, 0, length, offset);
                        return new Uint8Array(b.buffer, b.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('not a disc');
                const draEntry = disc.findFile('DRA.BIN');
                if (!draEntry) throw new Error('no DRA.BIN');
                const dra = disc.readRange(draEntry.lba, draEntry.size);
                const placed = new Map<number, string>();
                for (const zone of SOTN_ZONES)
                    for (const r of parseSotnZone(disc, dra, zone).relics) placed.set(r.relicIndex, zone.id);
                const inPlay = SOTN_RELICS.filter(r => r.group !== 'extra');
                for (const r of inPlay)
                    if (placed.has(r.relicIndex)) expect([r.id, placed.get(r.relicIndex)]).toEqual([r.id, r.locationId]);
                expect(inPlay.filter(r => !placed.has(r.relicIndex)).map(r => r.id)).toEqual([...SOTN_RELICS_NOT_PLACED]);
            } finally {
                fs.closeSync(fd);
            }
        },
        /* room, not a budget: it reads every stage of the disc */ 120_000,
    );
});
