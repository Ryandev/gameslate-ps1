import { checkCatalogue, createEvaluationContext, createPackViewContext, evaluate, layoutSlotViews, progressCountProblems, spoilerProblems, themeProblems, themesTooClose, type Catalogue, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../live.js';
import { SH_GAME_STATE, SH_RAM, SH_SAVE, SH_SYS_STATE } from './addresses.js';
import { HEALTH, ROUNDS, seedShConsole, type Console } from './console.fixtures.js';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_EVIDENCE_GROUPS, type ShEvidenceGroup } from './evidence.js';
import { shPack } from './pack.js';
import { readShRaw } from './raw.js';
import { shState } from './source.js';
import { SH_SAFE_TO_NAME } from './steps.js';

const { catalogue } = shPack;

function stateOf(psx: Console = seedShConsole(), without: readonly ShEvidenceGroup[] = []): GameState {
    const raw = readShRaw(psx.memory);
    const state = raw && shState(raw, 1, new Set(SH_EVIDENCE_GROUPS.filter(g => !without.includes(g))));
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}
const facts = (state: GameState): string => (shPack.describeState?.(state) ?? []).join('\n');
const strip = (state: GameState) => shPack.ui?.statusStrip?.(state, createPackViewContext(catalogue, {}, {}));

/** The catalogue for the sdk's check of what gives a held name away: what is only marked safe to name holds none. */
function withoutSafeNames(cat: Catalogue): Catalogue {
    const safe = JSON.stringify(SH_SAFE_TO_NAME);
    return { ...cat, items: cat.items.map(({ revealWhen, ...item }) => (revealWhen === undefined || JSON.stringify(revealWhen) === safe ? item : { ...item, revealWhen })) };
}

describe('Silent Hill’s pages', () => {
    it('is a catalogue the app takes, with no count that leads nowhere', () => {
        expect(checkCatalogue(catalogue)).toEqual([]);
        expect(progressCountProblems(catalogue)).toEqual([]);
    });

    it('SH1-10: gives nothing away that it holds back elsewhere', () => {
        const gated = withoutSafeNames(catalogue);
        expect(gated.items.filter(i => i.revealWhen !== undefined).length).toBeGreaterThan(20);
        expect(spoilerProblems(gated, { entryNames: true })).toEqual([]);
    });

    it('has a look that reads, unlike any other game’s here', () => {
        expect(themeProblems(shPack.theme ?? {})).toEqual([]);
        const themes = [shPack, ...plugin.packs.filter(p => p.id !== shPack.id)].map(p => ({ id: p.id, theme: p.theme ?? {} }));
        expect(themesTooClose(themes)).toEqual([]);
    });

    it('gives every value the decoder reads a label', () => {
        const known = new Set([...catalogue.counters, ...catalogue.items].map(c => c.id));
        const state = stateOf();
        const read = [...Object.keys(state.counters ?? {}), ...(state.inventory ?? [])];
        expect(read.length).toBeGreaterThan(12);
        expect(read.filter(id => !known.has(id))).toEqual([]);
    });

    it('SH1-06: draws a slot for what is held, and none for the rest or for what isn’t read', () => {
        const drawn = (state: GameState): string[] =>
            catalogue.inventoryLayouts.flatMap(layout =>
                layout.kind === 'slotGrid' ? layoutSlotViews(layout, state, createEvaluationContext(catalogue, state)).map(v => catalogue.items.find(i => i.id === v.id)?.label ?? v.id) : [],
            );
        expect(drawn(stateOf())).toEqual(['Handgun', 'Health Drink', 'Handgun Bullets', 'House Key', 'Flashlight', 'Pocket Radio', 'Old Silent Hill map']);
        expect(drawn(stateOf(seedShConsole(), ['sheets']))).toEqual([]);
        expect(drawn(stateOf(seedShConsole(SH_GAME_STATE.title)))).toEqual([]);
    });

    it('SH1-05: shows the place, his health and the gun in one line', () => {
        const state = stateOf();
        expect(strip(state)).toEqual({ label: 'Old Silent Hill', detail: `Health ${Math.ceil(HEALTH.live)} · Handgun ${ROUNDS.live} + ${ROUNDS.spare}`, detailShort: 'Health 63', tone: 'normal' });
        expect(facts(state)).toContain('at Old Silent Hill, on normal');
        expect(facts(state)).toContain('health 63 of 100');
        const barehanded = seedShConsole();
        barehanded.write(SH_RAM.save + SH_SAVE.weapon, 1, CONSTANTS.InvItemId_Unequipped);
        expect(strip(stateOf(barehanded))?.detail).toBe('Health 63');
    });

    it('SH1-05: warns when he is badly hurt, and never of a health it can’t read', () => {
        const withHealth = (health: number): GameState => ({ ...stateOf(), counters: { ...stateOf().counters, health } });
        expect(strip(withHealth(31))?.tone).toBe('normal');
        expect(strip(withHealth(30))?.tone).toBe('warning');
        expect(strip(stateOf(seedShConsole(), ['health']))?.tone).toBe('normal');
        expect(strip(stateOf(seedShConsole(SH_GAME_STATE.play, SH_SYS_STATE.gameOver)))?.label).toBe('Game Over');
    });

    it('says nothing on the title screen, and only what is read elsewhere', () => {
        const title = stateOf(seedShConsole(SH_GAME_STATE.title));
        expect(strip(title)).toBeNull();
        expect(facts(title)).toBe('');
        const bare = stateOf(seedShConsole(), SH_EVIDENCE_GROUPS.filter(g => g !== 'place'));
        expect(facts(bare)).toBe('at Old Silent Hill');
        expect(strip(bare)).toEqual({ label: 'Old Silent Hill', tone: 'normal' });
    });

    it('SH1-09: tells the chat how many creatures are about, never which', () => {
        const state = stateOf();
        expect(facts({ ...state, counters: { ...state.counters, creaturesNear: 1 } })).toContain('1 creature about');
        expect(facts({ ...state, counters: { ...state.counters, creaturesNear: 3 } })).toContain('3 creatures about');
    });

    it('offers each question where it helps', () => {
        const offered = (state: GameState): string[] => catalogue.chips.filter(c => !c.when || evaluate(c.when, state) === 'met').map(c => c.id);
        expect(offered(stateOf())).toEqual(['where_next', 'puzzle_nudge']);
        expect(offered({ ...stateOf(), counters: { ...stateOf().counters, health: 12 } })).toEqual(['where_next', 'puzzle_nudge', 'low_health']);
        expect(offered(stateOf(seedShConsole(SH_GAME_STATE.title)))).toEqual([]);
    });
});
