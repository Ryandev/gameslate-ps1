import { noLabelsContext, type Catalogue, type GamePack, type GameState, type PackViewContext, type StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { BOF4_SAVE } from './addresses.js';
import { BOF4_FOES_FILE, BOF4_FOES_REFERENCE, BOF4_KINDS_SET } from './foe-notes.js';
import { BOF4_HOW_TO } from './how-to.js';
import { BOF4_MANUAL, BOF4_MANUAL_SECTIONS } from './manual.js';
import { BOF4_MASTER_COUNTERS, BOF4_MASTER_MISSIONS, BOF4_MASTER_SECTIONS, BOF4_SHAPES, BOF4_SHAPES_COUNTER, BOF4_SHAPES_SET } from './masters.js';
import { BOF4_PEOPLE } from './names.js';
import { BOF4_LAST_CHANCE_MISSIONS, BOF4_MIST_MISSION, BOF4_SIDE_SECTION } from './on-the-side.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { BOF4_ELSEWHERE_ID, BOF4_GAME_ID, BOF4_MENUS_ID, BOF4_PLACES, BOF4_WORLD } from './places.js';
import { BOF4_PERSON_KEYS, bof4PersonCounter } from './source.js';
import { BOF4_WALKTHROUGH, bof4Over } from './story.js';
import { BOF4_MARKS_SET } from './marks.js';
import { BOF4_KNOWN_COUNTER, BOF4_KNOWN_COUNTERS, BOF4_KNOWN_SET, BOF4_SKILLS_SET } from './skill-list.js';
import { BOF4_HAD_COUNTER, BOF4_HAD_COUNTERS, BOF4_HAD_SET, BOF4_THINGS_SET } from './thing-list.js';
import { BOF4_CATALOGUE_ITEMS, BOF4_HELD_COUNTERS, BOF4_SAFE_TO_NAME, BOF4_THING_GRIDS, bof4WornNames } from './things.js';
import { BOF4_CHESTS_SET, BOF4_FINDS_SET } from './treasure.js';

/* Breath of Fire IV's pages. The look is the game's own window: warm brown under a pale paper edge. */
const LOW = 0.25;
const ORDER = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'] as const;
const who = Object.fromEntries(BOF4_PEOPLE.map((name, i) => [String(i), name]));
const SLOTS = Array.from({ length: BOF4_SAVE.partySlots }, (_, slot) => ({ slot, place: `${ORDER[slot] ?? slot + 1} in the party` }));
/** What is at its highest is written beside what is left of it. */
const HIGHEST: ReadonlySet<string> = new Set(['maxHp', 'maxAp']);

/** A block for each place in the party. The app has no card of one person: whose it is, is its first line. */
const PARTY: Catalogue['inventoryLayouts'] = SLOTS.map(({ slot, place }) => ({
    kind: 'counters', id: `member_${slot + 1}`, title: place, hideMissing: true, revealWhen: BOF4_SAFE_TO_NAME,
    counters: BOF4_PERSON_KEYS.filter(key => !HIGHEST.has(key)).map(key => bof4PersonCounter(slot, key)),
}));

type PersonKey = (typeof BOF4_PERSON_KEYS)[number];
const LABELS: Readonly<Record<PersonKey, string>> = { who: 'Name', level: 'Level', toNext: 'To next level', hp: 'HP', maxHp: 'Max HP', ap: 'AP', maxAp: 'Max AP', weapon: 'Weapon', armor: 'Armor', other: 'Accessory' };
const NAMED: Readonly<Partial<Record<PersonKey, Record<string, string>>>> = { who, weapon: bof4WornNames('weapon'), armor: bof4WornNames('armor'), other: bof4WornNames('other') };
const OF: Readonly<Partial<Record<PersonKey, PersonKey>>> = { hp: 'maxHp', ap: 'maxAp' };
const memberCounters = ({ slot }: { readonly slot: number }): Catalogue['counters'] => BOF4_PERSON_KEYS.map(key => {
    const [display, highest] = [NAMED[key], OF[key]];
    return {
        id: bof4PersonCounter(slot, key),
        label: LABELS[key],
        ...(display ? { display, revealWhen: BOF4_SAFE_TO_NAME } : {}),
        ...(key === 'who' ? {} : { amount: true as const }),
        ...(highest ? { max: bof4PersonCounter(slot, highest) } : {}),
    };
});

const catalogue: Catalogue = {
    items: BOF4_CATALOGUE_ITEMS,
    counters: [
        ...SLOTS.flatMap(memberCounters),
        { id: 'zenny', label: 'Zenny', amount: true },
        { id: 'playtimeMs', label: 'Time', format: 'playtime' },
        ...BOF4_HELD_COUNTERS,
        ...BOF4_HAD_COUNTERS,
        ...BOF4_KNOWN_COUNTERS,
        ...BOF4_MASTER_COUNTERS,
        { id: BOF4_SHAPES_COUNTER, label: 'Dragon shapes', max: BOF4_SHAPES.length },
    ],
    flagSets: [BOF4_MARKS_SET, BOF4_CHESTS_SET, BOF4_FINDS_SET, BOF4_HAD_SET, BOF4_KNOWN_SET, BOF4_KINDS_SET],
    counterRow: [{ kind: 'count', counter: 'zenny' }],
    inventoryLayouts: [
        ...PARTY,
        { kind: 'counters', id: 'journey', title: 'Journey', counters: ['playtimeMs', BOF4_HAD_COUNTER, BOF4_KNOWN_COUNTER, BOF4_SHAPES_COUNTER], hideMissing: true },
        ...BOF4_THING_GRIDS,
    ],
    collectibles: [BOF4_SHAPES_SET, BOF4_THINGS_SET, BOF4_SKILLS_SET],
    missions: [...BOF4_LAST_CHANCE_MISSIONS, BOF4_MIST_MISSION, ...BOF4_MASTER_MISSIONS],
    missionSections: BOF4_MASTER_SECTIONS,
    walkthrough: BOF4_WALKTHROUGH,
    reference: [...BOF4_MANUAL_SECTIONS, BOF4_SIDE_SECTION, BOF4_HOW_TO],
    manual: BOF4_MANUAL,
    actorNotes: { file: BOF4_FOES_FILE, reference: BOF4_FOES_REFERENCE },
    pinRules: [],
    chips: [{
        id: 'where_next',
        label: 'Where do I go next?',
        prompt: 'In Breath of Fire IV I am at {location}. Where should I go next in the story? Please don’t tell me what happens there.',
    }, {
        id: 'who_is_weak',
        label: 'What is this foe weak to?',
        prompt: 'In Breath of Fire IV I am in a fight at {location}. What are the enemies here weak to, and what should I not use on them?',
        when: { flag: 'inBattle' },
    }, {
        id: 'which_combo',
        label: 'Which spells make a combo?',
        prompt: 'In Breath of Fire IV, which spells put together make a combo, and in which order? Name only spells that my party can have at {location}.',
    }, {
        id: 'which_master',
        label: 'Which master should I learn from?',
        prompt: 'In Breath of Fire IV I am at {location}. Which of the masters met by now suits which of my party, and why? Please name nobody I meet later.',
        when: bof4Over('repair'),
    }],
    pinCategories: [{ id: PIN_CATEGORIES.treasure, label: 'Treasure', shownByDefault: true, icon: 'item', doneWord: 'Collected' }, { id: PIN_CATEGORIES.trade, label: 'Shops & Inns', shownByDefault: true, icon: 'npc' }],
    variants: [],
};

const NAMES: ReadonlyMap<string, string> = new Map([...BOF4_PLACES, BOF4_WORLD].map(({ id, name }) => [id, name]));

function leaderOf({ counters = {} }: GameState): { name: string; hp: number; maxHp: number } | null {
    const of = (key: PersonKey): number | undefined => counters[bof4PersonCounter(0, key)];
    const [name, hp, maxHp] = [who[String(of('who'))], of('hp'), of('maxHp')];
    return name === undefined || hp === undefined || maxHp === undefined ? null : { name, hp, maxHp };
}

/** Null in a scene nobody walks in, which has no place to name, and on the title. */
const placeName = (id: string, context: Pick<PackViewContext, 'locationName'>): string | null => (id === BOF4_ELSEWHERE_ID || id === BOF4_MENUS_ID ? null : (NAMES.get(id) ?? context.locationName(id) ?? id));

function statusStrip(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): StatusStripView | null {
    if (state.phase === 'title') return null;
    const { zenny } = state.counters ?? {};
    const leader = leaderOf(state);
    const hp = leader ? `${leader.hp}/${leader.maxHp} HP` : null;
    const detail = [...(leader ? [`${leader.name} ${hp}`] : []), ...(zenny === undefined ? [] : [`${zenny} zenny`])];
    return {
        label: placeName(state.locationId, context) ?? 'A scene',
        ...(detail.length > 0 ? { detail: detail.join(' · '), detailShort: hp ?? detail.join('') } : {}),
        tone: leader && leader.hp <= leader.maxHp * LOW ? 'warning' : 'normal',
    };
}

function describeState(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): string[] {
    if (state.phase === 'title') return ['on the title'];
    const { zenny } = state.counters ?? {};
    const [leader, place] = [leaderOf(state), placeName(state.locationId, context)];
    return [
        ...(place === null ? ['in a scene'] : [`at ${place}`]),
        ...(state.flags.inBattle ? ['in battle'] : []),
        ...(leader ? [`first in the party is ${leader.name}, ${leader.hp}/${leader.maxHp} HP`] : []),
        ...(zenny === undefined ? [] : [`${zenny} zenny`]),
    ];
}

const BASE = '#1d120b';
const look = psxTheme({ base: BASE, accent: '#e3c48a', page: ['#7a4a2a', '#3a2012'] });

/* the page is dark as the game's window is, so the bar behind the current tab is the base itself: the tab stands off it */
export const bof4Pack: GamePack = {
    theme: { ...look, colors: { ...look.colors, panelBg: BASE } },
    id: BOF4_GAME_ID,
    title: 'Breath of Fire IV',
    /* a cell is about as wide as a person's stride is long */
    world: { unitsPerMeter: 1, northIsPositiveZ: false },
    catalogue,
    ui: { statusStrip },
    describeState,
};
