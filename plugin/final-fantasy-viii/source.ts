import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { FF8_BUILDS, FF8_PART, FF8_PROGRAM, type Ff8Build } from './addresses.js';
import { FF8_TRACKED, type Ff8EvidenceGroup } from './evidence.js';
import { FF8_COMMON_CARDS, FF8_ITEMS } from './names.js';
import { ff8CardId, FF8_GAME_ID, FF8_MARKS_SET, FF8_MENUS_ID, ff8FieldLocation, ff8IsNoPlace, ff8IsWorldField, ff8WorldOf } from './places.js';
import { readFf8Raw, type Ff8Raw } from './raw.js';
import { ff8SetCounts } from './sets.js';
import { ff8PartySize, withFf8Party } from './save.js';

type Tracked = ReadonlySet<Ff8EvidenceGroup>;

/** Who is in each place of the party, by the game's number for them. */
export const FF8_WHO_COUNTERS = ['who', 'member2Who', 'member3Who'] as const;
/** Somebody's level or HP, by the place they have in the party: Inventory has a block for each, in the menu's order. */
export const ff8PersonCounter = (place: number, who: number, key: 'level' | 'hp'): string => `p${place}_${who}_${key}`;
export const ff8SpellCounter = (who: number, spell: number): string => `m${who}_${spell}`;
/** Who has junctioned a Guardian Force, by their number. */
export const ff8JunctionCounter = (guardian: number): string => `guardian_${guardian}_with`;

function positionOf({ player, program, field }: Ff8Raw, tracked: Tracked): GameState['position'] {
    if (player === null) return null;
    const { x, height: y, z, facingDeg: headingDeg } = player;
    if (program === FF8_PROGRAM.world) return tracked.has('worldMap') ? { x, y, z, headingDeg } : null;
    return tracked.has('position') ? { x, y, z, headingDeg, roomId: field } : null;
}

/** A fight has its own copy of everybody and writes it back at the end, so the record is out of date until it is over. */
const isFight = ({ program }: Ff8Raw): boolean => program === FF8_PROGRAM.battle || program === FF8_PROGRAM.battleWon;

function partyCounters(raw: Ff8Raw, tracked: Tracked): Record<string, number> {
    const counters: Record<string, number> = {};
    for (const [slot, member] of raw.save.party.entries()) {
        const place = FF8_WHO_COUNTERS[slot];
        if (member === null || place === undefined) continue;
        if (tracked.has('party')) {
            counters[place] = member.who;
            counters[ff8PersonCounter(slot, member.who, 'level')] = member.level;
            if (!isFight(raw)) counters[ff8PersonCounter(slot, member.who, 'hp')] = member.hp;
        }
        /* junctioned is held all the same: the list of what is held has it too */
        if (tracked.has('junctions')) for (const id of member.guardians) counters[ff8JunctionCounter(id)] = member.who;
        if (tracked.has('spells')) for (const [spell, count] of member.spells) counters[ff8SpellCounter(member.who, spell)] = count;
    }
    return counters;
}

/** What is held, as ids (`item_1`, `guardian_2`): one list, and a thing left off reads as "not held", so it's given only when all of it is read. */
function heldOf({ save }: Ff8Raw, tracked: Tracked): Pick<GameState, 'inventory'> {
    if (!tracked.has('items') || !tracked.has('guardians') || !tracked.has('cards')) return {};
    return {
        inventory: [
            ...[...save.items.keys()].filter(id => id < FF8_ITEMS.length).map(id => `item_${id}`),
            ...save.guardians.map(({ id }) => `guardian_${id}`),
            ...save.cards.flatMap((count, card) => (count > 0 ? [ff8CardId(card)] : [])),
        ],
    };
}

const ofItems = (items: ReadonlyMap<number, number>): Record<string, number> => Object.fromEntries([...items].filter(([id]) => id < FF8_ITEMS.length).map(([id, count]) => [`item_${id}`, count]));

function ofCards(cards: readonly number[]): Record<string, number> {
    const all = cards.reduce((sum, count) => sum + count, 0);
    return { ...(all > 0 ? { cards: all } : {}), ...Object.fromEntries(cards.slice(0, FF8_COMMON_CARDS).flatMap((count, card) => (count > 0 ? [[ff8CardId(card), count]] : []))) };
}

function countersOf(raw: Ff8Raw, tracked: Tracked): Record<string, number> {
    const { save } = raw;
    return {
        ...(tracked.has('gil') ? { gil: save.gil } : {}),
        ...(tracked.has('playtime') ? { playtimeMs: save.seconds * 1000 } : {}),
        ...(tracked.has('story') ? { story: save.story } : {}),
        /* none until the exam is passed */
        ...(tracked.has('seed') && save.seedLevel > 0 ? { seedLevel: save.seedLevel } : {}),
        ...(tracked.has('items') ? ofItems(save.items) : {}),
        /* the first cards are still to come on a new game */
        ...(tracked.has('cards') ? ofCards(save.cards) : {}),
        ...partyCounters(raw, tracked),
    };
}

function flagSetsOf({ save }: Ff8Raw, tracked: Tracked): Pick<GameState, 'flagSets'> {
    return tracked.has('finds') ? { flagSets: { [FF8_MARKS_SET]: [...save.marks] } } : {};
}

/** The numbers left out are ones the game never sets while somebody plays. */
const PHASES: ReadonlyMap<number, GameState['phase']> = new Map([
    [FF8_PROGRAM.field, 'in_stage'], [FF8_PROGRAM.world, 'in_stage'], [FF8_PROGRAM.battle, 'in_stage'], [FF8_PROGRAM.battleWon, 'in_stage'],
    [FF8_PROGRAM.menu, 'paused'], [FF8_PROGRAM.cards, 'in_stage'], [FF8_PROGRAM.discChange, 'loading'], [FF8_PROGRAM.scriptMenu, 'paused'],
]);

/** On the World Map, or in a fight or a menu come to from there. */
const isOutside = ({ program, previousProgram, field }: Ff8Raw): boolean =>
    program === FF8_PROGRAM.world || (program !== FF8_PROGRAM.field && previousProgram === FF8_PROGRAM.world) || ff8IsWorldField(field);

/**
 * The page that asks for another disc. It has a program of its own in the middle of the story; for a save of another disc the field's
 * program shows it, with that field already asked for.
 */
const isAskingForDisc = ({ program, disc, save }: Ff8Raw): boolean => program === FF8_PROGRAM.discChange || (program === FF8_PROGRAM.field && disc !== save.discNeeded);

/** A page that is no place, with nobody's journey to tell. */
const nowhere = (phase: 'title' | 'loading', asOf: number): GameState => ({ phase, provenance: { source: 'ram', asOf }, locationId: FF8_MENUS_ID, position: null, objectives: {}, flags: {}, counters: {} });

/** The state, or null when what is running isn't known, or isn't proven yet. */
export function ff8State(raw: Ff8Raw, asOf: number, tracked: Tracked = FF8_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    /* after a Game Over or a reset the last journey's numbers are all still there, its field and its program too */
    if (raw.part === FF8_PART.title) return nowhere('title', asOf);
    const phase = PHASES.get(raw.program);
    if (phase === undefined) return null;
    if (isAskingForDisc(raw)) return nowhere('loading', asOf);
    /* no field at all is the console starting up */
    if (raw.part === FF8_PART.intro || (raw.program === FF8_PROGRAM.field && raw.field === 0)) return nowhere('title', asOf);
    if (raw.program === FF8_PROGRAM.field && ff8IsNoPlace(raw.field)) return nowhere('loading', asOf);
    const state: GameState = {
        phase,
        provenance: { source: 'ram', asOf },
        locationId: isOutside(raw) ? ff8WorldOf(tracked.has('story') ? raw.save.story : 0) : ff8FieldLocation(raw.field),
        position: positionOf(raw, tracked),
        ...heldOf(raw, tracked),
        ...flagSetsOf(raw, tracked),
        objectives: {},
        flags: tracked.has('fights') ? { inBattle: raw.program === FF8_PROGRAM.battle } : {},
        counters: countersOf(raw, tracked),
    };
    return { ...state, counters: { ...state.counters, ...ff8SetCounts(state) } };
}

/**
 * While somebody's own page of the menu is open the game cuts its list of the party to that one, for its sums, and the other list still has
 * them all. Till it is whole again the party is the one seen last.
 */
function ff8WholeParty(): (raw: Ff8Raw) => Ff8Raw {
    let seen: readonly number[] | null = null;
    return raw => {
        const { partyRecords, joined } = raw.save;
        const isCut = raw.program === FF8_PROGRAM.menu && ff8PartySize(partyRecords) < joined;
        if (!isCut) seen = partyRecords;
        return isCut && seen !== null ? { ...raw, save: withFf8Party(raw.save, seen) } : raw;
    };
}

export const ff8SourceFor = (builds: readonly Ff8Build[], tracked: Tracked = FF8_TRACKED): GamePlugin => ({
    gameId: FF8_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map(builds.map(b => [b.id, { region: `Final Fantasy VIII (US Disc ${b.disc})` }])),
    executableHints: [],
    createSession: memory => {
        const whole = ff8WholeParty();
        return {
            poll: () => {
                const raw = readFf8Raw(memory);
                return raw ? ff8State(whole(raw), Date.now(), tracked) : null;
            },
            close: () => undefined,
        };
    },
});

export const ff8Source: GamePlugin = ff8SourceFor(FF8_BUILDS);
