import { evaluate, guardNotNull, LocationMetaSchema, type AssetOutput, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildFfivPart, ffivAssets, FfivMaps, ffivParts } from './assets.js';
import { cartridgeBytes, CORNER, type MadeUpMap } from './cartridge.fixtures.js';
import { FfivCartridge } from './cartridge.js';
import { seedFfivConsole } from './console.fixtures.js';
import { FFIV_ALL_GROUPS } from './evidence.js';
import { FFIV_FILMS, FFIV_LEFT_OUT, FFIV_PLACES, FFIV_WORLDS } from './places.js';
import { FFIV_LISTS_ASSET } from './lists.js';
import { readFfivRaw } from './raw.js';
import { ffivState } from './source.js';
import { FFIV_TOWER_DOOR, FFIV_WAY_DOWN, readFfivWorld } from './world.js';

/* Tomra (101) with its inn (104) and store (106), and Kokkol's outside (100). */
const TOWN: MadeUpMap = {
    map: 0x101, firstChest: 42,
    rows: [
        '.....  ..',
        '.D..C  ..',
        '..S.P    ',
        'XX.DD    ',
    ],
    triggers: [
        /* a Potion after a fight; 50 gil; a chest on a square that does nothing, which still has its number */
        [8, 7, 0xfe, 0xc0, 206], [8, 8, 0xfe, 0, 5], [4, 6, 0xfe, 0, 0x82],
        [5, 7, 0x04, 0x40 | 5, 7], [7, 9, 0x06, 5, 7], [8, 9, 0x06, 5, 7],
        /* a way that isn't there, and something that happens */
        [6, 6, 0x05, 0, 0], [4, 9, 0xff, 3, 0],
    ],
};
const INN: MadeUpMap = { map: 0x104, rows: ['...', '.X.'], isDoubled: true };
/* gone into from two sides */
const STORE: MadeUpMap = { map: 0x106, rows: ['.X.'] };
const KOKKOL: MadeUpMap = { map: 0x100, rows: ['.D.', '.X.'], triggers: [[5, 6, 0x06, 5, 7]] };
const open = (maps: readonly MadeUpMap[] = [TOWN, INN, STORE, KOKKOL]): FfivMaps => new FfivMaps(new FfivCartridge(cartridgeBytes(maps, [[1, 7, 0x101], [0, 7, 0x000], [1, 7, 0, FFIV_TOWER_DOOR.event]])));

function locationOf(outputs: readonly AssetOutput[]) {
    const found = outputs.find(o => o.kind === 'location');
    guardNotNull(found, 'no place was built');
    return LocationMetaSchema.parse(found.location);
}
const layersOf = (id: string, maps = open()) => locationOf(buildFfivPart(id, maps)).map?.layers ?? [];
const layerOf = (id: string, map: string) => {
    const layer = layersOf(id).find(l => l.id === `map-${map}`);
    guardNotNull(layer, `no map ${map}`);
    return layer;
};
function pictureOf(id: string, map: string, maps = open()) {
    const found = buildFfivPart(`picture-${id}`, maps).find(o => o.kind === 'image' && o.id === `map-${map}`);
    if (found?.kind !== 'image') throw new Error(`no picture ${map}`);
    const { width, height, pixels } = found;
    return { width, height, at: (x: number, y: number): number[] => [...pixels.subarray(4 * (y * width + x), 4 * (y * width + x) + 4)] };
}
const [RED, GREEN, BLUE] = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255]];
/** A pixel of the map in the picture: one square is left round it, and small pictures are doubled. */
const px = (square: number, pixel = 0): number => 2 * (16 * (square + 1) + pixel);

describe('FF4-04: a map is the game’s own squares, pixel for pixel', () => {
    it('is drawn as the game lays them: turned, in the map’s own colours, with the rest of its room left off', () => {
        const town = pictureOf('tomra', '101');
        /* nine squares by four, and one round them; doubled */
        expect(town).toMatchObject({ width: 2 * 11 * 16, height: 2 * 6 * 16 });
        expect(town.at(0, 0)).toEqual(BLUE);
        expect(town.at(px(0), px(0))).toEqual(GREEN);
        expect(town.at(px(0, 1), px(0))).toEqual(RED);
        /* a pot is the floor's small tile turned over */
        expect([town.at(px(4), px(2)), town.at(px(4, 7), px(2))]).toEqual([RED, GREEN]);
        expect(town.at(px(5), px(0))).toEqual(BLUE);
    });

    it('mixes the back with the front where the game does', () => {
        const back = { ...INN, isDoubled: true };
        const plain = pictureOf('tomra', '104', open([back]));
        expect(plain.at(px(0, 1), px(0))).toEqual(RED);
        const mixed = pictureOf('tomra', '104', open([{ ...back, isBlended: true }]));
        /* the same colour over itself is itself, and what has nothing behind it is not mixed */
        expect(mixed.at(px(0, 1), px(0))).toEqual(RED);
        expect(mixed.at(0, 0)).toEqual(BLUE);
    });

    it('puts the party where the picture has it', () => {
        const { affine, viewBox, rooms, name } = layerOf('tomra', '101');
        const [scale = 0, , left = 0, , down, top = 0] = affine;
        expect([rooms, name, down]).toEqual([[0x101], 'Outside', scale]);
        /* the map's first square is the second of eleven, and the second of six */
        const [width = 0, height = 0] = viewBox ?? [];
        expect((CORNER.x * scale + left) / width).toBeCloseTo(1 / 11);
        expect((CORNER.y * scale + top) / height).toBeCloseTo(1 / 6);
    });

    it('builds the same place with its pictures as without', () => {
        expect(locationOf(buildFfivPart('picture-tomra', open()))).toEqual(locationOf(buildFfivPart('tomra', open())));
        expect(locationOf(buildFfivPart('picture-moon', open()))).toEqual(locationOf(buildFfivPart('moon', open())));
    });
});

describe('FF4-08: ways out, chests and save points are the map’s own', () => {
    const pinsOf = (map: string, kind: string) => (layerOf(map === '100' ? 'kokkol' : 'tomra', map).landmarks ?? []).filter(l => l.id.startsWith(kind));

    it('has a pin for each way out, one for a door two squares wide, by where it leads', () => {
        expect(pinsOf('101', 'exit_').map(p => [p.label, p.world, p.area])).toEqual([
            ['To Inn', [5.5, 0, 7.5], 'tomra'], ['To Store', [8, 0, 9.5], 'tomra'], ['To the World Map', [5, 0, 9.5], 'underworld'],
        ]);
        expect(pinsOf('100', 'exit_').map(p => p.label)).toContain('To Tomra');
    });

    it('leads back out by the only way in, and says so where there are more', () => {
        expect(pinsOf('104', 'exit_')).toMatchObject([{ label: 'To Outside', area: 'tomra' }]);
        expect(pinsOf('106', 'exit_')).toMatchObject([{ label: 'Back the way you came', backTo: 'came-from' }]);
    });

    it('has each chest that can be opened, ticked by its own mark, with what it holds behind the asking', () => {
        const chests = pinsOf('101', 'chest_');
        const marks = [256 + 42, 256 + 43];
        expect([...new Set(chests.map(c => c.id.replace('_taken', '')))]).toEqual(marks.map(m => `chest_${m}`));
        const texts = JSON.stringify(chests);
        expect(texts).toContain('Potion, after a fight');
        expect(texts).toContain('50 gil');
        expect(chests.map(c => c.label)).toEqual(expect.arrayContaining(['Chest', 'Something hidden']));
        const raw = readFfivRaw(seedFfivConsole().memory);
        const state = raw && ffivState(raw, 1, FFIV_ALL_GROUPS);
        guardNotNull(state, 'the console read as nothing');
        const opened = (mark: number): GameState => ({ ...state, flagSets: { chests: Array.from({ length: 64 }, (_, i) => (i === mark >> 3 ? 1 << (mark & 7) : 0)) } });
        for (const mark of marks) {
            const { collectedBy } = chests.find(c => c.id === `chest_${mark}`) ?? {};
            guardNotNull(collectedBy, 'a chest nothing ticks');
            expect(marks.map(m => evaluate(collectedBy, opened(m)))).toEqual(marks.map(m => (m === mark ? 'met' : 'unmet')));
        }
    });

    it('has the save point', () => {
        expect(pinsOf('101', 'save_')).toMatchObject([{ label: 'Save point', world: [6.5, 0, 8.5] }]);
    });
});

describe('FF4-09: the outline is the ground one can come to', () => {
    it('leaves out the ground behind a wall', () => {
        const drawing = buildFfivPart('tomra', open()).find(o => o.kind === 'floorplan' && o.id === 'map-101');
        guardNotNull(drawing, 'no outline');
        const width = JSON.stringify(drawing);
        const alone = buildFfivPart('tomra', open([{ ...TOWN, rows: TOWN.rows.map(row => `${row.slice(0, 5)}    `) }, INN, STORE, KOKKOL])).find(o => o.kind === 'floorplan' && o.id === 'map-101');
        /* the picture is narrower without it, so only the count of shapes is alike */
        const shapes = (text: string): number => text.split('M').length;
        expect(shapes(width)).toBe(shapes(JSON.stringify(alone)));
        expect(width).not.toBe(JSON.stringify(alone));
    });
});

describe('FF4-10: the worlds are the ground one walks on', () => {
    it('has a pin where each place is gone into, by name', () => {
        const [first] = layersOf('overworld');
        const [second] = layersOf('underworld');
        const pinsOf = (layer: typeof first) => (layer?.landmarks ?? []).filter(l => l.id.startsWith('place_')).map(l => [l.label, l.area, l.world]);
        expect(pinsOf(first)).toEqual([['Baron', 'baron', [7.5, 0, 3.5]]]);
        expect(pinsOf(second)).toEqual([['Tomra', 'tomra', [7.5, 0, 3.5]], ['Tower of Babil', 'babil-below', [7.5, 0, 3.5]]]);
        expect(first?.name).toBe('World Map');
    });

    it('is as large as the world, and opens the way down only once the story has', () => {
        const sizes = FFIV_WORLDS.map(({ id }) => {
            const picture = buildFfivPart(`picture-${id}`, open()).find(o => o.kind === 'image');
            return picture?.kind === 'image' ? picture.width / 16 : 0;
        });
        expect(sizes).toEqual([256, 128, 64]);
        const down = layersOf('overworld')[0]?.landmarks?.find(l => l.id === 'way_down');
        guardNotNull(down?.hiddenWhen, 'no way down');
        expect(down.world).toEqual([22.5, 0, 3.5]);
        const { squares, size } = readFfivWorld(new FfivCartridge(cartridgeBytes([])), 0);
        const shut = [...squares.keys()].filter(i => squares[i] === FFIV_WAY_DOWN.shut).map(i => [i % size, Math.floor(i / size)]);
        expect(shut).toEqual([[22, 2], [21, 3], [22, 3], [23, 3], [22, 4]]);
        expect([...squares]).not.toContain(FFIV_WAY_DOWN.square);
        const raw = readFfivRaw(seedFfivConsole({ world: 0 }).memory);
        const state = raw && ffivState(raw, 1, FFIV_ALL_GROUPS);
        guardNotNull(state, 'the console read as nothing');
        expect(evaluate(down.hiddenWhen, state)).toBe('met');
        expect(evaluate(down.hiddenWhen, { ...state, flagSets: { ...state.flagSets, events: Array.from({ length: 32 }, (_, i) => (i === 6 ? 1 : 0)) } })).toBe('unmet');
    });
});

describe('FF4-11: the parts', () => {
    it('are each world and each place, then their pictures, told by number', () => {
        const parts = ffivParts();
        const count = FFIV_WORLDS.length + FFIV_PLACES.length;
        /* and one for the lists of chests and spells, before the pictures */
        expect(parts).toHaveLength(2 * count + 1);
        expect(parts.findIndex(p => p.id.startsWith('picture-'))).toBe(count + 1);
        expect(parts.filter(p => p.id !== FFIV_LISTS_ASSET && !/^Place \d+ of \d+: (map|picture)$/.test(p.label))).toEqual([]);
        expect(new Set(parts.map(p => p.id)).size).toBe(parts.length);
    });

    it('have every map of the game once: in a place, a scene’s, or left out', () => {
        const all = [...FFIV_PLACES.flatMap(p => p.floors.map(f => f.map)), ...FFIV_FILMS, ...FFIV_LEFT_OUT];
        expect(all.sort((a, b) => a - b)).toEqual(Array.from({ length: 384 }, (_, i) => i));
    });

    it('stop with the reason where the file isn’t the game’s, and say which disc is wanted', () => {
        expect(() => new FfivCartridge(new Uint8Array(100))).toThrow('100 bytes');
        expect(() => new FfivCartridge(cartridgeBytes([])).byte(0x100)).toThrow('outside the cartridge');
        expect(() => buildFfivPart('nowhere', open())).toThrow('nowhere');
        expect(ffivAssets.listAssets([], 'folder')).toEqual({ assets: [], notes: [expect.stringContaining('first disc of your US Final Fantasy Chronicles')] });
    });
});
