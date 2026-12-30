import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildPlugin } from '@mabelguide/sdk/build';
import { inspectPlugin, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import type * as Sdk from '@mabelguide/sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import plugin from './live.js';
import { textsNaming } from './texts-naming.js';

/*
 * What a load costs, counted and not timed: how long it takes says as much of the machine as of the code. QuickJS reads the
 * budget's clock every so many of its own steps, so the reads count the work, the same on every machine.
 */
const made = vi.hoisted(() => ({ searches: 0 }));
vi.mock('@mabelguide/sdk', async importOriginal => {
    const sdk = await importOriginal<typeof Sdk>();
    return { ...sdk, namesMatcher: (names: Parameters<typeof sdk.namesMatcher>[0]) => { made.searches++; return sdk.namesMatcher(names); } };
});
/* before any test here makes a search of its own */
const searchesOfLoad = made.searches;

/** Clock reads of a load that took about 3 s on the dev machine (2026-12-30): all the time the app gives one. */
const READS_OF_3_SECONDS = 309;
/** Half of it, so a PC half as fast still loads every game. A new game fits; one that works something out twice, as two did, doesn't. */
const MOST_CLOCK_READS = READS_OF_3_SECONDS / 2;
/** Not a budget: room for the build and the load on a busy machine. */
const SETUP_MS = 180_000;
/** Letters of the description. 3.3 million took about a quarter of a second to write out there. */
const MOST_DESCRIBED = 2_500_000;

describe('the plugin as the app loads it', () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ps1-load-'));
    let clockReads = 0;
    beforeAll(async () => {
        await buildPlugin({ srcDir: import.meta.dirname, outDir: out, testedWith: ['test'] });
        const read = readPluginManifest(out);
        if ('problem' in read) throw new Error(read.problem);
        /* the pages and readers alone: the map builders load by themselves, with room of their own */
        const { assets: _, ...manifest } = read.manifest;
        const loaded = inspectPlugin(await loadQuickJs(), out, manifest, { coreVersion: 'test', log: () => {}, now: () => ++clockReads });
        if (typeof loaded === 'string') throw new Error(loaded);
        loaded.dispose();
    }, SETUP_MS);
    afterAll(() => { fs.rmSync(out, { recursive: true, force: true }); });

    it('LOAD-01: loads with little work', () => {
        expect(clockReads).toBeGreaterThan(20);
        expect(clockReads).toBeLessThan(MOST_CLOCK_READS);
    });

    it('LOAD-03: describes itself in few enough words', () => {
        const letters = JSON.stringify(plugin.packs.map(({ catalogue, theme }) => ({ catalogue, theme }))).length;
        expect(letters).toBeGreaterThan(1_000_000);
        expect(letters).toBeLessThan(MOST_DESCRIBED);
    });
});

describe('which texts name a thing', () => {
    const items = plugin.packs.flatMap(p => p.catalogue.items.map(i => i.label));

    it('LOAD-02: makes fewer searches as it loads than there are things to name', () => {
        expect(searchesOfLoad).toBeGreaterThan(0);
        expect(searchesOfLoad).toBeLessThan(items.length / 4);
    });

    it('LOAD-02: asks for each name once', () => {
        const naming = textsNaming(['Take the Gold Key.', 'Nothing here.', 'The gold key opens it.']);
        const before = made.searches;
        expect(naming('Gold Key')).toEqual([0, 2]);
        expect(naming('Gold Key')).toEqual([0, 2]);
        expect(naming('Silver Rope')).toEqual([]);
        expect(made.searches - before).toBe(1);
    });

    it.each(plugin.packs.filter(p => p.catalogue.walkthrough))('LOAD-02: finds in $id what the app’s own search of every step finds', async ({ catalogue }) => {
        const { namesMatcher } = await vi.importActual<typeof Sdk>('@mabelguide/sdk');
        const texts = (catalogue.walkthrough?.chapters ?? []).flatMap(c => c.steps).map(s => `${s.title} ${s.text ?? ''}`);
        const naming = textsNaming(texts);
        const names = [...new Set([...catalogue.items.map(i => i.label), 'the Gas Tank', "Kaufmann's Key", 'Kaufmann’s Key', 'É', 'Up', 'The', '1/35 Soldier', ''])];
        for (const name of names) {
            const isNamed = namesMatcher([name]);
            expect(naming(name), name).toEqual(texts.flatMap((text, at) => (isNamed(text) ? [at] : [])));
        }
    });
});
