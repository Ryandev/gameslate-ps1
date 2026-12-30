import type { Catalogue, CatalogueSlot, Condition, GamePack, GameState, StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { RE2_GAME_ID } from './addresses.js';
import { RE2_FLAG_SETS } from './flag-sets.js';
import { RE2_ITEMS } from './items.js';
import { re2MayName, RE2_ITEM_GUIDE, RE2_MANUAL } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { isRe2Place, re2PlaceName } from './places.js';
import { RE2_MENUS_ID } from './source.js';
import { RE2_WALKTHROUGH } from './steps.js';
import { RE2_BOX, re2KindOf, re2ThingLabel, re2Waits, type Re2ThingKind } from './things.js';

/*
 * Resident Evil 2's pages: what is carried, how the player is, and the names of the Map's places and marks. The look is the
 * game's own map: near-black, and the red of the room the player is in.
 */

type BagKind = Exclude<Re2ThingKind, 'files'>;
const GRIDS: readonly { readonly kind: BagKind; readonly title: string }[] = [
    { kind: 'weapons', title: 'Weapons' },
    { kind: 'supplies', title: 'Supplies' },
    { kind: 'keys', title: 'Keys and other things' },
];
/** The game's own bag has eight or ten squares, two across: four is what a phone shows well. */
const COLUMNS = 4;

const things = [...RE2_ITEMS].map(([number, id]) => ({ id, kind: re2KindOf(number), waits: re2Waits(number, id), label: re2ThingLabel(id) }));
const titleOf = (kind: Re2ThingKind): string | undefined => GRIDS.find(g => g.kind === kind)?.title;

const heldSlot = (id: string): CatalogueSlot => ({ id, when: { all: [{ flag: 'bagRead' }, { has: id }] } });
/* what is held now, not a set to fill */
const grids: Catalogue['inventoryLayouts'] = GRIDS.map(({ kind, title }) => ({
    kind: 'slotGrid',
    id: kind,
    title,
    columns: COLUMNS,
    count: false,
    slots: things.filter(t => t.kind === kind).map(t => heldSlot(t.id)),
}));

const inPlay = { not: { at: RE2_MENUS_ID } };
const ALWAYS: Condition = { any: [{ at: RE2_MENUS_ID }, inPlay] };

/**
 * From when a thing has its name, on the Map too. Without a word here the app holds back whatever isn't carried yet. What a character
 * starts with, herbs and ribbons tell nothing; the rest waits until carried, or named by a step come to.
 */
const namedFrom = (waits: boolean, id: string): Condition => (waits ? { any: re2MayName(id) } : ALWAYS);

const catalogue: Catalogue = {
    items: things.map(({ id, kind, waits, label }) => ({
        id,
        label,
        icon: id,
        category: titleOf(kind),
        /* one of a kind has no number beside it: two small keys lie in one square, as rounds do */
        ...((kind === 'keys' && id !== 'small-key') || id === 'knife' ? {} : { count: id }),
        revealWhen: namedFrom(waits, id),
    })),
    counters: things.flatMap(({ id, waits, label }) => {
        const revealWhen = namedFrom(waits, id);
        return [
            { id, label: `${label} carried`, amount: true as const, revealWhen },
            { id: RE2_BOX + id, label, amount: true as const, revealWhen },
        ];
    }),
    inventoryLayouts: [
        ...grids,
        { kind: 'counters', id: 'item_box', title: 'In the item box', counters: things.map(t => RE2_BOX + t.id), hideMissing: true },
    ],
    missions: [],
    walkthrough: RE2_WALKTHROUGH,
    reference: RE2_MANUAL,
    itemGuide: RE2_ITEM_GUIDE,
    collectibles: [],
    chips: [
        {
            id: 'where_next',
            label: 'Where do I go next?',
            prompt: 'In Resident Evil 2 on the PlayStation I am at {location}. Where should I go next? Please don’t tell me what happens there.',
            when: inPlay,
        },
        {
            id: 'puzzle_nudge',
            label: 'A nudge, no answer',
            prompt: 'I am stuck on a puzzle in Resident Evil 2 at {location}. Ask me which one, then give me a nudge, not the answer.',
            when: inPlay,
        },
        {
            id: 'badly_hurt',
            label: 'I’m badly hurt',
            prompt: 'In Resident Evil 2 I am in Danger at {location}. How do I stay alive with what I carry?',
            when: { all: [{ any: [{ flag: 'danger' }, { flag: 'poisoned' }] }, inPlay] },
        },
    ],
    flagSets: Object.values(RE2_FLAG_SETS),
    pinCategories: [
        { id: PIN_CATEGORIES.doors, label: 'Locked doors', shownByDefault: true, icon: 'key', doneWord: 'Unlocked' },
        { id: PIN_CATEGORIES.keys, label: 'Keys and other things', shownByDefault: true, icon: 'item', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.weapons, label: 'Weapons', shownByDefault: true, icon: 'weapon', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.healing, label: 'Herbs and sprays', shownByDefault: true, icon: 'health', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.supplies, label: 'Ammunition, parts and ribbons', shownByDefault: true, icon: 'ammo', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.files, label: 'Files', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
    ],
    pinRules: [],
    variants: [
        { id: 'leon-a', label: 'Leon A' },
        { id: 'claire-a', label: 'Claire A' },
        { id: 'leon-b', label: 'Leon B' },
        { id: 'claire-b', label: 'Claire B' },
    ],
};

/** The status screen's word for how the player is; none while another is played. */
const CONDITIONS = [['fine', 'Fine'], ['caution', 'Caution'], ['danger', 'Danger'], ['poisoned', 'Poison']] as const;
const conditionOf = ({ flags }: GameState): string | undefined => CONDITIONS.find(([flag]) => flags[flag])?.[1];
const placeOf = ({ locationId }: GameState): string | null => (isRe2Place(locationId) ? re2PlaceName(locationId) : null);
const storyOf = ({ variant }: GameState): string | undefined => catalogue.variants?.find(v => v.id === variant)?.label;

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
        `at the ${place}${story === undefined ? '' : `, in the story the game calls ${story}`}`,
        ...(condition === undefined ? [] : [`Condition: ${condition}`]),
        ...(state.flags.gameOver ? ['the player has died'] : []),
    ];
}

const BASE = '#1c1216';
const look = psxTheme({ base: BASE, accent: '#f08a8a', page: ['#8a5f6b', '#2c1d22'] });

export const re2Pack: GamePack = {
    theme: { ...look, colors: { ...look.colors, panelBg: BASE } },
    id: RE2_GAME_ID,
    title: 'Resident Evil 2',
    /* a place is a dot of the game's own page */
    world: { unitsPerMeter: 1 },
    catalogue,
    ui: { statusStrip },
    describeState,
};
