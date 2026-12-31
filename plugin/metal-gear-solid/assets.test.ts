import { describe, expect, it } from 'vitest';
import { buildMgsPart, mgsExtractorFor, mgsParts } from './assets.js';
import { MGS_PLACE_IDS, mgsPlaceOnMap } from './places.js';
import { openMgsPlaces } from './world/place.js';
import { madeUpDisc } from './world/stage.fixtures.js';

describe('Metal Gear Solid: building the maps', () => {
    it('MGS-08: has a part for each place, whose label names none', () => {
        const [pictures, ...parts] = mgsParts();
        expect(pictures).toEqual({ id: 'item-pictures', label: 'Pictures of what you carry' });
        expect(parts.map(p => p.locations)).toEqual(MGS_PLACE_IDS.map(id => [id]));
        for (const { label } of parts) expect(label).toMatch(/^Maps, \d+ of \d+$/);
    });

    it('MGS-08: builds the place asked for, and refuses one it doesn’t know', () => {
        const places = openMgsPlaces(madeUpDisc(['s03c', 's03b']));
        expect(buildMgsPart('medical_room', places).at(-1)).toMatchObject({ kind: 'location', id: 'medical_room', location: { name: mgsPlaceOnMap('medical_room').name } });
        expect(() => buildMgsPart('kitchen', places)).toThrow('unknown');
    });

    it('MGS-08: says which file to choose when none of them is the disc', () => {
        const notes = mgsExtractorFor().listAssets([{ name: 'holiday.bin', size: 0, read: () => new Uint8Array() }], 'folder');
        expect(notes).toMatchObject({ assets: [], notes: [expect.stringContaining('No Metal Gear Solid disc found')] });
    });
});
