import { checkCatalogue, createPackViewContext, evaluate, progressCountProblems, spoilerProblems, themeProblems, themesTooClose, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../live.js';
import { withNamedConditions } from '../named-conditions.js';
import { asRead } from '../packs-as-read.fixtures.js';
import { SPYRO1_DOING } from './addresses.js';
import { seedSpyro1Console } from './console.fixtures.js';
import { SPYRO1_LOOK } from './look.js';
import { spyro1Pack } from './pack.js';
import { SPYRO1_PLACES } from './places.js';
import { readSpyro1Raw } from './raw.js';
import { spyro1State } from './source.js';

/* as the app has it */
const { catalogue, ui, describeState } = asRead(withNamedConditions(spyro1Pack));
function stateOf(doing: number = SPYRO1_DOING.play): GameState {
    const raw = readSpyro1Raw(seedSpyro1Console(doing).memory);
    const state = raw && spyro1State(raw, 1);
    if (!state) throw new Error('no state');
    return state;
}
const strip = (state: GameState) => ui?.statusStrip?.(state, createPackViewContext(catalogue, {}, {}));

describe('Spyro the Dragon’s pages', () => {
    it('SPYRO1-14: is a catalogue the app takes, that gives nothing away', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(progressCountProblems(catalogue)).toEqual([]);
        expect(spoilerProblems(catalogue, { entryNames: true })).toEqual([]);
    });

    it('SPYRO1-14: has a look that reads, unlike any other game’s here', () => {
        expect(themeProblems(SPYRO1_LOOK)).toEqual([]);
        const themes = [spyro1Pack, ...plugin.packs.filter(p => p.id !== spyro1Pack.id)].map(p => ({ id: p.id, theme: p.theme ?? {} }));
        expect(themesTooClose(themes)).toEqual([]);
    });

    it('SPYRO1-14: has a label for every number that is read', () => {
        const known = new Set(catalogue.counters.map(c => c.id));
        const read = Object.keys(stateOf().counters ?? {});
        expect(read.length).toBeGreaterThan(12);
        expect(read.filter(id => !known.has(id))).toEqual([]);
        expect(Object.keys(stateOf().flagSets ?? {})).toEqual(catalogue.flagSets);
    });

    it('SPYRO1-02: shows in one line what is found here of what there is', () => {
        expect(strip(stateOf())).toEqual({ label: 'Stone Hill', detail: 'Treasure 150 of 210, dragons 3 of 4', detailShort: 'Treasure 150 of 210', tone: 'normal' });
        expect(strip(stateOf(SPYRO1_DOING.gameOver))?.label).toBe('Game Over');
        expect(strip(stateOf(SPYRO1_DOING.title))).toBeNull();
    });

    it('SPYRO1-02: tells the chat the same', () => {
        expect(describeState?.(stateOf()).filter(line => !/^(about this level|what beats)/.test(line))).toEqual(['at Stone Hill, in the world Artisans', 'treasure found in this level: 150 of 210', 'dragons found in this level: 3 of 4', 'eggs found in this level: 1 of 1', 'in all: treasure 312, dragons freed 7, eggs 2', 'lives 5', 'Sparx takes 2 more hits', 'holding this level’s key']);
        expect(describeState?.(stateOf(SPYRO1_DOING.title))).toEqual([]);
    });

    it('SPYRO1-35: the chat’s own questions are there where they fit, and what is sent with one answers it', () => {
        const at = (id: string, change: Partial<Record<string, boolean>> = {}): GameState => {
            const state = stateOf();
            return { ...state, locationId: id, flags: { ...state.flags, visited_peace_keepers: false, ...change }, counters: { ...state.counters, dragons: 7 } };
        };
        const asked = (state: GameState): string[] => catalogue.chips.filter(({ when }) => when === undefined || evaluate(when, state) === 'met').map(({ id }) => id);
        const sent = (state: GameState): string => describeState?.(state).join('\n') ?? '';
        const [home, hill, boss] = [at('artisans'), at('stone_hill'), at('toasty', { over_toasty: false })];
        expect(asked(home)).toEqual(['fly_on', 'who_is_here', 'whats_left']);
        expect(sent(home)).toContain('once he has 10 dragons freed, counted over the whole game; he has 7');
        expect(asked(hill)).toEqual(['who_is_here', 'whats_left']);
        expect(sent(hill)).toContain('by either: Shepherds and rams');
        expect(sent(hill)).toContain('about this level: Take the tunnels');
        expect(asked(boss)).toEqual(['beat_boss', 'who_is_here', 'whats_left']);
        expect(sent(boss)).toContain('how its boss is beaten: Beat the dogs first');
        /* beaten, or flown on: neither is asked any more */
        expect(asked(at('toasty', { over_toasty: true }))).toEqual(['who_is_here', 'whats_left']);
        expect(sent(at('toasty', { over_toasty: true }))).not.toContain('how its boss');
        expect(asked(at('artisans', { visited_peace_keepers: true }))).toEqual(['who_is_here', 'whats_left']);
        expect(asked(stateOf(SPYRO1_DOING.title))).toEqual([]);
        /* every boss, and every balloonist but the last world's, has his */
        const all = SPYRO1_PLACES.map(({ id }) => asked({ ...hill, locationId: id, flags: Object.fromEntries(Object.keys(hill.flags).map(flag => [flag, false])) }));
        expect([all.filter(ids => ids.includes('beat_boss')).length, all.filter(ids => ids.includes('fly_on')).length]).toEqual([6, 5]);
    });

    it('SPYRO1-06: numbers its levels as the game does, and is in the plugin’s lists', () => {
        expect(SPYRO1_PLACES.map(p => p.at)).toEqual(SPYRO1_PLACES.map((_, i) => i));
        expect(SPYRO1_PLACES.at(-1)).toMatchObject({ number: 64, id: 'gnastys_loot' });
        expect(SPYRO1_PLACES.filter(p => p.kind === 'flight').map(p => p.number)).toEqual([15, 25, 35, 45, 55]);
        expect(plugin.packs.map(p => p.id)).toContain(spyro1Pack.id);
    });
});
