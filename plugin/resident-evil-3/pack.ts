import type { Catalogue, CatalogueSlot, Condition, GamePack, GameState, StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { RE3_GAME_ID } from './addresses.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import { RE3_ITEMS } from './items.js';
import { RE3_MANUAL, re3MayName } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { RE3_PLACES } from './place-names.js';
import { isRe3Area } from './places.js';
import { RE3_BOX, RE3_MENUS_ID } from './source.js';
import { RE3_WALKTHROUGH } from './steps.js';
import { re3KindOf, re3ThingLabel, re3Waits, type Re3ThingKind } from './things.js';

/*
 * Resident Evil 3's pages: what is carried, how the player is, and the names of the Map's places and marks. The look is near-black with
 * a yellower green than that of the game's own map.
 */

type BagKind = Exclude<Re3ThingKind, 'files'>;
const GRIDS: readonly { readonly kind: BagKind; readonly title: string }[] = [
    { kind: 'weapons', title: 'Weapons' },
    { kind: 'supplies', title: 'Supplies' },
    { kind: 'keys', title: 'Keys and other things' },
];
/** The game's own bag has eight or ten squares, two across: four is what a phone shows well. */
const COLUMNS = 4;

/* some things have more than one number: each is here once */
const things = [...new Map([...RE3_ITEMS].map(([number, id]) => [id, { id, kind: re3KindOf(number), waits: re3Waits(number, id), label: re3ThingLabel(id) }] as const)).values()];
const titleOf = (kind: Re3ThingKind): string | undefined => GRIDS.find(g => g.kind === kind)?.title;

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

const inPlay = { not: { at: RE3_MENUS_ID } };
const ALWAYS: Condition = { any: [{ at: RE3_MENUS_ID }, inPlay] };

/**
 * From when a thing has its name, on the Map too. Without a word here the app holds back whatever isn't carried yet. What a new game has,
 * herbs and ribbons tell nothing; the rest waits until had, or named by a step come to.
 */
const namedFrom = (waits: boolean, id: string): Condition => (waits ? re3MayName(id) : ALWAYS);
/** One of a kind, or without a figure on the game's own screen. */
const isSingle = (kind: Re3ThingKind, id: string): boolean => kind === 'keys' || id === 'knife' || id === 'reloading-tool';

const catalogue: Catalogue = {
    items: things.map(({ id, kind, waits, label }) => ({
        id,
        label,
        icon: id,
        category: titleOf(kind),
        ...(isSingle(kind, id) ? {} : { count: id }),
        revealWhen: namedFrom(waits, id),
    })),
    counters: things.flatMap(({ id, waits, label }) => {
        const revealWhen = namedFrom(waits, id);
        return [
            { id, label: `${label} carried`, amount: true as const, revealWhen },
            { id: RE3_BOX + id, label, amount: true as const, revealWhen },
        ];
    }),
    inventoryLayouts: [
        ...grids,
        { kind: 'counters', id: 'item_box', title: 'In the item box', counters: things.map(t => RE3_BOX + t.id), hideMissing: true },
    ],
    missions: [],
    walkthrough: RE3_WALKTHROUGH,
    reference: RE3_MANUAL,
    collectibles: [],
    chips: [
        {
            id: 'where_next',
            label: 'Where do I go next?',
            prompt: 'In Resident Evil 3: Nemesis on the PlayStation I am at {location}. Where should I go next? Please don’t tell me what happens there.',
            when: inPlay,
        },
        {
            id: 'puzzle_nudge',
            label: 'A nudge, no answer',
            prompt: 'I am stuck on a puzzle in Resident Evil 3: Nemesis at {location}. Ask me which one, then give me a nudge, not the answer.',
            when: inPlay,
        },
        {
            id: 'badly_hurt',
            label: 'I’m badly hurt',
            prompt: 'In Resident Evil 3: Nemesis I am in Danger at {location}. How do I stay alive with what I carry?',
            when: { all: [{ flag: 'danger' }, inPlay] },
        },
    ],
    flagSets: Object.values(RE3_FLAG_SETS),
    pinCategories: [
        { id: PIN_CATEGORIES.doors, label: 'Locked doors', shownByDefault: true, icon: 'key', doneWord: 'Unlocked' },
        { id: PIN_CATEGORIES.keys, label: 'Keys and other things', shownByDefault: true, icon: 'item', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.weapons, label: 'Weapons', shownByDefault: true, icon: 'weapon', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.healing, label: 'Herbs and sprays', shownByDefault: true, icon: 'health', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.supplies, label: 'Ammunition, parts and ribbons', shownByDefault: true, icon: 'ammo', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.files, label: 'Files', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.chances, label: 'Spots that may be empty', shownByDefault: true, icon: 'secret', doneWord: 'Collected' },
    ],
    pinRules: [],
};

/** The status screen's word for how the player is; none while another is played. */
const CONDITIONS = [['fine', 'Fine'], ['caution', 'Caution'], ['danger', 'Danger'], ['poisoned', 'Poison']] as const;
const conditionOf = ({ flags }: GameState): string | undefined => CONDITIONS.find(([flag]) => flags[flag])?.[1];
const placeOf = ({ locationId }: GameState): string | null => (isRe3Area(locationId) ? RE3_PLACES[locationId].name : null);

function statusStrip(state: GameState): StatusStripView | null {
    const place = placeOf(state);
    if (place === null) return null;
    const condition = conditionOf(state);
    return {
        label: state.flags.gameOver ? 'Game over' : place,
        ...(condition === undefined ? {} : { detail: condition, detailShort: condition }),
        tone: condition === 'Danger' || condition === 'Poison' ? 'warning' : 'normal',
    };
}

function describeState(state: GameState): string[] {
    const place = placeOf(state);
    if (place === null) return [];
    const condition = conditionOf(state);
    return [`at: ${place}`, ...(condition === undefined ? [] : [`Condition: ${condition}`]), ...(state.flags.gameOver ? ['the player has died'] : [])];
}

const BASE = '#101a18';
const look = psxTheme({ base: BASE, accent: '#c3d66a', page: ['#4c7a6b', '#172723'] });

export const re3Pack: GamePack = {
    theme: { ...look, colors: { ...look.colors, panelBg: BASE } },
    id: RE3_GAME_ID,
    title: 'Resident Evil 3: Nemesis',
    /* a place is a dot of the game's own page */
    world: { unitsPerMeter: 1 },
    catalogue,
    ui: { statusStrip },
    describeState,
};
