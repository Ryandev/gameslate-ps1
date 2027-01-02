import { describe, expect, it } from 'vitest';
import { madeFile, madeLevel, madeShape, madeThings, madeWorld, MADE_LEVEL } from '../spyro/level.fixtures.js';
import { openSpyroSlot } from '../spyro/level-file.js';
import { buildSpyro1Level, spyro1ExtractorFor, spyro1Parts } from './assets.js';
import { spyro1FigureParts } from './figures.js';
import { spyro1FoeFacts } from './foe-notes.js';
import { heldIn, MADE_HELD } from './foes.fixtures.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { SPYRO1_BOSS_KINDS, SPYRO1_PLACES } from './places.js';

describe('Spyro the Dragon: building the maps', () => {
    it('SPYRO1-15: has a part for each level, whose label names none, one for how to beat the enemies, one for what there is to find and six for the enemies’ pictures', () => {
        const all = spyro1Parts();
        const parts = all.slice(0, -8);
        expect(all.slice(-8)).toEqual([
            { id: 'enemies', label: 'How to beat the enemies' }, { id: 'finds', label: 'What there is to find' },
            ...[1, 2, 3, 4, 5, 6].map(world => ({ id: `enemy-pictures-${world}`, label: `Pictures of the enemies, ${world} of 6` })),
        ]);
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

    it('SPYRO1-38: draws each enemy from the first level it is in, a boss from his own, and each once', () => {
        const shape = madeShape({ frames: [{ corners: [[0, 0, 40], [0, 0, 0], [0, 40, 0]] }], sides: [{ corners: [0, 1, 2], flags: 1 }], moves: 7 });
        const foes = [...SPYRO1_FOES.keys()];
        /* a level has no room for the shapes of all of them, and who is in the later one too is drawn from the first */
        const held = heldIn([['stone_hill', foes.slice(0, 30)], ['cliff_town', foes.slice(20)], ...[...SPYRO1_BOSS_KINDS].map(([id, kind]) => [id, [kind]] as const)]);
        const openWith = (missing: number) => {
            const opened: string[] = [];
            const open = ({ id }: { id: string }) => {
                opened.push(id);
                const kinds = [...(held.find(([level]) => level.id === id)?.[1].map(({ type }) => type) ?? []), 51, 54];
                const file = madeFile(12, madeWorld(madeLevel()), madeThings([0, 0, 0], []), new Map(kinds.filter(kind => kind !== missing).map(kind => [kind, shape])));
                return openSpyroSlot((offset, length) => file.slice(offset, offset + length), 12);
            };
            return { open, opened };
        };
        const { open, opened } = openWith(-1);
        const worlds = [0, 1, 2, 3, 4, 5].map(world => spyro1FigureParts(world, held, open));
        expect(opened).toEqual(['stone_hill', 'toasty', 'cliff_town', 'doctor_shemp', 'blowhard', 'metalhead', 'jacques', 'gnasty_gnorc']);
        const ids = worlds.flat().map(({ id }) => id);
        expect([...ids].sort()).toEqual(Object.values(spyro1FoeFacts(MADE_HELD)).map(({ picture }) => picture).sort());
        expect(worlds[0]?.at(-1)).toMatchObject({ kind: 'image', id: 'boss_toasty', purpose: 'actor', encoding: { format: 'webp', lossless: true }, width: 128, height: 128 });
        expect(() => spyro1FigureParts(0, held, openWith(121).open)).toThrow('no shape of kind 121');
        expect(() => spyro1FigureParts(0, heldIn([]), open)).toThrow('is in any level');
    });

    it('SPYRO1-15: says which file to choose when none of them is the disc', () => {
        expect(spyro1ExtractorFor().listAssets([{ name: 'holiday.bin', size: 0, read: () => new Uint8Array() }], 'folder')).toMatchObject({ assets: [], notes: [expect.stringContaining('No Spyro the Dragon disc found')] });
    });
});
