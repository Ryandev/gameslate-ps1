import fs from 'node:fs';
import { checkCatalogue, evaluate, guardNotNull, spoilerProblems, themeProblems, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { BOF4_MODE, BOF4_RAM } from './addresses.js';
import { BOF4_NAMED_IN_ORDER, BOF4_WITHIN_ANOTHER, seedBof4Console, seedBof4Fight } from './console.fixtures.js';
import { BOF4_ALL_GROUPS } from './evidence.js';
import { BOF4_NAMES, BOF4_PEOPLE } from './names.js';
import { bof4Pack } from './pack.js';
import { BOF4_ELSEWHERE_ID, bof4IdOf, BOF4_MENUS_ID, BOF4_PLACES, BOF4_WORLD } from './places.js';
import { readBof4Raw } from './raw.js';
import { bof4State } from './source.js';
import { BOF4_STEPS } from './story.js';
import { BOF4_MARKS_SET } from './marks.js';
import { BOF4_THING_GRIDS } from './things.js';

function stateOf(psx: Pick<ReturnType<typeof seedBof4Console>, 'memory'> = seedBof4Console()): GameState {
    const raw = readBof4Raw(psx.memory);
    const state = raw && bof4State(raw, 1, BOF4_ALL_GROUPS);
    guardNotNull(state, 'the made-up console gives no state');
    return state;
}
const { catalogue, ui, describeState } = bof4Pack;

describe('Breath of Fire IV’s pages', () => {
    it('BOF4-18: fit together, with a word for every number the decoder gives', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(themeProblems(bof4Pack.theme ?? {})).toEqual([]);
        const words = new Set(catalogue.counters?.map(c => c.id));
        const given = Object.keys(stateOf().counters ?? {});
        expect(given.length).toBeGreaterThan(20);
        expect(given.filter(id => !words.has(id))).toEqual([]);
        expect(Object.keys(stateOf().flagSets ?? {})).toEqual(catalogue.flagSets);
        expect(spoilerProblems(catalogue, { allowedNames: BOF4_NAMED_IN_ORDER })).toEqual([]);
        expect(spoilerProblems(catalogue, { allowedNames: BOF4_NAMED_IN_ORDER.slice(BOF4_WITHIN_ANOTHER.length) })).toEqual([expect.stringContaining('"Aura Ring held"')]);
    });

    it('BOF4-18: have everything that can be held once, under its own list', () => {
        const slots = BOF4_THING_GRIDS.flatMap(g => (g.kind === 'slotGrid' ? g.slots.flatMap(s => (typeof s === 'object' && 'id' in s ? [s.id] : [])) : []));
        expect(new Set(slots).size).toBe(slots.length);
        expect(slots).toHaveLength(Object.values(BOF4_NAMES).flatMap(list => list.slice(1).filter(name => name !== '')).length);
        expect(catalogue.items.find(i => i.id === 'item_1')?.label).toBe('Healing Herb');
        expect(BOF4_THING_GRIDS.map(g => g.title)).toEqual(['Items', 'Weapons', 'Armor', 'Accessories', 'Story Items']);
    });

    it('BOF4-19: say where, who leads, their HP and the zenny, and nothing on the title', () => {
        expect(ui?.statusStrip?.(stateOf())).toMatchObject({ label: 'Sarai', detail: 'Nina 301/401 HP · 123456 zenny', detailShort: '301/401 HP', tone: 'normal' });
        expect(ui?.statusStrip?.({ ...stateOf(), counters: { ...stateOf().counters, member1_hp: 100 } })?.tone).toBe('warning');
        expect(describeState?.(stateOf(seedBof4Fight()))).toEqual(['at Sarai', 'in battle', 'first in the party is Nina, 201/411 HP', '123456 zenny']);
        const scene = seedBof4Console(BOF4_MODE.event);
        for (const at of [BOF4_RAM.map, BOF4_RAM.loaded]) scene.write(at, 2, bof4IdOf('M019'));
        expect(ui?.statusStrip?.(stateOf(scene))?.label).toBe('A scene');
        expect(describeState?.(stateOf(scene))[0]).toBe('in a scene');
        expect(ui?.statusStrip?.(stateOf(seedBof4Console(BOF4_MODE.title)))).toBeNull();
        expect(describeState?.(stateOf(seedBof4Console(BOF4_MODE.title)))).toEqual(['on the title']);
    });

    it('BOF4-19: names nobody of the party in the name of a place', () => {
        expect(BOF4_PLACES.map(p => p.name).filter(name => BOF4_PEOPLE.some(who => new RegExp(`\\b${who}\\b`).test(name)))).toEqual([]);
    });
});

describe('the game’s registry entry', () => {
    it('BOF4-20: names every place, and knows from the story’s marks which were come to', () => {
        const { locations } = JSON.parse(fs.readFileSync(new URL('../registry/games/breath-of-fire-iv/manifest.json', import.meta.url), 'utf8')) as { locations: Record<string, { name: string; reachedWhen?: Condition }> };
        expect(Object.keys(locations).sort()).toEqual([...BOF4_PLACES.map(p => p.id), BOF4_WORLD.id, BOF4_ELSEWHERE_ID, BOF4_MENUS_ID].sort());
        const state = stateOf();
        const reached = (steps: typeof BOF4_STEPS): string[] => {
            const marks = (state.flagSets?.[BOF4_MARKS_SET] ?? []).map(() => 0);
            for (const { mark: [part, bit] } of steps) marks[part * 4 + (bit >> 3)] = (marks[part * 4 + (bit >> 3)] ?? 0) | (1 << (bit & 7));
            const now = { ...state, flagSets: { ...state.flagSets, [BOF4_MARKS_SET]: marks } };
            return Object.entries(locations).flatMap(([id, l]) => (l.reachedWhen && evaluate(l.reachedWhen, now) === 'met' ? [id] : []));
        };
        expect(reached([])).toEqual([]);
        expect(reached(BOF4_STEPS.slice(0, 3)).sort()).toEqual(['cliff', 'crash', 'near-crash']);
        expect(reached(BOF4_STEPS).sort()).toEqual([...new Set(BOF4_STEPS.map(s => s.at))].sort());
    });
});
