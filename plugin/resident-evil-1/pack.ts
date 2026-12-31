import type { Catalogue, CatalogueSlot, Condition, GamePack, GameState, StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { RE1_GAME_ID } from './addresses.js';
import { RE1_FLAG_SETS } from './flag-sets.js';
import { RE1_ITEMS } from './items.js';
import { RE1_ITEM_GUIDE, RE1_MANUAL, re1MayName } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { isRe1Area, RE1_PLACES } from './rooms-named.js';
import { RE1_BOX, RE1_MENUS_ID } from './source.js';
import { RE1_WALKTHROUGH } from './steps.js';
import { RE1_STORIES } from './stories.js';
import { re1IsSingle, re1KindOf, re1ThingLabel, re1Waits, type Re1ThingKind, RE1_NEVER_IN_A_SQUARE } from './things.js';

/* Resident Evil's pages: what is carried, how the player is, and the names of the Map's places and marks. */

const GRIDS: readonly { readonly kind: Re1ThingKind; readonly title: string }[] = [
    { kind: 'weapons', title: 'Weapons' },
    { kind: 'supplies', title: 'Ammunition and ribbons' },
    { kind: 'healing', title: 'Herbs and sprays' },
    { kind: 'keys', title: 'Keys and other things' },
];
const COLUMNS = 4;

/* some things have more than one number: each is here once */
const things = [...new Map([...RE1_ITEMS].map(([number, id]) => [id, { id, kind: re1KindOf(number), isSingle: re1IsSingle(number), waits: re1Waits(number, id), label: re1ThingLabel(id) }] as const)).values()];

const inPlay = { not: { at: RE1_MENUS_ID } };
const ALWAYS: Condition = { any: [{ at: RE1_MENUS_ID }, inPlay] };
/** From when a thing has its name, on the Map too: what a new game has and what heals at once, the rest once it has been had. */
const namedFrom = (waits: boolean, id: string): Condition => (waits ? re1MayName(id) : ALWAYS);
const heldSlot = (id: string): CatalogueSlot => ({ id, when: { all: [{ flag: 'bagRead' }, { has: id }] } });
/** A weapon with nothing in it has 0 beside it: the word says so better. */
const EMPTY = { '0': 'Empty' };

const pictureOf = (id: string): { icon?: string } => (RE1_NEVER_IN_A_SQUARE.includes(id) ? {} : { icon: id });

const catalogue: Catalogue = {
    items: things.map(({ id, kind, isSingle, waits, label }) => ({
        id,
        label,
        ...pictureOf(id),
        category: GRIDS.find(g => g.kind === kind)?.title,
        ...(isSingle ? {} : { count: id }),
        revealWhen: namedFrom(waits, id),
    })),
    counters: things.flatMap(({ id, kind, isSingle, waits, label }) => {
        const told = { amount: true as const, revealWhen: namedFrom(waits, id), ...(kind === 'weapons' && !isSingle ? { display: EMPTY } : {}) };
        return [
            { id, label: `${label} carried`, ...told },
            { id: RE1_BOX + id, label, ...pictureOf(id), ...told },
        ];
    }),
    inventoryLayouts: [
        /* what is held now, not a set to fill */
        ...GRIDS.map(({ kind, title }) => ({ kind: 'slotGrid' as const, id: kind, title, columns: COLUMNS, count: false as const, slots: things.filter(t => t.kind === kind).map(t => heldSlot(t.id)) })),
        { kind: 'counters', id: 'item_box', title: 'In the item box', counters: things.map(t => RE1_BOX + t.id), hideMissing: true },
    ],
    missions: [],
    walkthrough: RE1_WALKTHROUGH,
    reference: RE1_MANUAL,
    itemGuide: RE1_ITEM_GUIDE,
    collectibles: [],
    chips: [
        {
            id: 'where_next',
            label: 'Where do I go next?',
            prompt: 'In Resident Evil: Director’s Cut on the PlayStation I am in the {location}. Where should I go next? Please don’t tell me what happens there.',
            when: inPlay,
        },
        {
            id: 'puzzle_nudge',
            label: 'A nudge, no answer',
            prompt: 'I am stuck on a puzzle in Resident Evil: Director’s Cut, in the {location}. Ask me which one, then give me a nudge, not the answer.',
            when: inPlay,
        },
        {
            id: 'badly_hurt',
            label: 'I’m badly hurt',
            prompt: 'In Resident Evil: Director’s Cut I am in Danger in the {location}. How do I stay alive with what I carry?',
            when: { all: [{ flag: 'danger' }, inPlay] },
        },
    ],
    flagSets: Object.values(RE1_FLAG_SETS),
    pinCategories: [
        { id: PIN_CATEGORIES.doors, label: 'Locked doors', shownByDefault: true, icon: 'key', doneWord: 'Unlocked' },
        { id: PIN_CATEGORIES.keys, label: 'Keys and other things', shownByDefault: true, icon: 'item', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.weapons, label: 'Weapons', shownByDefault: true, icon: 'weapon', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.healing, label: 'Herbs and sprays', shownByDefault: true, icon: 'health', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.supplies, label: 'Ammunition and ribbons', shownByDefault: true, icon: 'ammo', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.files, label: 'Files and maps', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.rooms, label: 'Typewriters and item boxes', shownByDefault: true, icon: 'start' },
    ],
    pinRules: [],
    variants: RE1_STORIES.map(({ id, label }) => ({ id, label })),
};

const CONDITIONS = [['fine', 'Fine'], ['caution', 'Caution'], ['danger', 'Danger'], ['poisoned', 'Poison']] as const;
const conditionOf = ({ flags }: GameState): string | undefined => CONDITIONS.find(([flag]) => flags[flag])?.[1];
const placeOf = ({ locationId }: GameState): string | null => (isRe1Area(locationId) ? RE1_PLACES[locationId].name : null);
const storyOf = ({ variant }: GameState): string | undefined => RE1_STORIES.find(s => s.id === variant)?.label;

function statusStrip(state: GameState): StatusStripView | null {
    const place = placeOf(state);
    if (place === null) return null;
    const condition = conditionOf(state);
    const detail = [condition, storyOf(state)].filter(part => part !== undefined).join(' · ');
    return {
        label: state.flags.gameOver ? 'Game over' : place,
        ...(detail === '' ? {} : { detail, detailShort: condition ?? detail }),
        tone: condition === 'Danger' || condition === 'Poison' ? 'warning' : 'normal',
    };
}

function describeState(state: GameState): string[] {
    const place = placeOf(state);
    if (place === null) return [];
    const [story, condition] = [storyOf(state), conditionOf(state)];
    return [
        `in the ${place}${story === undefined ? '' : `, playing as ${story}`}`,
        ...(condition === undefined ? [] : [`Condition: ${condition}`]),
        ...(state.flags.gameOver ? ['the player has died'] : []),
    ];
}

const BASE = '#171a10';
const look = psxTheme({ base: BASE, accent: '#d9b25f', page: ['#7d6a3c', '#262514'] });

export const re1Pack: GamePack = {
    theme: { ...look, colors: { ...look.colors, panelBg: BASE } },
    id: RE1_GAME_ID,
    title: 'Resident Evil: Director’s Cut',
    /* a place is a dot of the game's own page */
    world: { unitsPerMeter: 1 },
    catalogue,
    ui: { statusStrip },
    describeState,
};
