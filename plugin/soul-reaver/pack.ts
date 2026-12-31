import type { Catalogue, GamePack, GameState, StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { SR_CATEGORIES, SR_FOUND_SET } from './finds.js';
import { SR_GAME_ID, SR_PLACES } from './places.js';
import { SR_ABILITIES_SET, SR_ELSEWHERE_ID } from './source.js';

/* Soul Reaver's pages, as far as the first maps need them. What he can do and what can be found wait (README). */
const LOW = 0.25;
const catalogue: Catalogue = {
    items: [],
    counters: [
        { id: 'health', label: 'Health', max: 'healthMax' },
        { id: 'healthCoils', label: 'Coils of health', amount: true },
        { id: 'healthPieces', label: 'Health upgrades found', amount: true },
        { id: 'glyph', label: 'Glyph energy', max: 'glyphMax' },
    ],
    flagSets: [SR_ABILITIES_SET, SR_FOUND_SET],
    counterRow: [],
    inventoryLayouts: [{ kind: 'counters', id: 'raziel', title: 'Raziel', counters: ['health', 'healthCoils', 'healthPieces', 'glyph'], hideMissing: true }],
    collectibles: [],
    missions: [],
    reference: [],
    pinRules: [],
    chips: [],
    pinCategories: [
        { id: SR_CATEGORIES.health, label: 'Health upgrades', shownByDefault: true, icon: 'health', doneWord: 'Collected' },
        { id: SR_CATEGORIES.glyph, label: 'Glyph energy upgrades', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
        { id: SR_CATEGORIES.warp, label: 'Warp gates', shownByDefault: true, icon: 'start' },
    ],
    variants: [],
};

const NAMES: ReadonlyMap<string, string> = new Map([...SR_PLACES.map(({ id, name }) => [id, name] as const), [SR_ELSEWHERE_ID, 'Nosgoth']]);
const realmOf = (state: GameState): string => (state.flags.spectral ? 'Spectral realm' : 'Material realm');

function statusStrip(state: GameState): StatusStripView {
    const { health, healthMax } = state.counters ?? {};
    return {
        label: NAMES.get(state.locationId) ?? state.locationId,
        detail: realmOf(state),
        tone: health !== undefined && healthMax !== undefined && health <= healthMax * LOW ? 'warning' : 'normal',
    };
}

export const srPack: GamePack = {
    theme: psxTheme({ base: '#0b1210', accent: '#8fd0b0', page: ['#1d3a33', '#0b1512'] }),
    id: SR_GAME_ID,
    title: 'Legacy of Kain: Soul Reaver',
    /* Raziel is some 400 units tall */
    world: { unitsPerMeter: 200, northIsPositiveZ: true },
    catalogue,
    ui: { statusStrip },
    describeState: state => [`at ${NAMES.get(state.locationId) ?? state.locationId}`, `in the ${realmOf(state).toLowerCase()}`],
};
