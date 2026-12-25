import { describe, expect, it } from 'vitest';
import { castleMapCellBits, cellOnGameMap, parseRoomHeaders, roomsExploredHere } from './castle-map.js';

/** A castle blueprint (`F_MAP.BIN`) with these cells lit, each open to the cells given beside it but where `walls` has it. */
function blueprintOf(cells: ReadonlyArray<readonly [number, number]>, walls: ReadonlyArray<readonly [number, number]> = []): Uint8Array {
    const blueprint = new Uint8Array(0x8000);
    const has = (list: ReadonlyArray<readonly [number, number]>, x: number, y: number) => list.some(c => c[0] === x && c[1] === y);
    for (const [x, y] of cells) {
        blueprint[(y * 4 + 2) * 128 + x * 2 + 1] = 0x01;
        if (has(walls, x, y)) continue;
        if (has(cells, x - 1, y) && !has(walls, x - 1, y)) blueprint[(y * 4 + 2) * 128 + x * 2] = 0x01;
        if (has(cells, x, y - 1) && !has(walls, x, y - 1)) blueprint[y * 4 * 128 + x * 2 + 1] = 0x01;
    }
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
        const list = {
            rooms: [
                { left: 1, top: 38, right: 3, bottom: 38 },
                { left: 3, top: 38, right: 4, bottom: 38 },
            ],
            waysOut: [],
        };
        const blueprint = blueprintOf([[1, 38], [2, 38], [3, 38], [4, 38]]);
        const first = { inverted: false, sealedCells: 0 };
        expect(roomsExploredHere({ castleMap: map, blueprint }, list, first)).toEqual({ explored: 2, total: 4 });
        expect(() => roomsExploredHere({ castleMap: map.slice(0, 16), blueprint }, list, first)).toThrow(RangeError);
        expect(() => roomsExploredHere({ castleMap: map, blueprint: blueprint.slice(0, 16) }, list, first)).toThrow(RangeError);
    });

    it('SOTN-97: counts only what a player can enter: the squares the castle’s own map has, less the sealed', () => {
        const castleMap = Array.from({ length: 0x800 }, () => 0);
        const list = { rooms: [{ left: 1, top: 38, right: 4, bottom: 39 }], waysOut: [] };
        for (const [inverted, half] of [[false, 0], [true, 0x400]] as const) {
            const at = (x: number, y: number): [number, number] => (inverted ? [63 - x, 63 - y] : [x, y]);
            const blueprint = blueprintOf([at(2, 38), at(3, 38), at(3, 39)]);
            /* (1, 38), in rock, entered by a glitch: neither explored nor in the total */
            const entered = castleMap.map((byte, i) => (i === half + 608 ? 0b0101 | 0b01_0000 : byte));
            const game = { castleMap: entered, blueprint };
            expect(roomsExploredHere(game, list, { inverted, sealedCells: 0 })).toEqual({ explored: 2, total: 3 });
            expect(roomsExploredHere(game, list, { inverted, sealedCells: 1 })).toEqual({ explored: 2, total: 2 });
        }
    });

    it('SOTN-97: leaves a neighbour what is the neighbour’s: a corner open to it and not to the room, a passage it counts', () => {
        const all = Array.from({ length: 0x800 }, () => 0xff);
        for (const inverted of [false, true]) {
            const at = (x: number, y: number): [number, number] => (inverted ? [63 - x, 63 - y] : [x, y]);
            const options = { inverted, sealedCells: 0 };
            const count = (blueprint: Uint8Array, list: Parameters<typeof roomsExploredHere>[1]) =>
                roomsExploredHere({ castleMap: all, blueprint }, list, options);
            const room = { left: 10, top: 10, right: 12, bottom: 11 };
            const cells = [at(10, 10), at(11, 10), at(10, 11), at(12, 11)];
            const list = { rooms: [room], waysOut: [] };
            /* (12, 11) touches none of the others: a secret part of the room, open to nothing else */
            expect(count(blueprintOf(cells), list)).toEqual({ explored: 4, total: 4 });
            /* open to (13, 11) in the next stage: a corner of that stage's room */
            expect(count(blueprintOf([...cells, at(13, 11)]), list)).toEqual({ explored: 3, total: 3 });
            /* a wall between the two: no longer */
            expect(count(blueprintOf([...cells, at(13, 11)], [at(13, 11)]), list)).toEqual({ explored: 4, total: 4 });
            /* one passage, as each of its two areas lists it: one of them counts it */
            const passage = { left: 20, top: 5, right: 20, bottom: 5 };
            const beside = (left: number) => ({ rooms: [passage], waysOut: [{ ...passage, left, right: left }] });
            const [mine, theirs] = inverted ? [19, 21] : [21, 19];
            expect(count(blueprintOf([at(20, 5)]), beside(mine)).total).toBe(1);
            expect(count(blueprintOf([at(20, 5)]), beside(theirs)).total).toBe(0);
        }
    });

    it('reads room headers to their end, its load zones the ways out', () => {
        const list = Uint8Array.from([1, 2, 3, 4, 0, 0, 0, 0, 5, 5, 5, 5, 0, 0xff, 0, 0, 0x40]);
        expect(parseRoomHeaders(list)).toEqual({
            rooms: [{ left: 1, top: 2, right: 3, bottom: 4 }],
            waysOut: [{ left: 5, top: 5, right: 5, bottom: 5 }],
        });
        expect(() => parseRoomHeaders(list.slice(0, 16))).toThrow(/no end/);
    });
});
