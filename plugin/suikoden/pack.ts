import { noLabelsContext, type Catalogue, type GamePack, type GameState, type PackViewContext, type StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { SUIKODEN_HOW_TO } from './how-to.js';
import { SUIKODEN_PEOPLE } from './names.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SUIKODEN_CALLS_SET, SUIKODEN_GAME_ID, SUIKODEN_JOINED_SET, SUIKODEN_MARKS_SET, SUIKODEN_MENUS_ID, SUIKODEN_MET_SET, SUIKODEN_PLACES, SUIKODEN_WORLDS } from './places.js';
import { SUIKODEN_RECRUIT_MISSIONS } from './recruits.js';
import { SUIKODEN_PERSON_KEYS, suikodenSlotCounter, SUIKODEN_SLOTS } from './source.js';
import { SUIKODEN_STARS_COUNTER, SUIKODEN_STARS_SET } from './stars.js';
import { SUIKODEN_WALKTHROUGH } from './story.js';
import { SUIKODEN_CATALOGUE_ITEMS, SUIKODEN_HELD_COUNTERS, SUIKODEN_SAFE_TO_NAME, SUIKODEN_THING_GRIDS, SUIKODEN_WORN_NAMES } from './things.js';

/* Suikoden's pages. The look is the game's own window: deep blue with a pale gold edge. */
const LOW = 0.25;
const ORDER = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'] as const;
const who = Object.fromEntries(SUIKODEN_PEOPLE.map((name, i) => [String(i), name]));
const SLOTS = Array.from({ length: SUIKODEN_SLOTS }, (_, slot) => ({ slot, place: `${ORDER[slot] ?? slot + 1} in the party` }));

/** A block for each place in the party. The app has no card of one person: whose it is, is its first line (README). */
const PARTY: Catalogue['inventoryLayouts'] = SLOTS.map(({ slot, place }) => ({
    kind: 'counters', id: `member_${slot + 1}`, title: place, hideMissing: true, revealWhen: SUIKODEN_SAFE_TO_NAME,
    counters: SUIKODEN_PERSON_KEYS.filter(key => key !== 'maxHp').map(key => suikodenSlotCounter(slot, key)),
}));

const LABELS: Readonly<Record<(typeof SUIKODEN_PERSON_KEYS)[number], string>> = {
    who: 'Name', level: 'Level', hp: 'HP', maxHp: 'Max HP', magic1: 'Level 1 spells', magic2: 'Level 2 spells', magic3: 'Level 3 spells', magic4: 'Level 4 spells',
    weapon: 'Weapon level', head: 'Head', body: 'Armor', shield: 'Shield', other: 'Accessory', other2: 'Second accessory',
};
const WORN_KEYS: ReadonlySet<string> = new Set(['head', 'body', 'shield', 'other', 'other2']);
const memberCounters = ({ slot }: { readonly slot: number }): Catalogue['counters'] => SUIKODEN_PERSON_KEYS.map(key => ({
    id: suikodenSlotCounter(slot, key),
    label: LABELS[key],
    ...(key === 'who' ? { display: who, revealWhen: SUIKODEN_SAFE_TO_NAME } : { amount: true as const }),
    ...(WORN_KEYS.has(key) ? { display: SUIKODEN_WORN_NAMES, revealWhen: SUIKODEN_SAFE_TO_NAME } : {}),
    ...(key === 'hp' ? { max: suikodenSlotCounter(slot, 'maxHp') } : {}),
}));

const catalogue: Catalogue = {
    items: SUIKODEN_CATALOGUE_ITEMS,
    counters: [
        SUIKODEN_STARS_COUNTER,
        ...SLOTS.flatMap(memberCounters),
        { id: 'potch', label: 'Potch', amount: true },
        { id: 'castle', label: 'Headquarters level', amount: true, revealWhen: { counter: 'castle', gte: 1 } },
        { id: 'playtimeMs', label: 'Time', format: 'playtime' },
        ...SUIKODEN_HELD_COUNTERS,
    ],
    flagSets: [SUIKODEN_MARKS_SET, SUIKODEN_JOINED_SET, SUIKODEN_MET_SET, SUIKODEN_CALLS_SET],
    counterRow: [{ kind: 'count', counter: 'potch' }, { kind: 'count', counter: SUIKODEN_STARS_COUNTER.id }],
    inventoryLayouts: [
        ...PARTY,
        { kind: 'counters', id: 'journey', title: 'Journey', counters: ['castle', 'playtimeMs'], hideMissing: true },
        ...SUIKODEN_THING_GRIDS,
    ],
    collectibles: [SUIKODEN_STARS_SET],
    missions: [...SUIKODEN_RECRUIT_MISSIONS],
    walkthrough: SUIKODEN_WALKTHROUGH,
    reference: [SUIKODEN_HOW_TO],
    pinRules: [],
    chips: [{
        id: 'where_next',
        label: 'Where do I go next?',
        prompt: 'In Suikoden I am at {location}. Where should I go next in the story? Please don’t tell me what happens there.',
        when: { not: { at: SUIKODEN_MENUS_ID } },
    }],
    pinCategories: [{ id: PIN_CATEGORIES.treasure, label: 'Treasure', shownByDefault: true, icon: 'item', doneWord: 'Collected' }],
    variants: [],
};

const NAMES: ReadonlyMap<string, string> = new Map([...SUIKODEN_PLACES, ...SUIKODEN_WORLDS].map(({ id, name }) => [id, name]));
const placeName = (id: string, context: Pick<PackViewContext, 'locationName'>): string => NAMES.get(id) ?? context.locationName(id) ?? id;

function leaderOf({ counters = {} }: GameState): { name: string; hp: number; maxHp: number } | null {
    const of = (key: (typeof SUIKODEN_PERSON_KEYS)[number]): number | undefined => {
        const first = SLOTS.find(({ slot }) => counters[suikodenSlotCounter(slot, 'who')] !== undefined);
        return first && counters[suikodenSlotCounter(first.slot, key)];
    };
    const [name, hp, maxHp] = [who[String(of('who'))], of('hp'), of('maxHp')];
    return name === undefined || hp === undefined || maxHp === undefined ? null : { name, hp, maxHp };
}

function statusStrip(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): StatusStripView | null {
    if (state.locationId === SUIKODEN_MENUS_ID) return null;
    const { potch } = state.counters ?? {};
    const leader = leaderOf(state);
    const hp = leader ? `${leader.hp}/${leader.maxHp} HP` : null;
    const detail = [...(leader ? [`${leader.name} ${hp}`] : []), ...(potch === undefined ? [] : [`${potch} potch`])];
    return {
        label: placeName(state.locationId, context),
        ...(detail.length > 0 ? { detail: detail.join(' · '), detailShort: hp ?? detail.join('') } : {}),
        tone: leader && leader.hp <= leader.maxHp * LOW ? 'warning' : 'normal',
    };
}

function describeState(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): string[] {
    if (state.locationId === SUIKODEN_MENUS_ID) return [];
    const { potch, stars } = state.counters ?? {};
    const leader = leaderOf(state);
    return [
        `at ${placeName(state.locationId, context)}`,
        ...(state.flags.inBattle ? ['in battle'] : []),
        ...(leader ? [`led by ${leader.name}, ${leader.hp}/${leader.maxHp} HP`] : []),
        ...(stars === undefined ? [] : [`${stars} of the 108 Stars have joined`]),
        ...(potch === undefined ? [] : [`${potch} potch`]),
    ];
}

const BASE = '#0c1026';
const look = psxTheme({ base: BASE, accent: '#d8bd7a', page: ['#40549c', '#141d4c'] });

/* the page is dark as the game's window is, so the bar behind the current tab is the base itself: the tab stands off it */
export const suikodenPack: GamePack = {
    theme: { ...look, colors: { ...look.colors, panelBg: BASE } },
    id: SUIKODEN_GAME_ID,
    title: 'Suikoden',
    /* a step is half a tile, and a person about two of them wide */
    world: { unitsPerMeter: 2, northIsPositiveZ: false },
    catalogue,
    ui: { statusStrip },
    describeState,
};
