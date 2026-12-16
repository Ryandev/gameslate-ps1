import { describe, expect, it } from 'vitest';
import { castleMapCellBits, cellOnGameMap, parseRoomHeaders, roomsExploredHere } from './castle-map.js';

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
        expect(roomsExploredHere(map, rooms, false)).toEqual({ explored: 2, total: 4 });
        expect(roomsExploredHere(map, rooms, true)).toEqual({ explored: 0, total: 4 });
        expect(() => roomsExploredHere(map.slice(0, 16), rooms, false)).toThrow(RangeError);
    });

    it('reads room headers to their end, skipping load zones', () => {
        const list = Uint8Array.from([1, 2, 3, 4, 0, 0, 0, 0, 5, 5, 5, 5, 0, 0xff, 0, 0, 0x40]);
        expect(parseRoomHeaders(list)).toEqual([{ left: 1, top: 2, right: 3, bottom: 4 }]);
        expect(() => parseRoomHeaders(list.slice(0, 16))).toThrow(/no end/);
    });
});
