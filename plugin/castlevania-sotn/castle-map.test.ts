import { describe, expect, it } from 'vitest';
import { castleMapCellBits, cellOnGameMap, parseRoomHeaders, roomsExploredHere } from './castle-map.js';

/** A castle blueprint (`F_MAP.BIN`) with these cells' middles lit. */
function blueprintOf(cells: ReadonlyArray<readonly [number, number]>): Uint8Array {
    const blueprint = new Uint8Array(0x8000);
    for (const [x, y] of cells) blueprint[(y * 4 + 2) * 128 + x * 2 + 1] = 0x01;
    return blueprint;
}

describe('SOTN-12: the game’s own map memory', () => {
    it.each([
        /* sotn-decomp `func_800F2014`: (x >> 2) + y * 16, the pair at (3 - (x & 3)) * 2 */
        [0, 0, false, 0, 6],
        [3, 0, false, 0, 0],
        [4, 0, false, 1, 6],
        [2, 38, false, 608, 2],
        [63, 63, false, 1023, 0],
        [2, 38, true, 0x400 + 608, 2],
    ])('cell (%i, %i), second castle %s, is byte %i at shift %i', (tileX, tileY, inverted, index, shift) =>
        expect(castleMapCellBits({ tileX, tileY, inverted })).toEqual({ index, shift }),
    );

    it('throws outside the 64x64 grid', () => {
        expect(() => castleMapCellBits({ tileX: 64, tileY: 0, inverted: false })).toThrow(RangeError);
        expect(() => castleMapCellBits({ tileX: 0, tileY: -1, inverted: false })).toThrow(RangeError);
    });

    it('a cell is on the game’s map when entered or shown by the bought map', () =>
        expect(cellOnGameMap({ tileX: 2, tileY: 38, inverted: false })).toEqual({
            bit: { set: 'castleMap', index: 608, mask: 0b1100 },
        }));

    it('counts entered cells only, each once, over every room', () => {
        const map = Array.from({ length: 0x800 }, () => 0);
        map[608] = 0b0101 | 0b10_0000; // (2,38), (3,38) entered; (1,38) only on the bought map
        const rooms = [
            { left: 1, top: 38, right: 3, bottom: 38 },
            { left: 3, top: 38, right: 4, bottom: 38 },
        ];
        const blueprint = blueprintOf([[1, 38], [2, 38], [3, 38], [4, 38]]);
        const first = { inverted: false, sealedCells: 0 };
        expect(roomsExploredHere({ castleMap: map, blueprint }, rooms, first)).toEqual({ explored: 2, total: 4 });
        expect(() => roomsExploredHere({ castleMap: map.slice(0, 16), blueprint }, rooms, first)).toThrow(RangeError);
        expect(() => roomsExploredHere({ castleMap: map, blueprint: blueprint.slice(0, 16) }, rooms, first)).toThrow(RangeError);
    });

    it('SOTN-97: counts only what a player can enter: the squares the castle’s own map has, less the sealed', () => {
        const castleMap = Array.from({ length: 0x800 }, () => 0);
        const rooms = [{ left: 1, top: 38, right: 4, bottom: 39 }];
        for (const [inverted, half] of [[false, 0], [true, 0x400]] as const) {
            const at = (x: number, y: number): [number, number] => (inverted ? [63 - x, 63 - y] : [x, y]);
            const blueprint = blueprintOf([at(2, 38), at(3, 38), at(4, 39)]);
            /* (1, 38), in rock, entered by a glitch: neither explored nor in the total */
            const entered = castleMap.map((byte, i) => (i === half + 608 ? 0b0101 | 0b01_0000 : byte));
            const game = { castleMap: entered, blueprint };
            expect(roomsExploredHere(game, rooms, { inverted, sealedCells: 0 })).toEqual({ explored: 2, total: 3 });
            expect(roomsExploredHere(game, rooms, { inverted, sealedCells: 1 })).toEqual({ explored: 2, total: 2 });
        }
    });

    it('reads room headers to their end, skipping load zones', () => {
        const list = Uint8Array.from([1, 2, 3, 4, 0, 0, 0, 0, 5, 5, 5, 5, 0, 0xff, 0, 0, 0x40]);
        expect(parseRoomHeaders(list)).toEqual([{ left: 1, top: 2, right: 3, bottom: 4 }]);
        expect(() => parseRoomHeaders(list.slice(0, 16))).toThrow(/no end/);
    });
});
