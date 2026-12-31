import { evaluate, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { MGS_FLIGHT, MGS_TOWER, MGS_TOWER_STAGES, mgsFlightAt, mgsFlightNumber, mgsTowerParts } from '../places.js';
import { mgsFlightCell, mgsFlightsDrawn, mgsOnFlight, mgsStacked, mgsStackedLines } from './tower-map.js';

const on = (flight: number): GameState => ({ phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'tower_a', position: null, objectives: {}, flags: {}, counters: { [MGS_FLIGHT]: flight } });
const isMet = (when: Condition | undefined, flight: number): boolean => when !== undefined && evaluate(when, on(flight)) === 'met';
const FLIGHTS = [102, 103, 104];

describe('Metal Gear Solid: a tower’s stairs on the Map', () => {
    it('MGS-07: shows the flight he is on, one at a time, and the lowest while he is on none of them', () => {
        const shownAt = (flight: number): string[] => Object.entries(mgsFlightsDrawn(FLIGHTS)).filter(([, when]) => isMet(when, flight)).map(([cell]) => cell);
        expect([102, 103, 104, 0, 130, 203].map(shownAt)).toEqual([102, 103, 104, 102, 102, 102].map(flight => [mgsFlightCell(flight)]));
    });

    it('MGS-07: puts a pin on its own flight only, and keeps when it isn’t there at all', () => {
        const pin = { id: 'a', label: 'Ration', world: [0, 0, 0] as [number, number, number] };
        const bare = mgsOnFlight(pin, 103, FLIGHTS);
        expect([isMet(bare.hiddenWhen, 103), isMet(bare.hiddenWhen, 104)]).toEqual([false, true]);
        const gone = mgsOnFlight({ ...pin, hiddenWhen: { counter: MGS_FLIGHT, gte: 100 } }, 103, FLIGHTS);
        expect(isMet(gone.hiddenWhen, 103)).toBe(true);
    });

    it('MGS-07: has a handful of parts a tower, from its foot to its top, and each tower’s flights apart', () => {
        for (const stage of MGS_TOWER_STAGES) {
            const firsts = mgsTowerParts(stage).map(part => part.first);
            expect(firsts.length).toBeLessThanOrEqual(6);
            expect(firsts).toEqual([...firsts].sort((a, b) => a - b));
        }
        expect(new Set(MGS_TOWER_STAGES.map(stage => mgsFlightNumber(stage, 3))).size).toBe(MGS_TOWER_STAGES.length);
        expect([MGS_TOWER.lowMm - 5000, MGS_TOWER.lowMm, MGS_TOWER.lowMm + 3 * MGS_TOWER.flightMm].map(mm => mgsFlightAt(mm / 1000))).toEqual([0, 0, 3]);
    });

    it('MGS-07: lays the flights into one floor, each face, picture and line with its own', () => {
        const tile = (picture: number) => ({ picture, isLid: false, isSeeThrough: false, left: 0, top: 0, right: 1, bottom: 1 });
        const drawn = (picture: number) => ({ faces: { count: 1, at: new Float32Array(12).fill(picture), uv: new Float32Array(8), tile: Uint16Array.of(0), square: Uint16Array.of(0), tiles: [tile(picture)] }, picture: () => null });
        const { faces } = mgsStacked([drawn(7), drawn(8)]);
        expect([faces.count, [...faces.tile], [...faces.square], faces.tiles.map(t => t.picture), faces.at[12]]).toEqual([2, [0, 1], [0, 1], [7, 8], 8]);
        const line = (path: string) => ({ width: 1, height: 1, layers: [{ stroke: '#fff', strokeWidth: 1, paths: [path] }] });
        const lines = mgsStackedLines([{ cell: 'flight_1', drawing: line('M0 0L1 1') }, { cell: 'flight_2', drawing: line('M1 1L2 2') }], { width: 5, height: 6 });
        expect(lines.layers.map(layer => [layer.cells, layer.paths])).toEqual([[['flight_1'], ['M0 0L1 1']], [['flight_2'], ['M1 1L2 2']]]);
    });
});
