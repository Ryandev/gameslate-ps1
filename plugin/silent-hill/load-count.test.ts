import type * as Sdk from '@mabelguide/sdk';
import { afterEach, expect, it, vi } from 'vitest';

/*
 * What the plugin works out as it loads, counted and not timed: the app stops one that takes over 3 s, and how long the
 * work takes says as much of the machine as of the code. Each count starts from modules not loaded yet.
 */
const searched = vi.hoisted(() => ({ texts: 0 }));
vi.mock('@mabelguide/sdk', async importOriginal => {
    const sdk = await importOriginal<typeof Sdk>();
    return {
        ...sdk,
        namesMatcher: (names: Parameters<typeof sdk.namesMatcher>[0]) => {
            const matches = sdk.namesMatcher(names);
            return (text: string) => { searched.texts++; return matches(text); };
        },
    };
});
afterEach(() => { vi.restoreAllMocks(); });

/** How many conditions are written out while `work` runs: a step's own list is made by writing out each condition in it, once. */
async function conditionsWritten(work: () => Promise<unknown>): Promise<number> {
    vi.resetModules();
    /* loaded first, so that only this game's own work is counted */
    await import('@mabelguide/sdk');
    const written = vi.spyOn(JSON, 'stringify');
    await work();
    const count = written.mock.calls.length;
    written.mockRestore();
    return count;
}

it('SH1-26: works out what shows each step over once in all as the plugin loads', async () => {
    const onceEach = await conditionsWritten(async () => {
        const { shStepOver, SH_CHAPTERS_IN_ORDER } = await import('./steps.js');
        for (const id of SH_CHAPTERS_IN_ORDER.flat()) shStepOver(id);
    });
    expect(onceEach).toBeGreaterThan(0);
    expect(await conditionsWritten(() => import('./pack.js'))).toBeLessThanOrEqual(onceEach);
});

it('SH1-26: asks the app’s own slow search for no thing’s name as the plugin loads', async () => {
    vi.resetModules();
    const { namesMatcher } = await import('@mabelguide/sdk');
    searched.texts = 0;
    expect(namesMatcher(['gold key'])('The gold key.')).toBe(true);
    expect(searched.texts).toBe(1);
    searched.texts = 0;
    const { shPack } = await import('./pack.js');
    expect(shPack.catalogue.items.length).toBeGreaterThan(30);
    expect(searched.texts).toBe(0);
});
