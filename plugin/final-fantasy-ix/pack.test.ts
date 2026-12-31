import { checkCatalogue, evaluate, spoilerProblems, themeProblems, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { seedFf9Console } from './console.fixtures.js';
import { FF9_ALL_GROUPS } from './evidence.js';
import { withoutFf9SafeNames } from './pack.fixtures.js';
import { ff9Pack } from './pack.js';
import { FF9_ITEM_NAMES, FF9_KEY_ITEM_NAMES } from './names.js';
import { FF9_MENUS_ID } from './places.js';
import { readFf9Raw } from './raw.js';
import { ff9State } from './source.js';
import { FF9_ITEMS, FF9_THING_GRIDS } from './things.js';

function stateOf(psx = seedFf9Console()): GameState {
    const raw = readFf9Raw(psx.memory);
    const state = raw && ff9State(raw, 1, FF9_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}

describe('Final Fantasy IX’s pages', () => {
    it('fit together', () => {
        expect(checkCatalogue(ff9Pack.catalogue)).toEqual([]);
        expect(themeProblems(ff9Pack.theme ?? {})).toEqual([]);
        /* what is only marked safe to name holds nothing back: the check is for the rest */
        expect(spoilerProblems(withoutFf9SafeNames(ff9Pack.catalogue))).toEqual([]);
    });

    it('FF9-28: has a question for a fight, and one for what to wear, each only when Mabel is told what it asks about', () => {
        const offered = (state: GameState): string[] => ff9Pack.catalogue.chips.filter(c => !c.when || evaluate(c.when, state) === 'met').map(c => c.id);
        const state = stateOf();
        expect(offered({ ...state, flags: { bagRead: true, inBattle: false } })).toEqual(['where_next', 'what_to_wear']);
        /* it asks about the bag */
        expect(offered({ ...state, flags: { bagRead: false, inBattle: false } })).toEqual(['where_next']);
        expect(offered({ ...state, flags: { bagRead: true, inBattle: true } })).toEqual(['where_next', 'battle_help']);
        expect(offered({ ...state, locationId: FF9_MENUS_ID, flags: {}, counters: {} })).toEqual([]);
        /* what they go by, under the names the chat is given */
        const labels = new Set(ff9Pack.catalogue.counters?.filter(c => state.counters?.[c.id] !== undefined).map(c => c.label));
        expect(['Zidane HP', 'Zidane MP', 'Zidane Weapon', 'Zidane Head', 'Zidane Armor'].filter(l => !labels.has(l))).toEqual([]);
        expect(state.inventory?.length).toBeGreaterThan(0);
        /* nobody tells it what they have learnt, so it asks */
        expect(ff9Pack.catalogue.chips.find(c => c.id === 'what_to_wear')?.prompt).toContain('Ask me first which abilities they have learnt already.');
        /* a place shares its name with others here, and a question that quotes one is held back while any of them is unseen */
        expect(ff9Pack.catalogue.chips.filter(c => c.prompt.includes('{location}')).map(c => c.id)).toEqual([]);
    });

    it('FF9-09: has every thing by the game’s name, in one list by its kind', () => {
        const kindOf = (label: string) => FF9_ITEMS.find(i => i.label === label)?.category;
        expect(['Dagger', 'Mythril Dagger', 'Leather Hat', 'Potion', 'Garnet'].map(kindOf)).toEqual(['Weapons', 'Weapons', 'Heads', 'Items', 'Jewels']);
        const slots = FF9_THING_GRIDS.flatMap(g => (g.kind === 'slotGrid' ? g.slots.flatMap(s => (typeof s === 'object' && 'id' in s ? [s.id] : [])) : []));
        expect(new Set(slots).size).toBe(slots.length);
        expect([...slots].sort()).toEqual(FF9_ITEMS.map(i => i.id).sort());
    });

    it('FF9-09: a key item’s number is the one the scripts give it by', () => {
        /* the ticket on the first street, the map from the castle, the key at the mayor's, the stones on the mountain path */
        expect([6, 9, 28, 44, 48, 51].map(i => FF9_KEY_ITEM_NAMES[i])).toEqual(['Ticket', 'World Map', 'Mayor’s Key', 'Red Stone', 'Aries', 'Cancer']);
    });

    it('every number the decoder gives has a word for it', () => {
        const known = new Set(ff9Pack.catalogue.counters?.map(c => c.id));
        const given = Object.keys(stateOf().counters ?? {});
        expect(given.length).toBeGreaterThan(20);
        expect(given.filter(id => !known.has(id))).toEqual([]);
        expect(Object.keys(stateOf().flagSets ?? {})).toEqual(ff9Pack.catalogue.flagSets);
    });

    it('FF9-20: has a block for each person, by name, with how they are and what they wear, in the game’s own words', () => {
        const state = stateOf();
        const drawn = ff9Pack.catalogue.inventoryLayouts.flatMap(l => {
            if (l.kind !== 'counters' || !l.id.startsWith('person_')) return [];
            const words = l.counters.flatMap(id => {
                const [value, counter] = [state.counters?.[id], ff9Pack.catalogue.counters?.find(c => c.id === id)];
                return value === undefined ? [] : [counter?.display?.[String(value)] ?? value];
            });
            return words.length > 0 ? [[l.title, ...words]] : [];
        });
        /* those in the made-up party alone, and nothing for their bare arms */
        expect(drawn).toEqual([
            ['Zidane', 10, 300, 50, 'Dagger', FF9_ITEM_NAMES[112], FF9_ITEM_NAMES[148], 'Garnet'],
            ['Vivi', 11, 301, 51, FF9_ITEM_NAMES[2], FF9_ITEM_NAMES[113], FF9_ITEM_NAMES[149], FF9_ITEM_NAMES[225]],
            ['Freya', 14, 304, 54, FF9_ITEM_NAMES[5], FF9_ITEM_NAMES[116], FF9_ITEM_NAMES[152], FF9_ITEM_NAMES[228]],
        ]);
    });

    it('says who leads, their health and the gil, and nothing on the title', () => {
        const strip = ff9Pack.ui?.statusStrip?.(stateOf());
        expect(strip).toMatchObject({ label: 'Field 303', detail: 'Zidane 300/400 HP · 123456 gil', detailShort: '300/400 HP', tone: 'normal' });
        expect(ff9Pack.ui?.statusStrip?.({ ...stateOf(), counters: { ...stateOf().counters, person0_hp: 100 } })?.tone).toBe('warning');
        expect(ff9Pack.describeState?.(stateOf())).toEqual(['at Field 303', 'led by Zidane, 300/400 HP', '123456 gil']);
        expect(ff9Pack.ui?.statusStrip?.({ ...stateOf(), locationId: FF9_MENUS_ID })).toBeNull();
    });
});
