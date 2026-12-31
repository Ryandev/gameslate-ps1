import { evaluate, guard, LocationMetaSchema, type AssetOutput, type GameState, type MapLayer } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { DISCS, openedMgsDisc } from '../discs.fixtures.js';
import { PIN_CATEGORIES } from '../pin-categories.js';
import { mgsPins } from '../pins.js';
import { MGS_STEP_PINS } from '../step-spots.js';
import { MGS_PLACE_IDS, MGS_STAGES, MGS_TOWER_STAGES, mgsPlaceOnMap, type MgsPlaceId } from '../places.js';
import { mgsPlaceMap } from './place-map.js';
import { mgsNumber, mgsSpots, mgsThing, MGS_THING, openMgsPlaces } from './place.js';
import { mgsTower, mgsWholeShaft } from './tower.js';
import { MGS_COMMAND, mgsOption } from './walk.js';

const layersOf = (all: readonly AssetOutput[]): MapLayer[] => all.flatMap(o => (o.kind === 'location' ? (LocationMetaSchema.parse(o.location).map?.layers ?? []) : []));
/** All 29 places, drawn from a disc: no limit on the time, only room for a busy machine. */
const LONG_MS = 300_000;
const atStory = (story: number): GameState => ({ phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'commanders_room', position: null, objectives: {}, flags: {}, inventory: [], counters: { story }, flagSets: {} });

describe.skipIf(DISCS.length === 0)('Metal Gear Solid: the room the story opens more of', () => {
    it.each(DISCS.map((path, i) => [i + 1, path] as const))('MGS-36: is the only one said twice, each time with something else (disc %i)', (_, path) => {
        const open = openMgsPlaces(openedMgsDisc(path));
        const twice = MGS_STAGES.filter(stage => {
            const said = new Map<number, Set<string>>();
            const say = (name: number | undefined, what: unknown): void => { said.set(name ?? 0, (said.get(name ?? 0) ?? new Set()).add(JSON.stringify(what))); };
            for (const { step } of open.place(stage).things) {
                if (step.command === MGS_COMMAND.mapDefine) say(mgsNumber(step.values[0]), step.options);
                const names = step.command === MGS_COMMAND.map ? (mgsOption(step, 'd') ?? []).map(mgsNumber) : [];
                names.forEach((name, i) => { if (i % 2 === 0) say(name, names[i + 1]); });
            }
            expect(said.size, stage).toBeGreaterThan(0);
            return [...said.values()].some(all => all.size > 1);
        });
        expect(twice).toEqual(mgsPlaceOnMap('commanders_room').from.map(({ stage }) => stage));
        expect(MGS_STAGES.filter(stage => open.place(stage).opens)).toEqual(twice);
    }, LONG_MS);

    it('MGS-36: has the way behind the bookcase from the moment it opens, and no sign of it before', () => {
        const [layer] = layersOf(mgsPlaceMap('commanders_room', openMgsPlaces(openedMgsDisc(DISCS[0] ?? '')).place));
        guard(layer !== undefined, 'the room');
        const at = (story: number) => ({
            pins: layer.landmarks.filter(pin => pin.kind !== 'calibration' && !(pin.hiddenWhen && evaluate(pin.hiddenWhen, atStory(story)) === 'met')).map(pin => pin.id),
            cells: Object.entries(layer.drawnWhen ?? {}).filter(([, when]) => evaluate(when, atStory(story)) === 'met').map(([cell]) => cell),
        });
        /* the bookcase slides aside as the fight there ends */
        const [before, after] = [at(132), at(133)];
        expect([before.cells, after.cells]).toEqual([['shut'], ['open']]);
        const behind = [MGS_STEP_PINS.step_bookcase, 'commanders_room_to_caves'];
        expect(before.pins).toContain('commanders_room_to_nuclear_warhead_storage_building');
        expect(before.pins.filter(id => behind.includes(id))).toEqual([]);
        expect(after.pins).toEqual(expect.arrayContaining([...before.pins, ...behind]));
    }, LONG_MS);
});

describe.skipIf(DISCS.length === 0)('Metal Gear Solid: every place on the discs', () => {
    it('MGS-15: is drawn the same from either disc, each floor with a Map, a drawing and pins on it', () => {
        const drawn = DISCS.map(path => {
            const open = openMgsPlaces(openedMgsDisc(path));
            expect(MGS_STAGES.filter(stage => !open.ids.includes(stage))).toEqual([]);
            return new Map(MGS_PLACE_IDS.map(id => [id, mgsPlaceMap(id, open.place)]));
        });
        const [one, ...others] = drawn;
        guard(one !== undefined, 'a disc');
        for (const [id, all] of one) {
            for (const other of others) expect(layersOf(other.get(id) ?? []), id).toEqual(layersOf(all));
            const layers = layersOf(all);
            expect(layers.length, id).toBeGreaterThan(0);
            for (const kind of ['mesh', 'floorplan', 'image']) expect(all.filter(o => o.kind === kind).map(o => o.id), id).toEqual(layers.map(l => l.id));
            for (const plan of all) if (plan.kind === 'floorplan') expect(plan.drawing.layers.some(l => l.paths.length > 0), plan.id).toBe(true);
        }
        const pins = [...one.values()].flatMap(all => layersOf(all).flatMap(l => l.landmarks)).filter(p => p.kind !== 'calibration');
        expect(new Set(pins.map(p => p.category))).toEqual(new Set(Object.values(PIN_CATEGORIES)));
        /* nothing the scripts put down is lost between two floors or past a floor's edge, but for guns behind a wall of one hall */
        const drawnIds = new Set(pins.map(pin => pin.id));
        const open = openMgsPlaces(openedMgsDisc(DISCS[0] ?? ''));
        const all = MGS_PLACE_IDS.flatMap(id => mgsPlaceOnMap(id).from.flatMap(({ stage, also }) => mgsPins([stage, ...(also ?? [])].map(one => mgsWholeShaft(open.place(one))), id).map(pin => ({ ...pin, of: id }))));
        expect(all.filter(pin => !drawnIds.has(pin.id) && !(pin.of === 'warehouse_north' && pin.category === PIN_CATEGORIES.cameras)).map(pin => pin.id)).toEqual([]);
        expect(Object.values(MGS_STEP_PINS).filter(id => !drawnIds.has(id))).toEqual([]);
        /* a card has seven levels, the last of them the story's */
        for (const { label } of pins.filter(p => p.category === PIN_CATEGORIES.doors)) expect(label).toMatch(/^Level [1-7] door$/);
        /* and a way leads to a place there is */
        for (const { opensPlace } of pins) if (opensPlace) expect(MGS_PLACE_IDS).toContain(opensPlace);
    }, LONG_MS);

    it('MGS-07: has its stairs in two places, and their parts in the order the game counts them', () => {
        const open = openMgsPlaces(openedMgsDisc(DISCS[0] ?? ''));
        const towers = MGS_STAGES.filter(stage => mgsTower(open.place(stage)) !== null);
        expect(towers).toEqual(MGS_TOWER_STAGES);
        for (const stage of towers) {
            const place = open.place(stage);
            expect(place.parts.map(p => p.name)).toEqual(mgsTower(place)?.parts);
        }
    }, LONG_MS);

    it('MGS-07: has what lies about in a tower on ground of the shaft, not a part too high', () => {
        const open = openMgsPlaces(openedMgsDisc(DISCS[0] ?? ''));
        /* one lies on a crate */
        const onCrateMm = 1100;
        const floating = MGS_TOWER_STAGES.flatMap(stage => {
            const place = mgsWholeShaft(open.place(stage));
            const floors = place.parts.flatMap(part => part.collision.floors.map(floor => floor.corners));
            const items = place.things.filter(found => mgsThing(found) === MGS_THING.item).flatMap(({ step }) => mgsSpots(mgsOption(step, 'p')).slice(0, 1));
            expect(items.length).toBeGreaterThan(10);
            return items.filter(([x, y, z]) => !floors.some(corners => {
                const side = (at: 0 | 1 | 2): number[] => corners.map(corner => corner[at]);
                return x >= Math.min(...side(0)) && x <= Math.max(...side(0)) && z >= Math.min(...side(2)) && z <= Math.max(...side(2)) && y >= Math.min(...side(1)) && y <= Math.max(...side(1)) + onCrateMm;
            }));
        });
        /* the script itself puts one ration of the first tower where no part has a floor (README, Can be wrong) */
        expect(floating).toHaveLength(1);
    }, LONG_MS);

    it('MGS-07: has each way out of a tower on the part it opens from', () => {
        const open = openMgsPlaces(openedMgsDisc(DISCS[0] ?? ''));
        const waysOf = (id: MgsPlaceId): Record<string, (string | undefined)[]> => Object.fromEntries(layersOf(mgsPlaceMap(id, open.place)).map(({ name, landmarks }) => [name, landmarks.filter(pin => pin.kind === 'exit').map(pin => pin.opensPlace).sort()]));
        expect(waysOf('tower_a')).toEqual({ 'Foot of the tower': ['underground_passage'], 'Lower stairs': [], 'Way out halfway': ['walkway'], 'Upper stairs': [], 'Top': ['tower_a_roof'] });
        expect(waysOf('tower_b')).toEqual({ 'Foot of the tower': ['snowfield', 'tower_b_lift'], 'Lower stairs': [], 'Way out halfway': ['tower_b_lift', 'walkway'], 'Upper stairs': [], 'Top': ['tower_b_roof'] });
    }, LONG_MS);
});
