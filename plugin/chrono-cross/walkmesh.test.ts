import fs from 'node:fs';
import path from 'node:path';
import type { InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { openCcDiscFs } from './disc-fs.js';
import { locationIdForRoom } from './places.js';
import { buildAttrSub6, buildScriptSub3, buildTrianglesSub4, buildVerticesSub5, buildZonesSub2, packCpt } from './walkmesh.fixtures.js';
import { fieldOpLength } from './field-script.js';
import { packedFlagToScriptVarBit, parseRoomWalkmesh } from './walkmesh.js';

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

describe('Chrono Cross CPT room walkmesh & Field VM parser (disc-free)', () => {
    it('extracts walkable/conditional/blocked triangles, walls, spawns, trigger doors, and who gives something', () => {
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

        /* Entity 0 (controller): var 0x0040 = 97 (Medicine) */
        const e0Init = new Uint8Array([
            0x10, 0x40, 0x00, 97, 0x00, 0x40, // varVals[0x0040] = 97
            0x00,
        ]);

        /* Entity 1 (doorway trigger): literal pos (50, 0, 60), slot 1 checks zone 0 -> warps to room 252 ent 3 */
        const e1Init = new Uint8Array([0x25, 50, 0, 60, 0, 0xc0, 0x00, 0x00, 0x00]);
        const e1Slot1 = new Uint8Array([
            0x55, 0x00, 0x00, 0x00, // zone 0
            0x5a, 0xfc, 0x80, 0x03, 0x80, // destRoom = 0x8000 | 252, destEnt = 0x8000 | 3
            0x00,
        ]);

        /* Entity 2 (a gift): literal pos (-40, 0, 80), 0x02 gate on var 0x0050, slot 2 0xBB macro var 0x0040 */
        const e2Init = new Uint8Array([
            0x25, 0xd8, 0xff, 80, 0, 0xc0, 0x00, 0x00,
            0x02, 0x50, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00,
        ]);
        const e2Slot2 = new Uint8Array([0xbb, 0x00, 0x40, 0x00, 0x00]);

        /* Entity 3 (another gift): 0x26 XYZ (-30, -10, 40), 0x02 gate on var 0x0060, slot 3 0xBB literal 33 */
        const e3Init = new Uint8Array([
            0x26, 0xe2, 0xff, 40, 0, 0xf6, 0xff, 0xe0,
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
                heightKnown: false,
                position: [-40, 0, 80],
                lootCodes: [97],
                kind: 'thing',
                opened: null,
                absent: [],
            },
            {
                entityIndex: 3,
                heightKnown: true,
                position: [-30, -10, 40],
                lootCodes: [33],
                kind: 'gift',
                opened: null,
                absent: [],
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

    it('CC-30: a World Map spot the story renames has the name it opens with', () => {
        const flat = buildTrianglesSub4([{ v0: 0, v1: 1, v2: 2, n0: -1, n1: -1, n2: -1, attrIndex: 0 }]);
        /* the later name "Bay" is shown behind a test, then the first one, "yaB" */
        const names = new Uint8Array([16, 0, 4, 0, 1, 0, 32, 0, 20, 0, 4, 0, 1, 0, 32, 0, 0x33, 0x4c, 0x64, 0x00, 0x64, 0x4c, 0x33, 0x00]);
        const shows = new Uint8Array([0x62, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xe0, 0x00, 0x00, 0x00, 0xe0, 0x01, 0x00, 0x00, 0x00]);
        const script = buildScriptSub3({ entrances: [], entitySlots: [{ 0: new Uint8Array([0x00]) }, { 0: new Uint8Array([0x27, 0x00, 0x80, 0x00]), 1: shows }] });
        const none = new Uint8Array(0);
        const cpt = packCpt([none, none, none, script, flat, buildVerticesSub5([[0, 0, 0], [90, 0, 0], [0, 0, 90]]), buildAttrSub6([0]), none, names]);
        expect(parseRoomWalkmesh(252, cpt).worldNodes?.map(n => n.label)).toEqual(['yaB']);
    });

    describe('CC-21: how high the game puts a thing down', () => {
        /* four floors one over the other, in no order, the lowest one blocked to walking; the console's y runs down */
        const HEIGHTS = [-550, 0, -1650, -2747];
        const LOWEST_BLOCKED = 1;
        const chestAt = (init: number[]) => {
            const corners = HEIGHTS.flatMap((y): Array<[number, number, number]> => [[0, y, 0], [100, y, 0], [0, y, 100]]);
            const triangles = HEIGHTS.map((_, i) => ({ v0: 3 * i, v1: 3 * i + 1, v2: 3 * i + 2, n0: -1, n1: -1, n2: -1, attrIndex: i === LOWEST_BLOCKED ? 1 : 0 }));
            const gift = new Uint8Array([...init, 0x02, 0x50, 0, 0, 0, 0, 0, 0, 0x00]);
            const sub3 = buildScriptSub3({
                entrances: [],
                entitySlots: [{ 0: new Uint8Array([0x10, 0x40, 0x04, 2, 0, 0x40, 0x00]) }, { 0: gift, 2: new Uint8Array([0xbb, 0x00, 33, 0x80, 0x00]) }],
            });
            const none = new Uint8Array(0);
            const file = packCpt([none, none, none, sub3, buildTrianglesSub4(triangles), buildVerticesSub5(corners), buildAttrSub6([0, 0x00800000])]);
            const chest = parseRoomWalkmesh(27, file).chests?.[0];
            if (!chest) throw new Error('the room gives nothing');
            return { position: chest.position, heightKnown: chest.heightKnown };
        };
        const placed = (level: number[]) => [0x25, 20, 0, 30, 0, 0xc0, ...level];

        it.each([
            ['the lowest floor, a blocked one, for level 0', [0, 0x80], 0],
            ['the next one up for level 1', [1, 0x80], -550],
            ['the highest for level 3', [3, 0x80], -2747],
            ['the highest for a level past it', [9, 0x80], -2747],
            ['the floor of a level kept in a variable', [0x40, 0x04], -1650],
        ])('takes %s', (_, level, height) => {
            expect(chestAt(placed(level))).toEqual({ position: [20, height, 30], heightKnown: true });
        });

        it('takes a height the script gives, and knows none for a level worked out as the game runs', () => {
            expect(chestAt([0x26, 20, 0, 30, 0, 0x9c, 0xff, 0xe0])).toEqual({ position: [20, -100, 30], heightKnown: true });
            expect(chestAt(placed([0x99, 0x04]))).toEqual({ position: [20, 0, 30], heightKnown: false });
        });

        it('leaves a hidden spot under every floor there to the floor it is found from', () => {
            /* 450 under the lowest floor, then 2,000 over the highest: only what hangs above is where it looks */
            expect(chestAt([0x26, 20, 0, 30, 0, 0xc2, 0x01, 0xe0])).toEqual({ position: [20, 450, 30], heightKnown: false });
            expect(chestAt([0x26, 20, 0, 30, 0, 0x75, 0xed, 0xe0])).toEqual({ position: [20, -4747, 30], heightKnown: true });
        });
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
            /* World Map warps into Arni (27/28) and its pier (37/38), and Death's Door / Sea of Eden */
            expect(dests.has(37) || r37.doorways.some(d => d.destRoom >= 250 && d.destRoom <= 261)).toBe(
                true,
            );
            expect(locationIdForRoom(37, 1)).toBe('arni-village');
            expect(locationIdForRoom(38, 2)).toBe('arni-village');
            expect(locationIdForRoom(410, 1)).toBe('deaths-door');
            expect(locationIdForRoom(411, 2)).toBe('sea-of-eden');
        },
    );
});
