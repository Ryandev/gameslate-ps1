import { evaluate, guardNotNull, type Catalogue, type CollectibleEntry, type CollectibleSet, type Condition, type GameState } from '@mabelguide/sdk';
import { ff7Marked } from './find-pins.js';
import { FF7_FOUND } from './item-sources.js';
import { FF7_THING_NAMES } from './item-names.js';
import { COLLECTIONS } from './notes/collections.js';
import { ENEMY_SKILLS } from './notes/enemy-skills.js';
import type { QuestEntry } from './notes/shape.js';
import { ff7FieldLocation, FF7_LEARNED, FF7_LEARNED_SET } from './places.js';
import { FF7_PLACE_TOLD_FROM } from './side-missions.js';
import { fromStory } from './story.js';
import { FF7_PEOPLE } from './things.js';

/*
 * What a player hunts through the whole game, with what is left (FF7-43). The words are the guide's; what ticks each is in the save.
 * Every list is on a page of the Manual too, and a line joins the list here when the Manual tells where it is.
 */

function entriesOf(id: string): readonly QuestEntry[] {
    const list = [...COLLECTIONS, ...ENEMY_SKILLS].find(l => l.id === id);
    guardNotNull(list, () => `the guide has no list ${id}`);
    return list.entries;
}

/** Where it is, when, and how. */
function asRow({ id, name, where, when, how, needs }: QuestEntry): CollectibleEntry {
    const told = FF7_PLACE_TOLD_FROM[id];
    guardNotNull(told, () => `nothing says when ${id} can be had`);
    return {
        id,
        name,
        where: `${where}. ${when} ${how}`,
        when: fromStory(told),
        ...(needs === undefined ? {} : { needs: [[needs]] }),
    };
}

const learned = (bit: number): Condition => ({ bit: { set: FF7_LEARNED_SET, index: bit >> 3, mask: 1 << (bit & 7) } });

const MASTER_SUMMON = 'materia_90';

/** The pin on the Map of a thing that lies in one place, and the save's own mark of it, as its id has them. */
function pinOf(id: string): Pick<CollectibleEntry, 'locationId' | 'pinId'> & { readonly mark?: Condition } {
    const [pinId] = FF7_FOUND[id] ?? [];
    const [, field, index, bit] = /^find_f(\d+)_(?:(\d+)_(\d+)|p\d+)$/.exec(pinId ?? '') ?? [];
    if (pinId === undefined || field === undefined) return {};
    return {
        locationId: ff7FieldLocation(Number(field)),
        pinId,
        ...(index === undefined || bit === undefined ? {} : { mark: ff7Marked({ index: Number(index), bit: Number(bit) }) }),
    };
}

/** Held, or once taken: one can be sold, and a full set is traded for the Master Summon. */
function summonRow(entry: QuestEntry): CollectibleEntry {
    const number = FF7_THING_NAMES.materia.findIndex(name => name === entry.name || name === entry.name.replace(' the ', ' '));
    const id = `materia_${number}`;
    const { mark, ...pin } = pinOf(id);
    return { ...asRow(entry), ...pin, collectedBy: { any: [{ has: id }, { has: MASTER_SUMMON }, ...(mark ? [mark] : [])] } };
}

function lastLimitRow(entry: QuestEntry): CollectibleEntry {
    const person = FF7_PEOPLE.findIndex(name => entry.name.endsWith(`(${name})`));
    return { ...asRow(entry), collectedBy: learned(FF7_LEARNED.lastLimits + person) };
}

export const FF7_HUNTS: readonly CollectibleSet[] = [
    {
        id: 'enemy_skills',
        title: 'Enemy skills',
        noun: 'enemy skill',
        counter: 'skillsLearned',
        /* the first Enemy Skill materia is in the Shinra building */
        namesSafe: true,
        revealWhen: fromStory(335),
        entries: entriesOf('enemy-skills').map((entry, skill) => ({ ...asRow(entry), collectedBy: learned(FF7_LEARNED.skills + skill) })),
    },
    { id: 'summon_materia', title: 'Summons', noun: 'summon', counter: 'summonsFound', namesSafe: true, revealWhen: fromStory(385), entries: entriesOf('summons').map(summonRow) },
    { id: 'last_limit_breaks', title: 'Last limit breaks', noun: 'limit break', counter: 'lastLimitsLearned', namesSafe: true, revealWhen: fromStory(469), entries: entriesOf('last-limits').map(lastLimitRow) },
];

/** How many of each hunt are found: the card in Items that opens the list, for the app opens one from nowhere else. */
export const FF7_HUNT_COUNTERS: Catalogue['counters'] = FF7_HUNTS.map(({ counter, title, entries = [] }) => {
    guardNotNull(counter, () => `${title} has no count to open it by`);
    return { id: counter, label: title, max: entries.length };
});

/** Those counts, each only while everything it goes by is read: without the bag, a summon held would count as not found. */
export function withFf7Hunts(state: GameState): GameState {
    if (state.inventory === undefined) return state;
    const counts = FF7_HUNTS.flatMap(({ counter, entries = [] }) => {
        const found = entries.map(({ collectedBy }) => (collectedBy === undefined ? 'unknown' : evaluate(collectedBy, state, {})));
        return counter === undefined || found.includes('unknown') ? [] : [[counter, found.filter(f => f === 'met').length] as const];
    });
    return { ...state, counters: { ...state.counters, ...Object.fromEntries(counts) } };
}
