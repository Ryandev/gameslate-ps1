import fs from 'node:fs';
import { evaluate, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { castleCellId, castleMapCellBits, roomCells } from './castle-map.js';
import { SOTN_ZONES } from './places.js';
import { sotnRoomName, sotnRoomsFile } from './rooms.js';
import { markSealedRooms } from './sealed-rooms.js';
import { parseAllSotnZones, parseSotnCastleBlueprint, type SotnParsedRoom, type SotnParsedZone } from './stage.js';
import { secondCastleBlueprint } from './second-castle-map.js';
import { SOTN_BOTH_CASTLES_ROOMS, SOTN_FIRST_CASTLE_ROOMS } from './story.js';

const spec = (id: string, inverted = false) => {
    const s = SOTN_ZONES.find(z => z.id === id);
    if (!s) throw new Error(`no zone ${id}`);
    return { ...s, inverted };
};

const room = (roomIndex: number, left: number, top: number, right: number, bottom: number, transition = false) =>
    ({ roomIndex, left, top, right, bottom, isTransitionRoom: transition }) as SotnParsedRoom;

const zone = (id: string, rooms: SotnParsedRoom[], inverted = false, exits: Array<{ castleX: number; castleY: number }> = []) =>
    ({
        spec: spec(id, inverted),
        rooms: rooms.map(r => ({ ...r, stageDir: spec(id).stageDir })),
        exits,
    }) as unknown as SotnParsedZone;

const cell = (tileX: number, tileY: number) =>
    ({ tileX, tileY, kind: 1, openTop: false, openBottom: false, openLeft: false, openRight: false }) as const;

/* a state whose castle map has these cells entered */
function stateWith(entered: Array<{ tileX: number; tileY: number; inverted: boolean }>, flags: Record<string, boolean> = {}): GameState {
    const map = new Array<number>(0x800).fill(0);
    for (const c of entered) {
        const { index, shift } = castleMapCellBits(c);
        map[index] = (map[index] ?? 0) | (1 << shift);
    }
    return { flags, flagSets: { castleMap: map } } as unknown as GameState;
}

describe('the rooms list (SOTN-22)', () => {
    const zones = [
        /* the prologue first: off the castle map, it never takes a cell it covers (60,60) */
        zone('prologue-bloodlines', [room(0, 50, 50, 50, 50), room(1, 60, 60, 60, 60)]),
        zone('alchemy-laboratory', [
            room(0, 10, 10, 11, 10),
            room(1, 12, 10, 12, 10, true),
            /* a passage listed before the chapel's room on 13,10: the room keeps it, and its pin */
            room(2, 13, 10, 13, 10, true),
            /* a first-castle room on 30,30, the second castle's cell: never its owner */
            room(3, 30, 30, 30, 30),
        ]),
        /* a later zone covering a cell the first already has doesn't take it */
        zone('royal-chapel', [room(4, 11, 10, 11, 11), room(5, 13, 10, 13, 10), room(6, 60, 60, 60, 60)]),
        /* no name card: named once one of its own rooms is entered */
        zone('castle-warp', [room(0, 20, 20, 21, 20)]),
        zone('necromancy-laboratory', [room(2, 30, 30, 30, 30)], true),
    ];
    const file = sotnRoomsFile(
        zones,
        [cell(10, 10), cell(11, 10), cell(12, 10), cell(11, 11), cell(13, 10), cell(60, 60), cell(20, 20), cell(21, 20)],
        [cell(30, 30)],
    );
    const byId = new Map(file.rooms.map(r => [r.id, r]));

    it('has a row for each cell of each castle map, in the first zone covering it, named by its place', () => {
        expect(file.rooms.map(r => [r.id, r.locationId, r.name])).toEqual([
            ['n10_10', 'alchemy-laboratory', sotnRoomName(10, 10)],
            ['n11_10', 'alchemy-laboratory', sotnRoomName(11, 10)],
            ['n12_10', 'alchemy-laboratory', sotnRoomName(12, 10)],
            ['n11_11', 'royal-chapel', sotnRoomName(11, 11)],
            ['n13_10', 'royal-chapel', sotnRoomName(13, 10)],
            ['n60_60', 'royal-chapel', sotnRoomName(60, 60)],
            ['n20_20', 'castle-warp', sotnRoomName(20, 20)],
            ['n21_20', 'castle-warp', sotnRoomName(21, 20)],
            ['i30_30', 'necromancy-laboratory', sotnRoomName(30, 30)],
        ]);
        expect(sotnRoomName(10, 10)).toBe('Column 10, row 10');
    });

    it('SOTN-34: each row is its cell on the map, by the id both maps tag it with', () => {
        expect(file.rooms.map(r => r.mapCell)).toEqual(file.rooms.map(r => r.id));
        expect(byId.get('i30_30')?.mapCell).toBe(castleCellId({ tileX: 30, tileY: 30, inverted: true }));
    });

    it("points a room at its stage room's Rooms Not Explored pin, and a passage between stages at none", () => {
        expect(byId.get('n10_10')?.pinId).toBe('unexplored_alchemy-laboratory_r0');
        expect(byId.get('n11_11')?.pinId).toBe('unexplored_royal-chapel_r4');
        expect(byId.get('n12_10')?.pinId).toBeUndefined();
        expect(byId.get('n13_10')?.pinId).toBe('unexplored_royal-chapel_r5');
    });

    it.each([
        /* the first castle's passage is the area's that leaves by its right, the second's by its left */
        [false, 'royal-chapel', 'alchemy-laboratory'],
        [true, 'necromancy-laboratory', 'anti-chapel'],
    ])('SOTN-97: a passage between two areas is in one list, as each counts it live (second castle %s)', (inverted, leavesRight, leavesLeft) => {
        const middle = (x: number) => ({ castleX: x * 256 + 128, castleY: 10 * 256 + 128 });
        const passage = room(9, 30, 10, 30, 10, true);
        const a = zone(leavesRight, [passage], inverted, [middle(31)]);
        const b = zone(leavesLeft, [passage], inverted, [middle(29)]);
        for (const order of [[a, b], [b, a]]) {
            const { rooms } = sotnRoomsFile(order, inverted ? [] : [cell(30, 10)], inverted ? [cell(30, 10)] : []);
            expect(rooms.map(r => r.locationId)).toEqual([inverted ? leavesLeft : leavesRight]);
        }
    });

    it.each([
        ['entered', [{ tileX: 11, tileY: 10, inverted: false }], 'n11_10', 'met'],
        ['not entered', [{ tileX: 10, tileY: 10, inverted: false }], 'n11_10', 'unmet'],
        /* the same cell in the other castle is another room */
        ['the other castle', [{ tileX: 30, tileY: 30, inverted: false }], 'i30_30', 'unmet'],
        ['second castle entered', [{ tileX: 30, tileY: 30, inverted: true }], 'i30_30', 'met'],
    ] as const)("is ticked off by its cell's entered bit: %s", (_, entered, id, expected) => {
        const row = byId.get(id);
        if (!row?.collectedBy) throw new Error(`no row ${id}`);
        expect(evaluate(row.collectedBy, stateWith([...entered]))).toBe(expected);
    });

    it("is named once its zone is reached, and the second castle's join the list when it opens", () => {
        expect(byId.get('n10_10')?.revealWhen).toEqual({ flag: 'seen_alchemy-laboratory' });
        expect(byId.get('n10_10')?.when).toBeUndefined();
        expect(byId.get('i30_30')?.revealWhen).toEqual({ flag: 'invertedCastleUnlocked' });
        expect(byId.get('i30_30')?.when).toEqual({ flag: 'invertedCastleUnlocked' });
        /* a zone with no name card: once any of its own rooms is entered, never from the start */
        const warp = byId.get('n21_20')?.revealWhen;
        if (!warp) throw new Error('the warp room has no reveal');
        expect(evaluate(warp, stateWith([]))).toBe('unmet');
        expect(evaluate(warp, stateWith([{ tileX: 20, tileY: 20, inverted: false }]))).toBe('met');
        expect(evaluate(warp, stateWith([{ tileX: 11, tileY: 10, inverted: false }]))).toBe('unmet');
    });

    it("throws on a castle map cell no stage's rooms cover", () => {
        expect(() => sotnRoomsFile(zones, [cell(40, 40)], [])).toThrow(/cell 40,40 is in no stage/);
    });

    const romPath = process.env.SOTN_ROM;
    it.skipIf(!romPath)(
        "from the retail disc: each castle's map makes the 942 rooms the game counts the first by, each in a zone on the castle map",
        () => {
            const fd = fs.openSync(romPath ?? '', 'r');
            try {
                const size = fs.fstatSync(fd).size;
                const disc = openPsxDisc({
                    name: 'sotn.bin',
                    size,
                    read(offset: number, length: number): Uint8Array {
                        const buf = Buffer.alloc(length);
                        const n = fs.readSync(fd, buf, 0, length, offset);
                        return new Uint8Array(buf.buffer, buf.byteOffset, n);
                    },
                });
                if (!disc) throw new Error('SOTN_ROM is no PS1 disc');
                const read = (p: string) => {
                    const e = disc.findFile(p);
                    if (!e) throw new Error(`${p} missing`);
                    return disc.readRange(e.lba, e.size);
                };
                const fmap = read('F_MAP.BIN');
                const rooms = sotnRoomsFile(
                    [...markSealedRooms(parseAllSotnZones(disc, read('DRA.BIN'))).values()],
                    parseSotnCastleBlueprint(fmap, false),
                    parseSotnCastleBlueprint(secondCastleBlueprint(fmap, read('DRA.BIN')), true),
                ).rooms;
                expect(rooms.filter(r => r.id.startsWith('n'))).toHaveLength(SOTN_FIRST_CASTLE_ROOMS);
                /* SOTN-97: both castles' rows are the game's own highest count */
                expect(rooms).toHaveLength(SOTN_BOTH_CASTLES_ROOMS);
                expect(new Set(rooms.map(r => r.id)).size).toBe(rooms.length);
                const mapped = new Set(
                    SOTN_ZONES.filter(z => z.id !== 'prologue-bloodlines' && z.id !== 'nightmare').map(z => z.id),
                );
                expect(rooms.filter(r => !mapped.has(r.locationId ?? ''))).toEqual([]);
                /* each castle's rows in its own castle's zones, and every row named by a reach */
                const secondCastle = new Set(SOTN_ZONES.filter(z => z.inverted).map(z => z.id));
                expect(rooms.filter(r => r.id.startsWith('i') !== secondCastle.has(r.locationId ?? ''))).toEqual([]);
                expect(rooms.filter(r => r.revealWhen === undefined)).toEqual([]);
                /*
                 * SOTN-34: the cells a hidden-on-map layer covers (LAYOUT_RECT_PARAMS_HIDEONMAP clears
                 * g_canRevealMap, src/dra/4CE2C.c) are none of the map's: that flag isn't what
                 * leaves the first castle's count at 942 of the 945 cells drawn (sealed-rooms.ts is).
                 */
                const zones = [...parseAllSotnZones(disc, read('DRA.BIN')).values()];
                for (const inverted of [false, true]) {
                    const drawn = new Set(parseSotnCastleBlueprint(fmap, inverted).map(c => `${c.tileX},${c.tileY}`));
                    const hidden = zones
                        .filter(z => z.spec.inverted === inverted)
                        .flatMap(z => z.rooms.filter(r => r.isHiddenRoom))
                        .flatMap(r => roomCells([r], inverted));
                    expect(hidden.length, inverted ? 'second castle' : 'first castle').toBeGreaterThan(0);
                    expect(hidden.filter(c => drawn.has(`${c.tileX},${c.tileY}`))).toEqual([]);
                }
            } finally {
                fs.closeSync(fd);
            }
        },
        60_000,
    );
});
