import { CollectibleEntrySchema, evaluate, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { SPYRO_FIRST } from '../spyro/formats.js';
import { madeThings } from '../spyro/level.fixtures.js';
import { spyroThings } from '../spyro/things.js';
import { SPYRO1_RAM } from './addresses.js';
import { seedSpyro1Console } from './console.fixtures.js';
import { spyro1Lists } from './lists.js';
import { SPYRO1_THING } from './pins.js';
import { spyro1Place } from './places.js';
import { readSpyro1Raw } from './raw.js';
import { spyro1State } from './source.js';

const Rows = z.object({ dragons: z.array(CollectibleEntrySchema), eggs: z.array(CollectibleEntrySchema) });
const spyro1RowsOf = ([notes]: readonly AssetOutput[]) => Rows.parse(notes?.kind === 'notes' ? JSON.parse(notes.json) : null);
const T = SPYRO1_THING;
const at = [1000, 2000, 3000] as const;
const held = (id: string, things: Parameters<typeof madeThings>[1]) => {
    const level = spyro1Place(id);
    if (!level) throw new Error(id);
    return [level, spyroThings(madeThings([0, 0, 0], things), SPYRO_FIRST).things] as const;
};

describe('Spyro the Dragon: the lists of what there is to find', () => {
    it('SPYRO1-34: a dragon and an egg have a row each, on their own pin, that the game’s own mark crosses off', () => {
        const hill = held('stone_hill', [{ type: 18, at }, { type: T.dragon, at }, { type: T.dragon, at }, { type: T.thief, at, drops: T.egg }]);
        const { dragons, eggs } = spyro1RowsOf(spyro1Lists([hill]));
        expect(dragons.map(r => [r.name, r.locationName, r.pinId])).toEqual([['Dragon 1', 'Stone Hill', 'thing_1'], ['Dragon 2', 'Stone Hill', 'thing_2']]);
        expect(eggs).toMatchObject([{ name: 'Egg 1', locationId: 'stone_hill', pinId: 'thing_3', revealWhen: { flag: 'visited_stone_hill' } }]);

        const psx = seedSpyro1Console();
        psx.write(SPYRO1_RAM.taken + 32 * hill[0].at, 1, 0b0100);
        const raw = readSpyro1Raw(psx.memory);
        const state = raw && spyro1State(raw, 1);
        if (!state) throw new Error('no state');
        expect(dragons.map(r => r.collectedBy && evaluate(r.collectedBy, state))).toEqual(['unmet', 'met']);
    });

    it('SPYRO1-34: the one dragon that is freed twice has two rows on one pin', () => {
        const { dragons } = spyro1RowsOf(spyro1Lists([held('gnorc_gnexus', [{ type: T.dragon, at }])]));
        expect(dragons.map(r => [r.pinId, r.collectedBy])).toEqual([1, 2].map(gte => ['thing_0', { counter: 'dragons_gnorc_gnexus', gte }]));
    });
});
