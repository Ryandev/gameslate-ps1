import { guardNotNull, LocationMetaSchema, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FF9_FOLDER, openFf9Archive } from './archive.js';
import { buildFf9Part, ff9ExtractorFor, Ff9Discs, ff9Parts } from './assets.js';
import { FF9_BUILDS } from './addresses.js';
import { cameraBytes, discOf, give, goToField, goToWorld, groundBytes, mark, place, placeBytes, region, sceneBytes, turnSheet, worldFiles, type Corner, type MadeUpBlock, type MadeUpPlace } from './files.fixtures.js';
import { seenThrough } from './map.js';
import { FF9_WORLD_ID } from './places.js';

const way = (to: Uint8Array) => ({ kind: 1, parts: [[0, region([[-20, 80], [20, 80], [20, 100], [-20, 100]])], [2, to]] as const });
const chest = { kind: 2, parts: [[0, place(50, -50)], [3, give(236)], [4, mark(7300)]] as const };
const discs = (places: Readonly<Record<number, MadeUpPlace>>, extra: Parameters<typeof discOf>[0] = {}): Ff9Discs =>
    new Ff9Discs([openFf9Archive(discOf({ [FF9_FOLDER.fields]: Object.entries(places).map(([id, p]) => [Number(id), placeBytes(p)] as const), ...extra }))]);

function placeOf(outputs: readonly AssetOutput[]) {
    const found = outputs.find(o => o.kind === 'location');
    guardNotNull(found, 'no place was built');
    const location = LocationMetaSchema.parse(found.location);
    const [layer] = location.map?.layers ?? [];
    guardNotNull(layer, 'the place has no floor');
    return { name: location.name, layer };
}
function pixelsOf(outputs: readonly AssetOutput[]) {
    const found = outputs.find(o => o.kind === 'image');
    guardNotNull(found, 'no picture was built');
    return found;
}

describe('FF9-04: a field is its own painted picture, and all is placed through its camera', () => {
    const three = discs({
        100: { name: 'Dali/Inn', things: [way(goToField(101)), chest, way(goToWorld(9000)), way(goToField(200)), way(goToField(999))] },
        101: { name: 'Dali/Mill' }, 200: { name: 'Lindblum/Gate' },
    });

    it('puts the player where the game’s camera sees them', () => {
        const { layer } = placeOf(three.fieldMap(100));
        guardNotNull(layer.camera, 'no camera');
        /* the camera looks straight down from 1000 up: 100 units is 50 pixels, on a picture 32 wide drawn 1000 wide */
        expect(layer.viewBox).toEqual([1000, 1000]);
        expect(seenThrough(layer.camera, [0, 0, 0])).toEqual([500, 500]);
        const [x = 0, y = 0] = seenThrough(layer.camera, [10, 0, 20]) ?? [];
        expect(x).toBeCloseTo(500 + (5 * 1000) / 32);
        expect(y).toBeCloseTo(500 - (10 * 1000) / 32);
        expect(seenThrough(layer.camera, [0, 1200, 0])).toBeNull();
    });

    it('names each way out by the part within a town, whole outside it, and by number when it isn’t here', () => {
        const { name, layer } = placeOf(three.fieldMap(100));
        expect(name).toBe('Dali/Inn');
        expect(layer.landmarks.filter(p => p.kind === 'exit').map(p => [p.label, p.area])).toEqual([
            ['To Mill', 'field-101'], ['To the World Map', FF9_WORLD_ID], ['To Lindblum/Gate', 'field-200'], ['To Field 999', 'field-999'],
        ]);
    });

    it('has a pin that says a thing lies there, and which only once it is taken', () => {
        const pins = placeOf(three.fieldMap(100)).layer.landmarks.filter(p => p.category === 'items');
        expect(pins.map(p => p.label)).toEqual(['Item', 'Item: Potion']);
        expect(pins[0]?.world).toEqual([50, 0, -50]);
        const taken = { bit: { set: 'marks', index: 7300 >> 3, mask: 1 << (7300 & 7) } };
        expect(pins[0]).toMatchObject({ collectedBy: taken, context: 'Holds Potion.', contextRevealWhen: taken });
    });

    it('builds the same place with its picture as without', () => {
        const picture = three.fieldPicture(100);
        expect(pixelsOf(picture)).toMatchObject({ id: 'field-100', width: 32, height: 32 });
        expect([...pixelsOf(picture).pixels.subarray(0, 4)]).toEqual([255, 0, 0, 255]);
        expect(placeOf(picture)).toEqual(placeOf(three.fieldMap(100)));
    });

    it('shows a film’s field as it was painted, though its script puts all of it away', () => {
        const away = { kind: 0, parts: [[0, turnSheet(0, 0)]] as const };
        expect(pixelsOf(discs({ 100: { name: 'A', things: [away] } }).fieldPicture(100)).width).toBe(32);
    });

    it('FF9-12: has a floor for each side it is painted from, the one with the most ground first', () => {
        const aside = cameraBytes(64, 64);
        /* what it looks at is 180 to the left */
        new DataView(aside.buffer).setInt32(0x14, 180, true);
        const nowhere = cameraBytes(64, 64);
        new DataView(nowhere.buffer).setInt32(0x14, 5000, true);
        const tiles = [{ x: 0, y: 0 }, { x: 48, y: 48 }];
        const scene = sceneBytes([{ camera: 0, tiles }, { camera: 1, tiles }, { camera: 2, tiles }], { cameras: [aside, cameraBytes(64, 64), nowhere] });
        const many = [{ x: -170, z: 0 }, { x: -230, z: 10 }, { x: 0, z: 0 }, { x: 900, z: 0 }].map((c): Corner[] => [[c.x - 5, 0, c.z - 5], [c.x + 5, 0, c.z - 5], [c.x, 0, c.z + 5]]);
        const ground = groundBytes(many.map(([a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0]]) => [a, b, c] as const));
        const lying = (x: number, bit: number) => ({ kind: 2, parts: [[0, place(x, 0)], [3, give(236)], [4, mark(bit)]] as const });
        const field = discs({ 100: { name: 'A', scene, ground, things: [lying(-170, 7300), lying(0, 7301), lying(900, 7302)] } });
        const outputs = field.fieldPicture(100);
        const location = outputs.find(o => o.kind === 'location')?.location;
        const [first, second, ...rest] = location?.map?.layers ?? [];
        expect(rest).toEqual([]);
        /* the camera that shows no ground at all belongs to the first side */
        expect([first, second].map(l => [l?.id, l?.name, l?.priority, l?.rooms])).toEqual([['field-100', 'A', 1, [100, 20_100]], ['field-100-side-2', 'A, side 2', 2, [10_100]]]);
        expect(outputs.flatMap(o => (o.kind === 'image' ? [o.id] : []))).toEqual(['field-100', 'field-100-side-2']);
        const itemsOf = (layer: typeof first): (number | undefined)[] => layer?.landmarks.filter(l => l.label === 'Item').map(l => l.world[0]) ?? [];
        /* what neither side shows is on the first */
        expect([itemsOf(first), itemsOf(second)]).toEqual([[-170, 900], [0]]);
    });
});

describe('FF9-06: a field that isn’t as documented fails alone, with the reason', () => {
    it('leaves the others, and a door to it has its number', () => {
        const both = new Ff9Discs([openFf9Archive(discOf({ [FF9_FOLDER.fields]: [[100, placeBytes({ name: 'A', things: [way(goToField(101))] })], [101, new Uint8Array(50)]] }))]);
        expect(placeOf(both.fieldMap(100)).layer.landmarks[0]?.label).toBe('To Field 101');
        expect(() => both.fieldMap(101)).toThrow('a box begins with 0');
        expect(() => both.fieldMap(5)).toThrow('no field 5');
    });
});

describe('FF9-08: the World Map is the game’s own ground from above', () => {
    const SEA: MadeUpBlock = { isWater: true, kind: 57, isBlue: true };
    const world = (blockAt: (column: number, row: number) => MadeUpBlock | null) => discs({}, worldFiles(blockAt));
    const colourAt = (outputs: readonly AssetOutput[], column: number, row: number): number[] => {
        const { pixels, width } = pixelsOf(outputs);
        const at = 4 * ((row * 128 + 60) * width + column * 128 + 60);
        return [...pixels.subarray(at, at + 4)];
    };
    const [RED_PIXEL, BLUE_PIXEL] = [[255, 0, 0, 255], [0, 0, 255, 255]];

    it('lays the blocks west to east and north to south, and open sea where the game keeps none', () => {
        const picture = world((column, row) => (column === 2 && row === 1 ? {} : column === 0 ? SEA : null)).world(FF9_WORLD_ID, true);
        expect(pixelsOf(picture)).toMatchObject({ width: 3072, height: 2560 });
        expect(colourAt(picture, 2, 1)).toEqual(RED_PIXEL);
        expect(colourAt(picture, 1, 2)).toEqual(BLUE_PIXEL);
        expect(colourAt(picture, 0, 0)).toEqual(BLUE_PIXEL);
    }, 60_000);

    it('takes a town’s own pictures from the nearest block of that town that has them', () => {
        const picture = world((column, row) => {
            if (row > 0) return column === 0 ? SEA : null;
            return column === 1 ? { town: 3, isOwn: true } : column === 5 ? { town: 3, hasPictures: true } : column === 2 ? { town: 4 } : null;
        }).world(FF9_WORLD_ID, true);
        expect(colourAt(picture, 1, 0)).toEqual(RED_PIXEL);
        expect(() => world((column, row) => (row > 0 ? SEA : column === 1 ? { town: 3, isOwn: true } : null)).world(FF9_WORLD_ID, true)).toThrow('pictures are nowhere');
    }, 60_000);

    it('reads the last disc’s world by its own numbers', () => {
        expect(colourAt(discs({}, worldFiles(() => SEA, true)).world(`${FF9_WORLD_ID}-last`, true), 3, 3)).toEqual(BLUE_PIXEL);
        expect(() => discs({}).world(FF9_WORLD_ID, true)).toThrow('have no World Map');
    }, 60_000);

    it('puts the player on it in the game’s own units, north up', () => {
        const { name, layer } = placeOf(world(() => SEA).world(FF9_WORLD_ID, false));
        expect(name).toBe('World Map');
        const [a = 0, , c = 0, , e = 0, f = 0] = layer.affine;
        expect(a * 24 * 16_384 + c).toBeCloseTo(1000);
        expect(e * (0 - 20 * 16_384) + f).toBeCloseTo((1000 * 20) / 24);
    });
});

describe('what is offered to build', () => {
    it('has each place’s map before any picture', () => {
        expect(ff9Parts([100, 303], [{ id: FF9_WORLD_ID }]).map(p => p.id)).toEqual([FF9_WORLD_ID, 'field-100', 'field-303', 'icons', 'enemies', 'equipment', `picture-${FF9_WORLD_ID}`, 'picture-field-100', 'picture-field-303', ...Array.from({ length: 12 }, (_, i) => `foe-pictures-${i}`)]);
        expect(() => buildFf9Part('field-x', discs({}))).toThrow('unknown Final Fantasy IX part');
    });

    it('says so when there is no disc to read', () => {
        const file = { name: 'other.bin', size: 10, read: () => new Uint8Array(0) };
        const { assets, notes } = ff9ExtractorFor(FF9_BUILDS).listAssets([file], 'files');
        expect(assets).toEqual([]);
        expect(notes?.[0]).toMatch(/^No Final Fantasy IX disc found/);
    });
});
