import type { Catalogue, Condition, GamePack, GameState, StatusStripView } from '@mabelguide/sdk';
import { SPYRO_HEIGHT_COUNTER } from '../spyro/level-map.js';
import { SPYRO2_GAME_ID } from './addresses.js';
import { SPYRO2_GUIDE } from './guide.js';
import { spyro2Timelines } from './left.js';
import { SPYRO2_LOOK } from './look.js';
import { SPYRO2_FIGHTS } from './notes/fights.js';
import { SPYRO2_LEVEL_NOTES } from './notes/levels.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { spyro2Count, spyro2HasGems, SPYRO2_GEMS_A_LEVEL, SPYRO2_MENUS_ID, SPYRO2_MOVES, SPYRO2_ORBS, spyro2Over, SPYRO2_PAID, SPYRO2_PLACES, spyro2Place, SPYRO2_SKILLS_DONE, SPYRO2_TAKEN, spyro2Visited, type Spyro2Level } from './places.js';

/* Spyro 2's pages: the Map, and what is found of what there is, level by level. The guide's pages are in `guide.ts`. */
type Counted = 'gems' | 'orbs';
const COUNTED: Readonly<Record<Counted, readonly Spyro2Level[]>> = { gems: SPYRO2_PLACES.filter(spyro2HasGems), orbs: SPYRO2_PLACES.filter(({ orbs }) => orbs > 0) };
const WITH_TALISMAN = SPYRO2_PLACES.filter(({ hasTalisman }) => hasTalisman);
const mostOf = (what: Counted, { orbs }: Spyro2Level): number => (what === 'gems' ? SPYRO2_GEMS_A_LEVEL : orbs);
const SUMS = { gems: SPYRO2_GEMS_A_LEVEL * COUNTED.gems.length, orbs: SPYRO2_PLACES.reduce((all, { orbs }) => all + orbs, 0) } as const;
const SPARX = { 0: 'Gone', 1: 'Green', 2: 'Blue', 3: 'Gold' };
const SPARX_MOST = 3;
const seen = (level: Spyro2Level) => ({ flag: spyro2Visited(level) });

/** The way through a level, until he has been through it, and how its boss is beaten, until he is. */
const wayThrough = ({ id, kind }: Spyro2Level): string | undefined => (kind === 'level' ? SPYRO2_LEVEL_NOTES[id]?.through : undefined);
const toDoIn = (levels: readonly Spyro2Level[]): Condition => ({ any: levels.map(level => ({ all: [{ at: level.id }, { not: { flag: spyro2Over(level) } }] })) });

const catalogue: Catalogue = {
    items: [],
    counters: [
        { id: 'sparx', label: 'Sparx', max: SPARX_MOST, display: SPARX, role: 'health', amount: true },
        { id: 'lives', label: 'Lives', amount: true },
        { id: 'gems_held', label: 'Gems to spend', amount: true },
        { id: 'gems_found', label: 'Gems found', amount: true, max: SUMS.gems },
        { id: 'orbs', label: 'Orbs', amount: true, max: SUMS.orbs },
        { id: 'talismans', label: 'Talismans', amount: true, max: WITH_TALISMAN.length },
        ...SPYRO2_MOVES.map(({ id, label, home }) => ({ id, label, amount: true as const, display: { 0: 'Not yet', 1: 'Learned' }, revealWhen: { flag: `visited_${home}` } })),
        /* for the Map, which asks it; no page shows it */
        { id: SPYRO_HEIGHT_COUNTER, label: 'Height', amount: true },
        ...(['gems', 'orbs'] as const).flatMap(what => COUNTED[what].map(level => ({ id: spyro2Count(what, level), label: level.name, amount: true as const, max: mostOf(what, level), revealWhen: seen(level) }))),
        ...WITH_TALISMAN.map(level => ({ id: spyro2Count('talisman', level), label: level.name, amount: true as const, display: { 0: 'Not yet', 1: 'Yours' }, revealWhen: seen(level) })),
    ],
    inventoryLayouts: [
        { kind: 'counters', id: 'now', title: 'Found', counters: ['gems_held', 'gems_found', 'orbs', 'talismans', 'lives', 'sparx'], hideMissing: true },
        { kind: 'counters', id: 'moves', title: 'Moves', counters: SPYRO2_MOVES.map(({ id }) => id), hideMissing: true },
        /* a level he hasn't been in has no count, so its row isn't there */
        { kind: 'counters', id: 'by_level_gems', title: 'Gems by level', counters: COUNTED.gems.map(level => spyro2Count('gems', level)), hideMissing: true },
        { kind: 'counters', id: 'by_level_orbs', title: 'Orbs by level', counters: COUNTED.orbs.map(level => spyro2Count('orbs', level)), hideMissing: true },
        { kind: 'counters', id: 'by_level_talismans', title: 'Talismans by level', counters: WITH_TALISMAN.map(level => spyro2Count('talisman', level)), hideMissing: true },
    ],
    missions: [],
    ...SPYRO2_GUIDE,
    collectibles: [],
    /* none quotes the level: the chat is told it, and what answers each (`describeState`) */
    chips: [
        {
            id: 'beat_boss',
            label: 'How do I beat him?',
            prompt: 'In Spyro 2: Ripto’s Rage on the PlayStation, how do I beat the boss of the level I am in?',
            when: toDoIn(SPYRO2_PLACES.filter(({ id }) => id in SPYRO2_FIGHTS)),
        },
        {
            id: 'way_through',
            label: 'How do I get through here?',
            prompt: 'In Spyro 2: Ripto’s Rage on the PlayStation, how do I get to the end of the level I am in?',
            when: toDoIn(SPYRO2_PLACES.filter(level => wayThrough(level) !== undefined)),
        },
        {
            id: 'whats_left',
            label: 'What’s left here?',
            prompt: 'In Spyro 2: Ripto’s Rage on the PlayStation, how do I find the gems and orbs I am still missing in the level I am in?',
            when: { not: { at: SPYRO2_MENUS_ID } },
        },
    ],
    flagSets: [SPYRO2_TAKEN, SPYRO2_ORBS, SPYRO2_PAID, SPYRO2_SKILLS_DONE],
    pinCategories: [
        { id: PIN_CATEGORIES.orbs, label: 'Orbs', shownByDefault: true, icon: 'powerup', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.talismans, label: 'Talismans', shownByDefault: true, icon: 'key', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.gems, label: 'Gems', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.containers, label: 'Boxes and what holds a gem', shownByDefault: true, icon: 'item' },
        { id: PIN_CATEGORIES.bottles, label: 'Life bottles', shownByDefault: true, icon: 'health', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.moneybags, label: 'Moneybags', shownByDefault: true, icon: 'npc', doneWord: 'Unlocked' },
        { id: PIN_CATEGORIES.portals, label: 'Portals and ways home', shownByDefault: true, icon: 'exit', stillAPlace: true },
        { id: PIN_CATEGORIES.whirlwinds, label: 'Whirlwinds', shownByDefault: true, icon: 'powerup', stillAPlace: true },
        { id: PIN_CATEGORIES.people, label: 'Who else talks', shownByDefault: true, icon: 'start', stillAPlace: true },
    ],
    pinRules: [],
    variants: [],
};

/** What is found in the level he is in, as "150 of 400". */
function foundIn({ locationId, counters = {} }: GameState, what: Counted): string | undefined {
    const level = spyro2Place(locationId);
    const has = level && counters[spyro2Count(what, level)];
    return level === undefined || has === undefined ? undefined : `${has} of ${mostOf(what, level)}`;
}

function statusStrip(state: GameState): StatusStripView | null {
    const level = spyro2Place(state.locationId);
    if (!level) return null;
    const [gems, orbs] = [foundIn(state, 'gems'), foundIn(state, 'orbs')];
    const found = [...(gems ? [`Gems ${gems}`] : []), ...(orbs ? [`orbs ${orbs}`] : [])];
    return { label: level.name, ...(found.length === 0 ? {} : { detail: found.join(', '), ...(gems ? { detailShort: `Gems ${gems}` } : {}) }), tone: 'normal' };
}

/** What the chat's own questions are answered from. */
function knownHere({ flags }: GameState, level: Spyro2Level): string[] {
    if (flags[spyro2Over(level)]) return [];
    const [through, fight] = [wayThrough(level), SPYRO2_FIGHTS[level.id]];
    return [...(through ? [`the way through this level: ${through}`] : []), ...(fight ? [`how its boss is beaten: ${fight.how.join(' ')}`] : [])];
}

function describeState(state: GameState): string[] {
    const level = spyro2Place(state.locationId);
    if (!level) return [];
    const { counters = {} } = state;
    const { gems_held: held, gems_found: found, orbs, talismans, lives, sparx } = counters;
    const here = (['gems', 'orbs'] as const).flatMap(what => {
        const has = foundIn(state, what);
        return has ? [`${what} found in this level: ${has}`] : [];
    });
    const talisman = counters[spyro2Count('talisman', level)];
    return [
        `at ${level.name}${level.kind === 'home' ? '' : `, in the world of ${level.home}`}`,
        ...here,
        ...(talisman === undefined ? [] : [`this level’s talisman: ${talisman === 0 ? 'not yet his' : 'his'}`]),
        ...(held === undefined || found === undefined || orbs === undefined || talismans === undefined ? [] : [`in all: gems found ${found}, gems to spend ${held}, orbs ${orbs}, talismans ${talismans}`]),
        ...SPYRO2_MOVES.flatMap(({ id, label }) => (counters[id] === undefined ? [] : [`${label.toLowerCase()}: ${counters[id] === 0 ? 'not learned' : 'learned'}`])),
        ...(lives === undefined ? [] : [`lives ${lives}`]),
        ...(sparx === undefined ? [] : [`Sparx takes ${sparx} more hits`]),
        ...knownHere(state, level),
    ];
}

export const spyro2Pack: GamePack = {
    theme: SPYRO2_LOOK,
    id: SPYRO2_GAME_ID,
    title: 'Spyro 2: Ripto’s Rage!',
    world: { unitsPerMeter: 1 },
    catalogue,
    ui: { statusStrip, timelines: spyro2Timelines },
    describeState,
};
