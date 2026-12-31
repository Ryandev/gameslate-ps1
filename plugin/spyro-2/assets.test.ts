import { describe, expect, it } from 'vitest';
import { madeFile, madeLevel, madeThings, madeWorld, MADE_LEVEL } from '../spyro/level.fixtures.js';
import { buildSpyro2Level, spyro2ExtractorFor, spyro2Parts } from './assets.js';
import { SPYRO2_PLACES } from './places.js';

const start = [8192 + MADE_LEVEL.side / 2, 8192 + MADE_LEVEL.side / 2, MADE_LEVEL.ground] as const;
/** A disc's file with the one level in it, by its place in the game's lists. */
function readerOf(at: number) {
    const file = madeFile(15 + 2 * at, madeWorld(madeLevel(), 'second'), madeThings(start, [{ type: 1, at: start, kept: 0x7d, worth: 5 }], 'second'));
    return (offset: number, length: number): Uint8Array => file.slice(offset, offset + length);
}

describe('Spyro 2: building the maps', () => {
    it('SPYRO2-16: has a part for each level, whose label names none', () => {
        const parts = spyro2Parts();
        expect(parts.map(p => p.locations)).toEqual(SPYRO2_PLACES.map(({ id }) => [id]));
        for (const { label } of parts) expect(label).toMatch(/^Maps, \d+ of 29$/);
    });

    it('SPYRO2-16: builds the level asked for from its own slot, with what is in it', () => {
        const outputs = buildSpyro2Level('glimmer', readerOf(1));
        expect(outputs.map(o => o.kind)).toEqual(['image', 'floorplan', 'mesh', 'location']);
        const place = outputs.at(-1);
        if (place?.kind !== 'location') throw new Error('no place');
        expect(place.location).toMatchObject({ name: 'Glimmer', levels: ['Summer Forest', 'Glimmer'], reachedWhen: { flag: 'visited_glimmer' } });
        expect(place.location.map?.layers[0]?.landmarks.map(l => l.id)).toEqual(['corner_0', 'corner_1', 'corner_2', 'thing_0', 'portal_idol_springs']);
        expect(() => buildSpyro2Level('kitchen', readerOf(1))).toThrow('unknown');
        expect(() => buildSpyro2Level('idol_springs', readerOf(1))).toThrow('empty');
    });

    it('SPYRO2-16: a speedway is flown, so all of its ground is shown and nothing opens; a home stands in no other', () => {
        const mapOf = (at: number, id: string) => {
            const place = buildSpyro2Level(id, readerOf(at)).at(-1);
            if (place?.kind !== 'location') throw new Error(id);
            return place.location;
        };
        expect(mapOf(7, 'ocean_speedway').map?.layers[0]?.drawnWhen).toBeUndefined();
        expect(mapOf(9, 'autumn_plains').levels).toBeUndefined();
    });

    it('SPYRO2-16: says which file to choose when none of them is the disc', () => {
        expect(spyro2ExtractorFor().listAssets([{ name: 'holiday.bin', size: 0, read: () => new Uint8Array() }], 'folder')).toMatchObject({ assets: [], notes: [expect.stringContaining('No Spyro 2 disc found')] });
    });
});
