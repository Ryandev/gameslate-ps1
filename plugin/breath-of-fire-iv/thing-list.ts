import type { AssetOutput, CatalogueCounter, CollectibleEntry, CollectibleSet, Condition } from '@mabelguide/sdk';
import { BOF4_NOT_ON_THE_TITLE } from './foe-notes.js';
import { BOF4_PEOPLE } from './names.js';
import { BOF4_MENUS_ID, BOF4_PLACES, type Bof4Place } from './places.js';
import type { Bof4Raw } from './raw.js';
import { bof4Over, BOF4_STEPS } from './story.js';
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
}
/** The surest first. */
const WAYS: readonly Bof4Way[] = ['chest', 'bag', 'hidden', 'shop', 'fish', 'foe'];
const said = (how: Bof4Way, price: number): string => ({ chest: 'in a chest', bag: 'in a bag', hidden: 'hidden', shop: `for ${price} zenny in a shop`, fish: 'for fish, from a trader', foe: 'left by an enemy' })[how];

export interface Bof4ThingFacts {
    readonly words: string;
    readonly wearers: readonly string[];
    readonly price: number;
}

export const bof4Had = ({ list, item }: Pick<Bof4ThingId, 'list' | 'item'>): Condition => {
    const index = list * BOF4_HAD_PER_LIST + item;
    return { bit: { set: BOF4_HAD_SET, index: index >> 3, mask: 1 << (index & 7) } };
};
/** The game's own marks, and what is held or worn now: what somebody comes with, or puts on in the shop, has no mark yet. */
export function bof4EverHad({ had, held, party }: Pick<Bof4Raw, 'had' | 'held' | 'party'>): number[] {
    const all = [...had];
    const worn = party.flatMap(({ weapon, armor, other }) => [weapon, armor, other].map((item, i) => ({ list: i + 1, item })));
    for (const { list, item } of [...held, ...worn]) {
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

/** By the end of this step the player has met everybody of the party. Who can wear a thing is told from then on, and words that name one of them: any sooner would name somebody. */
const EVERYBODY_MET = 'back_to_ludia';
/** Whom the player is, some of the time, and who that is isn't told. */
const THE_OTHER: string = BOF4_PEOPLE[6];
const COMPANIONS = BOF4_PEOPLE.length - 1;
/** Whom the game begins with. */
const THE_FIRST: string = BOF4_PEOPLE[1];
const isNamed = (words: string, who: string): boolean => new RegExp(`\\b${who}\\b`, 'i').test(words);

const placeOf = (file: string): Bof4Place | undefined => BOF4_PLACES.find(p => p.files.includes(file));

/** What is told of a thing from some time in the story on. */
interface Told {
    readonly turn: number;
    /** That time has come. */
    readonly from: Condition;
    readonly facts: Pick<CollectibleEntry, 'where' | 'needs' | 'reward'>;
}
/** The way that comes first in the story, and where that is one a player can only hope for, the first sure one after it. */
function placesOf(ways: readonly Bof4WayTo[], price: number): Told[] {
    const known = ways.flatMap(way => {
        const [place, from, turn] = [placeOf(way.at), bof4BeenOn(way.at), bof4TurnOf(way.at)];
        return place && from && turn !== undefined ? [{ way, place, from, turn }] : [];
    }).sort((a, b) => a.turn - b.turn || WAYS.indexOf(a.way.how) - WAYS.indexOf(b.way.how));
    const [first] = known;
    const sure = first?.way.how === 'foe' ? known.find(({ way }) => way.how !== 'foe') : undefined;
    return [first, sure].flatMap(told => {
        if (!told) return [];
        const { way: { how }, place, from, turn } = told;
        const elsewhere = ways.some(w => placeOf(w.at) !== place) ? '. Elsewhere too' : '';
        return [{ turn, from, facts: { where: `${place.name}, ${said(how, price)}${elsewhere}` } }];
    });
}
/** What names somebody: who can wear it, and the game's words where they do. Words that name the other traveller are never told. */
function namesOf({ words, wearers }: Bof4ThingFacts, isHeldBack: boolean): Told[] {
    const known = wearers.filter(who => who !== THE_OTHER);
    const facts = {
        ...(isHeldBack && !isNamed(words, THE_OTHER) ? { reward: words } : {}),
        ...(known.length === 0 || known.length === COMPANIONS ? {} : { needs: known.map(who => [who]) }),
    };
    return Object.keys(facts).length === 0 ? [] : [{ turn: BOF4_STEPS.findIndex(step => step.id === `step_${EVERYBODY_MET}`), from: bof4Over(EVERYBODY_MET), facts }];
}

/** A row for each time, of which one is there: each has all that was told by then. */
function entriesOf(thing: Bof4ThingId, thingFacts: Bof4ThingFacts, ways: readonly Bof4WayTo[]): CollectibleEntry[] {
    const { words, price } = thingFacts;
    const isHeldBack = BOF4_PEOPLE.some(who => who !== THE_FIRST && isNamed(words, who));
    const entry: CollectibleEntry = {
        id: thing.id, name: thing.name, icon: thing.id, locationName: BOF4_LIST_TITLES[thing.kind], collectedBy: bof4Had(thing), ...(words === '' || isHeldBack ? {} : { reward: words }),
    };
    const told = [...placesOf(ways, price), ...namesOf(thingFacts, isHeldBack)].sort((a, b) => a.turn - b.turn);
    if (told.length === 0) return [entry];
    const notFrom = (i: number): Condition[] => told.slice(i).map(({ from }): Condition => ({ not: from }));
    const rows = told.map(({ from }, i): CollectibleEntry => ({
        ...told.slice(0, i + 1).reduce((all, { facts }) => ({ ...all, ...facts }), entry),
        id: `${thing.id}_${i + 1}`, when: { all: [BOF4_NOT_ON_THE_TITLE, from, ...notFrom(i + 1)] },
    }));
    /* nothing is known on the title, where it is the row that tells least */
    return [{ ...entry, when: { any: [{ at: BOF4_MENUS_ID }, { all: notFrom(0) }] } }, ...rows];
}

export function bof4ThingList(factsOf: (thing: Bof4ThingId) => Bof4ThingFacts, ways: readonly Bof4WayTo[]): AssetOutput[] {
    const entries = BOF4_THINGS.flatMap(thing => entriesOf(thing, factsOf(thing), ways.filter(w => w.list === thing.list && w.item === thing.item)));
    return [{ kind: 'notes', id: BOF4_THINGS_ASSET, json: JSON.stringify({ [KEY]: entries }) }];
}
