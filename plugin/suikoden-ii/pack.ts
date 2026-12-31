import { noLabelsContext, type Catalogue, type GamePack, type GameState, type PackViewContext, type StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SUIKODEN2_SAVE } from './addresses.js';
import { SUIKODEN2_HOW_TO } from './how-to.js';
import { SUIKODEN2_MISSABLE } from './missable.js';
import { SUIKODEN2_PEOPLE } from './people.js';
import {
    SUIKODEN2_CALLS_SET, SUIKODEN2_GAME_ID, SUIKODEN2_JOINED_SET, SUIKODEN2_MARKS_SET, SUIKODEN2_MENUS_ID, SUIKODEN2_MET_SET, SUIKODEN2_PLACES, SUIKODEN2_TAKEN_SET, SUIKODEN2_TOWNS_SET,
    SUIKODEN2_WORLDS,
} from './places.js';
import { SUIKODEN2_RECRUIT_MISSIONS } from './recruits.js';
import { SUIKODEN2_PERSON_KEYS, SUIKODEN2_SLOTS, suikoden2SlotCounter } from './source.js';
import { SUIKODEN2_STARS_COUNTER, SUIKODEN2_STARS_SET } from './stars.js';

/* Suikoden II's pages. The look is its own menu: a brown map on parchment, with amber lines round dark windows. */
const LOW = 0.25;
const ORDER = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'] as const;
/** The party says who somebody is by itself: they are with the player. Only those the game keeps a record for can stand in it, and each place in it has the whole list, for the sdk has no way to share one. */
const who = Object.fromEntries(SUIKODEN2_PEOPLE.flatMap((name, i) => (name === '' || i > SUIKODEN2_SAVE.people ? [] : [[String(i), name]])));
const ALWAYS = { counter: 'potch', gte: 0 } as const;
const SLOTS = Array.from({ length: SUIKODEN2_SLOTS }, (_, slot) => ({ slot, place: `${ORDER[slot] ?? slot + 1} in the party` }));

const LABELS: Readonly<Record<(typeof SUIKODEN2_PERSON_KEYS)[number], string>> = { who: 'Name', level: 'Level', hp: 'HP', maxHp: 'Max HP', weapon: 'Weapon level' };
const memberCounters = ({ slot }: { readonly slot: number }): Catalogue['counters'] => SUIKODEN2_PERSON_KEYS.map(key => ({
    id: suikoden2SlotCounter(slot, key),
    label: LABELS[key],
    ...(key === 'who' ? { display: who, revealWhen: ALWAYS } : { amount: true as const }),
    ...(key === 'hp' ? { max: suikoden2SlotCounter(slot, 'maxHp') } : {}),
}));

/** Main Quests is the page that opens first: until the story is told there, it says where the rest is. */
const NO_STORY_YET: Catalogue['missions'][number] = {
    id: 'no_story_yet', title: 'The story isn’t told here yet', group: 'main', detail: 'Side Quests has who can join you now, and what can be missed for good.', done: { not: ALWAYS },
};

const catalogue: Catalogue = {
    items: [],
    counters: [
        SUIKODEN2_STARS_COUNTER,
        ...SLOTS.flatMap(memberCounters),
        { id: 'potch', label: 'Potch', amount: true },
        { id: 'castle', label: 'Headquarters level', amount: true, revealWhen: { counter: 'castle', gte: 1 } },
        { id: 'playtimeMs', label: 'Time', format: 'playtime' },
    ],
    flagSets: [SUIKODEN2_MARKS_SET, SUIKODEN2_TAKEN_SET, SUIKODEN2_TOWNS_SET, SUIKODEN2_JOINED_SET, SUIKODEN2_MET_SET, SUIKODEN2_CALLS_SET],
    counterRow: [{ kind: 'count', counter: 'potch' }],
    inventoryLayouts: [
        ...SLOTS.map(({ slot, place }) => ({
            kind: 'counters' as const, id: `member_${slot + 1}`, title: place, hideMissing: true, revealWhen: ALWAYS,
            counters: SUIKODEN2_PERSON_KEYS.filter(key => key !== 'maxHp').map(key => suikoden2SlotCounter(slot, key)),
        })),
        { kind: 'counters', id: 'journey', title: 'Journey', counters: [SUIKODEN2_STARS_COUNTER.id, 'castle', 'playtimeMs'], hideMissing: true },
    ],
    collectibles: [SUIKODEN2_STARS_SET],
    missions: [NO_STORY_YET, ...SUIKODEN2_MISSABLE, ...SUIKODEN2_RECRUIT_MISSIONS],
    reference: [SUIKODEN2_HOW_TO],
    pinRules: [],
    chips: [{
        id: 'where_next',
        label: 'Where do I go next?',
        prompt: 'In Suikoden II I am at {location}. Where should I go next in the story? Please don’t tell me what happens there.',
        when: { not: { at: SUIKODEN2_MENUS_ID } },
    }],
    pinCategories: [{ id: PIN_CATEGORIES.treasure, label: 'Treasure', shownByDefault: true, icon: 'item', doneWord: 'Collected' }],
    variants: [],
};

const NAMES: ReadonlyMap<string, string> = new Map([...SUIKODEN2_PLACES, ...SUIKODEN2_WORLDS].map(({ id, name }) => [id, name]));
const placeName = (id: string, context: Pick<PackViewContext, 'locationName'>): string => NAMES.get(id) ?? context.locationName(id) ?? id;

function leaderOf({ counters = {} }: GameState): { name: string; hp: number; maxHp: number } | null {
    const first = SLOTS.find(({ slot }) => counters[suikoden2SlotCounter(slot, 'who')] !== undefined);
    const of = (key: (typeof SUIKODEN2_PERSON_KEYS)[number]): number | undefined => first && counters[suikoden2SlotCounter(first.slot, key)];
    const [name, hp, maxHp] = [who[String(of('who'))], of('hp'), of('maxHp')];
    return name === undefined || hp === undefined || maxHp === undefined ? null : { name, hp, maxHp };
}

function statusStrip(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): StatusStripView | null {
    if (state.locationId === SUIKODEN2_MENUS_ID) return null;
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
    if (state.locationId === SUIKODEN2_MENUS_ID) return [];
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

export const suikoden2Pack: GamePack = {
    theme: psxTheme({ base: '#17110b', accent: '#e0a04a', page: ['#c9ad7c', '#a08456'] }),
    id: SUIKODEN2_GAME_ID,
    title: 'Suikoden II',
    /* a step is half a tile, and a person about two of them wide */
    world: { unitsPerMeter: 2, northIsPositiveZ: false },
    catalogue,
    ui: { statusStrip },
    describeState,
};
