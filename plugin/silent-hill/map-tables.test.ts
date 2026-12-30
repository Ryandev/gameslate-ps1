import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { readShMapEvents, readShMaps } from './map-tables.js';
import { LOADS_MAP, LOADS_ROOM, madeUpMap, type MadeEvent } from './maps.fixtures.js';
import { MADE_UP_SHEETS, madeUpDisc, madeUpFiles, programBytes } from './sheets/sheets.fixtures.js';

const POINTS = [{ x: 1.5, z: -2.25, sheet: 7, facing: 0x40 }, { x: -300, z: 40, sheet: 31, facing: 0x81 }];

/** A disc whose file 1995 + `map`, the first being the game's first map, is this one. */
const discWith = (map: number, contents: Uint8Array, name = 'MAP0_S01', folder = 9) => {
    const disc = openPsxDisc(madeUpDisc([...madeUpFiles(programBytes(MADE_UP_SHEETS)), { number: 1995 + map, folder, name, kind: 2, contents }]));
    if (!disc) throw new Error('the made-up disc opens');
    return disc;
};

describe('what the game’s maps say happens in them', () => {
    it('SH1-21: reads each event, what it needs and gives, and where it is', () => {
        const events = readShMapEvents(madeUpMap(POINTS, [
            { needs: 12, sets: 345, point: 1, item: 77 },
            { trigger: 0, sets: 3, point: 1 },
            { state: LOADS_MAP, toMap: 42, param: 1, point: 0 },
            { state: LOADS_ROOM, param: 0, point: 1 },
        ]));
        const [first, second] = [{ x: 1.5, z: -2.25, sheet: 7, facingDeg: 90 }, { x: -300, z: 40, sheet: 31, facingDeg: 181.40625 }];
        expect(events).toEqual([
            { isLater: true, sets: 345, item: 77, state: 10, at: second, toMap: 0, to: null },
            { isLater: false, sets: 3, item: 0, state: 10, at: null, toMap: 0, to: null },
            { isLater: false, sets: 0, item: 0, state: 5, at: first, toMap: 42, to: second },
            { isLater: false, sets: 0, item: 0, state: 6, at: second, toMap: 0, to: first },
        ]);
    });

    it('SH1-21: fails on a list that leads out of its file, or has no end', () => {
        const wrong = [{ points: 0 }, { events: 0 }, { points: 0x800c9578 + 0x2000 }, { events: 0xffffffff }];
        for (const says of wrong) expect(() => readShMapEvents(madeUpMap(POINTS, [], says)), JSON.stringify(says)).toThrow(/isn't in its own file/);
        expect(() => readShMapEvents(madeUpMap(POINTS, [], { endless: true }))).toThrow();
        const long: MadeEvent[] = Array.from({ length: 300 }, () => ({}));
        expect(readShMapEvents(madeUpMap(POINTS, long))).toHaveLength(300);
        /* the last row of the file has no room for a whole one */
        expect(() => readShMapEvents(madeUpMap(POINTS, [], { events: 0x800c9578 + 0x1ffc }))).toThrow();
        expect(() => readShMapEvents(new Uint8Array(16))).toThrow();
    });

    it('SH1-21: stops at a list longer than any the game has', () => {
        const file = new Uint8Array(0x8000);
        file.set(madeUpMap(POINTS, []));
        for (let at = 0x1000; at + 12 <= file.length; at += 12) file[at + 4] = 0x23;
        expect(() => readShMapEvents(file)).toThrow(/has no end/);
    });

    it('SH1-21: takes a map’s file by its number, and no other file for one', () => {
        const contents = madeUpMap(POINTS, [{ sets: 5 }]);
        expect(readShMaps(discWith(1, contents), [1]).get(1)?.map(e => e.sets)).toEqual([5]);
        expect(() => readShMaps(discWith(1, contents, 'OTHER'), [1])).toThrow(/is not one of Silent Hill's maps/);
        expect(() => readShMaps(discWith(1, contents, 'MAP0_S01', 8), [1])).toThrow(/is not one of Silent Hill's maps/);
        expect(() => readShMaps(discWith(1, contents), [500])).toThrow(/no file for map 500/);
    });
});
