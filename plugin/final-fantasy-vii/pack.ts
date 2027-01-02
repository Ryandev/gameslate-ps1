import { noLabelsContext, type Catalogue, type GamePack, type GameState, type PackViewContext, type StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { FF7_BATTLE, FF7_GAME_ID } from './addresses.js';
import { FF7_PIN_PICTURES } from './find-pins.js';
import { FF7_ENEMY_NOTES_FILE } from './enemies.js';
import { FF7_ELEMENTS, FF7_ENEMY_NAMES } from './enemy-names.js';
import { FF7_BOSS_PICTURES } from './enemy-pictures.js';
import { FF7_ENEMY_FILTERS } from './enemy-places.js';
import { FF7_GUIDE, ff7NamedFromStep } from './guide.js';
import { FF7_HUNT_COUNTERS, FF7_HUNTS } from './hunts.js';
import { FF7_ITEM_GUIDE } from './item-guide.js';
import { FF7_ENEMY_LIST, FF7_MANUAL, FF7_MANUAL_REFERENCE } from './manual.js';
import { ff7LeaderCounter, ff7PersonCounter, FF7_WHO_COUNTERS } from './source.js';
import { FF7_LEARNED_SET, FF7_MENUS_ID, FF7_MARKS_SET, FF7_REGISTRY_LOCATIONS } from './places.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { FF7_HELD_COUNTERS, FF7_ITEMS, FF7_PEOPLE, FF7_SAFE_TO_NAME, FF7_THING_GRIDS } from './things.js';

/*
 * Final Fantasy VII's pages. The look is the game's own menu: white letters on a blue window.
 */
const ENEMIES = Array.from({ length: FF7_BATTLE.fighterCount - FF7_BATTLE.firstEnemy }, (_, i) => i + 1);
/** A full gauge, as the save keeps it. */
const FULL_LIMIT = 255;
const LOW = 0.25;

const enemyNames = Object.fromEntries(FF7_ENEMY_NAMES.map((name, i) => [String(i), name]));
/** "Ice and Holy", for a set of elements as the state gives it: a bit for each of `FF7_ELEMENTS`. */
const elementsIn = (mask: number): string => FF7_ELEMENTS.filter((_, i) => (mask & (1 << i)) !== 0).join(' and ');
/** The sets the disc's enemies are weak to (`fields.disc.test.ts`): a card's words are all told at the start, once for each enemy of a fight. */
const WEAK_TO = [1, 2, 4, 8, 9, 32, 33, 41, 64, 128, 129, 132, 160, 256, 257, 384];
const weaknesses = Object.fromEntries(WEAK_TO.map(mask => [String(mask), elementsIn(mask)]));

const who = Object.fromEntries(FF7_PEOPLE.map((name, i) => [String(i), name]));

/** One person's numbers, by name. HP and MP are bars for whoever leads, and cards for the others. */
const personCounters = (name: string, person: number): Catalogue['counters'] => {
    const [own, lead] = [(key: 'hp' | 'mp' | 'maxHp' | 'maxMp') => ff7PersonCounter(person, key), (key: 'hp' | 'mp' | 'maxHp' | 'maxMp') => ff7LeaderCounter(person, key)];
    return [
        { id: ff7PersonCounter(person, 'level'), label: `${name} Level`, amount: true },
        { id: lead('hp'), label: `${name} HP`, max: lead('maxHp'), role: 'health' },
        { id: lead('mp'), label: `${name} MP`, max: lead('maxMp'), role: 'magic' },
        { id: own('hp'), label: `${name} HP`, max: own('maxHp'), amount: true },
        { id: own('mp'), label: `${name} MP`, max: own('maxMp'), amount: true },
        ...[lead, own].flatMap((id): Catalogue['counters'] => [
            { id: id('maxHp'), label: `${name} Max HP`, amount: true },
            { id: id('maxMp'), label: `${name} Max MP`, amount: true },
        ]),
        { id: ff7PersonCounter(person, 'limit'), label: `${name} Limit`, format: 'percent', max: FULL_LIMIT, amount: true },
        { id: ff7PersonCounter(person, 'expToNext'), label: `${name} EXP to next level`, amount: true },
    ];
};

/**
 * Everyone's cards, there only while they are in the party. In one block under a title that names nobody: the
 * app draws a "?" for a block named after someone not met yet, however empty it is.
 */
const PARTY: Catalogue['inventoryLayouts'][number] = {
    kind: 'counters',
    id: 'in_party',
    title: 'In the party',
    counters: FF7_PEOPLE.flatMap((_, person) => (['level', 'hp', 'mp', 'limit', 'expToNext'] as const).map(key => ff7PersonCounter(person, key))),
    hideMissing: true,
    revealWhen: FF7_SAFE_TO_NAME,
};

const catalogue: Catalogue = {
    /* a key item can tell the story, so it's named once the story has come to it. Mythril is a metal, in the
     * names of weapons too */
    items: FF7_ITEMS.map(item => {
        if (!item.id.startsWith('key_')) return item;
        return { ...item, ...(item.label === 'Mythril' ? { revealWhen: FF7_SAFE_TO_NAME } : ff7NamedFromStep(item.label)) };
    }),
    counters: [
        ...FF7_WHO_COUNTERS.map((id, i) => ({ id, label: ['Leader', 'Second in the party', 'Third in the party'][i] ?? id, display: who })),
        { id: 'level', label: 'Leader’s level', amount: true },
        { id: 'expToNext', label: 'Leader’s EXP to next level', amount: true },
        ...FF7_PEOPLE.flatMap(personCounters),
        { id: 'gil', label: 'Gil', amount: true },
        { id: 'playtimeMs', label: 'Time', format: 'playtime' },
        { id: 'disc', label: 'Disc', amount: true },
        { id: 'storyProgress', label: 'Story progress', amount: true },
        { id: 'itemsHeld', label: 'Items' },
        { id: 'materiaHeld', label: 'Materia' },
        { id: 'keyItemsHeld', label: 'Key Items' },
        { id: 'enemiesLeft', label: 'Enemies left', amount: true },
        ...ENEMIES.flatMap((n): Catalogue['counters'] => [
            { id: `enemy${n}Who`, label: `Enemy ${n}`, display: enemyNames },
            { id: `enemy${n}Weak`, label: `Enemy ${n} Weak to`, display: weaknesses },
            { id: `enemy${n}Hp`, label: `Enemy ${n} HP`, max: `enemy${n}MaxHp`, amount: true },
            { id: `enemy${n}MaxHp`, label: `Enemy ${n} Max HP`, amount: true },
            { id: `enemy${n}Level`, label: `Enemy ${n} Level`, amount: true },
        ]),
        ...FF7_HELD_COUNTERS,
        ...FF7_HUNT_COUNTERS,
    ],
    flagSets: [FF7_MARKS_SET, FF7_LEARNED_SET],
    pinRules: [...FF7_PIN_PICTURES, ...FF7_BOSS_PICTURES],
    actorNotes: {
        file: FF7_ENEMY_NOTES_FILE,
        reference: {
            id: FF7_ENEMY_LIST,
            title: 'Enemies',
            intro: 'Read from your own disc. An enemy is named here once you have come to where it lives, and a great one once it is behind you. A tick says the game has the win on record: of a few it keeps none.',
            filters: FF7_ENEMY_FILTERS,
        },
    },
    counterRow: [{ kind: 'count', counter: 'gil' }],
    levelProgress: { toNext: 'expToNext', level: 'level' },
    inventoryLayouts: [
        { kind: 'counters', id: 'battle', title: 'Battle', counters: ['enemiesLeft', ...ENEMIES.flatMap(n => [`enemy${n}Who`, `enemy${n}Hp`, `enemy${n}Weak`])], hideMissing: true },
        PARTY,
        ...FF7_THING_GRIDS,
        { kind: 'counters', id: 'to_hunt', title: 'Things to hunt', counters: FF7_HUNT_COUNTERS.map(c => c.id), hideMissing: true },
        { kind: 'counters', id: 'journey', title: 'Journey', counters: ['playtimeMs', 'disc'], hideMissing: true },
    ],
    ...FF7_GUIDE,
    reference: [...FF7_GUIDE.reference, ...FF7_MANUAL_REFERENCE],
    manual: FF7_MANUAL,
    itemGuide: FF7_ITEM_GUIDE,
    collectibles: [...FF7_HUNTS],
    chips: [
        {
            id: 'where_next',
            label: 'Where do I go next?',
            prompt: 'In Final Fantasy VII I am at {location}. Where should I go next in the story? Please don’t tell me what happens there.',
            when: { not: { at: FF7_MENUS_ID } },
        },
        {
            id: 'battle_help',
            label: 'Battle help',
            prompt: 'I am in a battle in Final Fantasy VII at {location}, with {counter:enemiesLeft} enemies left. What should I do?',
            when: { all: [{ flag: 'inBattle' }, { counter: 'enemiesLeft', gte: 1 }] },
        },
        {
            id: 'materia_help',
            label: 'Which Materia?',
            prompt: 'Which Materia should my party wear at this point of Final Fantasy VII, and which work well linked together?',
            when: { counter: 'materiaHeld', gte: 1 },
        },
    ],
    pinCategories: [
        { id: PIN_CATEGORIES.bosses, label: 'Bosses', shownByDefault: true, icon: 'enemy', doneWord: 'Beaten' },
        { id: PIN_CATEGORIES.items, label: 'Items', shownByDefault: true, icon: 'item', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.materia, label: 'Materia', shownByDefault: true, icon: 'powerup', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.key_items, label: 'Key Items', shownByDefault: true, icon: 'key', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.shops, label: 'Shops', shownByDefault: true, icon: 'npc' },
        { id: PIN_CATEGORIES.people, label: 'People', shownByDefault: true, icon: 'npc' },
        { id: PIN_CATEGORIES.side_quests, label: 'Side quests', shownByDefault: true, icon: 'start', doneWord: 'Found' },
        { id: PIN_CATEGORIES.saves, label: 'Save points', shownByDefault: true, icon: 'health' },
        { id: PIN_CATEGORIES.rests, label: 'Places to rest', shownByDefault: true, icon: 'bonus' },
    ],
    variants: [],
};

interface Member {
    readonly name: string;
    /** "314/400 HP"; none while a battle's numbers can't be read */
    readonly hp: string | null;
    readonly isLow: boolean;
    readonly level: number | undefined;
}

function membersOf({ counters = {} }: GameState): Member[] {
    return FF7_WHO_COUNTERS.flatMap((place, slot) => {
        const person = counters[place];
        const name = who[String(person)];
        if (person === undefined || name === undefined) return [];
        const vital = slot === 0 ? ff7LeaderCounter : ff7PersonCounter;
        const [hp, maxHp] = [counters[vital(person, 'hp')], counters[vital(person, 'maxHp')]];
        const known = hp !== undefined && maxHp !== undefined;
        return [{ name, hp: known ? `${hp}/${maxHp} HP` : null, isLow: known && hp <= maxHp * LOW, level: counters[ff7PersonCounter(person, 'level')] }];
    });
}

/** A place's name: the disc's, once its maps are built; a field's number until then. */
export function ff7PlaceName(id: string, context: Pick<PackViewContext, 'locationName'>): string {
    return FF7_REGISTRY_LOCATIONS[id] ?? context.locationName(id) ?? id.replace(/^field-/, 'Field ');
}

function statusStrip(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): StatusStripView | null {
    if (state.locationId === FF7_MENUS_ID) return null;
    const { gil, disc } = state.counters ?? {};
    const enemies = enemiesLeftText(state.counters ?? {});
    const place = ff7PlaceName(state.locationId, context);
    const [leader] = membersOf(state);
    const inBattle = state.flags.inBattle === true;
    const leaderHp = leader?.hp ? [`${leader.name} ${leader.hp}`] : [];
    const rest = inBattle
        ? enemies === null ? [] : [enemies]
        : gil === undefined ? [] : [`${gil} gil`];
    const detail = [...leaderHp, ...rest];
    return {
        label: inBattle ? `Battle: ${place}` : place,
        ...(detail.length > 0 ? { detail: detail.join(' · '), detailShort: leader?.hp ?? rest.join('') } : {}),
        ...(disc === undefined ? {} : { right: `Disc ${disc}` }),
        tone: leader?.isLow ? 'warning' : 'normal',
    };
}

const enemyName = (counters: NonNullable<GameState['counters']>, n: number): string | undefined => enemyNames[String(counters[`enemy${n}Who`])];

/** "2 × Vice, Hedgehog Pie": who is left, or how many where one has no name. */
function enemiesLeftText(counters: NonNullable<GameState['counters']>): string | null {
    const { enemiesLeft } = counters;
    if (enemiesLeft === undefined) return null;
    const left = ENEMIES.filter(n => (counters[`enemy${n}Hp`] ?? 0) > 0).map(n => enemyName(counters, n));
    if (left.length === 0 || left.includes(undefined)) return enemiesLeft === 1 ? '1 enemy left' : `${enemiesLeft} enemies left`;
    return [...new Set(left)].map(name => [left.filter(n => n === name).length, name] as const).map(([n, name]) => (n === 1 ? name : `${n} × ${name}`)).join(', ');
}

function battleFacts({ counters = {} }: GameState): string[] {
    const enemies = ENEMIES.flatMap(n => {
        const [hp, maxHp, level] = [counters[`enemy${n}Hp`], counters[`enemy${n}MaxHp`], counters[`enemy${n}Level`]];
        if (hp === undefined || hp === 0) return [];
        const weak = elementsIn(counters[`enemy${n}Weak`] ?? 0);
        return [`${enemyName(counters, n) ?? `enemy ${n}`} (level ${level}${weak ? `, weak to ${weak}` : ''}) ${hp}/${maxHp} HP`];
    });
    return enemies.length > 0 ? [`in battle with ${enemies.join(', ')}`] : ['in battle'];
}

function describeState(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): string[] {
    if (state.locationId === FF7_MENUS_ID) return [];
    const { gil, disc, itemsHeld, materiaHeld } = state.counters ?? {};
    const members = membersOf(state).map(m => [m.name, `level ${m.level}`, ...(m.hp ? [m.hp] : [])].join(' '));
    return [
        `at ${ff7PlaceName(state.locationId, context)}${disc === undefined ? '' : `, disc ${disc}`}`,
        ...(state.flags.inBattle ? battleFacts(state) : []),
        ...(state.flags.inMinigame ? ['in a minigame'] : []),
        ...(members.length > 0 ? [`party: ${members.join('; ')}`] : []),
        ...(gil === undefined ? [] : [`${gil} gil`]),
        ...(itemsHeld === undefined ? [] : [`${itemsHeld} kinds of item and ${materiaHeld} kinds of materia held`]),
    ];
}

const BASE = '#0a1030';
const look = psxTheme({ base: BASE, accent: '#8fd0ff', page: ['#4a63d8', '#141d63'] });

/* the page is dark as the game's window is, so the bar behind the current tab is the base itself: the tab stands off it */
export const ff7Pack: GamePack = {
    theme: { ...look, colors: { ...look.colors, panelBg: BASE } },
    id: FF7_GAME_ID,
    title: 'Final Fantasy VII',
    /* a stand-in, as each field has a scale of its own: distances wait for a run (README) */
    world: { unitsPerMeter: 100, northIsPositiveZ: true },
    catalogue,
    ui: { statusStrip },
    describeState,
};
