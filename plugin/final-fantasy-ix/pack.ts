import { noLabelsContext, type Catalogue, type GamePack, type GameState, type PackViewContext, type StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { FF9_WORN } from './addresses.js';
import { ff9FaceIcon, ff9WornIcon } from './icons.js';
import { FF9_FOES_FILE, FF9_FOES_REFERENCE } from './foe-notes.js';
import { FF9_GEAR_COUNTER, FF9_GEAR_COUNTERS, FF9_GEAR_SET } from './gear.js';
import { FF9_GUIDE } from './guide.js';
import { FF9_EVERYONE } from './names.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { FF9_GAME_ID, FF9_MARKS_SET, FF9_MENUS_ID, FF9_WORLD_ID } from './places.js';
import { ff9PersonCounter, FF9_WHO_COUNTERS } from './source.js';
import { FF9_HELD_COUNTERS, FF9_ITEMS, FF9_SAFE_TO_NAME, FF9_THING_GRIDS, ff9WornNames } from './things.js';

/* Final Fantasy IX's pages. The look is the game's own menu: light grey stone. */
const LOW = 0.25;
const who = Object.fromEntries(FF9_EVERYONE.map((name, i) => [String(i), name]));

const WORN_LABELS = { weapon: 'Weapon', head: 'Head', arm: 'Arm', body: 'Armor', addOn: 'Add-on' } as const;
const WORN_NAMES = FF9_WORN.map((_, place) => ff9WornNames(place));

/**
 * A block for each person, there only while they are in the party. The app has no card of one person, which would
 * also follow the party's own order: a block's place on the page and its picture are fixed here, not read (README).
 */
const PEOPLE: Catalogue['inventoryLayouts'] = FF9_EVERYONE.map((name, person) => ({
    kind: 'counters', id: `person_${person}`, title: name, hideMissing: true, revealWhen: FF9_SAFE_TO_NAME,
    counters: (['level', 'hp', 'mp', ...FF9_WORN] as const).map(key => ff9PersonCounter(person, key)),
}));

const personCounters = (name: string, person: number): Catalogue['counters'] => {
    const id = (key: Parameters<typeof ff9PersonCounter>[1]): string => ff9PersonCounter(person, key);
    return [
        { id: id('level'), label: `${name} Level`, icon: ff9FaceIcon(person), amount: true },
        { id: id('hp'), label: `${name} HP`, max: id('maxHp'), amount: true },
        { id: id('mp'), label: `${name} MP`, max: id('maxMp'), amount: true },
        { id: id('stones'), label: `${name} Magic Stones`, max: id('maxStones'), amount: true },
        { id: id('maxHp'), label: `${name} Max HP`, amount: true },
        { id: id('maxMp'), label: `${name} Max MP`, amount: true },
        { id: id('maxStones'), label: `${name} Most Magic Stones`, amount: true },
        /* number 0 is worn by a guest alone, but a nought must not read as a thing not found */
        ...FF9_WORN.map((key, place) => ({ id: id(key), label: `${name} ${WORN_LABELS[key]}`, icon: ff9WornIcon(place), display: WORN_NAMES[place] ?? {}, amount: true as const, revealWhen: FF9_SAFE_TO_NAME })),
    ];
};

const catalogue: Catalogue = {
    items: FF9_ITEMS,
    counters: [
        ...FF9_WHO_COUNTERS.map((id, i) => ({ id, label: ['First in the party', 'Second in the party', 'Third in the party', 'Fourth in the party'][i] ?? id, display: who })),
        ...FF9_EVERYONE.flatMap(personCounters),
        { id: 'gil', label: 'Gil', amount: true },
        { id: 'playtimeMs', label: 'Time', format: 'playtime' },
        { id: 'storyProgress', label: 'Story progress', amount: true },
        ...FF9_GEAR_COUNTERS,
        ...FF9_HELD_COUNTERS,
    ],
    flagSets: [FF9_MARKS_SET],
    counterRow: [{ kind: 'count', counter: 'gil' }],
    inventoryLayouts: [
        ...PEOPLE,
        ...FF9_THING_GRIDS,
        { kind: 'counters', id: 'journey', title: 'Journey', counters: ['playtimeMs', FF9_GEAR_COUNTER], hideMissing: true },
    ],
    ...FF9_GUIDE,
    collectibles: [FF9_GEAR_SET],
    actorNotes: { file: FF9_FOES_FILE, reference: FF9_FOES_REFERENCE },
    pinRules: [],
    /* none quotes the place: the chat is told it, and a name that another place has too is held back until both are seen */
    chips: [{
        id: 'where_next',
        label: 'Where do I go next?',
        prompt: 'Where should I go next in the story of Final Fantasy IX, from where I am now? Please don’t tell me what happens there.',
        when: { not: { at: FF9_MENUS_ID } },
    }, {
        id: 'battle_help',
        label: 'Help with this fight',
        prompt: 'I am in a fight in Final Fantasy IX. Ask me which enemy it is if you can’t tell, then say what each of my party should do, going by the HP, the MP and the gear they have now.',
        when: { flag: 'inBattle' },
    }, {
        id: 'what_to_wear',
        label: 'What should we wear?',
        prompt: 'In Final Fantasy IX, going by what each of my party wears now and the gear in my bag, what should each change? Ask me first which abilities they have learnt already.',
        when: { all: [{ counter: FF9_WHO_COUNTERS[0], gte: 0 }, { flag: 'bagRead' }, { not: { flag: 'inBattle' } }] },
    }],
    pinCategories: [{ id: PIN_CATEGORIES.items, label: 'Items', shownByDefault: true, icon: 'item', doneWord: 'Collected' }, { id: PIN_CATEGORIES.buried, label: 'Buried Treasure', shownByDefault: true, icon: 'bonus', doneWord: 'Found' }],
    variants: [],
};

/** A place's name: the disc's, once its maps are built; a field's number until then. */
const placeName = (id: string, context: Pick<PackViewContext, 'locationName'>): string => (id.startsWith(FF9_WORLD_ID) ? 'World Map' : (context.locationName(id) ?? id.replace(/^field-/, 'Field ')));

function leaderOf({ counters = {} }: GameState): { name: string; hp: number; maxHp: number } | null {
    const person = counters[FF9_WHO_COUNTERS[0]];
    const name = who[String(person)];
    if (person === undefined || name === undefined) return null;
    const [hp, maxHp] = [counters[ff9PersonCounter(person, 'hp')], counters[ff9PersonCounter(person, 'maxHp')]];
    return hp === undefined || maxHp === undefined ? null : { name, hp, maxHp };
}

function statusStrip(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): StatusStripView | null {
    if (state.locationId === FF9_MENUS_ID) return null;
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
    if (state.locationId === FF9_MENUS_ID) return [];
    const { gil } = state.counters ?? {};
    const leader = leaderOf(state);
    return [
        `at ${placeName(state.locationId, context)}`,
        ...(state.flags.inBattle ? ['in battle'] : []),
        ...(leader ? [`led by ${leader.name}, ${leader.hp}/${leader.maxHp} HP`] : []),
        ...(gil === undefined ? [] : [`${gil} gil`]),
    ];
}

export const ff9Pack: GamePack = {
    theme: psxTheme({ base: '#14161c', accent: '#d9c27a', page: ['#a9adb5', '#7f8590'] }),
    id: FF9_GAME_ID,
    title: 'Final Fantasy IX',
    /* a stand-in, as each field has a scale of its own: distances wait for a run (README) */
    world: { unitsPerMeter: 100, northIsPositiveZ: true },
    catalogue,
    ui: { statusStrip },
    describeState,
};
