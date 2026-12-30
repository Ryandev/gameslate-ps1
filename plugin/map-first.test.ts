import type { InputFile } from '@mabelguide/sdk';
import { currentLocationFirst } from '@mabelguide/sdk/assets-core';
import { describe, expect, it, vi } from 'vitest';
import assets from './assets.js';
import { SOTN_US_BUILD } from './castlevania-sotn/addresses.js';
import { SOTN_ZONES } from './castlevania-sotn/places.js';
import { FFT_US_BUILD } from './final-fantasy-tactics/addresses.js';
import { FFT_WORLD_NODES } from './final-fantasy-tactics/places.js';
import { LOM_US_BUILD } from './legend-of-mana/addresses.js';
import { LOM_LANDS } from './legend-of-mana/places.js';
import { XG_US_CD1_BUILD } from './xenogears/addresses.js';
import { XG_FIELD_LOCATIONS } from './xenogears/places.js';
import { VS_US_BUILD } from './vagrant-story/addresses.js';
import { VS_AREAS } from './vagrant-story/places.js';

/* a listing reads nothing of a disc but which one it is: here, the file's name */
vi.mock(import('./psx-iso.js'), async importOriginal => ({
    ...(await importOriginal()),
    openPsxDisc: (file: InputFile) => ({ buildId: file.name }) as never,
}));

/* Xenogears lists by which files its disc has: here, all of them, empty */
vi.mock(import('./xenogears/addresses.js'), async importOriginal => ({
    ...(await importOriginal()),
    openXgDiscFs: () => ({ discNumber: 1, fatCount: 0, fileEntry: () => null, fileSize: () => 2048, readFile: () => null }),
}));

const listed = (gameId: string, buildId: string) => {
    const extractor = assets.extractors.get(gameId)?.();
    if (!extractor) throw new Error(`no extractor for ${gameId}`);
    return extractor.listAssets([{ name: buildId, size: 0, read: () => new Uint8Array() }], 'folder').assets;
};

/* how many parts come before the first that makes no map, and how many make one */
const mapsBeforeOthers = (parts: ReturnType<typeof listed>) => ({
    first: parts.findIndex(p => p.locations === undefined),
    maps: parts.filter(p => p.locations !== undefined).length,
});

describe("a build makes the player's own map first (the core's MAP-51)", () => {
    it('VS-10: Vagrant Story: the area and its pictures, the other areas, their pictures, then the rest', () => {
        const parts = listed('vagrant-story', VS_US_BUILD);
        const areas = VS_AREAS.map(a => a.id);
        const picturesOf = (id: string) => parts.filter(p => p.id.startsWith('picture-') && p.locations?.includes(id)).map(p => p.id);
        /* every outline before any picture */
        const maps = [...areas, ...areas.flatMap(picturesOf)];
        expect(parts.slice(0, maps.length).map(p => p.id)).toEqual(maps);
        expect(mapsBeforeOthers(parts)).toEqual({ first: maps.length, maps: maps.length });
        for (const id of areas) {
            const expected = [id, ...picturesOf(id)];
            expect(expected.length).toBeGreaterThan(1);
            expect(parts.filter(p => p.locations?.includes(id)).map(p => p.id)).toEqual(expected);
            expect(currentLocationFirst(parts, id).slice(0, expected.length).map(p => p.id)).toEqual(expected);
        }
    });

    it("FFT-24: Final Fantasy Tactics: every place's outline, their pictures, then the rest; the Deep Dungeon has no picture (FFT-21)", () => {
        const parts = listed('final-fantasy-tactics', FFT_US_BUILD);
        const places = ['ivalice-world-map', ...FFT_WORLD_NODES.map(n => n.id), 'ivalice-interlude'];
        const picturesOf = (id: string) => parts.filter(p => p.id.startsWith('picture-') && p.locations?.includes(id)).map(p => p.id);
        const maps = [...places, ...places.flatMap(picturesOf)];
        expect(parts.slice(0, maps.length).map(p => p.id)).toEqual(maps);
        expect(mapsBeforeOthers(parts)).toEqual({ first: maps.length, maps: maps.length });
        expect(places.filter(id => picturesOf(id).length === 0)).toEqual(['deep-dungeon']);
        for (const id of places) {
            const expected = [id, ...picturesOf(id)];
            expect(currentLocationFirst(parts, id).slice(0, expected.length).map(p => p.id)).toEqual(expected);
        }
    });

    it('XG-21: Xenogears: the place and its pictures, the other places, their pictures, then the rest', () => {
        const parts = listed('xenogears', XG_US_CD1_BUILD);
        const places = ['ignis-world-map', ...XG_FIELD_LOCATIONS.map(l => l.id)];
        const picturesOf = (id: string) => parts.filter(p => p.id.startsWith('picture-') && p.locations?.includes(id)).map(p => p.id);
        const maps = [...places, ...places.flatMap(picturesOf)];
        expect(parts.slice(0, maps.length).map(p => p.id)).toEqual(maps);
        expect(mapsBeforeOthers(parts)).toEqual({ first: maps.length, maps: maps.length });
        for (const id of places) {
            const expected = [id, ...picturesOf(id)];
            expect(expected.length, id).toBeGreaterThan(1);
            expect(currentLocationFirst(parts, id).slice(0, expected.length).map(p => p.id)).toEqual(expected);
        }
    });

    it('LOM-05: Legend of Mana: the place, the other lands and the world map, then the rest', () => {
        const parts = listed('legend-of-mana', LOM_US_BUILD);
        const places = ['world-map', ...LOM_LANDS.map(l => l.id)];
        expect(mapsBeforeOthers(parts)).toEqual({ first: places.length, maps: places.length });
        for (const id of places) {
            expect(parts.filter(p => p.locations?.includes(id)).map(p => p.id)).toEqual([id]);
            expect(currentLocationFirst(parts, id)[0]?.id).toBe(id);
        }
    });

    it("SOTN-49, SOTN-50: Symphony of the Night: the castle's drawing, the zone, its picture; the other maps, then the rest", () => {
        const parts = listed('castlevania-sotn', SOTN_US_BUILD);
        const ids = parts.map(p => p.id);
        const castles = ['sotn-normal-castle', 'sotn-inverted-castle'];
        const zones = SOTN_ZONES.map(z => z.id);
        const pictures = [...castles, ...zones];
        const plans = pictures.map(id => `plan-${id}`);
        /* every plain map before any picture, and every picture before the icons and lists */
        expect(ids.slice(0, plans.length + pictures.length)).toEqual([...plans, ...pictures]);
        for (const { id, inverted } of SOTN_ZONES) {
            /* neither is on a castle's map, so neither waits for one */
            const offTheMap = id === 'prologue-bloodlines' || id === 'nightmare';
            const castle = inverted ? 'plan-sotn-inverted-castle' : 'plan-sotn-normal-castle';
            /* never the castle's picture, which takes over a minute */
            const expected = [...(offTheMap ? [] : [castle]), `plan-${id}`, id];
            expect(parts.filter(p => p.locations?.includes(id)).map(p => p.id)).toEqual(expected);
            expect(currentLocationFirst(parts, id).slice(0, expected.length).map(p => p.id)).toEqual(expected);
        }
    });
});
