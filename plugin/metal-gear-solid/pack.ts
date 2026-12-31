import { evaluate, type Catalogue, type GamePack, type GameState, type StatusStripView } from '@mabelguide/sdk';
import { MGS_GAME_ID } from './addresses.js';
import { MGS_FIGHTS_HERE, MGS_GUIDE, MGS_WHEN_SEEN, mgsNamedFrom } from './guide.js';
import { MGS_ITEMS, MGS_USED_UP, MGS_WEAPONS, mgsItemId } from './items.js';
import { MGS_LOOK } from './look.js';
import { MGS_CARD_LEVEL, MGS_FLAG_SETS, MGS_KEY, MGS_KEY_COLD, MGS_KEY_HOT, MGS_ROOM, MGS_STORY } from './marks.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { isMgsPlaceId, MGS_FLIGHT, MGS_MENUS_ID, mgsPlaceOnMap } from './places.js';

/* Metal Gear Solid's pages: the Map, Missions, what is held with the numbers beside it, and Reference. */
const inPlay = { not: { at: MGS_MENUS_ID } };
/** They search for him, or see him. */
const [ON_EVASION, ON_ALERT] = [2, 3];
const ALERTS: Readonly<Record<string, string>> = { 1: 'Jamming', 2: 'Evasion', 3: 'Alert' };
const numbered = (names: readonly string[]): Record<string, string> => Object.fromEntries(names.map((name, i) => [String(i), name]));

const COUNTED = [...MGS_WEAPONS, ...MGS_USED_UP];
const grid = (id: string, title: string, names: readonly string[]): Catalogue['inventoryLayouts'][number] => ({
    kind: 'slotGrid',
    id,
    title,
    columns: 4,
    /* what is held now, not a set to fill */
    count: false,
    slots: names.map(name => ({ id: mgsItemId(name), when: { all: [{ flag: 'bagRead' }, { has: mgsItemId(name) }] } })),
});

const catalogue: Catalogue = {
    items: [
        ...MGS_WEAPONS.map(name => ({ id: mgsItemId(name), icon: mgsItemId(name), label: name, category: 'Weapons', count: mgsItemId(name), revealWhen: mgsNamedFrom(name) })),
        ...MGS_ITEMS.map(name => ({ id: mgsItemId(name), icon: mgsItemId(name), label: name, category: 'Items', revealWhen: mgsNamedFrom(name), ...(COUNTED.includes(name) ? { count: mgsItemId(name) } : {}) })),
    ],
    counters: [
        { id: 'life', label: 'Life', max: 'lifeMax', role: 'health' },
        { id: 'lifeMax', label: 'Most life', amount: true },
        { id: MGS_CARD_LEVEL, label: 'ID card level', amount: true, revealWhen: mgsNamedFrom('ID card') },
        { id: 'weapon', label: 'Weapon', display: numbered(MGS_WEAPONS) },
        { id: 'item', label: 'Item', display: numbered(MGS_ITEMS) },
        { id: 'alert', label: 'Alert', display: ALERTS },
        { id: 'playtimeMs', label: 'Time', format: 'playtime' },
        /* for the Map and Missions, which ask them; no page shows them */
        { id: 'card', label: 'Doors his card opens' },
        { id: MGS_STORY, label: 'Story' },
        { id: MGS_ROOM, label: 'Part of the base' },
        { id: MGS_FLIGHT, label: 'Flight of stairs' },
        { id: MGS_KEY, label: 'PAL key', display: { 0: 'Room temperature', [MGS_KEY_HOT]: 'High temperature', [MGS_KEY_COLD]: 'Low temperature' }, revealWhen: mgsNamedFrom('PAL key') },
        ...COUNTED.flatMap(name => [
            { id: mgsItemId(name), label: `${name} held`, amount: true as const, revealWhen: mgsNamedFrom(name), max: `${mgsItemId(name)}Max` },
            { id: `${mgsItemId(name)}Max`, label: `${name}, the most`, amount: true as const, revealWhen: mgsNamedFrom(name) },
        ]),
    ],
    inventoryLayouts: [
        { kind: 'counters', id: 'now', title: 'Now', counters: [MGS_CARD_LEVEL, 'weapon', 'item', 'alert', MGS_KEY, 'playtimeMs'], hideMissing: true },
        grid('weapons', 'Weapons', MGS_WEAPONS),
        grid('items', 'Items', MGS_ITEMS),
    ],
    ...MGS_GUIDE,
    collectibles: [],
    /* none quotes the place: the chat is told it, and what answers each (`describeState`) */
    chips: [
        {
            id: 'where_next',
            label: 'Where do I go next?',
            prompt: 'In Metal Gear Solid on the PlayStation, where should I go next from where I am now? Please don’t tell me what happens there.',
            when: inPlay,
        },
        {
            id: 'win_fight',
            label: 'How do I win this fight?',
            prompt: 'I am in a big fight in Metal Gear Solid on the PlayStation. How do I win it, with what I carry now?',
            when: { any: MGS_FIGHTS_HERE.map(({ when }) => when) },
        },
        {
            id: 'shake_off',
            label: 'How do I get them off me?',
            prompt: 'The guards have seen me in Metal Gear Solid on the PlayStation. How do I get away from them from where I am now?',
            when: { all: [inPlay, { counter: 'alert', gte: ON_EVASION, lte: ON_ALERT }] },
        },
    ],
    flagSets: Object.values(MGS_FLAG_SETS),
    pinCategories: [
        { id: PIN_CATEGORIES.ways, label: 'Ways on and lifts', shownByDefault: true, icon: 'exit', stillAPlace: true },
        { id: PIN_CATEGORIES.doors, label: 'Card doors', shownByDefault: true, icon: 'key', stillAPlace: true },
        { id: PIN_CATEGORIES.weapons, label: 'Weapons', shownByDefault: true, icon: 'weapon' },
        { id: PIN_CATEGORIES.items, label: 'Items', shownByDefault: true, icon: 'item' },
        { id: PIN_CATEGORIES.healing, label: 'Rations and medicine', shownByDefault: true, icon: 'health' },
        { id: PIN_CATEGORIES.ammo, label: 'Ammo', shownByDefault: true, icon: 'ammo' },
        { id: PIN_CATEGORIES.switches, label: 'Switches', shownByDefault: true, icon: 'switch' },
        { id: PIN_CATEGORIES.cameras, label: 'Cameras', shownByDefault: true, icon: 'enemy' },
        { id: PIN_CATEGORIES.mines, label: 'Mines', shownByDefault: true, icon: 'enemy' },
    ],
    pinRules: [],
    variants: [],
};

const placeName = (id: string): string | null => (isMgsPlaceId(id) ? mgsPlaceOnMap(id).name : null);

function statusStrip({ locationId, counters = {}, flags }: GameState): StatusStripView | null {
    const label = placeName(locationId);
    if (label === null) return null;
    const { life, lifeMax, alert } = counters;
    const isAlert = alert === ON_ALERT;
    return {
        label: flags.gameOver ? 'Game Over' : label,
        ...(life === undefined || lifeMax === undefined ? {} : { detail: `Life ${life} of ${lifeMax}`, detailShort: `Life ${life}` }),
        tone: isAlert ? 'warning' : 'normal',
    };
}

/** What the chat's own questions are answered from: the fight he is in, and what to do once he is seen. */
function knownHere(state: GameState): string[] {
    const alert = state.counters?.alert;
    const fight = MGS_FIGHTS_HERE.find(({ when }) => evaluate(when, state) === 'met');
    return [
        ...(fight ? [`how the fight here is won: ${fight.tip}`] : []),
        ...(alert === ON_EVASION || alert === ON_ALERT ? [`the guards ${alert === ON_ALERT ? 'have seen him' : 'search for him'}. ${MGS_WHEN_SEEN.join(' ')}`] : []),
    ];
}

function describeState(state: GameState): string[] {
    const { locationId, counters = {}, difficulty } = state;
    const place = placeName(locationId);
    if (place === null) return [];
    const { life, lifeMax, card } = counters;
    return [
        `at ${place}${difficulty === undefined ? '' : `, on ${difficulty}`}`,
        ...(life === undefined || lifeMax === undefined ? [] : [`life ${life} of ${lifeMax}`]),
        ...(card === undefined ? [] : [card === 0 ? 'no ID card yet' : `ID card level ${card}`]),
        ...knownHere(state),
    ];
}


export const mgsPack: GamePack = {
    theme: MGS_LOOK,
    id: MGS_GAME_ID,
    title: 'Metal Gear Solid',
    world: { unitsPerMeter: 1 },
    catalogue,
    ui: { statusStrip },
    describeState,
};
