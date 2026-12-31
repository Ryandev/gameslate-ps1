import { evaluate, guardNotNull, type Catalogue, type CollectibleEntry, type CollectibleSet, type Condition, type GameState } from '@mabelguide/sdk';
import type { Ff7Mark } from './field-finds.js';
import { ff7Marked } from './find-pins.js';
import { FF7_FOUND } from './item-sources.js';
import { FF7_THING_NAMES } from './item-names.js';
import { COLLECTIONS } from './notes/collections.js';
import { ENEMY_SKILLS } from './notes/enemy-skills.js';
import type { QuestEntry } from './notes/shape.js';
import { ff7FieldLocation, FF7_LEARNED, FF7_LEARNED_SET } from './places.js';
import { FF7_PLACE_TOLD_FROM } from './side-missions.js';
import { beforeStory, fromStory } from './story.js';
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

/** When a way to have it is over: from a story number, or once what gives it is beaten. */
type End = number | Ff7Mark;

/**
 * The ways that end, in the guide's order: the first, then each it has for later on. The numbers are those from which nobody gets
 * there again (`item-places.ts`); a way that isn't here stays open.
 */
export const FF7_HUNT_ENDS: Readonly<Record<string, readonly (End | undefined)[]>> = {
    'es-laser': [469],
    'es-bad-breath': [999],
    'es-magic-breath': [999],
    'es-death-sentence': [523],
    'es-trine': [535, { index: 1166, bit: 1 }, 999],
    'es-shadow-flare': [{ index: 123, bit: 0 }],
    'summon-ifrit': [422],
    'summon-ramuh': [469],
    'summon-bahamut': [641],
    'summon-neo-bahamut': [1000],
    'limit-aeris': [641],
    'limit-cloud': [1008],
};

interface Way {
    readonly says: string;
    readonly from: number;
    readonly end?: End | undefined;
}

const NOT_NOW = 'Nowhere just now. Another way to it comes later.';
const NO_MORE = 'It can’t be had any more.';

function waysTo({ id, where, when, how, later = [] }: QuestEntry): readonly Way[] {
    const from = FF7_PLACE_TOLD_FROM[id];
    guardNotNull(from, () => `nothing says when ${id} can be had`);
    const ends = FF7_HUNT_ENDS[id] ?? [];
    return [{ says: `${where}. ${when} ${how}`, from }, ...later.map(way => ({ says: `${way.label}: ${way.how}`, from: way.from }))].map((way, i) => ({ ...way, end: ends[i] }));
}

/** One stretch of the story: what a row says in it, and whether the first way is still open. */
interface Stretch {
    readonly where: string;
    readonly when: Condition;
    readonly first: boolean;
}

/** A row for each stretch, one of which holds at a time: it says every way open then, and no place still to come. */
function stretchesOf(ways: readonly Way[]): readonly Stretch[] {
    const cuts = [...new Set(ways.flatMap(({ from, end }) => (typeof end === 'number' ? [from, end] : [from])))].sort((a, b) => a - b);
    return cuts.flatMap((start, i) => {
        const next = cuts[i + 1];
        const during: Condition[] = [fromStory(start), ...(next === undefined ? [] : [beforeStory(next)])];
        const open = ways.filter(({ from, end }) => from <= start && !(typeof end === 'number' && end <= start));
        const stretch = (left: readonly Way[], also: readonly Condition[]): Stretch => {
            const nothing = ways.some(({ from }) => from > start) ? NOT_NOW : NO_MORE;
            return { where: left.length === 0 ? nothing : left.map(way => way.says).join(' '), when: { all: [...during, ...also] }, first: left.some(way => way === ways[0]) };
        };
        const [fight] = open.flatMap(way => (typeof way.end === 'object' ? [{ way, beaten: ff7Marked(way.end) }] : []));
        if (fight === undefined) return [stretch(open, [])];
        return [stretch(open, [{ not: fight.beaten }]), stretch(open.filter(way => way !== fight.way), [fight.beaten])];
    });
}

/** The rows of one thing: `whole` is what each has, `there` what only one has whose first way is open. */
function rowsOf(entry: QuestEntry, whole: Pick<CollectibleEntry, 'collectedBy'>, there: Pick<CollectibleEntry, 'locationId' | 'pinId'> = {}): CollectibleEntry[] {
    return stretchesOf(waysTo(entry)).map(({ where, when, first }, i) => ({
        id: i === 0 ? entry.id : `${entry.id}-${i + 1}`,
        name: entry.name,
        where,
        when,
        ...whole,
        ...(first ? { ...there, ...(entry.needs === undefined ? {} : { needs: [[entry.needs]] }) } : {}),
    }));
}

const learned = (bit: number): Condition => ({ bit: { set: FF7_LEARNED_SET, index: bit >> 3, mask: 1 << (bit & 7) } });

/** A set of sixteen, each at its best, becomes one: but the collector in Kalm gives one too, for a harp, and leaves this mark. */
const BLENDED: Condition = { all: [{ has: 'materia_90' }, { not: ff7Marked({ index: 393, bit: 5 }) }] };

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

/** Held, or once taken: one can be sold, and a full set is blended into the Master Summon. */
function summonRows(entry: QuestEntry): CollectibleEntry[] {
    const number = FF7_THING_NAMES.materia.findIndex(name => name === entry.name || name === entry.name.replace(' the ', ' '));
    const id = `materia_${number}`;
    const { mark, ...pin } = pinOf(id);
    return rowsOf(entry, { collectedBy: { any: [{ has: id }, BLENDED, ...(mark ? [mark] : [])] } }, pin);
}

function lastLimitRows(entry: QuestEntry): CollectibleEntry[] {
    const person = FF7_PEOPLE.findIndex(name => entry.name.endsWith(`(${name})`));
    return rowsOf(entry, { collectedBy: learned(FF7_LEARNED.lastLimits + person) });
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
        entries: entriesOf('enemy-skills').flatMap((entry, skill) => rowsOf(entry, { collectedBy: learned(FF7_LEARNED.skills + skill) })),
    },
    { id: 'summon_materia', title: 'Summons', noun: 'summon', counter: 'summonsFound', namesSafe: true, revealWhen: fromStory(385), entries: entriesOf('summons').flatMap(summonRows) },
    { id: 'last_limit_breaks', title: 'Last limit breaks', noun: 'limit break', counter: 'lastLimitsLearned', namesSafe: true, revealWhen: fromStory(523), entries: entriesOf('last-limits').flatMap(lastLimitRows) },
];

/** Each thing once: its rows tick alike. */
const thingsIn = (entries: readonly CollectibleEntry[]): readonly CollectibleEntry[] => entries.filter(({ name }, i) => entries[i - 1]?.name !== name);

/** How many of each hunt are found: the card in Items that opens the list, for the app opens one from nowhere else. */
export const FF7_HUNT_COUNTERS: Catalogue['counters'] = FF7_HUNTS.map(({ counter, title, entries = [] }) => {
    guardNotNull(counter, () => `${title} has no count to open it by`);
    return { id: counter, label: title, max: thingsIn(entries).length };
});

/** Those counts, each only while everything it goes by is read: without the bag, a summon held would count as not found. */
export function withFf7Hunts(state: GameState): GameState {
    if (state.inventory === undefined) return state;
    const counts = FF7_HUNTS.flatMap(({ counter, entries = [] }) => {
        const found = thingsIn(entries).map(({ collectedBy }) => (collectedBy === undefined ? 'unknown' : evaluate(collectedBy, state, {})));
        return counter === undefined || found.includes('unknown') ? [] : [[counter, found.filter(f => f === 'met').length] as const];
    });
    return { ...state, counters: { ...state.counters, ...Object.fromEntries(counts) } };
}
