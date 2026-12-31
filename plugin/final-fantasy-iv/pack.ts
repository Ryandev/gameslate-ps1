import { noLabelsContext, type Catalogue, type GamePack, type GameState, type PackViewContext, type StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { FFIV_GUIDE } from './guide.js';
import { FFIV_CHESTS_OPENED, FFIV_LIST_COUNTERS, FFIV_LIST_SETS, FFIV_SPELLS_KNOWN } from './lists.js';
import { FFIV_PEOPLE } from './names.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { FFIV_CHESTS_SET, FFIV_EVENTS_SET, FFIV_GAME_ID, FFIV_MENUS_ID, FFIV_OWNED_SET, FFIV_PLACES, FFIV_WORLD_NAME, FFIV_WORLDS } from './places.js';
import { FFIV_MEMBER_KEYS, FFIV_SLOTS, ffivSlotCounter, type FfivMemberKey } from './source.js';
import { FFIV_SPELLS_SET } from './spells.js';
import { FFIV_CATALOGUE_ITEMS, FFIV_HELD_COUNTERS, FFIV_SAFE_TO_NAME, FFIV_THING_GRIDS, FFIV_WORN_NAMES } from './things.js';

/* Final Fantasy IV's pages. The look is the game's own window: blue, with a white edge. */
const LOW = 0.25;
const ORDER = ['First', 'Second', 'Third', 'Fourth', 'Fifth'] as const;
const who = Object.fromEntries(FFIV_PEOPLE.slice(1).map((name, i) => [String(i + 1), name]));
const SLOTS = Array.from({ length: FFIV_SLOTS }, (_, slot) => ({ slot, place: `${ORDER[slot] ?? slot + 1} in the party` }));
/** Shown beside what is left of them, not on lines of their own. */
const MOST: Partial<Record<FfivMemberKey, FfivMemberKey>> = { hp: 'maxHp', mp: 'maxMp' };
const ALONGSIDE: ReadonlySet<string> = new Set(Object.values(MOST));

/** A block for each place in the party. The app has no card of one person: whose it is, is its first line (README). */
const PARTY: Catalogue['inventoryLayouts'] = SLOTS.map(({ slot, place }) => ({
    kind: 'counters', id: `member_${slot + 1}`, title: place, hideMissing: true, revealWhen: FFIV_SAFE_TO_NAME,
    counters: FFIV_MEMBER_KEYS.filter(key => !ALONGSIDE.has(key)).map(key => ffivSlotCounter(slot, key)),
}));

const LABELS: Readonly<Record<FfivMemberKey, string>> = {
    who: 'Name', level: 'Level', hp: 'HP', maxHp: 'Max HP', mp: 'MP', maxMp: 'Max MP', experience: 'Experience',
    right: 'Right hand', left: 'Left hand', head: 'Head', body: 'Body', arms: 'Arms',
};
const memberCounters = ({ slot }: { readonly slot: number }): Catalogue['counters'] => FFIV_MEMBER_KEYS.map(key => {
    const [most, worn] = [MOST[key], FFIV_WORN_NAMES[key]];
    return {
        id: ffivSlotCounter(slot, key),
        label: LABELS[key],
        ...(key === 'who' ? { display: who, revealWhen: FFIV_SAFE_TO_NAME } : { amount: true as const }),
        ...(worn ? { display: worn, revealWhen: FFIV_SAFE_TO_NAME } : {}),
        ...(most ? { max: ffivSlotCounter(slot, most) } : {}),
    };
});

const catalogue: Catalogue = {
    items: FFIV_CATALOGUE_ITEMS,
    counters: [
        ...SLOTS.flatMap(memberCounters),
        { id: 'gil', label: 'Gil', amount: true },
        { id: 'playtimeMs', label: 'Time', format: 'playtime' },
        ...FFIV_LIST_COUNTERS,
        ...FFIV_HELD_COUNTERS,
    ],
    flagSets: [FFIV_EVENTS_SET, FFIV_CHESTS_SET, FFIV_OWNED_SET, FFIV_SPELLS_SET],
    counterRow: [{ kind: 'count', counter: 'gil' }],
    inventoryLayouts: [...PARTY, { kind: 'counters', id: 'journey', title: 'Journey', counters: ['playtimeMs', FFIV_CHESTS_OPENED, FFIV_SPELLS_KNOWN], hideMissing: true }, ...FFIV_THING_GRIDS],
    collectibles: [...FFIV_LIST_SETS],
    ...FFIV_GUIDE,
    pinRules: [],
    chips: [{
        id: 'where_next',
        label: 'Where do I go next?',
        prompt: 'In Final Fantasy IV I am at {location}. Where should I go next in the story? Please don’t tell me what happens there.',
        when: { not: { at: FFIV_MENUS_ID } },
    }],
    pinCategories: [
        { id: PIN_CATEGORIES.treasure, label: 'Treasure', shownByDefault: true, icon: 'item', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.saves, label: 'Save points', shownByDefault: true, icon: 'health' },
    ],
    variants: [],
};

const NAMES: ReadonlyMap<string, string> = new Map([...FFIV_PLACES.map(({ id, name }) => [id, name] as const), ...FFIV_WORLDS.map(({ id }) => [id, FFIV_WORLD_NAME] as const)]);
const placeName = (id: string, context: Pick<PackViewContext, 'locationName'>): string => NAMES.get(id) ?? context.locationName(id) ?? id;

function leaderOf({ counters = {} }: GameState): { name: string; hp: number; maxHp: number } | null {
    const first = SLOTS.find(({ slot }) => counters[ffivSlotCounter(slot, 'who')] !== undefined);
    const of = (key: FfivMemberKey): number | undefined => first && counters[ffivSlotCounter(first.slot, key)];
    const [name, hp, maxHp] = [who[String(of('who'))], of('hp'), of('maxHp')];
    return name === undefined || hp === undefined || maxHp === undefined ? null : { name, hp, maxHp };
}

function statusStrip(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): StatusStripView | null {
    if (state.locationId === FFIV_MENUS_ID) return null;
    const { gil } = state.counters ?? {};
    const leader = leaderOf(state);
    const hp = leader ? `${leader.hp}/${leader.maxHp} HP` : null;
    const detail = [...(leader ? [`${leader.name} ${hp}`] : []), ...(gil === undefined ? [] : [`${gil} gil`])];
    return {
        label: placeName(state.locationId, context),
        ...(detail.length > 0 ? { detail: detail.join(' · '), detailShort: hp ?? detail.join('') } : {}),
        tone: leader && leader.hp <= leader.maxHp * LOW ? 'warning' : 'normal',
    };
}

function describeState(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): string[] {
    if (state.locationId === FFIV_MENUS_ID) return [];
    const { gil } = state.counters ?? {};
    const leader = leaderOf(state);
    return [
        `at ${placeName(state.locationId, context)}`,
        ...(state.flags.inBattle ? ['in battle'] : []),
        ...(leader ? [`led by ${leader.name}, ${leader.hp}/${leader.maxHp} HP`] : []),
        ...(gil === undefined ? [] : [`${gil} gil`]),
    ];
}

const BASE = '#080c2c';
const look = psxTheme({ base: BASE, accent: '#e8ecff', page: ['#2838a0', '#0c1250'] });

/* the page is dark as the game's window is, so the bar behind the current tab is darker than the base: the tab stands off it */
export const ffivPack: GamePack = {
    theme: { ...look, colors: { ...look.colors, panelBg: '#050822' } },
    id: FFIV_GAME_ID,
    title: 'Final Fantasy IV',
    /* a step is a square, about as wide as somebody stands */
    world: { unitsPerMeter: 1, northIsPositiveZ: false },
    catalogue,
    ui: { statusStrip },
    describeState,
};
