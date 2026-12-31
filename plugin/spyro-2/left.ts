import type { GameState, TimelineEntry, TimelineView } from '@mabelguide/sdk';
import { SPYRO2_LEVEL_NOTES } from './notes/levels.js';
import { spyro2Count, SPYRO2_GEMS_A_LEVEL, SPYRO2_MOVES, SPYRO2_PAID, spyro2Place, SPYRO2_PLACES, SPYRO2_TOLL_LIST, spyro2Visited, type Spyro2Level } from './places.js';

/*
 * Side Quests: what is left in each level he has been in, by the game's own counts, and what Moneybags still sells there. Counted from the
 * live state, so a world he hasn't been to isn't there at all.
 */
const worlds: ReadonlyMap<string, readonly Spyro2Level[]> = SPYRO2_PLACES.reduce((all, level) => all.set(level.home, [...(all.get(level.home) ?? []), level]), new Map<string, Spyro2Level[]>());
const counted = (left: number, one: string): string[] => (left <= 0 ? [] : [`${left} ${one}${left === 1 ? '' : 's'}`]);
/** "1 talisman, 2 orbs and 112 gems" */
const listed = (parts: readonly string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** What a level still holds, in words; empty when that is nothing, and undefined when it has no counts. */
function leftIn({ counters = {} }: GameState, level: Spyro2Level): string[] | undefined {
    const [talisman, orbs, gems] = (['talisman', 'orbs', 'gems'] as const).map(what => counters[spyro2Count(what, level)]);
    if (talisman === undefined && orbs === undefined && gems === undefined) return undefined;
    return [
        ...(talisman === undefined ? [] : counted(1 - talisman, 'talisman')),
        ...(orbs === undefined ? [] : counted(level.orbs - orbs, 'orb')),
        ...(gems === undefined ? [] : counted(SPYRO2_GEMS_A_LEVEL - gems, 'gem')),
    ];
}

/** What some of a level still waits for. A move whose home he hasn't seen isn't named, only that there is one. */
function needsOf({ counters = {} }: GameState, { id }: Spyro2Level): string | undefined {
    const later = SPYRO2_LEVEL_NOTES[id]?.later ?? [];
    const isShort = (orbs: number): boolean => counters.orbs === undefined || counters.orbs < orbs;
    const moves = SPYRO2_MOVES.filter(({ id: move }) => later.includes(move) && counters[move] !== 1);
    const named = moves.filter(({ id: move }) => counters[move] !== undefined).map(({ label }) => label);
    const unnamed = named.length === 0 ? 'A move you learn later' : 'a move you learn later';
    const orbs = later.flatMap(need => (typeof need === 'number' && isShort(need) ? [`${need} orbs`] : []));
    const needs = [...named, ...(moves.length > named.length ? [unnamed] : []), ...orbs];
    return needs.length === 0 ? undefined : `${listed(needs)}, for some of it`;
}

function levelEntry(state: GameState, level: Spyro2Level, home: Spyro2Level): TimelineEntry[] {
    const left = leftIn(state, level);
    /* only a level he has been in has counts */
    if (left === undefined) return [];
    const id = `left_${level.id}`;
    if (left.length === 0) return [{ id, title: level.name, when: 'Everything found', status: 'done' }];
    const isHere = state.locationId === level.id;
    const title = isHere ? `Finish ${level.name}` : level.kind === 'speedway' ? `Fly ${level.name} again` : `Go back to ${level.name}`;
    const needs = needsOf(state, level);
    const isPortal = !isHere && level !== home && state.flags[spyro2Visited(home)] === true;
    return [{ id, title, when: `${listed(left)} left`, status: 'partial', ...(needs ? { needsText: needs } : {}), ...(isPortal ? { pins: [{ pinId: `portal_${level.id}`, locationId: home.id }] } : {}) }];
}

/** What Moneybags still sells in the levels of this world he has been in. */
function tollEntries({ counters = {}, flags, flagSets = {} }: GameState, levels: readonly Spyro2Level[]): TimelineEntry[] {
    const [held, paid] = [counters.gems_held, flagSets[SPYRO2_PAID]];
    if (held === undefined || paid === undefined) return [];
    return [...SPYRO2_TOLL_LIST].flatMap(([toll, { gems, what, level: id, thing }]): TimelineEntry[] => {
        const level = levels.find(l => l.id === id);
        if (!level || flags[spyro2Visited(level)] !== true || paid[toll] !== 0) return [];
        const asks = `${gems.toLocaleString('en-US')} gems for ${what}`;
        const isEnough = held >= gems;
        return [{ id: `toll_${toll}`, title: `Moneybags in ${level.name}`, when: isEnough ? `Wants ${asks}` : `Wants ${asks}: you have ${held}`, status: isEnough ? 'now' : 'partial', pins: [{ pinId: `thing_${thing}`, locationId: id }] }];
    });
}

/** World by world, the one he is in first. */
export function spyro2Timelines(state: GameState): TimelineView[] {
    const here = spyro2Place(state.locationId)?.home;
    const views = [...worlds].flatMap(([name, levels]) => {
        const [home] = levels;
        if (!home) return [];
        const entries = [...tollEntries(state, levels), ...levels.flatMap(level => levelEntry(state, level, home))];
        return entries.length === 0 ? [] : [{ name, view: { id: `left_${home.id}`, title: `Left in ${name}`, entries } }];
    });
    return [...views.filter(({ name }) => name === here), ...views.filter(({ name }) => name !== here)].map(({ view }) => view);
}
