import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { buildPlugin } from '@mabelguide/sdk/build';
import { inspectPlugin, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import { namesMatcher, type Condition } from '@mabelguide/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import plugin from './live.js';
import { textsNaming } from './texts-naming.js';

/*
 * What a load costs, counted and not timed: how long it takes says as much of the machine as of the code. QuickJS reads the
 * budget's clock every so many of its own steps, so the reads count the work, the same on every machine.
 */

/** Clock reads of a load that took about 3 s on the dev machine (2026-12-30): all the time the app gives one. */
const READS_OF_3_SECONDS = 309;
/** Half of it, so a PC half as fast still loads every game. A new game fits; one that works something out twice, as two did, doesn't. */
const MOST_CLOCK_READS = READS_OF_3_SECONDS / 2;
/** The sdk makes two of its own as it loads, whatever the games. One for each thing a guide names was 144 more. */
const MOST_PATTERNS = 10;
/** Not a budget: room for the build and the load on a busy machine. */
const SETUP_MS = 180_000;
/**
 * Letters of the description. 3.3 million took about a quarter of a second to write out there, which is all the time a call has. The twelve
 * games take 1.80 million (2026-12-31). The rest is for Resident Evil 1 and 3, Final Fantasy VIII and Suikoden: 0.58 million between them
 * once each makes a condition it repeats only once (`named-conditions.ts`), and too little for them while they write it out again each time.
 */
const MOST_DESCRIBED = 2_400_000;
/** Letters of long conditions one game writes out again. The most is 37 thousand; Resident Evil 2 had 66 with only its things' names made anew each time. */
const MOST_REPEATED = 50_000;

/** The patterns a file makes out of text (`new RegExp`) as it is read. One written in the code (`/a/`) isn't counted: it asks for nothing by name. */
function patternsMadeBy(code: string): string[] {
    const patterns: string[] = [];
    const counting = new Proxy(RegExp, {
        construct(target, [pattern, flags]: [string | RegExp, string?]) {
            patterns.push(String(pattern));
            return new target(pattern, flags);
        },
    });
    vm.runInNewContext(code, { RegExp: counting });
    return patterns;
}

/** Letters of the conditions of several parts that are in a value word for word more than once, each counted from its second time on. */
function lettersRepeated(value: unknown, met = new Set<string>()): number {
    if (typeof value !== 'object' || value === null) return 0;
    if ('any' in value || 'all' in value) {
        const written = JSON.stringify(value);
        if (met.has(written)) return written.length;
        met.add(written);
    }
    return Object.values(value).reduce((sum: number, child) => sum + lettersRepeated(child, met), 0);
}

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

    /* LOAD-01 can't see these: making a pattern takes time and none of the sandbox's steps */
    it('LOAD-05: makes no search pattern for a thing’s name', () => {
        expect(patternsMadeBy("new RegExp('gold key', 'iu'); /rope/.test('');")).toEqual(['gold key']);
        const patterns = patternsMadeBy(fs.readFileSync(path.join(out, 'live.js'), 'utf8'));
        /* the sdk's own, so the file was read with the counter in place */
        expect(patterns.length).toBeGreaterThan(0);
        expect(patterns.length).toBeLessThan(MOST_PATTERNS);
    });

    it('LOAD-03: describes itself in few enough words', () => {
        const letters = JSON.stringify(plugin.packs.map(({ catalogue, theme }) => ({ catalogue, theme }))).length;
        expect(letters).toBeGreaterThan(1_000_000);
        expect(letters).toBeLessThan(MOST_DESCRIBED);
    });

    it('LOAD-04: no game writes its long conditions out again and again', () => {
        const again: Condition = { any: [{ flag: 'a' }, { flag: 'b' }] };
        expect(lettersRepeated([again, structuredClone(again), { ref: 'c0' }])).toBe(JSON.stringify(again).length);
        const repeated = plugin.packs.map(({ id, catalogue }) => [id, lettersRepeated(catalogue)] as const);
        expect(repeated.filter(([, letters]) => letters > MOST_REPEATED)).toEqual([]);
    });
});

describe('which texts name a thing', () => {
    it('LOAD-02: asks for each name once', () => {
        const naming = textsNaming(['Take the Gold Key.', 'Nothing here.', 'The gold key opens it.']);
        const found = naming('Gold Key');
        expect(found).toEqual([0, 2]);
        expect(naming('Gold Key')).toBe(found);
        expect(naming('Silver Rope')).toEqual([]);
    });

    it('LOAD-02: tells names apart as the app does', () => {
        const texts = ['Kaufmann’s “Key”, the KEY', 'monkeys', 'keys', 'key2', 'éclair key', 'a key. The Gas Tank', 'gas tank', 'Tank', 'The', '(1/35 Soldier)', 'monkey, then key', 'keyé', 'x_key'];
        const naming = textsNaming(texts);
        for (const name of ['Key', 'key ', "Kaufmann's \"Key\"", 'the Gas Tank', 'The Key', 'A Gas Tank', 'an', 'The', 'the ', 'É', 'éclair', '1/35 Soldier', '35 soldier)', '.*', '']) {
            const isNamed = namesMatcher([name]);
            expect(naming(name), name).toEqual(texts.flatMap((text, at) => (isNamed(text) ? [at] : [])));
        }
    });

    it.each(plugin.packs.filter(p => p.catalogue.walkthrough))('LOAD-02: finds in $id what the app’s own search of every step finds', ({ catalogue }) => {
        const texts = (catalogue.walkthrough?.chapters ?? []).flatMap(c => c.steps).map(s => `${s.title} ${s.text ?? ''}`);
        const naming = textsNaming(texts);
        const names = [...new Set([...catalogue.items.map(i => i.label), 'the Gas Tank', "Kaufmann's Key", 'Kaufmann’s Key', 'É', 'Up', 'The', '1/35 Soldier', ''])];
        for (const name of names) {
            const isNamed = namesMatcher([name]);
            expect(naming(name), name).toEqual(texts.flatMap((text, at) => (isNamed(text) ? [at] : [])));
        }
    });
});
