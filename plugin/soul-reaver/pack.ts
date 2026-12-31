import { evaluate, type Catalogue, type GamePack, type GameState, type StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { SR_FOUND_SET, srFoundWhen } from './finds.js';
import { SR_GAME_ID, srLevelNumber, srPlaceOfLevel, SR_PLACES } from './places.js';
import { SR_FIGHTS, SR_GUIDE } from './guide.js';
import { SR_ABILITIES_SET, SR_GATES_SET, srHas } from './marks.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SR_ELSEWHERE_ID } from './source.js';
import { SR_UPGRADES } from './upgrades.js';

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
    /* none quotes the place: the chat is told it, and what answers each (`describeState`) */
    chips: [
        { id: 'stuck_here', label: 'I’m stuck here', prompt: 'In Legacy of Kain: Soul Reaver on the PlayStation, which way is on from where I am now, and what do I need for it?', when: { not: { at: SR_ELSEWHERE_ID } } },
        { id: 'whats_left', label: 'What’s left here?', prompt: 'In Legacy of Kain: Soul Reaver on the PlayStation, which upgrades am I still missing where I am now, and can I reach them with the powers I have?', when: { not: { at: SR_ELSEWHERE_ID } } },
        { id: 'win_fight', label: 'How do I win this fight?', prompt: 'I am in a big fight in Legacy of Kain: Soul Reaver on the PlayStation. How do I win it?', when: { any: SR_FIGHTS.map(({ when }) => when) } },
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

/** What the chat's own questions are answered from: what is left in this place, and the fight he is in. */
function knownHere(state: GameState): string[] {
    const left = SR_UPGRADES.filter(({ level, number }) => srPlaceOfLevel(srLevelNumber(level)) === state.locationId && evaluate(srFoundWhen(number), state) === 'unmet');
    const inReach = left.filter(({ needs }) => needs.every(power => evaluate(srHas(power), state) === 'met'));
    const fight = SR_FIGHTS.find(({ when }) => evaluate(when, state) === 'met');
    return [
        ...inReach.map(({ kind, where }) => `a ${kind === 'health' ? 'health' : 'glyph energy'} upgrade he can reach here: ${where}`),
        /* which power is still to come isn't told */
        ...(left.length > inReach.length ? [`upgrades here that wait for a power he hasn’t yet: ${left.length - inReach.length}`] : []),
        ...(fight ? [`how the fight here is won: ${fight.how}`] : []),
    ];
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
        state.phase === 'title' ? [] : [`at ${NAMES.get(state.locationId) ?? state.locationId}`, `in the ${realmOf(state).toLowerCase()}`, ...knownHere(state)],
};
