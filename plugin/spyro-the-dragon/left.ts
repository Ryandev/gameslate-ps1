import type { GameState, TimelineEntry, TimelineView } from '@mabelguide/sdk';
import { SPYRO1_WORLDS, spyro1Count, spyro1Most, spyro1Visited, spyro1WorldAsks, type Spyro1Level } from './places.js';

/*
 * On top of Side Quests: what is left in the level he is in, by the game's own counts, and what this world's balloonist still wants. The other
 * levels are the side quests themselves (`side.ts`).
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

function levelEntry(state: GameState, level: Spyro1Level): TimelineEntry[] {
    const left = leftIn(state, level);
    if (left === undefined) return [];
    const id = `left_${level.id}`;
    return left.length === 0 ? [{ id, title: level.name, when: 'Everything found', status: 'done' }] : [{ id, title: `Finish ${level.name}`, when: `${listed(left)} left`, status: 'partial' }];
}

/** What the balloonist wants, until he has flown on once. */
function balloonEntry({ counters = {}, flags }: GameState, home: Spyro1Level, world: number): TimelineEntry[] {
    const [asks, [next] = []] = [spyro1WorldAsks(world), SPYRO1_WORLDS[world + 1]];
    const has = asks && counters[asks.counter];
    if (!asks || !next || has === undefined || flags[spyro1Visited(next)] === true) return [];
    const isEnough = has >= asks.gte;
    return [{ id: `balloon_${home.id}`, title: `The balloonist in ${home.name}`, when: isEnough ? 'Ready to fly on' : `Wants ${asks.words}: you have ${told(has)}`, status: isEnough ? 'now' : 'partial' }];
}

export function spyro1Timelines(state: GameState): TimelineView[] {
    const world = SPYRO1_WORLDS.findIndex(levels => levels.some(({ id }) => id === state.locationId));
    const levels = SPYRO1_WORLDS[world] ?? [];
    const [home] = levels;
    const here = levels.find(({ id }) => id === state.locationId);
    if (!home || !here) return [];
    const entries = [...balloonEntry(state, home, world), ...levelEntry(state, here)];
    return entries.length === 0 ? [] : [{ id: 'left_here', title: 'Where you are', entries }];
}
