import fs from 'node:fs';
import { checkCatalogue, evaluate, spoilerProblems, themeProblems, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { FFIV_BUILD, FFIV_RUNNING } from './addresses.js';
import { seedFfivConsole } from './console.fixtures.js';
import { FFIV_ALL_GROUPS } from './evidence.js';
import { FFIV_THINGS } from './names.js';
import { ffivPack } from './pack.js';
import { withoutFfivSafeNames } from './pack.fixtures.js';
import { FFIV_MENUS_ID, FFIV_PLACES, FFIV_WORLD_NAME, FFIV_WORLDS } from './places.js';
import { readFfivRaw } from './raw.js';
import { ffivItemId, ffivState } from './source.js';
import { FFIV_SAFE_TO_NAME, FFIV_THING_GRIDS } from './things.js';

function stateOf({ memory }: Pick<ReturnType<typeof seedFfivConsole>, 'memory'> = seedFfivConsole()): GameState {
    const raw = readFfivRaw(memory);
    const state = raw && ffivState(raw, 1, FFIV_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}
const strip = (state: GameState) => ffivPack.ui?.statusStrip?.(state);

describe('Final Fantasy IV’s pages', () => {
    it('fit together, with a word for every number the decoder gives', () => {
        expect(checkCatalogue(ffivPack.catalogue)).toEqual([]);
        expect(themeProblems(ffivPack.theme ?? {})).toEqual([]);
        /* no thing's name is held back, for it is a word of the game's shops, such as "Light" or "Cross": so none may gate a title either */
        for (const state of [stateOf(), stateOf(consolePsx(FFIV_BUILD))]) expect(evaluate(FFIV_SAFE_TO_NAME, state)).toBe('met');
        const { items } = ffivPack.catalogue;
        expect(items.filter(i => i.revealWhen !== FFIV_SAFE_TO_NAME)).toEqual([]);
        expect(spoilerProblems(withoutFfivSafeNames(ffivPack.catalogue))).toEqual([]);
        const words = new Set(ffivPack.catalogue.counters?.map(c => c.id));
        const given = Object.keys(stateOf().counters ?? {});
        expect(given.length).toBeGreaterThan(20);
        expect(given.filter(id => !words.has(id))).toEqual([]);
        expect(Object.keys(stateOf().flagSets ?? {})).toEqual(ffivPack.catalogue.flagSets);
    });

    it('FF4-05: has everything that can be carried once, by the game’s name', () => {
        const slots = FFIV_THING_GRIDS.flatMap(g => (g.kind === 'slotGrid' ? g.slots.flatMap(s => (typeof s === 'object' && 'id' in s ? [s.id] : [])) : []));
        expect([...slots].sort()).toEqual(FFIV_THINGS.map(t => ffivItemId(t.item)).sort());
    });

    it('FF4-05: has a name for what is worn in each place, and one that only goes there', () => {
        const named = (counter: string) => ffivPack.catalogue.counters?.find(c => c.id === counter)?.display ?? {};
        const { counters = {} } = stateOf();
        const worn = Object.keys(counters).filter(id => /_(right|left|head|body|arms)$/.test(id));
        expect(worn).toHaveLength(14);
        for (const id of worn) expect(named(id)[String(counters[id])], id).toBeTypeOf('string');
        expect(named('member3_head')[String(counters.member3_right)]).toBeUndefined();
    });

    it('says where, who leads, their health and the gil, and nothing on the title', () => {
        const state = stateOf();
        expect(strip(state)).toEqual({ label: 'Dwarven Castle', detail: 'Cecil 300/400 HP · 123456 gil', detailShort: '300/400 HP', tone: 'normal' });
        expect(strip({ ...state, counters: { ...state.counters, member3_hp: 100 } })?.tone).toBe('warning');
        expect(strip(stateOf(seedFfivConsole({ world: 2 })))?.label).toBe(FFIV_WORLD_NAME);
        expect(ffivPack.describeState?.(stateOf(seedFfivConsole({ running: FFIV_RUNNING.fight })))?.slice(0, 2)).toEqual(['at Dwarven Castle', 'in battle']);
        const title = stateOf(consolePsx(FFIV_BUILD));
        expect(title.locationId).toBe(FFIV_MENUS_ID);
        expect(strip(title)).toBeNull();
        expect(ffivPack.describeState?.(title)).toEqual([]);
    });
});

describe('the game’s registry entry', () => {
    it('FF4-07: names every place once, as its own floors’ pins do', () => {
        const { locations } = JSON.parse(fs.readFileSync(new URL('../registry/games/final-fantasy-iv/manifest.json', import.meta.url), 'utf8')) as { locations: Record<string, { name: string; reachedWhen?: Parameters<typeof evaluate>[0] }> };
        const ids = [...FFIV_PLACES, ...FFIV_WORLDS].map(p => p.id).concat(FFIV_MENUS_ID);
        expect(Object.keys(locations).sort()).toEqual([...ids].sort());
        expect(new Set(ids).size).toBe(ids.length);
        for (const { id, name } of FFIV_PLACES) expect(locations[id]?.name).toBe(name);
    });
});
