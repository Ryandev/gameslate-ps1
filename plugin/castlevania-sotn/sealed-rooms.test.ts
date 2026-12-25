import { describe, expect, it } from 'vitest';
import { SOTN_ARRIVAL_STAGE, SOTN_LAST_ARENA, SOTN_TRAP_DOOR } from './addresses.js';
import { castleCellId, roomCells } from './castle-map.js';
import { openSotnDisc, openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { readSotnRoomHeaders } from './layout.js';
import { stageOverlay } from './layout.fixtures.js';
import { buildSotnCastleOverview, buildSotnZoneMap } from './map.js';
import { NOTHING_PLACED } from './npcs.fixtures.js';
import { getSotnZone } from './places.js';
import { room } from './render.fixtures.js';
import { sotnRoomsFile } from './rooms.js';
import { markOffMapRooms, markSealedRooms } from './sealed-rooms.js';
import { parseAllSotnZones, parseSotnCastleBlueprint, roomTag, type SotnLayerRef, type SotnMergedSpan, type SotnParsedRoom, type SotnParsedZone } from './stage.js';
import { SOTN_FIRST_CASTLE_ROOMS } from './story.js';

/*
 * A made-up castle: a hall at 10,20 with a trap door in its floor (tile 8, 15), a shaft under it at
 * 10,21 and a save room beside that at 11,21. Nothing here is the game's.
 */
const CELL = 256;
const TILE = 16;
const FLOOR_TILE = 15;
const DOOR = { px: 8 * TILE, py: FLOOR_TILE * TILE + 4, entityId: SOTN_TRAP_DOOR.entityId, params: 0 };

/* the walls of a cell: every tile but those `open` says */
const walls = (left: number, top: number, open: (x: number, y: number) => boolean): SotnMergedSpan[] =>
    Array.from({ length: 256 }, (_, i) => [i % 16, i >> 4] as const)
        .filter(([x, y]) => !open(x, y))
        .map(([x, y]) => ({ x0: left * CELL + x * TILE, y0: top * CELL + y * TILE, x1: left * CELL + (x + 1) * TILE, y1: top * CELL + (y + 1) * TILE }));

/* a cell as the second castle has it, turned half round */
const turned = (r: SotnParsedRoom): SotnParsedRoom => ({
    ...r,
    left: 63 - r.right,
    right: 63 - r.left,
    top: 63 - r.bottom,
    bottom: 63 - r.top,
    solidSpans: r.solidSpans.map(s => ({ x0: 64 * CELL - s.x1, x1: 64 * CELL - s.x0, y0: 64 * CELL - s.y1, y1: 64 * CELL - s.y0 })),
});

const cellRoom = (roomIndex: number, left: number, top: number, open: (x: number, y: number) => boolean, isSaveRoom = false) =>
    room({ roomIndex, stageDir: 'NP3', left, right: left, top, bottom: top, isSaveRoom, solidSpans: walls(left, top, open) });

const HALL = cellRoom(0, 10, 20, (_, y) => y < FLOOR_TILE);
const SHAFT = cellRoom(1, 10, 21, (x, y) => (x === 8 && y < 10) || (x >= 8 && y === 9));
const SAVE = cellRoom(2, 11, 21, (x, y) => x < 12 && y === 9, true);
/* the shaft's hole in the hall's floor starts under the door */
const deepHall = cellRoom(0, 10, 20, (x, y) => y < FLOOR_TILE - 1 || (x === 8 && y === FLOOR_TILE));
const DEEP_DOOR = { ...DOOR, py: (FLOOR_TILE - 1) * TILE + 4 };

function castle(rooms: SotnParsedRoom[], entries = [DOOR]): Map<string, SotnParsedZone> {
    const zone = (id: string, own: SotnParsedRoom[], stageBins: Map<string, Uint8Array>): [string, SotnParsedZone] => [
        id,
        { spec: getSotnZone(id), stageBins, rooms: own, exits: [], relics: [] },
    ];
    const bin = stageOverlay({ room: [10, 20, 10, 20], entries });
    return new Map([
        zone('castle-entrance', rooms, new Map([[SOTN_TRAP_DOOR.stageDir, bin]])),
        zone('reverse-entrance', rooms.map(turned), new Map()),
        /* off the castle's map, over the same cells and all open: no way in to them */
        zone('nightmare', [room({ roomIndex: 9, left: 10, top: 20, right: 11, bottom: 21 })], new Map()),
    ]);
}

const sealedIn = (zones: ReadonlyMap<string, SotnParsedZone>, id: string): number[] =>
    (zones.get(id)?.rooms ?? []).filter(r => r.isSealed).map(r => r.roomIndex);

describe('SOTN-77: the rooms under the trap door that never opens', () => {
    it('are marked in both castles, the hall above and a zone off the map left alone', () => {
        const zones = markSealedRooms(castle([HALL, SHAFT, SAVE]));
        expect(sealedIn(zones, 'castle-entrance')).toEqual([1, 2]);
        expect(sealedIn(zones, 'reverse-entrance')).toEqual([1, 2]);
        expect(sealedIn(zones, 'nightmare')).toEqual([]);
        expect([...zones.keys()]).toEqual(['castle-entrance', 'reverse-entrance', 'nightmare']);
    });

    it("leaves the door's own room, though the shaft starts inside it", () => {
        expect(sealedIn(markSealedRooms(castle([deepHall, SHAFT, SAVE], [DEEP_DOOR])), 'castle-entrance')).toEqual([1, 2]);
    });

    it('stops on a door that stands open, one with nothing under it, one placed twice, and rooms with another way in', () => {
        const openFloor = cellRoom(0, 10, 20, (x, y) => y < FLOOR_TILE || x === 8);
        expect(() => markSealedRooms(castle([openFloor, SHAFT, SAVE]))).toThrow('stands open');
        expect(() => markSealedRooms(castle([HALL]))).toThrow('nothing lies behind');
        expect(() => markSealedRooms(castle([HALL, SHAFT, SAVE], [DOOR, DOOR]))).toThrow('places 2 trap doors');
        const holed = cellRoom(0, 10, 20, (x, y) => y < FLOOR_TILE || x === 11);
        const wide = cellRoom(1, 10, 21, (_, y) => y < 10);
        expect(() => markSealedRooms(castle([holed, wide, SAVE]))).toThrow('another way in');
    });

    const cell = (tileX: number, tileY: number, kind: 1 | 4 = 1) => ({ tileX, tileY, kind, openTop: true, openBottom: true, openLeft: true, openRight: true });
    const drawn = [cell(10, 20), cell(10, 21), cell(11, 21, 4)];

    it('have no row in the rooms list and no pin on either map, and neither map marks them unexplored', () => {
        const count = (zones: ReadonlyMap<string, SotnParsedZone>) => {
            const all = [...zones.values()];
            const overview = buildSotnCastleOverview(drawn, false, [], all);
            const entrance = zones.get('castle-entrance');
            if (!entrance) throw new Error('no entrance');
            const local = buildSotnZoneMap(entrance, overview, NOTHING_PLACED);
            const pins = (local.location.map?.layers ?? []).flatMap(l => l.landmarks.map(p => p.id)).filter(id => /save|unexplored/.test(id));
            return { rows: sotnRoomsFile(all, drawn, []).rooms.map(r => r.id), pins, toExplore: Object.keys(overview.exploredWhen), secret: Object.keys(overview.secretWhen) };
        };
        const cells = ['n10_20', 'n10_21', 'n11_21'];
        const asParsed = count(castle([HALL, SHAFT, SAVE]));
        expect(asParsed.rows).toEqual(cells);
        expect(asParsed.pins).toHaveLength(5);
        expect(count(markSealedRooms(castle([HALL, SHAFT, SAVE])))).toEqual({
            rows: ['n10_20'],
            pins: ['unexplored_castle-entrance_r0'],
            toExplore: ['n10_20'],
            secret: ['n10_21', 'n11_21'],
        });
    });

    it.skipIf(!SOTN_ROM_PATH)("leave each castle's map the 942 rooms the game counts the first by, from the retail disc", () => {
        const read = openSotnDiscFiles(SOTN_ROM_PATH ?? '');
        const zones = [...markSealedRooms(parseAllSotnZones(openSotnDisc(SOTN_ROM_PATH ?? ''), read('DRA.BIN'))).values()];
        for (const inverted of [false, true]) {
            const map = parseSotnCastleBlueprint(read('F_MAP.BIN'), inverted);
            const sealed = zones.filter(z => z.spec.inverted === inverted).flatMap(z => z.rooms.filter(r => r.isSealed));
            const cells = new Set(roomCells(sealed, inverted).map(castleCellId));
            const onMap = map.filter(c => cells.has(castleCellId({ ...c, inverted })));
            expect(onMap).toHaveLength(cells.size);
            expect(map.length - onMap.length).toBe(SOTN_FIRST_CASTLE_ROOMS);
            /* one of them a save room */
            expect(sealed.filter(r => r.isSaveRoom)).toHaveLength(1);
        }
    }, 60_000);
});

describe("SOTN-91: the rooms no castle's map has", () => {
    const mapCell = (tileX: number, tileY: number) => ({ tileX, tileY, kind: 1 as const, openTop: true, openBottom: true, openLeft: true, openRight: true });
    const layoutAt = (left: number, top: number): SotnLayerRef => ({
        layoutOff: 0,
        tileDefOff: 0,
        left,
        top,
        right: left,
        bottom: top,
        params: 0,
        zPriority: 0,
        flags: 0,
    });
    const zoneOf = (id: string, rooms: SotnParsedRoom[]): SotnParsedZone => ({ spec: getSotnZone(id), stageBins: new Map(), rooms, exits: [], relics: [] });
    const at = (roomIndex: number, left: number, stageDir: string, layout = layoutAt(left, 30)) =>
        room({ roomIndex, stageDir, left, right: left, top: 30, bottom: 30, fg: layout });

    it('are nobody’s to enter, but for the road Alucard comes in by', () => {
        const rooms = [
            at(0, 10, 'NP3'),
            at(1, 20, 'NP3'),
            at(2, 30, SOTN_ARRIVAL_STAGE),
            /* the road's end: its layout is the road's own, over again */
            at(3, 31, SOTN_ARRIVAL_STAGE, layoutAt(30, 30)),
        ];
        const marked = markOffMapRooms(
            new Map([
                ['castle-entrance', zoneOf('castle-entrance', rooms)],
                ['reverse-entrance', zoneOf('reverse-entrance', [at(0, 10, 'RNO3'), at(1, 40, 'RNO3')])],
                ['nightmare', zoneOf('nightmare', [at(0, 50, 'DRE')])],
            ]),
            { normal: [mapCell(10, 30)], inverted: [mapCell(40, 30)] },
        );
        const marks = (id: string) => (marked.get(id)?.rooms ?? []).map(r => [r.isOffMap, r.isSealed]);
        expect(marks('castle-entrance')).toEqual([[false, false], [true, true], [true, false], [true, true]]);
        /* each castle by its own map */
        expect(marks('reverse-entrance')).toEqual([[true, true], [false, false]]);
        expect(marks('nightmare')).toEqual([[false, false]]);
    });

    it.skipIf(!SOTN_ROM_PATH)('are, on the retail disc, the road to the castle, the last arena and six nobody can enter', () => {
        const read = openSotnDiscFiles(SOTN_ROM_PATH ?? '');
        const marked = markOffMapRooms(markSealedRooms(parseAllSotnZones(openSotnDisc(SOTN_ROM_PATH ?? ''), read('DRA.BIN'))), {
            normal: parseSotnCastleBlueprint(read('F_MAP.BIN'), false),
            inverted: parseSotnCastleBlueprint(read('F_MAP.BIN'), true),
        });
        const rooms = [...marked.values()].flatMap(z => z.rooms.map(r => ({ id: z.spec.id, ...r })));
        const road = rooms.filter(r => r.isOffMap && !r.isSealed);
        expect(road.map(r => [r.id, r.stageDir])).toEqual([['castle-entrance', SOTN_ARRIVAL_STAGE]]);
        const off = rooms.filter(r => r.isOffMap && r.isSealed).map(r => r.id);
        expect(off.sort()).toEqual([
            'castle-entrance',
            'castle-entrance',
            'center-cube',
            'reverse-center',
            'reverse-entrance',
            'reverse-entrance',
            'reverse-entrance',
        ]);
        /* the last fight's overlay lists that zone's off-map room as its own: its arena (`SOTN_LAST_ARENA`) */
        const arena = rooms.filter(r => r.isOffMap && r.id === SOTN_LAST_ARENA.zoneId);
        const fight = readSotnRoomHeaders(read('BOSS/RBO6/RBO6.BIN'), 'RBO6');
        expect(arena).toHaveLength(1);
        expect(fight.filter(r => r.left === arena[0]?.left && r.top === arena[0]?.top)).toHaveLength(1);
        /* no two rooms of a zone under one id, or one's cells would decide whether the other is drawn */
        for (const zone of marked.values()) {
            const ids = zone.rooms.map(r => roomTag(zone, r));
            expect(new Set(ids).size, zone.spec.id).toBe(ids.length);
        }
    }, 60_000);
});
