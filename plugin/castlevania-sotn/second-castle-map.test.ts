import { evaluate, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_DRA_SECOND_CASTLE_PAINT } from './addresses.js';
import { castleCellId, castleMapCellBits, roomCells, roomsExploredHere, SOTN_CASTLE_MAP_SET } from './castle-map.js';
import { openSotnDisc, openSotnDiscFiles } from './disc.fixtures.js';
import { readSotnRoomHeaders } from './layout.js';
import { buildSotnZoneMap, onCastleMap } from './map.js';
import { NOTHING_PLACED } from './npcs.fixtures.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { markOffMapRooms, markSealedRooms } from './sealed-rooms.js';
import { readPaintedSquares, secondCastleBlueprint } from './second-castle-map.js';
import { parseAllSotnZones, parseSotnCastleBlueprint } from './stage.js';
import { sealedCellsOf, SOTN_BOTH_CASTLES_ROOMS } from './story.js';

const SOTN_ROM_PATH = process.env.SOTN_ROM;
const JR_RA = 0x03e00008;
const CALL = 0x0c03c655;

/** A `DRA.BIN` holding these instructions where the painting is. */
function draOf(words: readonly number[]): Uint8Array {
    const dra = new Uint8Array(SOTN_DRA_SECOND_CASTLE_PAINT.codeOff + 0x200);
    const view = new DataView(dra.buffer);
    words.forEach((w, i) => view.setUint32(SOTN_DRA_SECOND_CASTLE_PAINT.codeOff + i * 4, w, true));
    return dra;
}
const paint = (x: number, y: number, style: number) => [
    0x34040000 | x,
    0x34050000 | y,
    CALL,
    style === 0 ? 0x00003021 : 0x34060000 | style,
];

describe('SOTN-97: the second castle’s own map', () => {
    it('has the squares the game paints on, each with the walls it gives them', () => {
        const dra = draOf([...paint(10, 20, 0), ...paint(12, 20, 1), ...paint(30, 20, 2), JR_RA]);
        expect(readPaintedSquares(dra)).toEqual([
            { x: 10, y: 20, style: 0 },
            { x: 12, y: 20, style: 1 },
            { x: 30, y: 20, style: 2 },
        ]);
        const fmap = new Uint8Array(0x8000);
        const painted = secondCastleBlueprint(fmap, dra);
        expect(fmap.every(b => b === 0)).toBe(true);
        expect(parseSotnCastleBlueprint(painted, false)).toMatchObject([
            { tileX: 10, tileY: 20, openLeft: true, openRight: false },
            { tileX: 12, tileY: 20, openLeft: false, openRight: false },
            { tileX: 30, tileY: 20, openLeft: true, openRight: true },
        ]);
    });

    it('fails code that isn’t the painting', () => {
        expect(() => readPaintedSquares(draOf([JR_RA]))).toThrow('paints nothing');
        expect(() => readPaintedSquares(draOf([]))).toThrow('no end');
        expect(() => readPaintedSquares(draOf([...paint(10, 200, 0), JR_RA]))).toThrow('paints 10,200');
    });

    it.skipIf(!SOTN_ROM_PATH)('gives each area the total its rooms on the disc have, and both castles the game’s highest count', () => {
        const read = openSotnDiscFiles(SOTN_ROM_PATH ?? '');
        const second = secondCastleBlueprint(read('F_MAP.BIN'), read('DRA.BIN'));
        const maps = { normal: parseSotnCastleBlueprint(read('F_MAP.BIN'), false), inverted: parseSotnCastleBlueprint(second, true) };
        const zones = markOffMapRooms(markSealedRooms(parseAllSotnZones(openSotnDisc(SOTN_ROM_PATH ?? ''), read('DRA.BIN'))), maps);
        const enterable = new Set<string>();
        for (const zone of zones.values()) {
            if (!onCastleMap(zone)) continue;
            const { inverted, id, stageDir } = zone.spec;
            const onMap = new Set((inverted ? maps.inverted : maps.normal).map(c => castleCellId({ ...c, inverted })));
            const rooms = zone.rooms.filter(r => r.stageDir === stageDir);
            const sealed = new Set(roomCells(rooms.filter(r => r.isSealed), inverted).map(castleCellId));
            const cells = roomCells(rooms, inverted).map(castleCellId).filter(c => onMap.has(c) && !sealed.has(c));
            for (const cell of cells) enterable.add(cell);
            /* as the source counts it live: the stage's room list, the castle's map in memory */
            const live = roomsExploredHere(
                { castleMap: Array.from({ length: 0x800 }, () => 0), blueprint: inverted ? second : read('F_MAP.BIN') },
                /* 0xff: a load zone, no room */
                readSotnRoomHeaders(read(`ST/${stageDir}/${stageDir}.BIN`), stageDir).filter(r => r.tilesetId !== 0xff),
                { inverted, sealedCells: sealedCellsOf(id) },
            );
            expect(live, id).toEqual({ explored: 0, total: cells.length });
        }
        expect(enterable.size).toBe(SOTN_BOTH_CASTLES_ROOMS);

        /* a player who has been in all of them has no Rooms Not Explored pin left, and one who hasn't has some */
        const castleMap = Array.from({ length: 0x800 }, () => 0);
        const stateWith = (map: readonly number[]): GameState => ({
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'castle-entrance',
            position: null,
            inventory: [],
            objectives: {},
            flags: {},
            flagSets: { [SOTN_CASTLE_MAP_SET]: [...map] },
        });
        const fresh = stateWith(castleMap);
        for (const id of enterable) {
            const [tileX = 0, tileY = 0] = id.slice(1).split('_').map(Number);
            const { index, shift } = castleMapCellBits({ tileX, tileY, inverted: id.startsWith('i') });
            castleMap[index] = (castleMap[index] ?? 0) | (1 << shift);
        }
        const finished = stateWith(castleMap);
        for (const zone of zones.values()) {
            const pins = (buildSotnZoneMap(zone, undefined, NOTHING_PLACED).location.map?.layers[0]?.landmarks ?? [])
                .filter(p => p.category === PIN_CATEGORIES.unexplored);
            const left = (state: GameState) => pins.filter(p => p.hiddenWhen && evaluate(p.hiddenWhen, state) !== 'met').map(p => p.id);
            expect(left(finished), zone.spec.id).toEqual([]);
            expect(left(fresh).length > 0, zone.spec.id).toBe(onCastleMap(zone));
        }
    }, 60_000);
});
