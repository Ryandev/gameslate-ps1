import { checkCatalogue, createPackViewContext, progressCountProblems, spoilerProblems, themeProblems, themesTooClose, type GameState } from '@mabelguide/sdk';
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

/* as the app will have it once it is listed */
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
        expect(describeState?.(stateOf())).toEqual(['at Stone Hill, in the world Artisans', 'treasure found in this level: 150 of 210', 'dragons found in this level: 3 of 4', 'eggs found in this level: 1 of 1', 'in all: treasure 312, dragons freed 7, eggs 2', 'lives 5', 'Sparx takes 2 more hits', 'holding this level’s key']);
        expect(describeState?.(stateOf(SPYRO1_DOING.title))).toEqual([]);
    });

    it('SPYRO1-06: numbers its levels as the game does, and is in none of the plugin’s lists yet', () => {
        expect(SPYRO1_PLACES.map(p => p.at)).toEqual(SPYRO1_PLACES.map((_, i) => i));
        expect(SPYRO1_PLACES.at(-1)).toMatchObject({ number: 64, id: 'gnastys_loot' });
        expect(SPYRO1_PLACES.filter(p => p.kind === 'flight').map(p => p.number)).toEqual([15, 25, 35, 45, 55]);
        expect(plugin.packs.map(p => p.id)).not.toContain(spyro1Pack.id);
    });
});
