import type { Catalogue, GamePack, GameState, StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { SR_FOUND_SET } from './finds.js';
import { SR_GAME_ID, SR_PLACES } from './places.js';
import { SR_GUIDE } from './guide.js';
import { SR_ABILITIES_SET, SR_GATES_SET } from './marks.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SR_ELSEWHERE_ID } from './source.js';

/* Soul Reaver's pages. The words are in `notes/`, and `guide.ts` makes the pages of them. */
const LOW = 0.25;
const catalogue: Catalogue = {
    items: [],
    counters: [
        { id: 'health', label: 'Health', role: 'health', max: 'healthMax' },
        { id: 'healthMax', label: 'Most health' },
        { id: 'healthCoils', label: 'Coils of health', amount: true },
        { id: 'healthPieces', label: 'Health upgrades found', amount: true },
        { id: 'glyph', label: 'Glyph energy', role: 'magic', max: 'glyphMax' },
        { id: 'glyphMax', label: 'Most glyph energy' },
        { id: 'powers', label: 'Powers', amount: true },
        { id: 'glyphs', label: 'Glyphs', amount: true },
        { id: 'glyphUpgrades', label: 'Glyph energy upgrades found', amount: true },
        { id: 'gatesLit', label: 'Warp gates lit', amount: true },
    ],
    flagSets: [SR_ABILITIES_SET, SR_FOUND_SET, SR_GATES_SET],
    counterRow: [],
    inventoryLayouts: [
        { kind: 'counters', id: 'kept', title: 'Found and learnt', counters: ['powers', 'glyphs', 'healthCoils', 'healthPieces', 'glyphUpgrades', 'gatesLit'], hideMissing: true },
    ],
    missions: [],
    ...SR_GUIDE,
    pinRules: [],
    chips: [
        { id: 'stuck_here', label: 'I’m stuck here', prompt: 'In Legacy of Kain: Soul Reaver on the PlayStation I am at {location}. Which way is on, and what do I need for it?', when: { not: { at: SR_ELSEWHERE_ID } } },
        { id: 'whats_left', label: 'What’s left here?', prompt: 'In Legacy of Kain: Soul Reaver on the PlayStation, which upgrades am I still missing near {location}, and can I reach them with the powers I have?', when: { not: { at: SR_ELSEWHERE_ID } } },
    ],
    pinCategories: [
        { id: PIN_CATEGORIES.health, label: 'Health upgrades', shownByDefault: true, icon: 'health', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.glyph, label: 'Glyph energy upgrades', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.warp, label: 'Warp gates', shownByDefault: true, icon: 'start' },
    ],
    variants: [],
};

const NAMES: ReadonlyMap<string, string> = new Map([...SR_PLACES.map(({ id, name }) => [id, name] as const), [SR_ELSEWHERE_ID, 'Nosgoth']]);
const realmOf = (state: GameState): string => (state.flags.spectral ? 'Spectral realm' : 'Material realm');

function statusStrip(state: GameState): StatusStripView | null {
    if (state.phase === 'title') return null;
    const { health, healthMax } = state.counters ?? {};
    return {
        label: NAMES.get(state.locationId) ?? state.locationId,
        detail: realmOf(state),
        tone: health !== undefined && healthMax !== undefined && health <= healthMax * LOW ? 'warning' : 'normal',
    };
}

export const srPack: GamePack = {
    theme: psxTheme({ base: '#081311', accent: '#a9dbe9', page: ['#3f9073', '#3e8d70'] }),
    id: SR_GAME_ID,
    title: 'Legacy of Kain: Soul Reaver',
    /* Raziel is some 400 units tall */
    world: { unitsPerMeter: 200, northIsPositiveZ: true },
    catalogue,
    ui: { statusStrip },
    describeState: state =>
        state.phase === 'title' ? [] : [`at ${NAMES.get(state.locationId) ?? state.locationId}`, `in the ${realmOf(state).toLowerCase()}`],
};
