import { noLabelsContext, type Catalogue, type GamePack, type GameState, type PackViewContext, type StatusStripView } from '@mabelguide/sdk';
import { psxTheme } from '../psx-theme.js';
import { FF8_TRACKED, type Ff8EvidenceGroup } from './evidence.js';
import { FF8_FOES_FILE, FF8_FOES_REFERENCE } from './foe-notes.js';
import { FF8_GUIDE } from './guide.js';
import { FF8_ITEM_GUIDE } from './item-guide.js';
import { ff8FaceIcon, ff8GuardianIcon } from './icons.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { FF8_GUARDIANS, FF8_PEOPLE, FF8_SPELLS, FF8_WEAPONS, ff8WeaponsOf } from './names.js';
import { FF8_GAME_ID, FF8_MARKS_SET, FF8_MENUS_ID, FF8_WORLD_ID } from './places.js';
import { FF8_ENEMY_NAMES } from './enemy-names.js';
import { FF8_SETS, FF8_SET_COUNTERS } from './sets.js';
import { ff8JunctionCounter, ff8PersonCounter, ff8SpellCounter, FF8_WHO_COUNTERS } from './source.js';
import { FF8_GRIDS, FF8_HELD, FF8_HELD_COUNTERS, FF8_SAFE_TO_NAME } from './things.js';

/* Final Fantasy VIII's pages. The look is the game's own menu: plain grey. */
const weaponsOf = (person: number) => Object.fromEntries(ff8WeaponsOf(person).map(i => [String(i), FF8_WEAPONS[i] ?? '']));
const who = Object.fromEntries(FF8_PEOPLE.map((name, i) => [String(i), name]));

/* a thousand of them, so their ids are short (LOAD-03); with no `max` the app takes each for an amount held, which needn't be said */
const personCounters = (name: string, person: number): Catalogue['counters'] => [
    ...FF8_WHO_COUNTERS.flatMap((_, place) => [
        { id: ff8PersonCounter(place, person, 'level'), label: `${name} Level`, icon: ff8FaceIcon(person) },
        { id: ff8PersonCounter(place, person, 'hp'), label: `${name} HP`, max: ff8PersonCounter(place, person, 'maxHp'), amount: true },
        { id: ff8PersonCounter(place, person, 'maxHp'), label: `${name} Max HP` },
        { id: ff8PersonCounter(place, person, 'next'), label: `${name} EXP to next level` },
        ...(ff8WeaponsOf(person).length > 0 ? [{ id: ff8PersonCounter(place, person, 'weapon'), label: `${name} Weapon`, display: weaponsOf(person) }] : []),
    ]),
    ...FF8_SPELLS.flatMap((spell, id) => (spell === '' ? [] : [{ id: ff8SpellCounter(person, id), label: `${name}: ${spell}` }])),
];
type Layout = NonNullable<Catalogue['inventoryLayouts']>[number];
/** One for each person in each place: only those three show whose counts are given, and so in the menu's order. */
const cardOf = (title: string, person: number, place: number): Layout => ({
    kind: 'counters', id: `p${place}_${person}`, title, hideMissing: true, revealWhen: FF8_SAFE_TO_NAME, counters: (['level', 'hp', 'next', ...(ff8WeaponsOf(person).length > 0 ? ['weapon'] as const : [])] as const).map(key => ff8PersonCounter(place, person, key)),
});
/** After everything else, as a person may carry thirty kinds. */
const magicOf = (name: string, person: number): Layout => ({
    kind: 'counters', id: `magic_${person}`, title: `${name}: magic`, hideMissing: true, revealWhen: FF8_SAFE_TO_NAME,
    counters: FF8_SPELLS.flatMap((spell, id) => (spell === '' ? [] : [ff8SpellCounter(person, id)])),
});

/** As many as a fight has places for. */
const ENEMIES = [1, 2, 3, 4] as const;
const enemyNames = Object.fromEntries(FF8_ENEMY_NAMES.flatMap((name, i) => (name === null ? [] : [[String(i), name]])));
const enemyCounters = (n: number): Catalogue['counters'] => [
    { id: `enemy${n}Who`, label: `Enemy ${n}`, display: enemyNames },
    { id: `enemy${n}Hp`, label: `Enemy ${n} HP`, max: `enemy${n}MaxHp`, amount: true },
    { id: `enemy${n}MaxHp`, label: `Enemy ${n} Max HP` },
    { id: `enemy${n}Level`, label: `Enemy ${n} Level` },
];

/** Fewer are all needed to play with. */
const MANY_CARDS = 20;

type Tracked = ReadonlySet<Ff8EvidenceGroup>;
/**
 * What a fight's pages need, left out while the group that fills them is off: nothing would be drawn, and every enemy's name in each of
 * the four places is 9,000 letters of what the whole plugin may say of itself (LOAD-03).
 */
const FIGHT_COUNTERS: Catalogue['counters'] = [{ id: 'enemiesLeft', label: 'Enemies left' }, ...ENEMIES.flatMap(enemyCounters)];
const FIGHT_LAYOUT: Layout = { kind: 'counters', id: 'battle', title: 'Battle', counters: ENEMIES.flatMap(n => [`enemy${n}Who`, `enemy${n}Hp`]), hideMissing: true };

/** The pages with these groups on. */
export const ff8CatalogueFor = (tracked: Tracked): Catalogue => ({
    ...FF8_GUIDE,
    items: FF8_HELD,
    itemGuide: FF8_ITEM_GUIDE,
    counters: [
        ...FF8_WHO_COUNTERS.map((id, i) => ({ id, label: ['First in the party', 'Second in the party', 'Third in the party'][i] ?? id, display: who })),
        ...FF8_PEOPLE.flatMap(personCounters),
        { id: 'gil', label: 'Gil' },
        { id: 'playtimeMs', label: 'Time', format: 'playtime' },
        { id: 'seedLevel', label: 'SeeD Level' },
        ...FF8_SET_COUNTERS,
        ...(tracked.has('battle') ? FIGHT_COUNTERS : []),
        { id: 'cards', label: 'Cards' },
        { id: 'story', label: 'Story progress' },
        ...FF8_GUARDIANS.map((label, id) => ({ id: ff8JunctionCounter(id), label, icon: ff8GuardianIcon(id), display: who, revealWhen: { has: `guardian_${id}` } })),
        ...(FF8_HELD_COUNTERS ?? []),
    ],
    flagSets: [FF8_MARKS_SET],
    counterRow: [{ kind: 'count', counter: 'gil' }],
    inventoryLayouts: [
        ...(tracked.has('battle') ? [FIGHT_LAYOUT] : []),
        ...FF8_WHO_COUNTERS.flatMap((_, place) => FF8_PEOPLE.map((name, person) => cardOf(name, person, place))),
        { kind: 'counters', id: 'junctioned', title: 'Junctioned to', hideMissing: true, counters: FF8_GUARDIANS.map((_, id) => ff8JunctionCounter(id)) },
        { kind: 'counters', id: 'journey', title: 'Journey', counters: ['playtimeMs', 'seedLevel', 'cards'], hideMissing: true },
        { kind: 'counters', id: 'sets', title: 'Collected', counters: FF8_SET_COUNTERS.map(c => c.id), hideMissing: true },
        ...(FF8_GRIDS ?? []),
        ...FF8_PEOPLE.map(magicOf),
    ],
    actorNotes: { file: FF8_FOES_FILE, reference: FF8_FOES_REFERENCE },
    collectibles: FF8_SETS,
    pinRules: [],
    /* none quotes the place: the chat is told it, and a name that another place has too is held back until both are seen */
    chips: [{
        id: 'where_next',
        label: 'Where do I go next?',
        prompt: 'I am playing Final Fantasy VIII. Where does the story want me next, from where I am now? Please don’t tell me what happens there.',
        when: { not: { at: FF8_MENUS_ID } },
    }, {
        id: 'battle_help',
        label: 'Help with this fight',
        prompt: 'I am in a fight in Final Fantasy VIII. Ask me which enemy it is if you can’t tell, then say what works on it, going by the magic and the Guardian Forces my party has now.',
        when: { flag: 'inBattle' },
    }, {
        id: 'what_to_junction',
        label: 'What should I junction?',
        prompt: 'In Final Fantasy VIII, going by the Guardian Forces I have and the magic each of my party carries, which magic should each junction, and to what? Say which magic is better kept to cast.',
        when: { all: [{ counter: 'guardians', gte: 1 }, { not: { flag: 'inBattle' } }] },
    }, {
        id: 'cards_to_refine',
        label: 'Which cards can I spare?',
        prompt: 'In Final Fantasy VIII, which of my cards are worth turning into items once I have Card Mod, and into what? Say which I should keep to play with.',
        when: { all: [{ counter: 'cards', gte: MANY_CARDS }, { not: { flag: 'inBattle' } }] },
    }],
    pinCategories: [
        { id: PIN_CATEGORIES.draw, label: 'Draw points', shownByDefault: true, icon: 'bonus' },
        { id: PIN_CATEGORIES.save, label: 'Save points', shownByDefault: true, icon: 'health' },
        { id: PIN_CATEGORIES.bosses, label: 'Bosses', shownByDefault: true, icon: 'enemy', doneWord: 'Beaten' },
        { id: PIN_CATEGORIES.shops, label: 'Shops', shownByDefault: true, icon: 'npc' },
        { id: PIN_CATEGORIES.people, label: 'People', shownByDefault: true, icon: 'npc', doneWord: 'Beaten' },
        { id: PIN_CATEGORIES.quests, label: 'Side quests', shownByDefault: true, icon: 'secret' },
        { id: PIN_CATEGORIES.items, label: 'Items', shownByDefault: true, icon: 'item', doneWord: 'Collected' },
    ],
    variants: [],
});
const catalogue = ff8CatalogueFor(FF8_TRACKED);

/** A place's name: the disc's, once its maps are built; a field's number until then. */
const placeName = (id: string, context: Pick<PackViewContext, 'locationName'>): string => (id.startsWith(FF8_WORLD_ID) ? 'World Map' : (context.locationName(id) ?? id.replace(/^field-/, 'Field ')));

function detailsOf({ counters = {} }: GameState): string[] {
    const person = counters[FF8_WHO_COUNTERS[0]];
    const [name, hp] = [who[String(person)], person === undefined ? undefined : counters[ff8PersonCounter(0, person, 'hp')]];
    return [...(name === undefined || hp === undefined ? [] : [`${name} ${hp} HP`]), ...(counters.gil === undefined ? [] : [`${counters.gil} gil`])];
}

function statusStrip(state: GameState, context: PackViewContext = noLabelsContext(catalogue)): StatusStripView | null {
    if (state.locationId === FF8_MENUS_ID) return null;
    const details = detailsOf(state);
    return { label: placeName(state.locationId, context), ...(details.length > 0 ? { detail: details.join(' · '), detailShort: details[0] ?? '' } : {}), tone: 'normal' };
}

/** Whom the fight is with, for the chat. */
function battleFact({ counters = {} }: GameState): string {
    const enemies = ENEMIES.flatMap(n => {
        const [kind, hp, maxHp, level] = [counters[`enemy${n}Who`], counters[`enemy${n}Hp`], counters[`enemy${n}MaxHp`], counters[`enemy${n}Level`]];
        return hp === undefined || hp === 0 ? [] : [`${enemyNames[String(kind)] ?? `enemy ${n}`} (level ${level}) ${hp}/${maxHp} HP`];
    });
    return enemies.length > 0 ? `in battle with ${enemies.join(', ')}` : 'in battle';
}

const describeState = (state: GameState, context: PackViewContext = noLabelsContext(catalogue)): string[] =>
    state.locationId === FF8_MENUS_ID ? [] : [`at ${placeName(state.locationId, context)}`, ...(state.flags.inBattle ? [battleFact(state)] : []), ...detailsOf(state)];

export const ff8Pack: GamePack = {
    theme: psxTheme({ base: '#14161a', accent: '#9db4c8', page: ['#a6aab0', '#868b92'] }),
    id: FF8_GAME_ID,
    title: 'Final Fantasy VIII',
    /* a stand-in, as each field has a scale of its own: distances wait for a run (README) */
    world: { unitsPerMeter: 100, northIsPositiveZ: true },
    catalogue,
    ui: { statusStrip },
    describeState,
};