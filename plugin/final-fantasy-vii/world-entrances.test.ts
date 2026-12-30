import { describe, expect, it } from 'vitest';
import { ff7Entrances, readFf7MeshScripts } from './world-entrances.js';
import { ff7WorldMap, ff7WorldNames } from './world-map.js';
import { enterRow, MADE_TEXTURES, meshBytes, worldMapBytes, worldScriptsBytes, worldTableBytes } from './world.fixtures.js';

const LAND = { texture: MADE_TEXTURES.land, walk: 0 };
/* script 1 runs on triangles numbered 4: on mesh 6 (second row, third across) of block 11 (second row, third across) alone */
const world = worldMapBytes((block, mesh) => meshBytes({ ...LAND, script: block === 11 && mesh === 6 ? 4 : 1 }));
const [COLUMN, ROW] = [2 * 4 + 2, 4 + 1];
const MESH = ROW * 36 + COLUMN;
const MIDDLE = { x: (COLUMN + 0.5) * 8192, z: (ROW + 0.5) * 8192 };
/** The World Map's scripts, for one row of the table that opens `field`. */
const enters = (field: number): ReturnType<typeof ff7Entrances> => ff7Entrances(world, worldScriptsBytes([{ mesh: MESH, script: 1, orders: enterRow(2) }]), worldTableBytes([99, field]));
const nameOf = (field: number): string => `Town ${field}`;

describe('Final Fantasy VII: the places on the World Map', () => {
    it('FF7-31: finds the ground that enters a field, and the field', () => {
        expect(enters(335)).toEqual([{ field: 335, ...MIDDLE }]);
    });

    it('FF7-31: takes the row a script comes to last, and a script that enters nothing gives no place', () => {
        const ev = worldScriptsBytes([
            { mesh: MESH, script: 1, orders: [...enterRow(1, 1), ...enterRow(2)] },
            { mesh: 7, script: 0, orders: [0x100] },
        ]);
        expect(readFf7MeshScripts(ev)).toEqual([{ mesh: MESH, script: 1, row: 2 }, { mesh: 7, script: 0, row: null }]);
        expect(ff7Entrances(world, ev, worldTableBytes([579, 335])).map(e => e.field)).toEqual([335]);
    });

    it('a place with two ways in is there once', () => {
        const ev = worldScriptsBytes([{ mesh: MESH, script: 1, orders: enterRow(1) }, { mesh: MESH, script: 1, orders: enterRow(2) }]);
        expect(ff7Entrances(world, ev, worldTableBytes([335, 335]))).toHaveLength(1);
    });

    it('FF7-31: names each over the map where it is entered, for the app to draw once its place is reached', () => {
        const names = ff7WorldNames(enters(335), nameOf);
        /* the state's z runs north */
        expect(names).toEqual([{ label: 'Town 335', world: [MIDDLE.x, 0, 0 - MIDDLE.z], area: 'field-335' }]);
        expect(ff7WorldMap(world, names).location.map?.layers[0]?.placeNames).toEqual(names);
        expect(ff7WorldMap(world).location.map?.layers[0]).not.toHaveProperty('placeNames');
    });

    it('FF7-31: calls a town by its own name, not by the corner of it one enters', () => {
        expect([170, 353, 428].map(field => ff7WorldNames(enters(field), nameOf)[0]?.label)).toEqual(['Midgar', 'Fort Condor', 'Junon']);
    });

    it('FF7-31: puts a name’s second place after every other name, for room goes to the first', () => {
        const at = { x: 0, z: 0 };
        const entrances = [311, 313, 284].map(field => ({ field, ...at }));
        expect(ff7WorldNames(entrances, field => (field === 284 ? 'Town' : 'Mountain')).map(n => n.area)).toEqual(['field-311', 'field-284', 'field-313']);
    });

    it('FF7-31: leaves out a name that tells nothing, and a place the story has no number for', () => {
        expect(ff7WorldNames(enters(335), () => '???')).toEqual([]);
        /* a plain, and one of the makers' own rooms */
        expect([572, 65].flatMap(field => ff7WorldNames(enters(field), nameOf))).toEqual([]);
    });

    it.each([
        ['scripts cut short', () => readFf7MeshScripts(new Uint8Array(100)), /take 100 bytes/],
        ['a script with no end', () => readFf7MeshScripts(worldScriptsBytes([{ mesh: 1, script: 0, orders: [0x100] }]).subarray(0, -2)), /has no end/],
        ['a row that isn’t a plain number', () => readFf7MeshScripts(worldScriptsBytes([{ mesh: 1, script: 0, orders: [0x11c, 2, 0x110, 0, 0x318] }])), /no plain row/],
        ['a row past the table', () => ff7Entrances(world, worldScriptsBytes([{ mesh: MESH, script: 1, orders: enterRow(3) }]), worldTableBytes([1, 2])), /enters row 3, and its table has 2/],
        ['a script no ground runs', () => ff7Entrances(world, worldScriptsBytes([{ mesh: MESH, script: 2, orders: enterRow(1) }]), worldTableBytes([335])), /no ground runs script 2/],
    ])('FF7-05: stops at %s', (_, read, why) => {
        expect(read).toThrow(why);
    });
});
