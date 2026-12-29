import type { Catalogue, GamePack, GameState, StatusStripView } from '@gameslate/sdk';
import { psxTheme } from '../psx-theme.js';
import { SH_FULL_HEALTH, SH_GAME_ID } from './addresses.js';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_GUIDE } from './guide.js';
import { SH_ITEM_NAMES, SH_ITEMS, shItemNumber } from './items.js';
import { isShPlace, SH_MENUS_ID, SH_PLACE_NAMES } from './places.js';
import { SH_CATALOGUE_ITEMS, SH_GRIDS, SH_HELD_COUNTERS } from './things.js';

/*
 * Silent Hill's pages. The look is the town's: cold grey fog over near-black, rust for what matters.
 */
const LOW_HEALTH = 30;

const weaponNames: Readonly<Record<string, string>> = {
    [CONSTANTS.InvItemId_Unequipped]: 'None',
    ...Object.fromEntries(SH_ITEM_NAMES.filter(i => SH_ITEMS[i].kind === 'weapons').map(i => [String(shItemNumber(i)), SH_ITEMS[i].label])),
};

const inPlay = { not: { at: SH_MENUS_ID } };

const catalogue: Catalogue = {
    items: SH_CATALOGUE_ITEMS,
    counters: [
        { id: 'health', label: 'Health', max: SH_FULL_HEALTH, role: 'health' },
        { id: 'weapon', label: 'Weapon', display: weaponNames },
        { id: 'roundsLoaded', label: 'Rounds in the gun', amount: true },
        { id: 'roundsSpare', label: 'Rounds to spare', amount: true },
        { id: 'creaturesNear', label: 'Creatures about', amount: true },
        { id: 'playtimeMs', label: 'Time', format: 'playtime' },
        ...SH_HELD_COUNTERS,
    ],
    inventoryLayouts: [
        { kind: 'counters', id: 'in_hand', title: 'In hand', counters: ['weapon', 'roundsLoaded', 'roundsSpare'], hideMissing: true },
        ...SH_GRIDS,
        { kind: 'counters', id: 'journey', title: 'Journey', counters: ['playtimeMs'], hideMissing: true },
    ],
    ...SH_GUIDE,
    collectibles: [],
    chips: [
        {
            id: 'where_next',
            label: 'Where do I go next?',
            prompt: 'In Silent Hill on the PlayStation I am at {location}. Where should I go next? Please don’t tell me what happens there.',
            when: inPlay,
        },
        {
            id: 'puzzle_nudge',
            label: 'A nudge, no answer',
            prompt: 'I am stuck on a puzzle in Silent Hill at {location}. Ask me which one, then give me a nudge, not the answer.',
            when: inPlay,
        },
        {
            id: 'low_health',
            label: 'I’m badly hurt',
            prompt: 'In Silent Hill I have {counter:health} of 100 health at {location}. How do I stay alive with what I carry?',
            when: { all: [{ counter: 'health', lte: LOW_HEALTH }, inPlay] },
        },
    ],
    flagSets: [],
    pinCategories: [],
    pinRules: [],
    variants: [],
};

const placeName = (id: string): string | null => (id !== SH_MENUS_ID && isShPlace(id) ? SH_PLACE_NAMES[id] : null);

/** "Handgun 9 + 45": the weapon in hand, the rounds in it and those to spare. */
function weaponText({ counters = {} }: GameState): string | null {
    const { weapon, roundsLoaded, roundsSpare } = counters;
    if (weapon === undefined || weapon === CONSTANTS.InvItemId_Unequipped) return null;
    const name = weaponNames[String(weapon)];
    if (name === undefined) return null;
    return roundsLoaded === undefined || roundsSpare === undefined ? name : `${name} ${roundsLoaded} + ${roundsSpare}`;
}

function statusStrip(state: GameState): StatusStripView | null {
    const label = placeName(state.locationId);
    if (label === null) return null;
    const health = state.counters?.health;
    const healthText = health === undefined ? [] : [`Health ${health}`];
    const weapon = weaponText(state);
    const detail = [...healthText, ...(weapon === null ? [] : [weapon])];
    const [detailShort] = detail;
    return {
        label: state.flags.gameOver ? 'Game Over' : label,
        ...(detailShort === undefined ? {} : { detail: detail.join(' · '), detailShort }),
        tone: health !== undefined && health <= LOW_HEALTH ? 'warning' : 'normal',
    };
}

function describeState(state: GameState): string[] {
    const place = placeName(state.locationId);
    if (place === null) return [];
    const { health, creaturesNear } = state.counters ?? {};
    const weapon = weaponText(state);
    const { lightOn, radioOn } = state.flags;
    return [
        `at ${place}${state.difficulty === undefined ? '' : `, on ${state.difficulty}`}`,
        ...(health === undefined ? [] : [`health ${health} of ${SH_FULL_HEALTH}`]),
        ...(weapon === null ? [] : [`in hand: ${weapon}${state.counters?.roundsLoaded === undefined ? '' : ' (rounds loaded + to spare)'}`]),
        ...(creaturesNear === undefined ? [] : [creaturesNear === 1 ? '1 creature about' : `${creaturesNear} creatures about`]),
        ...(lightOn === undefined ? [] : [`flashlight ${lightOn ? 'on' : 'off'}`]),
        ...(radioOn === undefined ? [] : [`radio ${radioOn ? 'on' : 'off'}`]),
        ...(state.flags.gameOver ? ['the game is over'] : []),
    ];
}

const BASE = '#1b2224';
const look = psxTheme({ base: BASE, accent: '#d98a5b', page: ['#616d6f', '#1f2829'] });

/* the bar behind the current tab is the base itself, so the tab stands off it */
export const shPack: GamePack = {
    theme: { ...look, colors: { ...look.colors, panelBg: BASE } },
    id: SH_GAME_ID,
    title: 'Silent Hill',
    /* a place is one on a sheet, 640 across and 480 down. True of the resort's sheet only: the town's middle has 2 to a metre, the sewers 4, the school 10, the hospital 15 */
    world: { unitsPerMeter: 1 },
    catalogue,
    ui: { statusStrip },
    describeState,
};
