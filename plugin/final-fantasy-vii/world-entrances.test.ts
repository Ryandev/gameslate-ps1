import { createEvaluationContext, GameManifestSchema, reachedAreas } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import registry from '../registry/games/final-fantasy-vii/manifest.json';
import { nextIn, stateAt } from './guide.fixtures.js';
import { ff7Pack } from './pack.js';
import { ff7ReachedWhen } from './place-story.js';
import { ff7FieldLocation } from './source.js';
import { ff7Entrances, readFf7MeshScripts } from './world-entrances.js';
import { FF7_STORY_POINTS } from './story.js';
import { ff7WorldMap, ff7WorldNames } from './world-map.js';
import { FF7_WORLD_NAME_STEPS } from './world-names.fixtures.js';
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
        expect(ff7WorldNames(entrances, field => (field === 284 ? 'Town' : 'Mountain')).map(n => n.area)).toEqual(['world-from-523', 'world-from-523', 'world-from-523']);
        expect(ff7WorldNames(entrances, field => (field === 284 ? 'Town' : 'Mountain')).map(n => n.label)).toEqual(['Mountain', 'Town', 'Mountain']);
    });

    it('FF7-31: leaves out a name that tells nothing, and a place the story has no number for', () => {
        expect(ff7WorldNames(enters(335), () => '???')).toEqual([]);
        /* a plain, and one of the makers' own rooms */
        expect([572, 65].flatMap(field => ff7WorldNames(enters(field), nameOf))).toEqual([]);
    });

    const onWorldMap = stateAt(1, 'world-map');
    /** As the app does: a name is drawn once its area is one this device saw the player in, or one the story has reached. */
    const drawnFrom = (field: number) => {
        const locations = { ...GameManifestSchema.parse(registry).locations, [ff7FieldLocation(field)]: { name: nameOf(field), ...ff7ReachedWhen(field) } };
        const area = ff7WorldNames(enters(field), nameOf)[0]?.area;
        /* an area nobody lists would never be drawn */
        if (area === undefined || !Object.hasOwn(locations, area)) throw new Error(`field ${field} has no name with an area`);
        return (story: number, seen: readonly number[] = []): boolean => {
            const state = { ...onWorldMap, counters: { ...onWorldMap.counters, storyProgress: story } };
            return [...seen.map(ff7FieldLocation), ...reachedAreas(locations, state, createEvaluationContext(ff7Pack.catalogue, state))].includes(area);
        };
    };

    it.each([284, 311, 313])('FF7-32: field %i, played through in a memory, is not named until the story goes there', field => {
        const isDrawn = drawnFrom(field);
        expect([335, 344, 385, 522].filter(story => isDrawn(story, [field]))).toEqual([]);
        expect(isDrawn(523)).toBe(true);
    });

    it.each([80, 82, 83, 84, 85])('FF7-32: field %i, where the story sends nobody, is named only once this device has seen the player in it', field => {
        const isDrawn = drawnFrom(field);
        expect(isDrawn(1999)).toBe(false);
        expect(isDrawn(1033, [field])).toBe(true);
    });

    it('FF7-32: no name comes before the step that sends the player there', () => {
        const order = ff7Pack.catalogue.walkthrough?.chapters.flatMap(c => c.steps).map(s => s.id) ?? [];
        const early = Object.entries(FF7_WORLD_NAME_STEPS).flatMap(([key, sent]) => {
            const field = Number(key);
            if (!('step' in sent)) return [];
            expect(order).toContain(sent.step);
            const isDrawn = drawnFrom(field);
            const first = [...FF7_STORY_POINTS].find(story => isDrawn(story));
            if (first === undefined) return [`${field}: never named`];
            /* standing at the place as its name comes up, Next is that step or one after it */
            const next = nextIn(stateAt(first, ff7FieldLocation(field), sent.holds ?? []));
            return next !== undefined && order.indexOf(next) >= order.indexOf(sent.step) ? [] : [`${field}: at ${first}, when Next is ${next}`];
        });
        expect(early).toEqual([]);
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
