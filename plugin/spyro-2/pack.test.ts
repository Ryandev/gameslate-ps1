import { checkCatalogue, createPackViewContext, evaluate, progressCountProblems, spoilerProblems, themeProblems, themesTooClose, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../live.js';
import { withNamedConditions } from '../named-conditions.js';
import { asRead } from '../packs-as-read.fixtures.js';
import { caveatAbout, caveatsIn, readReadme } from '../readme-sections.js';
import { SPYRO2_DOING, SPYRO2_RAM } from './addresses.js';
import { seedSpyro2Console } from './console.fixtures.js';
import { SPYRO2_LOOK } from './look.js';
import { SPYRO2_FIGHTS } from './notes/fights.js';
import { SPYRO2_LEVEL_NOTES } from './notes/levels.js';
import { spyro2Pack } from './pack.js';
import { SPYRO2_PLACES } from './places.js';
import { readSpyro2Raw } from './raw.js';
import { spyro2State } from './source.js';

/* as the app will have it once it is listed */
const { catalogue, ui, describeState } = asRead(withNamedConditions(spyro2Pack));
function stateOf(doing: number = SPYRO2_DOING.play, change: (psx: ReturnType<typeof seedSpyro2Console>) => void = () => undefined): GameState {
    const psx = seedSpyro2Console(doing);
    change(psx);
    const raw = readSpyro2Raw(psx.memory);
    const state = raw && spyro2State(raw, 1);
    if (!state) throw new Error('no state');
    return state;
}
const strip = (state: GameState) => ui?.statusStrip?.(state, createPackViewContext(catalogue, {}, {}));

describe('Spyro 2’s pages', () => {
    it('SPYRO2-17: is a catalogue the app takes, that gives nothing away', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(progressCountProblems(catalogue)).toEqual([]);
        expect(spoilerProblems(catalogue, { entryNames: true })).toEqual([]);
    });

    it('SPYRO2-17: has a look that reads, unlike any other game’s here', () => {
        expect(themeProblems(SPYRO2_LOOK)).toEqual([]);
        const themes = plugin.packs.map(p => ({ id: p.id, theme: p.theme ?? {} }));
        expect(themesTooClose(themes)).toEqual([]);
    });

    it('SPYRO2-17: has a label for every number that is read, been everywhere', () => {
        const state = stateOf(SPYRO2_DOING.play, psx => { for (let i = 0; i < 29; i++) psx.write(SPYRO2_RAM.visited + i, 1, 1); });
        const read = Object.keys(state.counters ?? {});
        expect(read.sort()).toEqual(catalogue.counters.map(c => c.id).sort());
        expect(Object.keys(state.flagSets ?? {})).toEqual(catalogue.flagSets);
    });

    it('SPYRO2-02: shows in one line what is found here of what there is', () => {
        expect(strip(stateOf())).toEqual({ label: 'Colossus', detail: 'Gems 150 of 400, orbs 2 of 3', detailShort: 'Gems 150 of 400', tone: 'normal' });
        expect(strip(stateOf(SPYRO2_DOING.play, psx => psx.write(SPYRO2_RAM.level, 4, 26)))).toEqual({ label: 'Crush’s Dungeon', tone: 'normal' });
        expect(strip(stateOf(SPYRO2_DOING.title))).toBeNull();
    });

    it('SPYRO2-02: tells the chat the same', () => {
        expect(describeState?.(stateOf())).toEqual([
            'at Colossus, in the world of Summer Forest', 'gems found in this level: 150 of 400', 'orbs found in this level: 2 of 3', 'this level’s talisman: his',
            'in all: gems found 240, gems to spend 312, orbs 7, talismans 2', 'swim under water: learned', 'lives 5', 'Sparx takes 2 more hits',
        ]);
        expect(describeState?.(stateOf(SPYRO2_DOING.title))).toEqual([]);
    });

    it('SPYRO2-30: has a question for a boss and for the way through, only until that is done, each with its answer', () => {
        const asked = (state: GameState): string[] => catalogue.chips.filter(({ when }) => when === undefined || evaluate(when, state) === 'met').map(({ id }) => id);
        const sent = (state: GameState): string => describeState?.(state).join('\n') ?? '';
        const at = (id: string, isOver: boolean): GameState => { const state = stateOf(); return { ...state, locationId: id, flags: { ...state.flags, [`over_${id}`]: isOver } }; };
        const which = (question: string) => SPYRO2_PLACES.filter(({ id }) => asked(at(id, false)).includes(question));
        expect(which('beat_boss').map(p => p.id)).toEqual(SPYRO2_PLACES.filter(p => p.kind === 'boss').map(p => p.id));
        expect(which('way_through').map(p => p.id)).toEqual(SPYRO2_PLACES.filter(p => p.kind === 'level').map(p => p.id));
        for (const { id } of which('beat_boss')) expect(sent(at(id, false))).toContain(`how its boss is beaten: ${SPYRO2_FIGHTS[id]?.how[0]}`);
        for (const { id } of which('way_through')) expect(sent(at(id, false))).toContain(`the way through this level: ${SPYRO2_LEVEL_NOTES[id]?.through}`);
        for (const { id } of SPYRO2_PLACES) {
            expect([id, asked(at(id, true))]).toEqual([id, ['whats_left']]);
            expect(sent(at(id, true))).not.toMatch(/way through|is beaten/);
        }
        expect(asked(stateOf(SPYRO2_DOING.title))).toEqual([]);
        expect(catalogue.chips.filter(({ prompt }) => prompt.includes('{location}'))).toEqual([]);
    });

    it('SPYRO2-07: numbers its levels as the game does, and is offered for the one release that is read', () => {
        expect(SPYRO2_PLACES.map(p => p.at)).toEqual(SPYRO2_PLACES.map((_, i) => i));
        expect(new Set(SPYRO2_PLACES.map(p => p.id)).size).toBe(29);
        expect(SPYRO2_PLACES.at(-1)).toMatchObject({ number: 66, id: 'riptos_arena', home: 'Winter Tundra' });
        const sums = Object.fromEntries((['gems_found', 'orbs', 'talismans'] as const).map(id => [id, catalogue.counters.find(c => c.id === id)?.max]));
        expect(sums).toEqual({ gems_found: 10_000, orbs: 64, talismans: 14 });
        expect(plugin.packs.map(p => p.id)).toContain(spyro2Pack.id);
    });

    it('HONEST-01: what nobody has seen beside the game is marked (untested) in Caveats', () => {
        const readme = readReadme(new URL('./README.md', import.meta.url));
        const unseen = ['An orb', 'A talisman', 'A skill point', 'A price', 'A speedway’s targets', 'A boss', 'The second home'];
        for (const topic of unseen) expect(caveatAbout(readme, topic), topic).toContain('(untested)');
        expect(caveatsIn(readme)).toHaveLength(unseen.length);
    });
});
