import type { GameState, TimelineEntry, TimelineView } from '@mabelguide/sdk';
import { SPYRO1_WORLDS, spyro1Count, spyro1Most, spyro1Visited, spyro1WorldAsks, type Spyro1Level } from './places.js';

/*
 * Side Quests: what is left in each level he has been in, by the game's own counts, and what the balloonist still wants. Counted from
 * the live state, so a world he hasn't been to isn't there at all.
 */
const COUNTED = [['dragons', 'dragon', 'dragons'], ['eggs', 'egg', 'eggs'], ['treasure', 'treasure', 'treasure']] as const;
/** 1200 as "1,200". */
const told = (n: number): string => (n < 1000 ? `${n}` : `${Math.floor(n / 1000)},${`${n % 1000}`.padStart(3, '0')}`);

/** What a level still holds, in words; empty when that is nothing, and undefined when its counts aren't read. */
function leftIn({ counters = {} }: GameState, level: Spyro1Level): string[] | undefined {
    const known = COUNTED.flatMap(([what, one, many]) => {
        const id = spyro1Count(what, level);
        const [has, most] = [counters[id], counters[spyro1Most(id)]];
        return has === undefined || most === undefined ? [] : [{ left: Math.max(0, most - has), one, many }];
    });
    if (known.length === 0) return undefined;
    return known.filter(({ left }) => left > 0).map(({ left, one, many }) => `${told(left)} ${left === 1 ? one : many}`);
}

/** "2 dragons, 1 egg and 112 treasure" */
const listed = (parts: readonly string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

function levelEntry(state: GameState, level: Spyro1Level, home: Spyro1Level): TimelineEntry[] {
    if (state.flags[spyro1Visited(level)] !== true) return [];
    const left = leftIn(state, level);
    if (left === undefined) return [];
    const id = `left_${level.id}`;
    if (left.length === 0) return [{ id, title: level.name, when: 'Everything found', status: 'done' }];
    const isHere = state.locationId === level.id;
    const title = isHere ? `Finish ${level.name}` : level.kind === 'flight' ? `Fly ${level.name} again` : `Go back to ${level.name}`;
    const isPortal = !isHere && level !== home;
    return [{ id, title, when: `${listed(left)} left`, status: 'partial', ...(isPortal ? { pins: [{ pinId: `portal_${level.id}`, locationId: home.id }] } : {}) }];
}

/** What the balloonist wants, until he has flown on once. */
function balloonEntry({ counters = {}, flags }: GameState, home: Spyro1Level, world: number): TimelineEntry[] {
    const [asks, [next] = []] = [spyro1WorldAsks(world), SPYRO1_WORLDS[world + 1]];
    const has = asks && counters[asks.counter];
    if (!asks || !next || has === undefined || flags[spyro1Visited(next)] === true) return [];
    const isEnough = has >= asks.gte;
    return [{ id: `balloon_${home.id}`, title: `The balloonist in ${home.name}`, when: isEnough ? 'Ready to fly on' : `Wants ${asks.words}: you have ${told(has)}`, status: isEnough ? 'now' : 'partial' }];
}

/** World by world, the one he is in first. */
export function spyro1Timelines(state: GameState): TimelineView[] {
    const here = SPYRO1_WORLDS.findIndex(levels => levels.some(({ id }) => id === state.locationId));
    const views = SPYRO1_WORLDS.flatMap((levels, world): TimelineView[] => {
        const [home] = levels;
        if (!home || state.flags[spyro1Visited(home)] !== true) return [];
        const entries = [...balloonEntry(state, home, world), ...levels.flatMap(level => levelEntry(state, level, home))];
        return entries.length === 0 ? [] : [{ id: `left_world_${world + 1}`, title: `Left in ${home.name}`, entries }];
    });
    const isHere = ({ id }: TimelineView): boolean => id === `left_world_${here + 1}`;
    return [...views.filter(isHere), ...views.filter(view => !isHere(view))];
}
