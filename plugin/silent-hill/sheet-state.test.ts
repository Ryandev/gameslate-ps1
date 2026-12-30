import { guardNotNull, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedShConsole, type Console } from './console.fixtures.js';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_MAP_FILE_BASE } from './map-tables.js';
import { LOADS_ROOM, madeUpMap, type MadePoint } from './maps.fixtures.js';
import { SH_MENUS_ID } from './places.js';
import { shSheetReader, shSquareKeeper, type ShSheets } from './sheet-state.js';

const TOWN = CONSTANTS.MapIdx_MAP2_S00;
const YARD = { x: 2, z: 7 };
/** The town's file, with a door from the first streets into the yard. */
const townFile = (from: MadePoint): Uint8Array => madeUpMap([from, { x: 90, z: 300 }], [{ state: LOADS_ROOM, point: 0, param: 1 }]);
const placerOf = (read: ShSheets | null) => {
    guardNotNull(read, 'the program is read');
    const { placer } = read;
    guardNotNull(placer, 'the town is drawn from the world');
    return placer;
};
/** The console's memory, and the length of each read of it since the last look. */
function watched({ memory }: Pick<Console, 'memory'>) {
    const lengths: number[] = [];
    const read: typeof memory.read = (address, length) => {
        lengths.push(length);
        return memory.read(address, length);
    };
    return { memory: { ...memory, read }, taken: () => lengths.splice(0) };
}

describe('what the loaded map says of its squares', () => {
    it('SH1-28: reads the file of the map he is in once, and again when another is loaded over it', () => {
        const psx = seedShConsole();
        psx.writeBytes(SH_MAP_FILE_BASE, townFile({ x: 10, z: 20 }));
        const { memory, taken } = watched(psx);
        const read = shSheetReader(memory);
        expect(placerOf(read(TOWN))(YARD)).toMatchObject({ x: -80, z: -280, isByDoor: true });
        const first = taken();
        expect(placerOf(read(TOWN))(YARD)).toMatchObject({ x: -80 });
        const again = taken();
        /* only enough to see it is the same file */
        expect([again.length, Math.max(...again)]).toEqual([1, 0x40]);
        expect(Math.max(...first)).toBeGreaterThan(181_248);
        /* the opening is in the same world, and has a file of its own */
        psx.writeBytes(SH_MAP_FILE_BASE, madeUpMap([], []));
        expect(placerOf(read(CONSTANTS.MapIdx_MAP0_S00))(YARD)).toBeNull();
        expect(Math.max(...taken())).toBe(Math.max(...first));
    });

    it('SH1-28: asks nothing of a file that is still loading, or of a map without a paper map', () => {
        const { memory, taken } = watched(seedShConsole());
        const read = shSheetReader(memory);
        guardNotNull(read(TOWN), 'the program is read');
        taken();
        expect(read(null)?.placer).toBeNull();
        /* the park lies as on the disc, and each room of Nowhere is in the middle by itself */
        expect(placerOf(read(CONSTANTS.MapIdx_MAP6_S04))({ x: 1, z: 2 })).toMatchObject({ x: 0, z: 0, quarters: 0 });
        expect(placerOf(read(CONSTANTS.MapIdx_MAP7_S00))({ x: 1, z: -2 })).toMatchObject({ x: -60, z: 60, quarters: 0 });
        expect(taken()).toEqual([]);
    });

    it('SH1-03: gives nothing when the file can’t be read, and has it when it can', () => {
        const { memory } = seedShConsole();
        let isOut = true;
        const read = shSheetReader({ ...memory, read: (address, length) => (isOut && address === BigInt(SH_MAP_FILE_BASE) ? null : memory.read(address, length)) });
        expect(read(TOWN)).toBeNull();
        isOut = false;
        expect(read(TOWN)?.placer).toBeTruthy();
    });
});

describe('the square the Map shows', () => {
    const state = (flags: Record<string, boolean>, more: Partial<GameState> = {}): GameState => ({
        phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'school', objectives: {}, counters: {}, flags,
        position: { x: 1, y: 0, z: 1, headingDeg: 0, roomId: 6 }, ...more,
    });
    const there = { in_school_1_1: true, on_sheet_6: true };

    it('SH1-30: is the last he was in while a door loads or a scene has him nowhere, and not in the menus', () => {
        const keep = shSquareKeeper();
        const nowhere = state({ sheet_6: true }, { position: null, phase: 'loading' });
        expect(keep(nowhere).flags).toEqual({ sheet_6: true });
        expect(keep(state({ ...there, houseKey: true })).flags).toEqual({ ...there, houseKey: true });
        expect(keep(nowhere).flags).toEqual({ ...there, sheet_6: true });
        expect(keep(state({}, { position: null, locationId: SH_MENUS_ID })).flags).toEqual({});
        /* once he is somewhere it is that alone */
        expect(keep(state({ in_school_1_2: true, on_sheet_7: true })).flags).toEqual({ in_school_1_2: true, on_sheet_7: true });
        expect(keep(nowhere).flags).toEqual({ in_school_1_2: true, on_sheet_7: true, sheet_6: true });
    });
});
