import { evaluate, type AssetOutput, type CatalogueCounter, type CollectibleEntry, type CollectibleSet, type Condition, type GameState } from '@mabelguide/sdk';
import { BOF4_SAVE } from './addresses.js';
import { BOF4_NOT_ON_THE_TITLE } from './foe-notes.js';
import { BOF4_MARKS_SET, bof4IsSet } from './marks.js';
import { BOF4_PEOPLE } from './names.js';
import { BOF4_MENUS_ID, BOF4_PLACES, type Bof4Place } from './places.js';
import type { Bof4Raw } from './raw.js';
import { bof4Over, bof4StepNamed, BOF4_STEPS } from './story.js';
import { BOF4_THINGS, type Bof4ThingId } from './thing-rows.js';
import { BOF4_LIST_TITLES } from './things.js';
import { bof4BeenOn, bof4TurnOf } from './turns.js';

/*
 * The list of all there is to use and to wear: what each does, and once the story is far enough, where it is and who can wear it. It is in the
 * game's own order and by its own lists, so no row names its place by id: the app would then list it under the place. Its sign is here and
 * not on the tiles of what is held: 88 things have the same one, so there the name says more.
 */
export const BOF4_THINGS_ASSET = 'things';
const KEY = 'things';
/** The game's own marks of what was ever held: a list after the other, of 128 each. */
export const BOF4_HAD_SET = 'had';
export const BOF4_HAD_PER_LIST = 128;
export const BOF4_HAD_COUNTER = 'thingsHad';
export const BOF4_HAD_COUNTERS: readonly CatalogueCounter[] = [{ id: BOF4_HAD_COUNTER, label: 'Things found so far' }];
export const BOF4_THINGS_SET: CollectibleSet = {
    id: BOF4_THINGS_ASSET,
    title: 'Things to use and wear',
    noun: 'thing',
    counter: BOF4_HAD_COUNTER,
    localSource: { file: `notes/${BOF4_THINGS_ASSET}.json`, key: KEY },
    /* no thing's name tells the story; where it is waits until the story has been there */
    namesSafe: true,
};

export type Bof4Way = 'chest' | 'bag' | 'hidden' | 'shop' | 'fish' | 'foe';
/** One way to come by a thing. */
export interface Bof4WayTo {
    readonly list: number;
    readonly item: number;
    readonly how: Bof4Way;
    /** The map's file. */
    readonly at: string;
    /** When whoever trades it, or what it lies in, isn't there: the same that takes the pin off the Map. */
    readonly goneWhen?: Condition | undefined;
}
/** The surest first. */
const WAYS: readonly Bof4Way[] = ['chest', 'bag', 'hidden', 'shop', 'fish', 'foe'];
const said = (how: Bof4Way, price: number): string => ({ chest: 'in a chest', bag: 'in a bag', hidden: 'hidden', shop: `for ${price} zenny in a shop`, fish: 'for fish, from a trader', foe: 'left by an enemy' })[how];

export interface Bof4ThingFacts {
    readonly words: string;
    readonly wearers: readonly string[];
    readonly price: number;
}

/** In this step the last of the party says who they are; the game has somebody along only after (things.disc.test.ts). Who can wear a thing is told from then on, and words that name one of them: any sooner would name somebody. */
const EVERYBODY_MET = 'dragons_word';

export const bof4Had = ({ list, item }: Pick<Bof4ThingId, 'list' | 'item'>): Condition => {
    const index = list * BOF4_HAD_PER_LIST + item;
    return { bit: { set: BOF4_HAD_SET, index: index >> 3, mask: 1 << (index & 7) } };
};
/** The step by whose end each has come along for certain, by the numbers of BOF4_PEOPLE; none for the one the game begins with. Till then only what the present party wears counts. */
export const BOF4_ALONG_BY: readonly (string | null)[] = ['ledge', null, 'mist', 'castle_gate', 'chek_again', 'mist', 'burning'];
export const bof4Along = <Person extends { readonly who: number }>(everybody: readonly Person[], marks: Bof4Raw['marks']): Person[] => everybody.filter(({ who }) => {
    const by = BOF4_ALONG_BY[who];
    return by === null || (by !== undefined && bof4IsSet(marks, bof4StepNamed(by).mark));
});
/**
 * The game's own marks, and what is held or worn now: what somebody comes with, or puts on in the shop, has no mark. While others are
 * played, the rest go on wearing theirs and what they hold lies beside, so both count; what somebody not met yet will bring doesn't.
 */
export function bof4EverHad({ had, held, laidBy, party, everybody, marks }: Pick<Bof4Raw, 'had' | 'held' | 'laidBy' | 'party' | 'everybody' | 'marks'>): number[] {
    const all = [...had];
    const worn = [...party, ...bof4Along(everybody, marks)].flatMap(({ weapon, armor, other }) => [weapon, armor, other].map((item, i) => ({ list: i + 1, item })));
    for (const { list, item } of [...held, ...laidBy, ...worn]) {
        const index = list * BOF4_HAD_PER_LIST + item;
        const byte = all[index >> 3];
        /* what the story gives is a list of its own, which has no marks */
        if (byte !== undefined) all[index >> 3] = byte | (1 << (index & 7));
    }
    return all;
}
/** How many of them have a row: number 0 of a list, an empty hand, has a mark as well. */
export const bof4HadCount = (had: readonly number[]): number => BOF4_THINGS.filter(({ list, item }) => {
    const index = list * BOF4_HAD_PER_LIST + item;
    return (((had[index >> 3] ?? 0) >> (index & 7)) & 1) === 1;
}).length;

/** Whom the player is, some of the time, and who that is isn't told. */
const THE_OTHER: string = BOF4_PEOPLE[6];
const COMPANIONS = BOF4_PEOPLE.length - 1;
/** Whom the game begins with. */
const THE_FIRST: string = BOF4_PEOPLE[1];
/** Whom the game's words of a thing can name, and the step by whose end they are met. */
const NAMED_FROM: ReadonlyMap<string, string> = new Map([...BOF4_PEOPLE.filter(who => who !== THE_FIRST).map(who => [who, EVERYBODY_MET] as const), ['Mami', 'nursed']]);
const isNamed = (words: string, who: string): boolean => new RegExp(`\\b${who}\\b`, 'i').test(words);

const placeOf = (file: string): Bof4Place | undefined => BOF4_PLACES.find(p => p.files.includes(file));
const turnOfStep = (id: string): number => BOF4_STEPS.indexOf(bof4StepNamed(id));

/** The story's marks once each number of steps is over, to put ways in order: live, the app asks the save. */
let story: readonly GameState[] | undefined;
export const storyStates = (): readonly GameState[] => (story ??= Array.from({ length: BOF4_STEPS.length + 1 }, (_, over): GameState => {
    const marks = Array<number>(BOF4_SAVE.markWords * 4).fill(0);
    for (const { mark: [part, bit] } of BOF4_STEPS.slice(0, over)) marks[part * 4 + (bit >> 3)] = (marks[part * 4 + (bit >> 3)] ?? 0) | (1 << (bit & 7));
    return { phase: 'in_stage', provenance: { source: 'ram', asOf: 0 }, locationId: '', position: null, inventory: [], objectives: {}, flags: {}, flagSets: { [BOF4_MARKS_SET]: marks } };
}));

/** Somewhere a thing is to be had. */
interface Known {
    readonly how: Bof4Way;
    readonly where: string;
    /** The story has been there, and whoever has it is there. */
    readonly there: Condition;
    /** How many steps are over when that first is so. */
    readonly turn: number;
    readonly isGated: boolean;
}
/** Whose going away is for good, by the story: their row says so while it lasts. */
function whenThere(there: Condition): { readonly turn: number; readonly closes: boolean; readonly isThere: readonly boolean[] } {
    const isThere = storyStates().map(state => evaluate(there, state) === 'met');
    const turn = isThere.indexOf(true);
    /* a mark that ends no step isn't in the states: one that waits for it comes last, and is told live all the same */
    return { turn: turn < 0 ? isThere.length : turn, closes: turn >= 0 && isThere.at(-1) === false, isThere };
}
/** A place's name without the time: the game has another file for the same shop later in the story. */
const everNamed = (name: string): string => name.replace(/ \(.*\)$/, '');
/** Whether the shop goes on under another of the game's files once this one shuts. */
function goesOn(first: Bof4WayTo, name: string, isThere: readonly boolean[], ways: readonly Bof4WayTo[]): boolean {
    const last = isThere.lastIndexOf(true);
    return ways.some(({ at, how, goneWhen }) => {
        const [place, been] = [placeOf(at), bof4BeenOn(at)];
        if (at === first.at || how !== first.how || !place || !been || everNamed(place.name) !== everNamed(name)) return false;
        return whenThere(goneWhen ? { all: [been, { not: goneWhen }] } : been).isThere.lastIndexOf(true) > last;
    });
}
/** Two that trade in one shop, one after the other, are one way. */
function knownWays(ways: readonly Bof4WayTo[], price: number): Known[] {
    const byShop = new Map<string, Bof4WayTo[]>();
    for (const way of ways) byShop.set(`${way.at} ${way.how}`, [...(byShop.get(`${way.at} ${way.how}`) ?? []), way]);
    return [...byShop.values()].flatMap((same): Known[] => {
        const [first] = same;
        const [place, been, visit] = first ? [placeOf(first.at), bof4BeenOn(first.at), bof4TurnOf(first.at)] : [];
        if (!first || !place || !been || visit === undefined) return [];
        const gates = same.flatMap(({ goneWhen }) => (goneWhen ? [goneWhen] : []));
        const isGated = gates.length === same.length;
        const there: Condition = isGated ? { all: [been, { not: { all: gates } }] } : been;
        const { turn, closes, isThere } = isGated ? whenThere(there) : { turn: Math.ceil(visit) + 1, closes: false, isThere: [] };
        const isLast = closes && !goesOn(first, place.name, isThere, ways);
        const elsewhere = ways.some(w => placeOf(w.at) !== place) ? '. Elsewhere too' : '';
        return [{ how: first.how, where: `${place.name}, ${said(first.how, price)}${isLast ? ', until the story goes on' : ''}${elsewhere}`, there, turn, isGated }];
    });
}
/**
 * Where a thing is, the one to tell first: the way the story comes to first, and one a player can only hope for after all that are sure.
 * It ends with the first sure one that is always there, for nothing after that is ever told.
 */
function waysInOrder(ways: readonly Bof4WayTo[], price: number): Known[] {
    const known = knownWays(ways, price).sort((a, b) => a.turn - b.turn || WAYS.indexOf(a.how) - WAYS.indexOf(b.how));
    const [sure, hoped] = [known.filter(({ how }) => how !== 'foe'), known.find(({ how }) => how === 'foe')];
    const forGood = sure.findIndex(({ isGated }) => !isGated);
    return [...(forGood < 0 ? sure : sure.slice(0, forGood + 1)), ...(hoped ? [hoped] : [])];
}

type Facts = Pick<CollectibleEntry, 'where' | 'needs' | 'reward'>;
/** What names somebody, by the step from which it is told: who can wear it, and the game's words where they do. Words that name the other traveller are never told. */
function namesOf({ words, wearers }: Bof4ThingFacts): { readonly always: Facts; readonly later: readonly { readonly step: string; readonly facts: Facts }[] } {
    const known = wearers.filter(who => who !== THE_OTHER);
    const steps = [...NAMED_FROM].flatMap(([who, step]) => (isNamed(words, who) ? [step] : [])).sort((a, b) => turnOfStep(b) - turnOfStep(a));
    const [step] = steps;
    const reward: Facts = words === '' || isNamed(words, THE_OTHER) ? {} : { reward: words };
    return {
        always: step === undefined ? reward : {},
        later: [
            ...(step === undefined || Object.keys(reward).length === 0 ? [] : [{ step, facts: reward }]),
            ...(known.length === 0 || known.length === COMPANIONS ? [] : [{ step: EVERYBODY_MET, facts: { needs: known.map(who => [who]) } }]),
        ].sort((a, b) => turnOfStep(a.step) - turnOfStep(b.step)),
    };
}

/** A row for each place it can be told to be in, by all that is told of it by then: one of them is there at any time. */
function entriesOf(thing: Bof4ThingId, thingFacts: Bof4ThingFacts, ways: readonly Bof4WayTo[]): CollectibleEntry[] {
    const known = waysInOrder(ways, thingFacts.price);
    const { always, later } = namesOf(thingFacts);
    const base: CollectibleEntry = { id: thing.id, name: thing.name, icon: thing.id, locationName: BOF4_LIST_TITLES[thing.kind], collectedBy: bof4Had(thing), ...always };
    const not = (when: Condition): Condition => ({ not: when });
    const places = [
        { facts: {}, when: known.map(({ there }) => not(there)) },
        ...known.map(({ where, there }, i) => ({ facts: { where }, when: [there, ...known.slice(0, i).map(before => not(before.there))] })),
    ];
    const times = [...new Set([null, ...later.map(({ step }) => step)])].map((from, i, all) => {
        const next = all[i + 1];
        return {
            facts: later.filter(({ step }) => from !== null && turnOfStep(step) <= turnOfStep(from)).reduce<Facts>((told, { facts }) => ({ ...told, ...facts }), {}),
            when: [...(from === null ? [] : [bof4Over(from)]), ...(next ? [not(bof4Over(next))] : [])],
        };
    });
    const rows = times.flatMap(time => places.map(place => ({ facts: { ...time.facts, ...place.facts }, when: [...time.when, ...place.when] })));
    if (rows.length === 1) return [base];
    /* nothing is known on the title, where it is the row that tells least */
    return rows.map(({ facts, when }, i): CollectibleEntry => ({
        ...base, ...facts, ...(i === 0 ? { when: { any: [{ at: BOF4_MENUS_ID }, { all: when }] } } : { id: `${thing.id}_${i}`, when: { all: [BOF4_NOT_ON_THE_TITLE, ...when] } }),
    }));
}

export function bof4ThingList(factsOf: (thing: Bof4ThingId) => Bof4ThingFacts, ways: readonly Bof4WayTo[]): AssetOutput[] {
    const entries = BOF4_THINGS.flatMap(thing => entriesOf(thing, factsOf(thing), ways.filter(w => w.list === thing.list && w.item === thing.item)));
    return [{ kind: 'notes', id: BOF4_THINGS_ASSET, json: JSON.stringify({ [KEY]: entries }) }];
}
