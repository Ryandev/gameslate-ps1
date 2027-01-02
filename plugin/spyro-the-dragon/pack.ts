import type { Catalogue, GamePack, GameState, StatusStripView } from '@mabelguide/sdk';
import { SPYRO_HEIGHT_COUNTER } from '../spyro/level-map.js';
import { SPYRO1_GAME_ID, SPYRO1_KEY } from './addresses.js';
import { SPYRO1_FIGHTS } from './notes/fights.js';
import { SPYRO1_LEVEL_NOTES } from './notes/levels.js';
import { SPYRO1_FOES_FILE, SPYRO1_FOES_REFERENCE } from './foe-notes.js';
import { SPYRO1_GUIDE } from './guide.js';
import { spyro1Timelines } from './left.js';
import { SPYRO1_LISTS } from './lists.js';
import { SPYRO1_LOOK } from './look.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SPYRO1_MENUS_ID, SPYRO1_PLACES, SPYRO1_TAKEN, SPYRO1_WORLDS, spyro1Count, spyro1Most, spyro1Over, spyro1Place, spyro1Visited, spyro1WorldAsks, type Spyro1Level } from './places.js';
import { SPYRO1_SIDE } from './side.js';

/* Spyro the Dragon's pages: the Map, and what is found of what there is, level by level. The guide's pages are in `guide.ts`. */
type Counted = 'treasure' | 'dragons' | 'eggs';
const EGG_WORLDS = 3;
const LEVELS_A_WORLD = 6;
const COUNTED: Readonly<Record<Counted, readonly Spyro1Level[]>> = {
    /* a flight pays for its targets */
    treasure: SPYRO1_PLACES,
    dragons: SPYRO1_PLACES.filter(({ kind }) => kind !== 'flight'),
    eggs: SPYRO1_PLACES.filter(({ at, kind }) => kind !== 'flight' && at < EGG_WORLDS * LEVELS_A_WORLD),
};
const TITLES: Readonly<Record<Counted, string>> = { treasure: 'Treasure by level', dragons: 'Dragons by level', eggs: 'Eggs by level' };
const KINDS = ['treasure', 'dragons', 'eggs'] as const;
/** Each home and the world its balloonist flies on to. */
const WAYS_ON = SPYRO1_WORLDS.flatMap(([home], world) => {
    const [[next] = [], asks] = [SPYRO1_WORLDS[world + 1], spyro1WorldAsks(world)];
    return home && next && asks ? [{ home, next, asks }] : [];
});
/** What works on whom in a level, a line each. */
function hitsIn({ id }: Spyro1Level): string[] {
    const { flame, charge, either, other } = SPYRO1_LEVEL_NOTES[id] ?? {};
    return [...(flame ? [`by flame: ${flame}`] : []), ...(charge ? [`by charge: ${charge}`] : []), ...(either ? [`by either: ${either}`] : []), ...(other ? [`otherwise: ${other}`] : [])];
}
const SPARX = { 0: 'Gone', 1: 'Green', 2: 'Blue', 3: 'Gold' };
export const SPYRO1_SPARX_MOST = 3;

const catalogue: Catalogue = {
    items: [],
    counters: [
        { id: 'sparx', label: 'Sparx', max: SPYRO1_SPARX_MOST, display: SPARX, role: 'health', amount: true },
        { id: 'lives', label: 'Lives', amount: true },
        { id: 'treasure', label: 'Treasure', amount: true },
        { id: 'dragons', label: 'Dragons freed', amount: true },
        { id: 'eggs', label: 'Eggs', amount: true },
        { id: 'key', label: 'Key', amount: true, display: { [SPYRO1_KEY.none]: 'Not found', [SPYRO1_KEY.held]: 'Held', [SPYRO1_KEY.chestOpen]: 'Used', [SPYRO1_KEY.taken]: 'Used' } },
        /* for the Map, which asks it; no page shows it */
        { id: SPYRO_HEIGHT_COUNTER, label: 'Height', amount: true },
        ...KINDS.flatMap(what =>
            COUNTED[what].flatMap(level => {
                const id = spyro1Count(what, level);
                const revealWhen = { flag: spyro1Visited(level) };
                return [
                    { id, label: level.name, amount: true as const, max: spyro1Most(id), revealWhen },
                    { id: spyro1Most(id), label: `${level.name}, in all`, amount: true as const, revealWhen },
                ];
            }),
        ),
    ],
    inventoryLayouts: [
        { kind: 'counters', id: 'now', title: 'Found', counters: ['treasure', 'dragons', 'eggs', 'lives', 'sparx'], hideMissing: true },
        /* a level he hasn't been in has no count, so its row isn't there */
        ...KINDS.map(what => ({ kind: 'counters' as const, id: `by_level_${what}`, title: TITLES[what], counters: COUNTED[what].map(level => spyro1Count(what, level)), hideMissing: true })),
    ],
    ...SPYRO1_SIDE,
    ...SPYRO1_GUIDE,
    collectibles: SPYRO1_LISTS,
    chips: [
        {
            id: 'beat_boss',
            label: 'How do I beat him?',
            prompt: 'In Spyro the Dragon on the PlayStation I am in {location}, a boss’s level. How do I beat him?',
            when: { any: SPYRO1_PLACES.filter(({ kind }) => kind === 'boss').map(level => ({ all: [{ at: level.id }, { not: { flag: spyro1Over(level) } }] })) },
        },
        {
            id: 'fly_on',
            label: 'What do I need to fly on?',
            prompt: 'In Spyro the Dragon on the PlayStation I am at {location}. What does the balloonist still want before he flies me to the next world, and where do I best get it?',
            when: { any: WAYS_ON.map(({ home, next }) => ({ all: [{ at: home.id }, { not: { flag: spyro1Visited(next) } }] })) },
        },
        {
            id: 'who_is_here',
            label: 'What beats the enemies here?',
            prompt: 'In Spyro the Dragon on the PlayStation I am at {location}. Which of the enemies here do I flame, and which do I charge?',
            when: { any: SPYRO1_PLACES.filter(level => hitsIn(level).length > 0).map(({ id }) => ({ at: id })) },
        },
        {
            id: 'whats_left',
            label: 'What’s left here?',
            prompt: 'In Spyro the Dragon on the PlayStation I am at {location}. How do I find the treasure and dragons I am still missing here?',
            when: { not: { at: SPYRO1_MENUS_ID } },
        },
    ],
    flagSets: [SPYRO1_TAKEN],
    actorNotes: { file: SPYRO1_FOES_FILE, reference: SPYRO1_FOES_REFERENCE },
    pinCategories: [
        { id: PIN_CATEGORIES.bosses, label: 'Bosses', shownByDefault: true, icon: 'enemy', doneWord: 'Beaten' },
        { id: PIN_CATEGORIES.dragons, label: 'Dragons', shownByDefault: true, icon: 'npc', doneWord: 'Found' },
        { id: PIN_CATEGORIES.eggs, label: 'Egg thieves', shownByDefault: true, icon: 'enemy', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.treasure, label: 'Gems', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.chests, label: 'Chests, rocks and plants', shownByDefault: true, icon: 'item' },
        { id: PIN_CATEGORIES.carried, label: 'Enemies with treasure', shownByDefault: true, icon: 'enemy', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.keys, label: 'Keys', shownByDefault: true, icon: 'key', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.lives, label: 'Extra lives', shownByDefault: true, icon: 'health', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.portals, label: 'Portals and ways back', shownByDefault: true, icon: 'exit', stillAPlace: true },
        { id: PIN_CATEGORIES.whirlwinds, label: 'Whirlwinds', shownByDefault: true, icon: 'powerup', stillAPlace: true },
        { id: PIN_CATEGORIES.people, label: 'Balloonists', shownByDefault: true, icon: 'npc', stillAPlace: true },
        { id: PIN_CATEGORIES.targets, label: 'Flight targets', shownByDefault: true, icon: 'powerup' },
    ],
    pinRules: [],
    variants: [],
};

/** What is found in the level he is in, as "150 of 200". */
function foundIn({ locationId, counters = {} }: GameState, what: Counted): string | undefined {
    const level = spyro1Place(locationId);
    const [has, most] = level ? [counters[spyro1Count(what, level)], counters[spyro1Most(spyro1Count(what, level))]] : [];
    return has === undefined || most === undefined ? undefined : `${has} of ${most}`;
}

function statusStrip(state: GameState): StatusStripView | null {
    const level = spyro1Place(state.locationId);
    if (!level) return null;
    const [treasure, dragons] = [foundIn(state, 'treasure'), foundIn(state, 'dragons')];
    const found = [...(treasure ? [`Treasure ${treasure}`] : []), ...(dragons ? [`dragons ${dragons}`] : [])];
    return {
        label: state.flags.gameOver ? 'Game Over' : level.name,
        ...(found.length === 0 ? {} : { detail: found.join(', '), ...(treasure ? { detailShort: `Treasure ${treasure}` } : {}) }),
        tone: 'normal',
    };
}

/** What the chat's own questions are answered from: his way through the level, who is in it, its boss, and what the balloonist wants. */
function knownHere({ flags, counters = {} }: GameState, level: Spyro1Level): string[] {
    const way = SPYRO1_LEVEL_NOTES[level.id]?.way;
    const hits = hitsIn(level);
    const fight = flags[spyro1Over(level)] ? undefined : SPYRO1_FIGHTS[level.id];
    const on = WAYS_ON.find(({ home, next }) => home === level && !flags[spyro1Visited(next)]);
    return [
        ...(way ? [`about this level: ${way}`] : []),
        ...(hits.length === 0 ? [] : [`what beats the enemies here, ${hits.join('; ')}`]),
        ...(fight ? [`how its boss is beaten: ${fight.how.join(' ')}`] : []),
        ...(on ? [`the balloonist here flies on once he has ${on.asks.words}, counted over the whole game; he has ${counters[on.asks.counter] ?? 0}`] : []),
    ];
}

function describeState(state: GameState): string[] {
    const level = spyro1Place(state.locationId);
    if (!level) return [];
    const { counters = {}, flags } = state;
    const lines = KINDS.flatMap(what => {
        const found = foundIn(state, what);
        return found ? [`${what} found in this level: ${found}`] : [];
    });
    const { treasure, dragons, eggs, lives, sparx } = counters;
    return [
        `at ${level.name}${level.kind === 'home' ? '' : `, in the world ${level.world}`}`,
        ...lines,
        ...(treasure === undefined || dragons === undefined || eggs === undefined ? [] : [`in all: treasure ${treasure}, dragons freed ${dragons}, eggs ${eggs}`]),
        ...(lives === undefined ? [] : [`lives ${lives}`]),
        ...(sparx === undefined ? [] : [`Sparx takes ${sparx} more hits`]),
        ...(flags.keyHeld ? ['holding this level’s key'] : []),
        ...knownHere(state, level),
    ];
}

export const spyro1Pack: GamePack = {
    theme: SPYRO1_LOOK,
    id: SPYRO1_GAME_ID,
    title: 'Spyro the Dragon',
    world: { unitsPerMeter: 1 },
    catalogue,
    ui: { statusStrip, timelines: spyro1Timelines },
    describeState,
};
