import fs from 'node:fs';
import { checkCatalogue, evaluate, spoilerProblems, themeProblems, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SUIKODEN_MODE, SUIKODEN_RAM } from './addresses.js';
import { seedSuikodenConsole } from './console.fixtures.js';
import { SUIKODEN_ALL_GROUPS } from './evidence.js';
import { SUIKODEN_ITEMS, SUIKODEN_PEOPLE, SUIKODEN_STARS } from './names.js';
import { withoutSuikodenAsked } from './pack.fixtures.js';
import { suikodenPack } from './pack.js';
import { SUIKODEN_MARKS_SET, SUIKODEN_MENUS_ID, SUIKODEN_PLACES, SUIKODEN_WORLDS } from './places.js';
import { readSuikodenRaw } from './raw.js';
import { suikodenState } from './source.js';
import { SUIKODEN_NAMED_ANYWAY, SUIKODEN_STARS_SET } from './stars.js';
import { SUIKODEN_THING_GRIDS } from './things.js';
import { SUIKODEN_MARKS_FROM, SUIKODEN_VISITED } from './visited.js';

function stateOf(psx = seedSuikodenConsole()): GameState {
    const raw = readSuikodenRaw(psx.memory);
    const state = raw && suikodenState(raw, 1, SUIKODEN_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}

describe('Suikoden’s pages', () => {
    it('fit together, with a word for every number the decoder gives', () => {
        expect(checkCatalogue(suikodenPack.catalogue)).toEqual([]);
        expect(themeProblems(suikodenPack.theme ?? {})).toEqual([]);
        const words = new Set(suikodenPack.catalogue.counters?.map(c => c.id));
        const given = Object.keys(stateOf().counters ?? {});
        expect(given.length).toBeGreaterThan(20);
        expect(given.filter(id => !words.has(id))).toEqual([]);
        expect(Object.keys(stateOf().flagSets ?? {})).toEqual(suikodenPack.catalogue.flagSets);
    });

    it('SUIKO-05: has everything that can be carried once, by the game’s name', () => {
        const slots = SUIKODEN_THING_GRIDS.flatMap(g => (g.kind === 'slotGrid' ? g.slots.flatMap(s => (typeof s === 'object' && 'id' in s ? [s.id] : [])) : []));
        expect([...slots].sort()).toEqual(SUIKODEN_ITEMS.map((_, i) => `item_${i}`).slice(1).sort());
    });

    it('SUIKO-06: lists the 108 Stars, and names none the player hasn’t had with them', () => {
        const entries = SUIKODEN_STARS_SET.entries ?? [];
        expect(entries).toHaveLength(108);
        expect(new Set(SUIKODEN_PEOPLE).size).toBe(110);
        const names = (which: 'collectedBy' | 'revealWhen') => entries.filter(e => e[which] && evaluate(e[which], stateOf()) === 'met').map(e => e.name);
        expect(names('collectedBy')).toEqual(['Hero', 'Gen']);
        /* Viktor joined and is gone; Gremio and Pahn are with the hero from the start, and on no list yet */
        expect(names('revealWhen')).toEqual(['Gremio', 'Pahn', 'Hero', 'Gen', 'Viktor']);
        expect(entries.filter(e => !e.revealWhen)).toEqual([]);
        expect(spoilerProblems(withoutSuikodenAsked(suikodenPack.catalogue), { allowedNames: SUIKODEN_NAMED_ANYWAY })).toEqual([]);
        /* one name fewer allowed, and it is seen */
        expect(spoilerProblems(withoutSuikodenAsked(suikodenPack.catalogue), { allowedNames: SUIKODEN_NAMED_ANYWAY.slice(1) })).not.toEqual([]);
    });

    it('SUIKO-06: names nobody of them in the name of a place or a room', () => {
        const names = SUIKODEN_PLACES.flatMap(p => [p.name, ...Object.values(p.rooms ?? {})]);
        expect(names.length).toBeGreaterThan(80);
        /* the temple's own name, which one of them has too */
        expect(names.filter(name => SUIKODEN_PEOPLE.slice(0, SUIKODEN_STARS).some(who => new RegExp(`\\b${who}\\b`).test(name)))).toEqual(['Qlon']);
    });

    it('says where, who leads, their health and the potch, and nothing on the title', () => {
        const strip = suikodenPack.ui?.statusStrip?.(stateOf());
        expect(strip).toMatchObject({ label: 'Garan', detail: 'Hero 308/408 HP · 123456 potch', detailShort: '308/408 HP', tone: 'normal' });
        expect(suikodenPack.ui?.statusStrip?.({ ...stateOf(), counters: { ...stateOf().counters, member1_hp: 100 } })?.tone).toBe('warning');
        expect(suikodenPack.describeState?.(stateOf(seedSuikodenConsole(SUIKODEN_MODE.fight)))).toEqual(['at Garan', 'in battle', 'led by Hero, 275/408 HP', '2 of the 108 Stars have joined', '123456 potch']);
        const title = seedSuikodenConsole();
        title.writeU32(SUIKODEN_RAM.running, 0x800c98ec);
        expect(stateOf(title).locationId).toBe(SUIKODEN_MENUS_ID);
        expect(suikodenPack.ui?.statusStrip?.(stateOf(title))).toBeNull();
        expect(new Set(SUIKODEN_PLACES.map(p => p.id)).size).toBe(SUIKODEN_PLACES.length);
    });
});

describe('the game’s registry entry', () => {
    it('SUIKO-13: names every place, and knows from the save which were come to', () => {
        const { locations } = JSON.parse(fs.readFileSync(new URL('../registry/games/suikoden/manifest.json', import.meta.url), 'utf8')) as { locations: Record<string, { name: string; reachedWhen?: Condition }> };
        expect(Object.keys(locations).sort()).toEqual([...SUIKODEN_PLACES, ...SUIKODEN_WORLDS].map(p => p.id).concat(SUIKODEN_MENUS_ID).sort());
        const state = stateOf();
        const marks = [...(state.flagSets?.[SUIKODEN_MARKS_SET] ?? [])];
        const reached = (at: GameState): string[] => Object.entries(locations).flatMap(([id, l]) => (l.reachedWhen && evaluate(l.reachedWhen, at) === 'met' ? [id] : []));
        expect(reached(state)).toEqual(['headquarters-1', 'headquarters-2']);
        for (const [id, [offset, bit]] of Object.entries(SUIKODEN_VISITED)) {
            const seen = marks.map((byte, i) => (i === offset - SUIKODEN_MARKS_FROM ? 1 << bit : byte));
            expect(reached({ ...state, flagSets: { ...state.flagSets, [SUIKODEN_MARKS_SET]: seen } })).toContain(id);
        }
    });
});
