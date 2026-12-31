import { evaluate, guard, LocationMetaSchema, type AssetOutput, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { MGS_TOWER, mgsPlaceOnMap } from '../places.js';
import { mgsReachedWhen } from '../steps.js';
import { mgsBeforeLift, mgsPlaceMap } from './place-map.js';
import type { MgsBox, MgsSpot } from './collision.js';
import { mgsThing, MGS_THING, openMgsPlaces, type MgsPlace, type MgsPlacePart } from './place.js';
import { mgsPlaceFloors } from './floors.js';
import { mgsNameCode } from './stage-files.js';
import { mgsPins } from '../pins.js';
import { MADE_UP, madeUpDisc, madeUpFiles, script, spot, thing } from './stage.fixtures.js';
import { mgsTower, mgsWholeShaft } from './tower.js';
import { MGS_COMMAND, mgsWalk } from './walk.js';
import { mgsScript } from './script.js';

const FILES = ['s03c', 's03b'];
const outputs = (): AssetOutput[] => mgsPlaceMap('medical_room', openMgsPlaces(madeUpDisc(FILES)).place);
function locationOf(all: readonly AssetOutput[]) {
    const [found] = all.flatMap(o => (o.kind === 'location' ? [LocationMetaSchema.parse(o.location)] : []));
    const layer = found?.map?.layers[0];
    guard(layer !== undefined, 'a floor');
    return { layer, layers: found?.map?.layers ?? [] };
}
const [first] = mgsPlaceOnMap('medical_room').from;

describe('Metal Gear Solid: a place on the Map', () => {
    it('MGS-19: paints a lid so that the app’s own lift makes it the Map’s background', () => {
        /* what the app does to a colour as it draws a map's picture (`GROUND_GAMMA`) */
        for (const shown of [22, 34, 44, 200]) expect(Math.abs(255 * (mgsBeforeLift(shown) / 255) ** 0.72 - shown)).toBeLessThan(2);
        expect(mgsBeforeLift(34)).toBeLessThan(20);
    });

    it('MGS-04: is the game’s own faces with its own pictures, and a line round where he can walk', () => {
        const all = outputs();
        expect(all.map(o => o.kind)).toEqual(['image', 'floorplan', 'mesh', 'location']);
        const [image, plan, mesh] = all;
        guard(image?.kind === 'image' && plan?.kind === 'floorplan' && mesh?.kind === 'mesh', 'the three');
        /* the made-up picture's red and green, and none in between */
        const colours = new Set(Array.from({ length: image.pixels.length / 4 }, (_, i) => [...image.pixels.subarray(4 * i, 4 * i + 4)].join()));
        expect([...colours].sort()).toEqual(['0,0,0,0', '0,255,0,255', '255,0,0,255', '255,255,255,255']);
        /* two faces of two triangles: the floor and the crate's lid */
        const view = new DataView(mesh.data.buffer, mesh.data.byteOffset);
        expect((view.getUint32(8, true) + view.getUint32(12, true)) / 3).toBe(4);
        const paths = plan.drawing.layers.flatMap(l => l.paths);
        expect(paths.length).toBeGreaterThan(0);
        expect(paths.join(' ')).not.toMatch(/[CQcqSsAa]/);
    });

    it('MGS-04: frames the room, with the far side up, and puts its corners where they are in the game', () => {
        const { layer } = locationOf(outputs());
        const { affine: [a, , x0, , d, y0], viewBox = [0, 0] } = layer;
        const at = (x: number, z: number): number[] => [a * x + x0, d * z + y0];
        const [left = 0, top = 0] = at(-5, -4);
        const [right = 0, bottom = 0] = at(5, 4);
        expect([left > 0, top > 0, right < viewBox[0], bottom < viewBox[1]]).toEqual([true, true, true, true]);
        expect((right - left) / (bottom - top)).toBeCloseTo(10 / 8, 5);
        expect([layer.headingOffsetDeg, layer.headingSign]).toEqual([180, -1]);
        expect(layer.landmarks.filter(l => l.kind === 'calibration')).toHaveLength(3);
    });

    it('MGS-30: says from which number of the story on he has been there', () => {
        const all = outputs();
        const place = all.find(output => output.kind === 'location');
        guard(place?.kind === 'location', 'a place');
        expect(place.location.reachedWhen).toEqual(mgsReachedWhen('medical_room'));
        expect(place.location.reachedWhen).toBeDefined();
    });

    it('MGS-05: pins what the script puts there: the card a door asks for, what is to take, and the way out', () => {
        const { layer } = locationOf(outputs());
        const pins = layer.landmarks.filter(l => l.kind !== 'calibration').map(({ label, category, world, opensPlace }) => ({ label, category, world, opensPlace }));
        expect(pins).toEqual([
            { label: `Level ${MADE_UP.card} door`, category: 'doors', world: [0, 0, -4], opensPlace: undefined },
            { label: 'To Heliport', category: 'ways', world: [1.5, 0, 3.5], opensPlace: 'heliport' },
            { label: 'Ration', category: 'items', world: [3, 0, 2], opensPlace: undefined },
            { label: 'Camera', category: 'cameras', world: [-4.5, 2.5, 3.5], opensPlace: undefined },
        ]);
    });

    it('MGS-06: a floor belongs to every file of the same rooms', () => {
        const { layer } = locationOf(outputs());
        expect(layer.rooms).toHaveLength(1 + (first?.also?.length ?? 0));
        expect(new Set(layer.rooms).size).toBe(layer.rooms.length);
    });
});

describe('Metal Gear Solid: a room that the story opens more of', () => {
    it('MGS-36: is drawn as it is by then, and what is past its walls isn’t there before', () => {
        const place = openMgsPlaces(madeUpDisc(FILES)).place;
        /* the room's floor ends in the middle until then: its door is further on, and the ration nearer */
        const [FROM, ENDS_MM] = [40, 1500];
        const shut = (stage: string): MgsPlace => {
            const whole = place(stage);
            const cut = ([x, y, z]: MgsSpot): MgsSpot => [x, y, Math.max(z, ENDS_MM)];
            const before = whole.parts.map(part => ({ ...part, collision: { ...part.collision, floors: part.collision.floors.map(({ isFlat, corners: [a, b, c, d] }) => ({ isFlat, corners: [cut(a), cut(b), cut(c), cut(d)] as const })) } }));
            return { ...whole, opens: { when: { counter: 'story', gte: FROM }, before } };
        };
        const all = mgsPlaceMap('medical_room', shut);
        const { layer, layers } = locationOf(all);
        expect(layers).toHaveLength(1);
        const seenAt = (story: number): string[] => {
            const state: GameState = { phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'medical_room', position: null, objectives: {}, flags: {}, inventory: [], counters: { story }, flagSets: {} };
            const isMet = (when: typeof layer.landmarks[number]['hiddenWhen']): boolean => when !== undefined && evaluate(when, state) === 'met';
            return [...Object.entries(layer.drawnWhen ?? {}).filter(([, when]) => isMet(when)).map(([cell]) => cell), ...layer.landmarks.filter(pin => pin.kind !== 'calibration' && !isMet(pin.hiddenWhen)).map(pin => pin.label)];
        };
        expect(seenAt(FROM - 1)).toEqual(['shut', 'To Heliport', 'Ration', 'Camera']);
        expect(seenAt(FROM)).toEqual(['open', `Level ${MADE_UP.card} door`, 'To Heliport', 'Ration', 'Camera']);
        const plan = all.find(o => o.kind === 'floorplan');
        guard(plan?.kind === 'floorplan', 'its lines');
        expect(new Set(plan.drawing.layers.flatMap(l => l.cells ?? []))).toEqual(new Set(['shut', 'open']));
    });
});

describe('Metal Gear Solid: the towers', () => {
    const PARTS = [11, 12, 13];
    const { block, command, name, number, text } = script;
    const flights = PARTS.flatMap(() => Array.from({ length: MGS_TOWER.flights }, (_, i) => number(i % 2)));
    const stairs = command(MGS_COMMAND.thing, [name(0x5fd9), name(1)], { n: PARTS.map(name), o: [name(MADE_UP.ground), name(MADE_UP.crate)], l: flights });
    const inPart = (part: number): number[][] => [command(MGS_COMMAND.map, [], { a: [name(part)] }), command(MGS_COMMAND.thing, [name(0x8767), name(part)], { p: spot(0, 500, 0) })];
    /* a lift he is taken from in the middle of its ride, and a way out of the highest part */
    const load = (stage: string): number[] => block(command(MGS_COMMAND.load, [text(stage)]));
    const trap = (box: string, stage: string): number[] => command(MGS_COMMAND.trap, [name(mgsNameCode(box)), number(0), number(0), load(stage)]);
    const ways = [[thing(MGS_THING.door, 1, { p: spot(300, -16_000, 1600) }), trap('ride', 's11e')], [], [thing(MGS_THING.door, 2, { p: spot(300, -16_000, 1400) }), thing(MGS_THING.door, 3, { p: spot(9000, 0, 0) }), trap('ride', 's11e'), trap('ladder', 's11h')]];
    const things = mgsWalk(mgsScript(script.file(block(stairs, ...PARTS.flatMap((part, i) => [...inPart(part), ...(ways[i] ?? [])])))));
    const box = (own: string, y: number): MgsBox => ({ name: own, low: [-1000, y, -1000], high: [1000, y + 2000, 1000] });
    const parts = [[box('ride', 10_000)], [box('ride', -22_000)], [box('ladder', 24_000)]].map((boxes, i): MgsPlacePart => ({ name: PARTS[i] ?? 0, models: [], collision: { walls: [], floors: [], boxes } }));

    it('MGS-07: are one shaft: what is in a higher part is that much higher', () => {
        const tower = mgsTower({ things });
        expect(tower?.parts).toEqual(PARTS);
        expect(tower?.flights[0]?.slice(0, 3)).toEqual([MADE_UP.ground, MADE_UP.crate, MADE_UP.ground]);
        const place: MgsPlace = { id: 's11c', parts, things, placed: [{ model: 1, at: [0, 500, 0], turn: [0, 0, 0], parts: [13] }], model: () => undefined, picture: () => undefined };
        const whole = mgsWholeShaft(place);
        expect(whole.parts.map(part => part.collision.boxes.map(({ low, high }) => [low[1], high[1]]))).toEqual([[[10_000, 12_000]], [[10_000, 12_000]], [[88_000, 90_000]]]);
        expect(whole.placed.map(one => one.at)).toEqual([[0, 500 + 2 * MGS_TOWER.partMm, 0]]);
        const heights = whole.things.filter(one => mgsThing(one) === MGS_THING.item).flatMap(({ step }) => step.options.filter(o => o.letter === 'p').map(o => o.values[1]));
        expect(heights).toEqual([0, 1, 2].map(part => ({ kind: 'number', value: 500 + part * MGS_TOWER.partMm })));
        const none = { ...place, things: [] };
        expect(mgsWholeShaft(none)).toBe(none);
    });

    it('MGS-07: has its highest flight reach over the landing at its end, where the list has nothing more to draw', () => {
        const place: MgsPlace = { id: 's11c', parts, things, placed: [], model: () => undefined, picture: () => undefined };
        const heights = mgsPlaceFloors(mgsWholeShaft(place)).map(({ from, to }) => to - from);
        expect(heights.map((height, flight) => (height === MGS_TOWER.flightMm / 1000 ? [] : [flight, height])).flat()).toEqual([30, 8]);
    });

    it('MGS-07: has a way out as high as it is, and the lift at each door he gets on it at', () => {
        const place: MgsPlace = { id: 's11c', parts, things, placed: [], model: () => undefined, picture: () => undefined };
        const pins = mgsPins([mgsWholeShaft(place)], 'tower_b').filter(pin => pin.kind === 'exit');
        expect(pins.map(({ opensPlace, world }) => [opensPlace, world])).toEqual([['tower_b_lift', [0.3, -16, 1.6]], ['tower_b_lift', [0.3, 48, 1.4]], ['tower_b_roof', [0, 88, 0]]]);
    });
});

describe('Metal Gear Solid: a place with nothing to draw', () => {
    it('MGS-04: says so, and gives no empty Map', () => {
        const files = madeUpFiles().filter(f => f.name !== MADE_UP.ground && f.name !== MADE_UP.crate);
        expect(() => mgsPlaceMap('medical_room', openMgsPlaces(madeUpDisc(FILES, files)).place)).toThrow('has a floor');
    });
});
