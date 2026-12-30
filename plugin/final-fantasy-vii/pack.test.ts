import { checkCatalogue, createEvaluationContext, createPackViewContext, evaluate, layoutSlotViews, namesMatcher, packViewsFor, progressCountProblems, spoilerProblems, themeProblems, themesTooClose, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../live.js';
import { LEADER_HP, seedFf7Battle, seedFf7Console, writeKind } from './console.fixtures.js';
import { FF7_ALL_GROUPS, type Ff7EvidenceGroup } from './evidence.js';
import { FF7_NAMED_ANYWAY, withoutSafeNames } from './guide.fixtures.js';
import { ff7Pack } from './pack.js';
import { readFf7Raw } from './raw.js';
import { ff7State } from './source.js';
import { FF7_PEOPLE } from './things.js';

const { catalogue } = ff7Pack;

function stateOf(psx = seedFf7Console(), without: readonly Ff7EvidenceGroup[] = []): GameState {
    const raw = readFf7Raw(psx.memory);
    const state = raw && ff7State(raw, 1, new Set([...FF7_ALL_GROUPS].filter(g => !without.includes(g))));
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}
const facts = (state: GameState): string[] => ff7Pack.describeState?.(state) ?? [];
const strip = (state: GameState, name?: string) =>
    ff7Pack.ui?.statusStrip?.(state, createPackViewContext(catalogue, {}, name === undefined ? {} : { [state.locationId]: name }));

/** Every text of the pack a player can read. */
function textsIn(value: unknown): string[] {
    if (typeof value === 'string') return [value];
    return typeof value === 'object' && value !== null ? Object.values(value).flatMap(textsIn) : [];
}

describe('Final Fantasy VII’s pages', () => {
    it('is a catalogue the app takes, with no count that leads nowhere', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(progressCountProblems(catalogue)).toEqual([]);
        const gated = withoutSafeNames(catalogue);
        expect(gated.items.filter(i => i.revealWhen !== undefined).length).toBeGreaterThan(FF7_PEOPLE.length);
        expect(spoilerProblems(gated, { allowedNames: FF7_NAMED_ANYWAY })).toEqual([]);
        expect(textsIn(catalogue).filter(t => t.includes('—'))).toEqual([]);
    });

    it('has a look that reads, unlike any other game’s here', () => {
        expect(themeProblems(ff7Pack.theme ?? {})).toEqual([]);
        const themes = [ff7Pack, ...plugin.packs.filter(p => p.id !== ff7Pack.id)].map(p => ({ id: p.id, theme: p.theme ?? {} }));
        expect(themesTooClose(themes)).toEqual([]);
    });

    it('gives every value the decoder reads a label', () => {
        const known = new Set([...catalogue.counters, ...catalogue.items].map(c => c.id));
        for (const state of [stateOf(), stateOf(seedFf7Battle())]) {
            const read = [...Object.keys(state.counters ?? {}), ...(state.inventory ?? [])];
            expect(read.length).toBeGreaterThan(20);
            expect(read.filter(id => !known.has(id))).toEqual([]);
        }
    });

    it('FF7-06, FF7-16: draws a slot by its name for what is held, and none for the rest', () => {
        const drawn = (id: string, state: GameState): string[] => {
            const layout = catalogue.inventoryLayouts.find(l => l.id === id);
            if (layout?.kind !== 'slotGrid') throw new Error(`no grid ${id}`);
            return layoutSlotViews(layout, state, createEvaluationContext(catalogue, state)).map(v => catalogue.items.find(i => i.id === v.id)?.label ?? v.id);
        };
        const state = stateOf();
        expect(drawn('materia', state)).toEqual(['Fire', 'Restore']);
        expect(drawn('key_items', state)).toEqual(['Cotton Dress', 'Ruby Tiara', 'Snowboard']);
        expect(drawn('weapons', state)[0]).toBe('Buster Sword');
        expect(drawn('party_members', state)).toHaveLength(9);
        /* nine names while nothing is read yet would tell who joins */
        const loading = { ...state, phase: 'loading' as const, inventory: undefined, flags: { ...state.flags, bagRead: false } };
        for (const layout of catalogue.inventoryLayouts) if (layout.kind === 'slotGrid') expect(drawn(layout.id, loading), layout.id).toEqual([]);
        /* not read, on the title screen or before a run has shown it: no slots, not 128 unknown ones */
        const unread = stateOf(seedFf7Console(), ['keyItems']);
        for (const id of ['items', 'weapons', 'armour', 'accessories', 'materia', 'key_items']) expect(drawn(id, unread)).toEqual([]);
    });

    it('FF7-06: gives each number of the game’s one name, in its own place', () => {
        const label = (id: string): string | undefined => catalogue.items.find(i => i.id === id)?.label;
        expect(['item_0', 'item_104', 'item_128', 'item_255', 'item_256', 'item_288', 'item_319', 'materia_90', 'key_50'].map(label)).toEqual([
            'Potion', 'Guide Book', 'Buster Sword', 'Masamune', 'Bronze Bangle', 'Power Wrist', 'HypnoCrown', 'Master Summon', 'Snowboard',
        ]);
        /* numbers the game never uses */
        expect(['item_105', 'item_127', 'materia_22', 'key_51'].map(label)).toEqual([undefined, undefined, undefined, undefined]);
    });

    it('shows the fight’s HP and who is left in it', () => {
        const state = stateOf(seedFf7Battle());
        const views = packViewsFor(ff7Pack, state);
        expect(views.statusStrip?.label).toBe(`Battle: Field ${state.locationId.replace('field-', '')}`);
        expect(views.statusStrip?.detail).toContain(`Cloud ${LEADER_HP.battle}/`);
        expect(views.statusStrip?.detail).toMatch(/\d enem(y|ies) left$/);
        expect(facts(state).join('\n')).toMatch(/in battle with enemy 1 \(level \d+\) \d+\/\d+ HP/);
    });

    it('FF7-20: names who is left in the fight, and what each is weak to', () => {
        const psx = seedFf7Battle();
        writeKind(psx, 0, 'Hedgehog Pie', 24, [[1, 2], [8, 2]]);
        const state = stateOf(psx);
        expect(packViewsFor(ff7Pack, state).statusStrip?.detail).toMatch(/HP · Hedgehog Pie$/);
        expect(facts(state).join('\n')).toContain('in battle with Hedgehog Pie (level 24, weak to Ice and Holy) 90/504 HP');
        const both = { ...state, counters: { ...state.counters, enemy2Hp: 5, enemy2Who: state.counters?.enemy1Who ?? 0 } };
        expect(packViewsFor(ff7Pack, both).statusStrip?.detail).toMatch(/2 × Hedgehog Pie$/);
    });

    it('FF7-15: names whose each number is, and draws cards for those in the party only', () => {
        const { counters = {} } = stateOf(seedFf7Battle());
        const label = (id: string): string | undefined => catalogue.counters.find(c => c.id === id)?.label;
        const bars = catalogue.counters.filter(c => c.role && counters[c.id] !== undefined).map(c => c.label);
        expect(bars).toEqual(['Cloud HP', 'Cloud MP']);
        const party = catalogue.inventoryLayouts.find(l => l.id === 'in_party');
        if (party?.kind !== 'counters') throw new Error('no cards for the party');
        expect(party.counters.filter(id => counters[id] !== undefined).map(label)).toEqual([
            'Cloud Level', 'Cloud Limit', 'Cloud EXP to next level',
            'Red XIII Level', 'Red XIII HP', 'Red XIII MP', 'Red XIII Limit', 'Red XIII EXP to next level',
        ]);
        /* the app draws a "?" for a block named after someone not met yet, with nothing in it too */
        const named = namesMatcher(FF7_PEOPLE);
        expect(catalogue.inventoryLayouts.filter(l => named(l.title))).toEqual([]);
    });

    it('names the place by the disc, or by its number', () => {
        const state = stateOf();
        expect(strip(state, 'Made Up Town')?.label).toBe('Made Up Town');
        expect(strip(state)?.label).toMatch(/^Field \d+$/);
        expect(strip(stateOf(seedFf7Console(3)))?.label).toBe('World Map');
    });

    it('warns at a quarter of the leader’s HP, and never of one it can’t read', () => {
        const withHp = (hp: number | undefined): GameState => {
            const state = stateOf();
            const { leader0_hp: _, ...counters } = state.counters ?? {};
            return { ...state, counters: { ...counters, leader0_maxHp: 400, ...(hp === undefined ? {} : { leader0_hp: hp }) } };
        };
        expect(strip(withHp(101))?.tone).toBe('normal');
        expect(strip(withHp(100))?.tone).toBe('warning');
        expect(strip(withHp(undefined))).toMatchObject({ tone: 'normal' });
        expect(strip(withHp(undefined))?.detail).not.toContain('undefined');
    });

    it('says nothing on the title screen, and only what is read elsewhere', () => {
        const title = stateOf(seedFf7Console(0));
        expect(title.locationId).toBe('menus');
        /* known not to be read, so no slot is drawn as one that isn't tracked */
        expect(title.flags.bagRead).toBe(false);
        expect(strip(title)).toBeNull();
        expect(facts(title)).toEqual([]);
        const bare = stateOf(seedFf7Battle(), ['party', 'gil', 'disc', 'items', 'battle']);
        const said = [...facts(bare), ...textsIn(strip(bare))].join('\n');
        expect(said).not.toMatch(/undefined|NaN|null/);
        expect(said).toContain('in battle');
    });

    it('offers each question where it helps', () => {
        const offered = (state: GameState): string[] => catalogue.chips.filter(c => !c.when || evaluate(c.when, state) === 'met').map(c => c.id);
        expect(offered(stateOf())).toEqual(['where_next', 'materia_help']);
        expect(offered(stateOf(seedFf7Battle()))).toEqual(['where_next', 'battle_help', 'materia_help']);
        expect(offered(stateOf(seedFf7Console(0)))).toEqual([]);
    });
});
