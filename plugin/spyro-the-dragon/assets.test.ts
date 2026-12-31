import { describe, expect, it } from 'vitest';
import { madeFile, madeLevel, madeThings, madeWorld, MADE_LEVEL } from '../spyro/level.fixtures.js';
import { buildSpyro1Level, spyro1ExtractorFor, spyro1Parts } from './assets.js';
import { SPYRO1_PLACES } from './places.js';

describe('Spyro the Dragon: building the maps', () => {
    it('SPYRO1-15: has a part for each level, whose label names none, one for how to beat the enemies and one for what there is to find', () => {
        const all = spyro1Parts();
        const parts = all.slice(0, -2);
        expect(all.slice(-2)).toEqual([{ id: 'enemies', label: 'How to beat the enemies' }, { id: 'finds', label: 'What there is to find' }]);
        expect(parts.map(p => p.locations)).toEqual(SPYRO1_PLACES.map(({ id }) => [id]));
        for (const { label } of parts) expect(label).toMatch(/^Maps, \d+ of 35$/);
    });

    it('SPYRO1-15: builds the level asked for from its own slot, with what is in it', () => {
        const start = [8192 + MADE_LEVEL.side / 2, 8192 + MADE_LEVEL.side / 2, MADE_LEVEL.ground] as const;
        const file = madeFile(12, madeWorld(madeLevel()), madeThings(start, [{ type: 0x53, at: start }]));
        const read = (offset: number, length: number): Uint8Array => file.slice(offset, offset + length);
        const outputs = buildSpyro1Level('stone_hill', read);
        expect(outputs.map(o => o.kind)).toEqual(['image', 'floorplan', 'mesh', 'location']);
        const place = outputs.at(-1);
        if (place?.kind !== 'location') throw new Error('no place');
        expect(place.location).toMatchObject({ name: 'Stone Hill', levels: ['Artisans', 'Stone Hill'], reachedWhen: { flag: 'visited_stone_hill' } });
        expect(place.location.map?.layers[0]?.landmarks.map(l => l.id)).toEqual(['corner_0', 'corner_1', 'corner_2', 'thing_0', 'portal_dark_hollow']);
        expect(() => buildSpyro1Level('kitchen', read)).toThrow('unknown');
    });

    it('SPYRO1-15: says which file to choose when none of them is the disc', () => {
        expect(spyro1ExtractorFor().listAssets([{ name: 'holiday.bin', size: 0, read: () => new Uint8Array() }], 'folder')).toMatchObject({ assets: [], notes: [expect.stringContaining('No Spyro the Dragon disc found')] });
    });
});
