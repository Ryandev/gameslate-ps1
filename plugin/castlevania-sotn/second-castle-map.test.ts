import { evaluate, type GameState } from '@mabelguide/sdk';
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
import { parseAllSotnZones, parseSotnCastleBlueprint, roomTag } from './stage.js';
import { sotnRoomsFile } from './rooms.js';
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
        const list = sotnRoomsFile([...zones.values()], maps.normal, maps.inverted).rooms;
        const enterable = new Set(list.map(r => r.id));
        expect(enterable.size).toBe(list.length);
        expect(enterable.size).toBe(SOTN_BOTH_CASTLES_ROOMS);
        const mapWith = (ids: Iterable<string>): number[] => {
            const map = Array.from({ length: 0x800 }, () => 0);
            for (const id of ids) {
                const [tileX = 0, tileY = 0] = id.slice(1).split('_').map(Number);
                const { index, shift } = castleMapCellBits({ tileX, tileY, inverted: id.startsWith('i') });
                map[index] = (map[index] ?? 0) | (1 << shift);
            }
            return map;
        };
        for (const zone of zones.values()) {
            if (!onCastleMap(zone)) continue;
            const { inverted, id, stageDir } = zone.spec;
            const headers = readSotnRoomHeaders(read(`ST/${stageDir}/${stageDir}.BIN`), stageDir);
            /* as the source counts it live: the stage's room list, the castle's map in memory */
            const liveWith = (ids: Iterable<string>) =>
                roomsExploredHere(
                    { castleMap: mapWith(ids), blueprint: inverted ? second : read('F_MAP.BIN') },
                    /* 0xff: a load zone, no room */
                    { rooms: headers.filter(r => r.tilesetId !== 0xff), waysOut: headers.filter(r => r.tilesetId === 0xff) },
                    { inverted, sealedCells: sealedCellsOf(id) },
                );
            /* the very rooms the list gives the area: all of them entered is all of the count, and no other adds to it */
            const mine = list.filter(r => r.locationId === id).map(r => r.id);
            expect(liveWith(mine), id).toEqual({ explored: mine.length, total: mine.length });
            expect(liveWith([...enterable].filter(c => !mine.includes(c))), id).toEqual({ explored: 0, total: mine.length });
        }

        /* a player who has been in all of them has no Rooms Not Explored pin left, and one who hasn't has some */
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
        const fresh = stateWith(mapWith([]));
        const finished = stateWith(mapWith(enterable));
        for (const zone of zones.values()) {
            const pins = (buildSotnZoneMap(zone, undefined, NOTHING_PLACED).location.map?.layers[0]?.landmarks ?? [])
                .filter(p => p.category === PIN_CATEGORIES.unexplored);
            const left = (state: GameState) => pins.filter(p => p.hiddenWhen && evaluate(p.hiddenWhen, state) !== 'met').map(p => p.id);
            expect(left(finished), zone.spec.id).toEqual([]);
            expect(left(fresh).length > 0, zone.spec.id).toBe(onCastleMap(zone));
            if (!onCastleMap(zone)) continue;
            /* all but one square of its biggest room entered: that room's pin is still there */
            const squaresOf = (r: (typeof zone.rooms)[number]) =>
                roomCells([r], zone.spec.inverted).map(castleCellId).filter(c => enterable.has(c));
            const [biggest] = zone.rooms.filter(r => !r.isSealed && !r.isTransitionRoom).sort((a, b) => squaresOf(b).length - squaresOf(a).length);
            if (!biggest) throw new Error(`${zone.spec.id} has no room`);
            const [missed, ...entered] = squaresOf(biggest);
            /* the warp rooms alone are all of one square */
            expect(entered.length > 0, zone.spec.id).toBe(!zone.spec.id.endsWith('-warp'));
            const others = [...enterable].filter(c => c !== missed);
            expect(left(stateWith(mapWith(others))), zone.spec.id).toContain(`unexplored_${zone.spec.id}_${roomTag(zone, biggest)}`);
            /* the Clock Room's floor never opens for Richter, so nothing under it is his to find */
            const his = left({ ...fresh, flags: { richterGame: true } });
            expect(his.length > 0, zone.spec.id).toBe(zone.spec.id !== 'center-cube');
        }
    }, 60_000);
});
