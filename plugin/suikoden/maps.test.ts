import { guardNotNull, LocationMetaSchema, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SuikodenArea } from './area.js';
import { buildSuikodenPart, suikodenAssets, suikodenParts } from './assets.js';
import { SuikodenDisc } from './disc.js';
import { areaBytes, chest, discOf, door, END, PERSON, packed, programBytes, worldBytes, type MadeUpScreen } from './files.fixtures.js';
import { readSuikodenGround } from './ground.js';
import { unpackSuikoden } from './overlay.js';
import { SUIKODEN_LEFT_OUT, SUIKODEN_PLACES, SUIKODEN_WORLDS, SUIKODEN_ZONES, suikodenFileOf, suikodenPlaceOf, SUIKODEN_FILMS } from './places.js';
import { readSuikodenEvents } from './script.js';
import { doorsOf } from './ways.js';

/** Six tiles by four; a wall (1) cuts the right third off. */
const TOWN: MadeUpScreen = {
    width: 6, height: 4, tiles: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    things: [{ x: 4, y: 2 }],
    events: [
        door([2, 4], [0, 0], [1, 2, 4]),
        door(null, [6, 6], [0xff, 0]),
        /* the same door as the story has it later, and a scene that ends in the house too */
        { begins: [0x07, 5, 1, 0x0b, 2, 4, 0x0c, 0, 0], script: [0x10, 0, 0, 0x03, 1, 2, 4] },
        { begins: [0x0b, 5, 5, 0x0c, 5, 5], script: [...Array.from({ length: 9 }, () => 0x0c), 0x03, 1, 0, 0] },
        chest(6, 5, [170, 4], [0x49, 25]),
        chest(1, 6, [171, 8], [0x4c, 3, 50, 7, 0]),
        /* somebody who gives a thing and isn't gone after */
        { x: 1, y: 1, flags: PERSON, begins: [0x05], script: [0x49, 26, END] },
    ],
};
const HOUSE: MadeUpScreen = { width: 2, height: 3, tiles: [0, 0, 0, 0, 0, 0], events: [door([1, 1], [4, 4], [0, 3, 1]), door([1, 1], [0, 0], [0xfc, 7, 0, 1, 1])] };
const disc = (extra: Record<string, Uint8Array> = {}): SuikodenDisc => new SuikodenDisc(discOf({
    VA1: areaBytes([TOWN, HOUSE]), MAIN: programBytes({ 0: [{ screen: 0, corner: [40, 50], arrives: [3, 5] }, { screen: 0, corner: [0, 0], arrives: [3, 5] }, { screen: 0, corner: [40, 50], arrives: [1, 1] }] }),
    A_DATA: worldBytes((x, y) => (x === 9 && y === 4 ? 2 : 0)), ...extra,
}));

function locationOf(outputs: readonly AssetOutput[]) {
    const found = outputs.find(o => o.kind === 'location');
    guardNotNull(found, 'no place was built');
    return LocationMetaSchema.parse(found.location);
}
const layersOf = (outputs: readonly AssetOutput[]) => locationOf(outputs).map?.layers ?? [];
function pictureOf(outputs: readonly AssetOutput[], id: string) {
    const found = outputs.find(o => o.kind === 'image' && o.id === id);
    if (found?.kind !== 'image') throw new Error(`no picture ${id}`);
    const { width, height, pixels } = found;
    return { width, height, at: (x: number, y: number): number[] => [...pixels.subarray(4 * (y * width + x), 4 * (y * width + x) + 4)] };
}

describe('SUIKO-04: a screen is the game’s own ground, pixel for pixel', () => {
    it('draws the ground and what stands on it, small screens double', () => {
        const town = pictureOf(buildSuikodenPart('picture-va1', disc()), 'va1-0');
        expect(town).toMatchObject({ width: 2 * 6 * 16, height: 2 * 4 * 16 });
        /* tile 0 is the first colour, tile 1 the second; the thing is drawn over the ground in its own, the third */
        expect(town.at(0, 0)).toEqual([255, 0, 0, 255]);
        expect(town.at(2 * 4 * 16, 0)).toEqual([0, 255, 0, 255]);
        expect(town.at(2 * 4 * 8 - 1, 2 * 2 * 8)).toEqual([255, 0, 0, 255]);
        expect(town.at(2 * 4 * 8, 2 * 2 * 8)).toEqual([0, 0, 255, 255]);
    });

    it('leaves out what the screen’s own script takes away whenever anybody is there', () => {
        /* the mark of the cave that leads to the village, and one that the village sets itself */
        const [CAVE, OWN] = [[0x4e1 - 0x414, 1 << 2], [0x4e7 - 0x414, 1 << 0]] as const;
        const hiding = (marks: readonly (readonly number[])[]): MadeUpScreen => ({ ...TOWN, events: [...TOWN.events, { begins: marks.flatMap(m => [0x07, ...m]), script: [0x0f, 0] }] });
        const [GROUND, THING] = [[255, 0, 0, 255], [0, 0, 255, 255]];
        const at = (place: string, marks: readonly (readonly number[])[]) => pictureOf(buildSuikodenPart(`picture-${place}`, disc({ [place.toUpperCase()]: areaBytes([hiding(marks)]) })), `${place}-0`).at(2 * 4 * 8, 2 * 2 * 8);
        expect(at('vi1', [CAVE])).toEqual(GROUND);
        expect(at('vi1', [CAVE, OWN])).toEqual(THING);
        expect(at('vi1', [])).toEqual(THING);
        expect(at('va1', [CAVE])).toEqual(THING);
    });

    it('puts the player where the picture has them', () => {
        const [town] = layersOf(buildSuikodenPart('va1', disc()));
        const [scale = 0, , left, , down, top] = town?.affine ?? [];
        /* twelve halves of a tile across a drawing 1000 wide */
        expect([scale * 12, down, left, top]).toEqual([1000, scale, 0, 0]);
        expect(town?.viewBox).toEqual([1000, expect.closeTo(1000 * 4 / 6)]);
        expect(town).toMatchObject({ rooms: [0], name: 'Outside', headingOffsetDeg: 0, headingSign: 1 });
    });

    it('builds the same place with its pictures as without', () => {
        expect(locationOf(buildSuikodenPart('picture-va1', disc()))).toEqual(locationOf(buildSuikodenPart('va1', disc())));
    });
});

describe('SUIKO-08: the outline is the ground that can be come to', () => {
    it('stops at a wall and at a thing in the way, and leaves out what nothing leads to', () => {
        const [screen] = new SuikodenArea('VA1', areaBytes([TOWN, HOUSE])).screens();
        guardNotNull(screen, 'no screen');
        const { width, height, floor } = readSuikodenGround(screen.section, [{ x: 1, y: 1 }]);
        const rows = Array.from({ length: height }, (_, y) => [...floor.subarray(y * width, (y + 1) * width)].join(''));
        expect(rows).toEqual(['111111110000', '111111110000', '111100110000', '111100110000', '111111110000', '111111110000', '111111110000', '111111110000']);
        /* with nobody ever there, all the open ground is drawn */
        expect(readSuikodenGround(screen.section, []).floor[11]).toBe(1);
    });
});

describe('SUIKO-09: ways out and treasure are what the scripts say', () => {
    const pins = () => layersOf(buildSuikodenPart('va1', disc())).map(l => l.landmarks.filter(p => p.kind !== 'calibration'));

    it('has each door once, by where it leads: a scene that ends elsewhere is none', () => {
        const [town = [], house = []] = pins();
        expect(town.filter(p => p.kind === 'exit').map(({ label, area, world }) => [label, area, world])).toEqual([['To Home', 'va1', [4, 0, 1]], ['To the World Map', 'world-a', [4, 0, 7]]]);
        expect(house.map(({ label, area }) => [label, area])).toEqual([['To Outside', 'va1'], ['To Mt. Tigerwolf', 'va8']]);
    });

    it('keeps two ways to the World Map that are apart, and no way to where one is', () => {
        const events = readSuikodenEvents(new SuikodenArea('VA1', areaBytes([{ ...TOWN, events: [door([0, 0], [6, 6], [0xff, 0]), door([1, 1], [6, 6], [0xff, 0]), door([40, 40], [6, 6], [0xff, 0]), door([3, 3], [3, 3], [0, 1, 1])] }])), 0);
        expect(doorsOf(events, 0, { width: 12, height: 8, floor: new Uint8Array(96) }).map(d => d.event)).toEqual([0, 2]);
    });

    it('says a treasure lies there, and what only once it is taken', () => {
        const treasure = pins()[0]?.filter(p => p.category === 'treasure') ?? [];
        expect(treasure.map(p => p.label)).toEqual(['Treasure', 'Treasure: Medicine', 'Treasure', 'Treasure: 750 potch']);
        const taken = { bit: { set: 'marks', index: 170, mask: 4 } };
        expect(treasure[0]).toMatchObject({ world: [7, 0, 6], collectedBy: taken, contextRevealWhen: taken });
        expect(treasure[1]).toMatchObject({ revealWhen: taken });
    });
});

describe('SUIKO-10: the World Map is the game’s own ground, in parts', () => {
    it('shows the running water where the ground has nothing', () => {
        const picture = pictureOf(buildSuikodenPart('picture-world-a', disc()), 'world-a');
        expect(picture).toMatchObject({ width: 2560, height: 1920 });
        /* tile 1 is the water, of the first colour, and tile 2 is land */
        expect(picture.at(0, 0)).toEqual([255, 0, 0, 255]);
        expect(picture.at(9 * 16, 4 * 16)).toEqual([0, 255, 0, 255]);
    });

    it('has a place where it is gone into, once for each spot, and none the story alone goes to', () => {
        const [layer] = layersOf(buildSuikodenPart('world-a', disc()));
        expect(layer?.landmarks.filter(p => p.kind === 'exit').map(({ label, area, world }) => [label, area, world])).toEqual([['Gregminster', 'va1', [50.5, 0, 58.5]]]);
    });
});

describe('SUIKO-11: a file that isn’t as documented stops its own map, with the reason', () => {
    it('fails alone', () => {
        const broken = disc({ VA2: areaBytes([TOWN]).subarray(0, 900) });
        expect(() => buildSuikodenPart('va2', broken)).toThrow('VA2');
        expect(layersOf(buildSuikodenPart('va1', broken))).toHaveLength(2);
        expect(() => buildSuikodenPart('va3', broken)).toThrow('no DATA/01_AREA.A/VA3.BIN on this disc');
        expect(() => buildSuikodenPart('nowhere', broken)).toThrow('unknown Suikoden part');
    });

    it('unpacks copies as well as bytes, and nothing that is too short or too long', () => {
        const pack = (bytes: number[]): Uint8Array => Uint8Array.from(bytes);
        /* "ab", then two of the last two, then a run of eight new ones */
        const mixed = pack([0b1100, 1, 2, 0x82, 0xc0, 3, 4, 5, 6, 7, 8, 9, 10]);
        expect([...unpackSuikoden(mixed, 12, 'test')]).toEqual([1, 2, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        /* three from the start of the last 1024, where the first byte was put */
        expect([...unpackSuikoden(pack([0b1000, 7, 8, 9, 3, 0xde]), 6, 'test')]).toEqual([7, 8, 9, 7, 8, 9]);
        expect(() => unpackSuikoden(mixed, 11, 'test')).toThrow('longer than 11');
        expect(() => unpackSuikoden(mixed, 13, 'test')).toThrow('is 12 bytes, not 13');
        expect(() => unpackSuikoden(pack([0b1, 0xc0, 1]), 8, 'test')).toThrow('ends early');
        expect(packed(Uint8Array.from([5]))).toEqual([2, 0, 0, 0, 0, 5]);
    });
});

describe('what is offered to build', () => {
    it('has every outline before any picture, and every file the game has a number for in one place', () => {
        const ids = suikodenParts().map(p => p.id);
        const first = ids.findIndex(id => id.startsWith('picture-'));
        expect(first).toBe(ids.length / 2);
        expect(ids.slice(first).every(id => id.startsWith('picture-'))).toBe(true);
        expect(new Set(ids).size).toBe(ids.length);
        const files = SUIKODEN_ZONES.flat().filter(f => f !== null);
        expect(files.filter(f => suikodenPlaceOf(f) === undefined && !SUIKODEN_FILMS.has(f) && !SUIKODEN_LEFT_OUT.has(f))).toEqual([]);
        expect(SUIKODEN_PLACES.flatMap(p => p.files).filter(f => !files.includes(f))).toEqual([]);
        expect(suikodenFileOf(1, 0x20)).toBe('VB5AG');
        expect(SUIKODEN_WORLDS.map(w => w.zone)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11]);
    });

    it('says so when there is no disc to read', () => {
        const { assets, notes } = suikodenAssets.listAssets([{ name: 'other.bin', size: 10, read: () => new Uint8Array(0) }], 'files');
        expect(assets).toEqual([]);
        expect(notes?.[0]).toMatch(/^No Suikoden disc found/);
    });
});
