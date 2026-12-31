import { checkCatalogue, createEvaluationContext, createPackViewContext, evaluate, layoutSlotViews, spoilerProblems, themeProblems, themesTooClose, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../live.js';
import registry from '../registry/games/resident-evil-1/manifest.json' with { type: 'json' };
import { re3AreaFlag, re3HaveFlag } from '../resident-evil-3/places.js';
import { seedRe1Console } from './console.fixtures.js';
import { RE1_ALL_GROUPS } from './evidence.js';
import { RE1_NAMED_ANYWAY } from './guide.fixtures.js';
import { re1Pack } from './pack.js';
import { readRe1Raw } from './raw.js';
import { RE1_AREAS, RE1_PLACES } from './rooms-named.js';
import { re1State } from './source.js';

const { catalogue } = re1Pack;
const stateOf = (psx = seedRe1Console()): GameState => {
    const raw = readRe1Raw(psx.memory);
    const state = raw && re1State(raw, 1, RE1_ALL_GROUPS);
    if (!state) throw new Error('the made-up console gives no state');
    return state;
};
describe('Resident Evil’s pages', () => {
    it('RE1-19: is a catalogue the app takes, that names nothing it holds back, and a look of its own', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(spoilerProblems(catalogue, { entryNames: true, allowedNames: RE1_NAMED_ANYWAY })).toEqual([]);
        expect(themeProblems(re1Pack.theme ?? {})).toEqual([]);
        expect(themesTooClose(plugin.packs.map(p => ({ id: p.id, theme: p.theme ?? {} })))).toEqual([]);
    });

    it('RE1-19: gives every value the reader tells a label, and draws what is carried and nothing else', () => {
        const state = stateOf();
        const known = new Set([...catalogue.counters, ...catalogue.items].map(c => c.id));
        expect([...Object.keys(state.counters ?? {}), ...(state.inventory ?? [])].filter(id => !known.has(id))).toEqual([]);
        expect(Object.keys(state.flagSets ?? {}).filter(id => !catalogue.flagSets?.includes(id))).toEqual([]);
        const drawn = catalogue.inventoryLayouts.flatMap(layout => (layout.kind === 'slotGrid' ? layoutSlotViews(layout, state, createEvaluationContext(catalogue, state)).map(v => v.id) : []));
        expect(drawn).toEqual(['beretta', 'clip', 'first-aid-spray', 'lockpick']);
    });

    it('RE1-19: names a key, a weapon and what is only for it once it has been had, and what heals or saves at once', () => {
        const state = stateOf();
        const nameOf = (id: string, flags = state.flags) => {
            const reveal = catalogue.items.find(i => i.id === id)?.revealWhen;
            return reveal && evaluate(reveal, { ...state, flags }, createEvaluationContext(catalogue, state));
        };
        expect(['green-herb', 'ink-ribbon', 'clip', 'beretta', 'lockpick'].map(id => nameOf(id))).toEqual(['met', 'met', 'met', 'met', 'met']);
        for (const id of ['shield-key', 'bazooka', 'acid-rounds', 'gold-emblem']) expect([nameOf(id), nameOf(id, { ...state.flags, [re3HaveFlag(id)]: true })], id).toEqual(['unmet', 'met']);
        expect(nameOf('emblem', { ...state.flags, [re3HaveFlag('gold-emblem')]: true })).toBe('met');
    });

    it('RE1-17: the bar at the top has the place, the word for the condition and the story', () => {
        const strip = (state: GameState) => re1Pack.ui?.statusStrip?.(state, createPackViewContext(catalogue, {}, {}));
        expect(strip(stateOf())).toEqual({ label: 'Mansion', detail: 'Fine · Jill', detailShort: 'Fine', tone: 'normal' });
        expect(catalogue.variants?.map(v => v.label)).toEqual(['Chris', 'Jill', 'Chris, Arrange', 'Jill, Arrange']);
        const psx = seedRe1Console();
        psx.setStatus(0x10000000);
        expect(strip(stateOf(psx))).toBeNull();
    });

    it('RE1-32: is one of the plugin’s games, its places in the registry and named once a room of them is on the Map', () => {
        expect([plugin.packs.map(p => p.id), plugin.sources.map(s => s.gameId)]).toEqual([expect.arrayContaining([re1Pack.id]), expect.arrayContaining([re1Pack.id])]);
        const { menus, ...areas } = registry.locations;
        expect(menus).toEqual({ name: 'Menus' });
        expect(areas).toEqual(Object.fromEntries(RE1_AREAS.map(id => [id, { name: RE1_PLACES[id].name, reachedWhen: { flag: re3AreaFlag(id) } }])));
    });
});
