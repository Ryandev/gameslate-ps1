import { decodeHeights, isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { heightAt } from '../height-shading.js';
import { fieldOf } from './battlefield.fixtures.js';
import { battlefieldEdges, battlefieldGround } from './ground.js';
import { buildFftBattleLocationMap, FFT_MAP_COLOURS, fftTacticalGridToDrawing } from './map.js';
import { FFT_STEP_UNITS } from './units.js';

const cornersOf = (slope: number) => fieldOf(1, [{ height: 4, rise: 2, slope }]).tiles[0]?.floors[0]?.corners;
/** The ground's heights in the middle of a one-tile field, in steps. */
const middle = (grid: ReturnType<typeof fieldOf>): number[] => [
    ...new Set(battlefieldGround(grid).map(t => heightAt(t, 50, 50)).filter(h => h !== null).map(h => Math.round((h / FFT_STEP_UNITS) * 100) / 100)),
];

describe("a battlefield's heights", () => {
    it('FFT-23: a slope rises to the side or the corner the game says', () => {
        const [low, up] = [4, 6];
        /* south west, south east, north east, north west */
        const slopes: ReadonlyArray<readonly [string, number, readonly number[]]> = [
            ['flat', 0x00, [low, low, low, low]],
            ['up to the east', 0x52, [low, up, up, low]],
            ['up to the west', 0x58, [up, low, low, up]],
            ['up to the south', 0x25, [up, up, low, low]],
            ['up to the north', 0x85, [low, low, up, up]],
            ['one corner up, south east', 0x11, [low, up, low, low]],
            ['one corner up, north west', 0x44, [low, low, low, up]],
            ['one corner down, north west', 0x66, [up, up, up, low]],
            ['one corner down, south west', 0x96, [low, up, up, up]],
        ];
        for (const [name, slope, corners] of slopes) expect(cornersOf(slope), name).toEqual(corners);
    });

    it('FFT-23: its middle is as high as the number the game shows, which is where a unit stands', () => {
        for (const slope of [0x52, 0x85, 0x11, 0x44, 0x66, 0x96]) expect(middle(fieldOf(1, [{ height: 4, rise: 3, slope }])), slope.toString(16)).toEqual([5.5]);
    });

    it('FFT-23: a bridge and the ground under it are both there; ground no unit can be on is not', () => {
        expect(middle(fieldOf(1, [{ height: 2, over: { height: 9 } }]))).toEqual([2, 9]);
        expect(middle(fieldOf(1, [{ height: 2, blocked: true, over: { height: 9 } }]))).toEqual([9]);
        expect(middle(fieldOf(1, [{ height: 2, blocked: true }]))).toEqual([]);
    });

    it('FFT-23: a line where two tiles are a step apart, once; none where a slope runs on, or for half a step', () => {
        const drops = (a: Parameters<typeof fieldOf>[1]) => battlefieldEdges(fieldOf(2, a)).drops.map(d => d.steps);
        expect(drops([{ height: 1 }, { height: 6 }])).toEqual([5]);
        expect(drops([{ height: 6 }, { height: 1 }])).toEqual([5]);
        expect(drops([{ height: 1, rise: 2, slope: 0x52 }, { height: 3 }])).toEqual([]);
        expect(drops([{ height: 1, rise: 1, slope: 0x52 }, { height: 1, rise: 1, slope: 0x58 }])).toEqual([]);
        expect(drops([{ height: 1 }, { height: 1, over: { height: 5 } }])).toEqual([4]);
        const { ends, drops: toBlocked } = battlefieldEdges(fieldOf(2, [{ height: 1 }, { height: 9, blocked: true }]));
        expect(toBlocked).toEqual([]);
        expect(ends).toHaveLength(4);
    });

    it('FFT-23: the outline hands the heights over, with water, what is blocked, and the lines drawn over the shaded ground', () => {
        const { drawing } = fftTacticalGridToDrawing(fieldOf(2, [{ height: 1 }, { height: 6, depth: 2 }, { height: 3 }, { height: 9, blocked: true }]));
        expect(isValidAssetOutput({ kind: 'floorplan', id: 'field', drawing })).toBe(true);
        const { triangles } = decodeHeights(drawing.heights?.data ?? new Uint8Array());
        expect(new Set([...triangles].filter((_, i) => i % 3 === 2).map(h => Math.round(h / FFT_STEP_UNITS)))).toEqual(new Set([1, 6, 3]));
        const over = drawing.layers.filter(l => !('ground' in l && l.ground) && !('walls' in l && l.walls));
        /* the tile grid is a fill too: the app's Hybrid draws every stroke at full strength, and only the drops are to show there */
        expect(over.filter(l => 'fill' in l && l.fill)).toHaveLength(3);
        expect(drawing.layers.some(l => 'stroke' in l && l.stroke === FFT_MAP_COLOURS.gridLine)).toBe(false);
        expect(drawing.layers.some(l => 'walls' in l && l.walls)).toBe(true);
    });

    it('HEIGHT-07: a pin is as high as the ground it is on', () => {
        const pin = { id: 'm1_hidden_0', label: 'Hidden item', kind: 'poi', world: [150, 0, 50] } as const;
        const { location } = buildFftBattleLocationMap({ id: 'x', name: 'X' }, [fieldOf(2, [{ height: 1 }, { height: 6 }])], new Map([[1, [{ ...pin, world: [150, 0, 50] }]]]));
        const placed = location.map?.layers[0]?.landmarks.find(l => l.id === pin.id);
        expect(placed?.world[1]).toBeCloseTo(6 * FFT_STEP_UNITS, 5);
    });
});
