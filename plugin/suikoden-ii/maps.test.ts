import { guardNotNull, LocationMetaSchema, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { discOf } from '../suikoden/files.fixtures.js';
import { Suikoden2Area } from './area.js';
import { buildSuikoden2Part, suikoden2Assets, suikoden2Parts } from './assets.js';
import { Suikoden2Disc } from './disc.js';
import { areaBytes, BASE, PERSON, THING, u32, type MadeUpEvent, type MadeUpScreen } from './files.fixtures.js';
import { readSuikoden2Ground } from './ground.js';
import { suikoden2Names, suikoden2Text, SUIKODEN2_THINGS } from './names.js';
import { openSuikoden2Overlay, unpackLong } from './overlay.js';
import { paintSuikoden2Ground } from './paint.js';
import { SUIKODEN2_PLACES, SUIKODEN2_SCENES, SUIKODEN2_WORLDS, suikoden2FileOf, suikoden2PlaceOf } from './places.js';
import { readSuikoden2Events, readSuikoden2Figures } from './script.js';
import { doorsOf, treasuresOf, waysOf } from './ways.js';

/** Six tiles by four; a wall (2) cuts the right third off. */
const ROW = [1, 1, 1, 1, 2, 1];
const TOWN: MadeUpScreen = {
    width: 6, height: 4, layers: [[3, ...new Array<number>(23).fill(0)], [...ROW, ...ROW, ...ROW, ...ROW]], walkedOn: 2,
    things: [{ x: 4, y: 6, layer: 2 }],
    figures: [{ x: 7, y: 6, kind: THING }, { x: 2, y: 5, kind: PERSON }],
    events: [
        /* a door after more of the story, elsewhere; the same as it is at first, into the house; and a scene that ends there */
        { begins: [0x03, 9, 1, 0x01, 2, 4, 0x02, 1, 2], script: [0x0d, 7, 1, 3, 0, 5, 5] },
        { begins: [0x01, 2, 4, 0x02, 1, 2], script: [0x0c, 1, 2, 3] },
        { begins: [0x01, 6, 6, 0x02, 8, 8], script: [...new Array<number[]>(11).fill([0x12]).flat(), 0x0c, 1, 0, 0] },
        /* a chest with a mark of its own, somebody who gives a thing, and a thing without a mark */
        { begins: [0x05, 8, 0x1c, 3, 4], script: [0x61, 3, 4, 0x1e, 0, 4, 0, 2, 0x10, 0] },
        { begins: [0x05, 9, 0x04, 5, 8], script: [0x09, 5, 8, 0x1e, 0, 4, 0, 1, 0, 0] },
        { begins: [0x05, 8], script: [0x1e, 0, 4, 0, 1, 0, 0] },
    ],
};
const HOUSE: MadeUpScreen = { width: 2, height: 3, layers: [new Array<number>(6).fill(1)], walkedOn: 1, events: [{ begins: [0x01, 1, 2, 0x0b, 5], script: [0x0c, 0, 3, 3] }] };
/** Letters of the game's own: "Hat". */
const HAT = [0x42, 0x11, 0x24];
const things = Object.fromEntries(SUIKODEN2_THINGS.map(({ file, bytes }) => {
    const table = new Uint8Array(3 * bytes);
    table.set(file === 'BOGU' ? HAT : [0x3b], 2 * bytes);
    return [file, table];
}));
const disc = (): Suikoden2Disc => new Suikoden2Disc(discOf({ ...things, VB05: areaBytes([TOWN, HOUSE]) }));

function layersOf(outputs: readonly AssetOutput[]) {
    const found = outputs.find(o => o.kind === 'location');
    guardNotNull(found, 'no place was built');
    return LocationMetaSchema.parse(found.location).map?.layers ?? [];
}
const areaOf = (screens: readonly MadeUpScreen[]) => new Suikoden2Area('VB05', areaBytes(screens));
function groundOf(screen: MadeUpScreen) {
    const ground = areaOf([screen]).ground(0);
    guardNotNull(ground, 'no ground');
    return ground;
}

describe('SUIKO2-01: the disc’s files are unpacked, or the part fails with its reason', () => {
    it('unpacks the new packing: bytes as they are, and stretches from what came before', () => {
        /* three bytes, then five from the first of them on; nought ends it */
        const stream = [0b11100000, 1, 2, 3, 0x00, 0x13, 0x00, 0x00];
        expect([...unpackLong(Uint8Array.from(stream), 8, 'x')]).toEqual([1, 2, 3, 1, 2, 3, 1, 2]);
        expect(() => unpackLong(Uint8Array.from(stream), 7, 'x')).toThrow(/longer than 7/);
        expect(() => unpackLong(Uint8Array.from(stream), 9, 'x')).toThrow(/8 bytes, not 9/);
        expect(() => unpackLong(Uint8Array.from(stream.slice(0, 4)), 8, 'x')).toThrow(/ends early/);
    });

    it('knows by the first word which of the two spots a file is loaded at', () => {
        expect(openSuikoden2Overlay('x', Uint8Array.from([...u32(BASE + 4), 0, 0, 0, 0])).pointer(0)).toBe(4);
        expect(openSuikoden2Overlay('x', Uint8Array.from([...u32(0x8015dc54), 0, 0, 0, 0])).pointer(0)).toBe(4);
    });

    it('refuses a packing it doesn’t know', () => {
        expect(() => openSuikoden2Overlay('x', Uint8Array.from([...u32(BASE), 1, 0, 0, 0, 2, 7, 0, 0])).unpack(4, 1)).toThrow(/not known, 2/);
    });
});

describe('SUIKO2-02: a screen is the game’s own ground, pixel for pixel', () => {
    const at = (screen: MadeUpScreen, x: number, y: number): number[] => {
        const { width, pixels } = paintSuikoden2Ground(groundOf(screen));
        return [...pixels.subarray(4 * (y * width + x), 4 * (y * width + x) + 4)];
    };
    const [red, green, blue, grey] = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [132, 132, 132, 255]];

    it('draws the layers from the farthest to the nearest, and what stands on them', () => {
        expect(at(TOWN, 20, 0)).toEqual(red);
        expect(at(TOWN, 4 * 16, 0)).toEqual(green);
        expect(at(TOWN, 0, 0)).toEqual(blue);
        /* a thing's place is its foot: it is a tile high above it */
        expect(at(TOWN, 32, 32)).toEqual(grey);
        expect(at(TOWN, 32, 48)).toEqual(red);
    });

    it('leaves out a thing that waits where there is no ground', () => {
        const empty = { ...TOWN, width: 6, height: 4, layers: [[...ROW, ...new Array<number>(18).fill(0)]], walkedOn: 1 };
        expect(at({ ...empty, things: [{ x: 4, y: 8, layer: 1 }] }, 32, 48)[3]).toBe(0);
        expect(at({ ...empty, things: [{ x: 4, y: 4, layer: 1 }] }, 32, 16)).toEqual(grey);
    });

    it('SUIKO2-13: shows no figure, whatever the screen’s scripts bring onto it as it opens', () => {
        const [show, hide, first] = [0x00, 0x01, 8];
        const opening = (order: number): MadeUpScreen => ({ ...TOWN, events: [{ begins: [0x04, 9, 1], script: [order, first] }] });
        const picture = (screen: MadeUpScreen): string => Buffer.from(paintSuikoden2Ground(groundOf(screen)).pixels).toString('hex');
        const bare = picture({ ...TOWN, figures: [], events: [] });
        for (const screen of [TOWN, opening(show), opening(hide)]) expect(picture(screen)).toBe(bare);
    });

    it('puts one floor for the screens that are on one ground, and the player where the picture has them', () => {
        const [town, house] = layersOf(buildSuikoden2Part('vb05', disc()));
        const [scale = 0] = town?.affine ?? [];
        expect(scale * 12).toBe(1000);
        expect(town).toMatchObject({ id: 'vb05-0', name: 'Outside', rooms: [0] });
        expect(house).toMatchObject({ id: 'vb05-1', name: 'Indoors', rooms: [1] });
        const image = buildSuikoden2Part('picture-vb05', disc()).find(o => o.kind === 'image');
        expect(image).toMatchObject({ id: 'vb05-0', width: 2 * 96, height: 2 * 64 });
    });
});

describe('SUIKO2-03: the outline is the floor that can be walked on', () => {
    it('ends at a wall and at a thing that stands in the way', () => {
        const { width, floor } = readSuikoden2Ground(groundOf(TOWN), [{ x: 3, y: 2 }]);
        const on = (x: number, y: number): number => floor[y * width + x] ?? -1;
        expect([on(0, 0), on(7, 7), on(8, 0), on(11, 0)]).toEqual([1, 1, 0, 0]);
        /* the block is over halves 4 and 5, two high from its foot */
        expect([on(3, 4), on(4, 4), on(5, 5), on(6, 4), on(4, 3), on(4, 6)]).toEqual([1, 0, 0, 1, 1, 1]);
    });
});

describe('SUIKO2-04: the ways out and what is found are pins', () => {
    it('has a door once, as it is when one first comes, and not a scene’s change of place', () => {
        const [area, ground] = [areaOf([TOWN, HOUSE]), readSuikoden2Ground(groundOf(TOWN), [{ x: 3, y: 2 }])];
        const [first] = area.screens();
        guardNotNull(first, 'no screen');
        expect(doorsOf(readSuikoden2Events(area, first), 0, ground)).toEqual([{ screen: 0, event: 1, way: { place: null, screen: 1, x: 2, y: 3 }, at: { x: 3, y: 1.5 } }]);
    });

    it('has every door of the screens that share a ground, though each counts its own events from nought', () => {
        const other: MadeUpScreen = { ...TOWN, on: 0, figures: [], events: [{ begins: [], script: [] }, { begins: [0x01, 6, 7, 0x02, 6, 7], script: [0x0c, 1, 3, 3] }] };
        const [town] = layersOf(buildSuikoden2Part('vb05', new Suikoden2Disc(discOf({ ...things, VB05: areaBytes([TOWN, HOUSE, other]) }))));
        expect(town?.rooms).toEqual([0, 2]);
        expect(town?.landmarks.filter(p => p.kind === 'exit').map(p => p.id)).toEqual(['exit_vb05-0_0_1', 'exit_vb05-0_2_1']);
    });

    it('has a thing that marks itself as taken, by the disc’s own name for it, and nobody who gives one', () => {
        const [town] = layersOf(buildSuikoden2Part('vb05', disc()));
        const found = town?.landmarks.filter(p => p.id.startsWith('treasure')) ?? [];
        expect(found.map(p => p.id)).toEqual(['treasure_vb05-0_3', 'treasure_vb05-0_3_taken']);
        expect(found[0]).toMatchObject({ label: 'Treasure', world: [7, 0, 6], collectedBy: { bit: { set: 'taken', index: 3, mask: 4 } }, context: 'Holds Hat.' });
        expect(town?.landmarks.filter(p => p.kind === 'exit').map(p => p.label)).toEqual(['To Indoors']);
    });

    it('leaves a person who gives a thing out', () => {
        const area = areaOf([TOWN]);
        const [first] = area.screens();
        guardNotNull(first, 'no screen');
        expect(treasuresOf(readSuikoden2Events(area, first), readSuikoden2Figures(area, first)).map(t => t.event)).toEqual([3]);
    });

    it('takes a door’s place from what is got ready at it, then as the screen opens, then from farther off', () => {
        const [atDoor, opening, far] = [{ begins: [0x01, 2, 4, 0x02, 3, 5], script: [0x1f, 1, 1, 10] }, { begins: [], script: [0x1f, 1, 1, 13] }, { begins: [0x01, 60, 62, 0x02, 3, 5], script: [0x1f, 1, 1, 14] }];
        const world = { begins: [0x01, 2, 4, 0x02, 3, 5], script: [0x1f, 2, 12, 1] };
        const placesOf = (events: readonly MadeUpEvent[]) => {
            const area = areaOf([{ ...TOWN, events: [{ begins: [0x01, 2, 4, 0x02, 1, 2], script: [0x20, 2, 1, 5, 5] }, ...events] }]);
            const [first] = area.screens();
            guardNotNull(first, 'no screen');
            return doorsOf(readSuikoden2Events(area, first), 0, readSuikoden2Ground(groundOf(TOWN), [{ x: 3, y: 2 }])).map(d => d.way.place);
        };
        expect(placesOf([opening, far, atDoor])).toEqual([{ zone: 1, area: 10 }]);
        expect(placesOf([far, opening])).toEqual([{ zone: 1, area: 13 }]);
        expect(placesOf([far])).toEqual([{ zone: 1, area: 14 }]);
        /* the World Map has no second screen to come out on */
        expect(placesOf([world, far])).toEqual([{ zone: 1, area: 14 }]);
        expect(placesOf([world])).toEqual([]);
        /* somewhere the story takes him to once is no door */
        expect(placesOf([atDoor, { begins: [0x04, 9, 1, 0x01, 8, 9, 0x02, 6, 7], script: [0x09, 9, 1, 0x20, 2, 1, 9, 9] }])).toEqual([{ zone: 1, area: 10 }]);
        const walked = (who: number): MadeUpEvent => ({ begins: [0x01, 8, 9, 0x02, 6, 7], script: [0x04, who, 8, 6, 8, 0x20, 2, 1, 9, 9] });
        expect(placesOf([atDoor, walked(9)])).toHaveLength(1);
        expect(placesOf([atDoor, walked(0)])).toHaveLength(2);
    });

    it('follows a place that was got ready before it is gone to', () => {
        const go = [{ at: 0, kind: 0x1f, args: [1, 2, 3] }, { at: 0, kind: 0x20, args: [0, 0xfa, 7, 8] }];
        expect(waysOf({ commands: go })).toEqual([{ place: { zone: 2, area: 3 }, screen: null, x: 7, y: 8 }]);
        expect(waysOf({ commands: go.slice(1) })).toEqual([]);
        expect(waysOf({ commands: go.slice(1) }, () => ({ zone: 4, area: 5 }))[0]?.place).toEqual({ zone: 4, area: 5 });
    });
});

describe('SUIKO2-05: a place is named by the game’s own numbers, and later forms are places of their own', () => {
    it('has each file in one place, and no name twice', () => {
        const files = SUIKODEN2_PLACES.flatMap(p => p.files);
        expect(new Set(files).size).toBe(files.length);
        expect(files.filter(f => SUIKODEN2_SCENES.has(f))).toEqual([]);
        const names = SUIKODEN2_PLACES.map(p => p.name);
        expect(new Set(names).size).toBe(names.length);
        expect(suikoden2PlaceOf(suikoden2FileOf(1, 4) ?? '')?.name).toBe('Ryube');
        expect(suikoden2FileOf(12, 1)).toBeNull();
        /* a name for a screen is for one of the place's own */
        expect(SUIKODEN2_PLACES.flatMap(p => Object.keys(p.rooms).filter(room => !p.files.includes(room.slice(0, 4))))).toEqual([]);
    });

    it('lists every outline before the pictures, and says why there is nothing without the disc', () => {
        const parts = suikoden2Parts();
        expect(parts.length).toBe(2 * (SUIKODEN2_PLACES.length + SUIKODEN2_WORLDS.length));
        expect(parts.findIndex(p => p.id.startsWith('picture-'))).toBe(parts.length / 2);
        expect(suikoden2Assets.listAssets([], 'files').notes[0]).toMatch(/No Suikoden II disc found/);
        expect(() => buildSuikoden2Part('nowhere', disc())).toThrow(/unknown/);
    });
});

describe('SUIKO2-06: names of things are the disc’s', () => {
    it('reads the game’s letters, and has nothing for a row that isn’t in them', () => {
        expect(suikoden2Text(Uint8Array.from([0xa8, ...HAT, 0x10, 0x99, 0, 0xff]))).toBe('Hat 1');
        expect(suikoden2Text(Uint8Array.from([0x42, 0x07]))).toBeNull();
        expect(suikoden2Text(Uint8Array.from([0]))).toBeNull();
        expect(suikoden2Names(Uint8Array.from([0, 0, 0, 0, ...HAT, 0]), 4)).toEqual([null, 'Hat']);
    });
});
