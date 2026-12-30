import fs from 'node:fs';
import path from 'node:path';
import { namesMatcher } from '@mabelguide/sdk';
import { expect, it } from 'vitest';
import { z } from 'zod';
import plugin from './live.js';

/*
 * The app draws a title as "?" while it names an area not yet reached, whether or not the part is open.
 * Unless the save itself says an area was reached (`reachedWhen`), only this device having seen you there
 * counts, so a part titled by such an area stays shut on a device paired late (three did, 2026-12-29).
 */
const ManifestSchema = z.object({
    locations: z.record(z.string(), z.object({ name: z.string(), reachedWhen: z.unknown() })),
});
const storyOf = (id: string) => plugin.packs.find(p => p.id === id)?.catalogue.reference?.find(s => s.id === 'story_so_far');
const told = plugin.packs.map(p => p.id).filter(id => storyOf(id));

it('finds the games that tell The Story So Far', () => {
    expect(told).toEqual(expect.arrayContaining(['chrono-trigger', 'final-fantasy-tactics', 'xenogears']));
});

it.each(told)('XG-02, FFT-02: %s titles no part of its story by an area only the device can say was reached', id => {
    const file = path.join(import.meta.dirname, 'registry/games', id, 'manifest.json');
    const areas = Object.values(ManifestSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8'))).locations)
        .filter(l => l.reachedWhen === undefined)
        .map(l => l.name);
    const namesAnArea = namesMatcher(areas);
    /* the matcher does match an area's name in a title */
    for (const area of areas.slice(0, 1)) expect(namesAnArea(`The way to ${area}`)).toBe(true);
    expect(storyOf(id)?.entries.map(e => e.title).filter(namesAnArea)).toEqual([]);
});

/* A party member's name is kept back while they aren't in the party: Crono is lost for a time and Magus need never
   join, so a part titled by either would shut again (or stay shut) on a save past it. */
it('CT-02: Chrono Trigger titles no part of its story by Crono or Magus, whom a save past it may be without', () => {
    const missing = namesMatcher(['Crono', 'Magus']);
    expect(missing('At Magus’s stronghold')).toBe(true);
    expect(storyOf('chrono-trigger')?.entries.map(e => e.title).filter(missing)).toEqual([]);
});
