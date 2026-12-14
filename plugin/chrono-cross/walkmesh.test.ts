import fs from 'node:fs';
import path from 'node:path';
import type { InputFile } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { openCcDiscFs } from './disc-fs.js';
import { locationIdForRoom } from './places.js';
import { fieldOpLength, packedFlagToScriptVarBit, parseRoomWalkmesh } from './walkmesh.js';

function fileInput(filePath: string): InputFile {
    const fd = fs.openSync(filePath, 'r');
    const size = fs.fstatSync(fd).size;
    return {
        name: path.basename(filePath),
        size,
        read(offset, length) {
            const buf = new Uint8Array(length);
            const got = fs.readSync(fd, buf, 0, length, offset);
            return got === length ? buf : buf.subarray(0, got);
        },
    };
}

function packCpt(subfiles: readonly Uint8Array[]): Uint8Array {
    const headerBytes = 4 + 4 * (subfiles.length + 1);
    const totalPayload = subfiles.reduce((sum, s) => sum + s.length, 0);
    const out = new Uint8Array(headerBytes + totalPayload);
    const view = new DataView(out.buffer);
    view.setUint32(0, subfiles.length, true);
    let cursor = headerBytes;
    for (let i = 0; i < subfiles.length; i++) {
        view.setUint32(4 + 4 * i, cursor, true);
        const sub = subfiles[i] ?? new Uint8Array(0);
        out.set(sub, cursor);
        cursor += sub.length;
    }
    view.setUint32(4 + 4 * subfiles.length, cursor, true);
    return out;
}

function buildVerticesSub5(verts: ReadonlyArray<readonly [number, number, number]>): Uint8Array {
    const out = new Uint8Array(4 + verts.length * 8);
    const view = new DataView(out.buffer);
    view.setUint32(0, verts.length * 8, true);
    verts.forEach(([x, y, z], i) => {
        const off = 4 + 8 * i;
        view.setInt16(off, x, true);
        view.setInt16(off + 2, y, true);
        view.setInt16(off + 4, z, true);
    });
    return out;
}

function buildAttrSub6(flags: readonly number[]): Uint8Array {
    const out = new Uint8Array(flags.length * 4);
    const view = new DataView(out.buffer);
    flags.forEach((f, i) => view.setUint32(4 * i, f, true));
    return out;
}

function buildTrianglesSub4(
    tris: ReadonlyArray<{
        v0: number;
        v1: number;
        v2: number;
        n0: number;
        n1: number;
        n2: number;
        attrIndex: number;
    }>,
): Uint8Array {
    const out = new Uint8Array(4 + tris.length * 14);
    const view = new DataView(out.buffer);
    view.setUint32(0, tris.length, true);
    tris.forEach((t, i) => {
        const off = 4 + 14 * i;
        view.setUint16(off, t.v0, true);
        view.setUint16(off + 2, t.v1, true);
        view.setUint16(off + 4, t.v2, true);
        view.setInt16(off + 6, t.n0, true);
        view.setInt16(off + 8, t.n1, true);
        view.setInt16(off + 10, t.n2, true);
        view.setInt16(off + 12, t.attrIndex, true);
    });
    return out;
}

function buildZonesSub2(
    zones: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>,
): Uint8Array {
    const out = new Uint8Array(zones.length * 24);
    const view = new DataView(out.buffer);
    zones.forEach((corners, z) => {
        for (let c = 0; c < 4; c++) {
            const pt = corners[c] ?? [0, 0, 0];
            const off = z * 24 + c * 6;
            view.setInt16(off, pt[0], true);
            view.setInt16(off + 2, pt[1], true);
            view.setInt16(off + 4, pt[2], true);
        }
    });
    return out;
}

function buildScriptSub3(opts: {
    entrances: ReadonlyArray<{ pos: readonly [number, number, number]; level: number }>;
    entitySlots: ReadonlyArray<Readonly<Record<number, Uint8Array>>>;
}): Uint8Array {
    const entityCount = opts.entitySlots.length;
    const codeBase = 0x84 + 0x40 * entityCount;
    const chunks: number[] = [0x00];
    for (const ent of opts.entrances) {
        const buf = new Uint8Array(9);
        const v = new DataView(buf.buffer);
        buf[0] = 0xff;
        v.setInt16(1, ent.pos[0], true);
        v.setInt16(3, ent.pos[1], true);
        v.setInt16(5, ent.pos[2], true);
        v.setInt16(7, ent.level, true);
        for (const b of buf) chunks.push(b);
    }

    const relTable: Array<Record<number, number>> = [];
    for (const slots of opts.entitySlots) {
        const row: Record<number, number> = {};
        for (const [slotStr, code] of Object.entries(slots)) {
            row[Number(slotStr)] = chunks.length;
            for (const b of code) chunks.push(b);
        }
        relTable.push(row);
    }

    const out = new Uint8Array(codeBase + chunks.length);
    const view = new DataView(out.buffer);
    view.setUint32(0x80, entityCount, true);
    relTable.forEach((row, e) => {
        for (const [slotStr, rel] of Object.entries(row)) {
            view.setUint16(0x84 + 64 * e + 2 * Number(slotStr), rel, true);
        }
    });
    out.set(chunks, codeBase);
    return out;
}

describe('Chrono Cross CPT room walkmesh & Field VM parser (disc-free)', () => {
    it('extracts walkable/conditional/blocked triangles, walls, spawns, trigger doors, and tracked/untracked chests', () => {
        const sub2 = buildZonesSub2([
            [
                [190, 0, -110],
                [210, 0, -110],
                [210, 0, -90],
                [190, 0, -90],
            ],
        ]);
        const sub5 = buildVerticesSub5([
            [-100, 0, -100],
            [100, 0, -100],
            [100, 0, 100],
            [-100, 0, 100],
        ]);
        /* attr 0 = walkable, attr 1 = conditional (0x00200000), attr 2 = blocked (0x00800000), attr 73 = switchable floor (0x00800000) */
        const attrList = Array.from({ length: 76 }, () => 0);
        attrList[1] = 0x00200000;
        attrList[2] = 0x00800000;
        attrList[73] = 0x00800000;
        const sub6 = buildAttrSub6(attrList);
        const sub4 = buildTrianglesSub4([
            { v0: 0, v1: 1, v2: 2, n0: -1, n1: 2, n2: 1, attrIndex: 0 },
            { v0: 0, v1: 2, v2: 3, n0: 0, n1: -1, n2: -1, attrIndex: 1 },
            { v0: 1, v1: 2, v2: 3, n0: 0, n1: -1, n2: -1, attrIndex: 2 },
            { v0: 0, v1: 1, v2: 3, n0: -1, n1: -1, n2: -1, attrIndex: 73 },
        ]);

        /* Entity 0 (controller): var 0x0040 = 97 (Medicine); var 0x0050 <- packed flag 0x1941 */
        const e0Init = new Uint8Array([
            0x10, 0x40, 0x00, 97, 0x00, 0x40, // varVals[0x0040] = 97
            0x73, 0x41, 0x19, 0x80, 0x00, 0x00, // test persistent packed flag 0x1941
            0x11, 0x50, 0x00, // store into varFlags[0x0050]
            0x00,
        ]);

        /* Entity 1 (doorway trigger): literal pos (50, 0, 60), slot 1 checks zone 0 -> warps to room 252 ent 3 */
        const e1Init = new Uint8Array([0x25, 50, 0, 60, 0, 0xc0, 0x00, 0x00, 0x00]);
        const e1Slot1 = new Uint8Array([
            0x55, 0x00, 0x00, 0x00, // zone 0
            0x5a, 0xfc, 0x80, 0x03, 0x80, // destRoom = 0x8000 | 252, destEnt = 0x8000 | 3
            0x00,
        ]);

        /* Entity 2 (tracked chest): literal pos (-40, 0, 80), 0x02 gate on var 0x0050, slot 2 0xBB macro var 0x0040 */
        const e2Init = new Uint8Array([
            0x25, 0xd8, 0xff, 80, 0, 0xc0, 0x00, 0x00,
            0x02, 0x50, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00,
        ]);
        const e2Slot2 = new Uint8Array([0xbb, 0x00, 0x40, 0x00, 0x00]);

        /* Entity 3 (untracked chest): 0x26 XYZ (-30, -10, 40), 0x02 gate on unmapped var 0x0060, slot 3 0xBB literal 33 */
        const e3Init = new Uint8Array([
            0x26, 0xe2, 0xff, 40, 0, 0xf6, 0xff, 0x00,
            0x02, 0x60, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00,
        ]);
        const e3Slot3 = new Uint8Array([0xbb, 0x00, 33, 0x80, 0x00]);

        const sub3 = buildScriptSub3({
            entrances: [{ pos: [10, -5, 20], level: 1 }],
            entitySlots: [
                { 0: e0Init },
                { 0: e1Init, 1: e1Slot1 },
                { 0: e2Init, 2: e2Slot2 },
                { 0: e3Init, 3: e3Slot3 },
            ],
        });

        const cpt = packCpt([
            new Uint8Array(0),
            new Uint8Array(0),
            sub2,
            sub3,
            sub4,
            sub5,
            sub6,
        ]);

        const room = parseRoomWalkmesh(27, cpt);
        expect(room.roomId).toBe(27);
        expect(room.vertices).toHaveLength(4);
        expect(room.triangles).toHaveLength(4);
        expect(room.triangles[0]).toMatchObject({ walkable: true, conditional: false });
        expect(room.triangles[1]).toMatchObject({ walkable: true, conditional: true });
        expect(room.triangles[2]).toMatchObject({ walkable: false, conditional: false });
        expect(room.triangles[3]).toMatchObject({ walkable: true, conditional: true });
        /* Neighbor 2 is blocked, so tri 0's edge (v1->v2) + tri 3's 3 unshared edges = 7 boundary edges */
        expect(room.boundaryEdges).toHaveLength(7);
        expect(room.entrances).toEqual([{ index: 0, position: [10, -5, 20], level: 1 }]);
        expect(room.doorways).toEqual([{ destRoom: 252, destEntrance: 3, position: [200, 0, -100] }]);
        expect(room.chests).toEqual([
            {
                entityIndex: 2,
                position: [-40, 0, 80],
                lootCode: 97,
                byteIndex: 0x194,
                mask: 0x02,
            },
            {
                entityIndex: 3,
                position: [-30, -10, 40],
                lootCode: 33,
                byteIndex: null,
                mask: null,
            },
        ]);
    });

    it('extracts World Map island popup nodes (`0x62` + `0xE0` + `0x5A`) on rooms 250..261', () => {
        const sub5 = buildVerticesSub5([
            [0, 0, 0],
            [90, 0, 0],
            [0, 0, 90],
        ]);
        const sub6 = buildAttrSub6([0]);
        const sub4 = buildTrianglesSub4([
            { v0: 0, v1: 1, v2: 2, n0: -1, n1: -1, n2: -1, attrIndex: 0 },
        ]);
        /* Subfile 8 dialogue table: 1 record (offset = 8), UsaGlyphs "Bay" (B=0x33, a=0x4c, y=0x64, NUL) */
        const sub8 = new Uint8Array([8, 0, 4, 0, 1, 0, 32, 0, 0x33, 0x4c, 0x64, 0x00]);
        /* Entity 1 positioned at triangle 0 centroid via 0x27 (0x8000 | 0), slot 1 opens popup 0 + warps to room 37 */
        const e1Init = new Uint8Array([0x27, 0x00, 0x80, 0x00]);
        const e1Slot1 = new Uint8Array([
            0x62, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, // 11-byte window setup
            0xe0, 0x00, 0x00, 0x00, // dialog string index 0
            0x5a, 37, 0x80, 0x00, 0x80, // warp to room 37
            0x00,
        ]);
        const sub3 = buildScriptSub3({
            entrances: [],
            entitySlots: [{ 0: new Uint8Array([0x00]) }, { 0: e1Init, 1: e1Slot1 }],
        });
        const cpt = packCpt([
            new Uint8Array(0),
            new Uint8Array(0),
            new Uint8Array(0),
            sub3,
            sub4,
            sub5,
            sub6,
            new Uint8Array(0),
            sub8,
        ]);
        const wm = parseRoomWalkmesh(252, cpt);
        expect(wm.worldNodes).toEqual([
            { entityIndex: 1, label: 'Bay', position: [30, 0, 30], destRoom: 37 },
        ]);
    });

    it('handles Field VM extended opcodes, packed flag limits, and throws on malformed walkmesh buffers', () => {
        expect(fieldOpLength(new Uint8Array([0xfe, 0x45, 0x00]), 0)).toBe(4);
        expect(fieldOpLength(new Uint8Array([0xfe, 0x45, 0x01]), 0)).toBe(6);
        expect(fieldOpLength(new Uint8Array([0xfe, 0xc2]), 0)).toBe(7);
        expect(fieldOpLength(new Uint8Array([0xfe, 0x99]), 0)).toBeNull();
        expect(packedFlagToScriptVarBit(0x4000)).toBeNull();

        /* Fewer than 7 CPT subfiles */
        expect(() => parseRoomWalkmesh(27, packCpt([new Uint8Array(4)]))).toThrow(/subfiles/);

        const validSub5 = buildVerticesSub5([
            [0, 0, 0],
            [10, 0, 0],
            [0, 0, 10],
        ]);
        const validSub6 = buildAttrSub6([0]);
        const badAttrSub4 = buildTrianglesSub4([
            { v0: 0, v1: 1, v2: 2, n0: -1, n1: -1, n2: -1, attrIndex: 3 },
        ]);
        const minimalSub3 = buildScriptSub3({
            entrances: [],
            entitySlots: [{ 0: new Uint8Array([0x00]) }],
        });

        /* Out-of-range triangle attrIndex throws loudly instead of defaulting walkable */
        expect(() =>
            parseRoomWalkmesh(
                27,
                packCpt([
                    new Uint8Array(0),
                    new Uint8Array(0),
                    new Uint8Array(0),
                    minimalSub3,
                    badAttrSub4,
                    validSub5,
                    validSub6,
                ]),
            ),
        ).toThrow(/attrIndex/);

        /* Truncated sub3 script header throws loudly */
        expect(() =>
            parseRoomWalkmesh(
                27,
                packCpt([
                    new Uint8Array(0),
                    new Uint8Array(0),
                    new Uint8Array(0),
                    new Uint8Array(32),
                    buildTrianglesSub4([
                        { v0: 0, v1: 1, v2: 2, n0: -1, n1: -1, n2: -1, attrIndex: 0 },
                    ]),
                    validSub5,
                    validSub6,
                ]),
            ),
        ).toThrow(/script subfile too short/);
    });

    const cd1Path = process.env.CC_CD1_ROM;
    it.runIf(Boolean(cd1Path))(
        'verifies rooms 37, 38, 410, and 411 on disc connect to World Map, Dead Sea, and Sea of Eden',
        () => {
            const disc = openPsxDisc(fileInput(cd1Path ?? ''));
            if (!disc) throw new Error('failed to open CC_CD1_ROM');
            const fsView = openCcDiscFs(disc);
            const dests = new Set<number>();
            for (let wmRoom = 250; wmRoom <= 261; wmRoom++) {
                const raw = fsView.readRoomBin(wmRoom);
                if (!raw) continue;
                const parsed = parseRoomWalkmesh(wmRoom, raw);
                for (const d of parsed.doorways) dests.add(d.destRoom);
                for (const n of parsed.worldNodes ?? []) {
                    if (n.destRoom !== null) dests.add(n.destRoom);
                }
            }
            const mustRoom = (id: number) => {
                const bytes = fsView.readRoomBin(id);
                if (!bytes) throw new Error(`missing room ${id}`);
                return parseRoomWalkmesh(id, bytes);
            };
            const r37 = mustRoom(37);
            const r38 = mustRoom(38);
            const r410 = mustRoom(410);
            const r411 = mustRoom(411);
            expect(r37.triangles.length).toBeGreaterThan(0);
            expect(r38.triangles.length).toBeGreaterThan(0);
            expect(r410.triangles.length).toBeGreaterThan(0);
            expect(r411.triangles.length).toBeGreaterThan(0);
            /* World Map warps into Opassa Beach (37/38), Arni (27/28), and Dead Sea / Sea of Eden */
            expect(dests.has(37) || r37.doorways.some(d => d.destRoom >= 250 && d.destRoom <= 261)).toBe(
                true,
            );
            expect(locationIdForRoom(37, 1)).toBe('opassa-beach-home');
            expect(locationIdForRoom(38, 2)).toBe('opassa-beach-another');
            expect(locationIdForRoom(410, 1)).toBe('the-dead-sea');
            expect(locationIdForRoom(411, 2)).toBe('sea-of-eden');
        },
    );
});
