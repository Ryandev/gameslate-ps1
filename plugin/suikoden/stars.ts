import { guardNotNull, type CatalogueCounter, type CollectibleSet, type Condition } from '@mabelguide/sdk';
import { SUIKODEN_JOINED } from './addresses.js';
import { SUIKODEN_PEOPLE, SUIKODEN_STARS } from './names.js';
import { SUIKODEN_JOINED_SET, SUIKODEN_MET_SET } from './places.js';
import { SUIKODEN_RECRUITS } from './recruits.js';

/*
 * The 108 Stars of Destiny: who has joined, by the game's own mark. Somebody the player hasn't had with them has no
 * name here yet, for who joins, and that they do, is the story. Who can join now is on Missions
 * (recruits.ts), where nobody is named.
 */
export const SUIKODEN_STARS_COUNTER: CatalogueCounter = { id: 'stars', label: 'Stars of Destiny', max: SUIKODEN_STARS };

const bit = (set: string, index: number, mask: number): Condition => ({ bit: { set, index, mask } });

/** Where the story itself brings somebody in; the others are in recruits.ts. */
const COMES_AT: readonly [string, readonly number[]][] = [
    ['Kouan', [0, 30, 39, 44, 15]],
    ['Gregminster, at the start', [1, 2, 6, 35]],
    ['Kaku', [3, 17, 32, 38]],
    ['Your headquarters, as the story goes', [4, 12, 31, 7, 23, 26, 79]],
    ['Kirov', [5, 13, 24]],
    ['Pannu Yakuta', [9, 25, 75]],
    ['Your headquarters, on the last evening', [10]],
    ['The Pirates’ Fortress, with their captain', [41, 43]],
    ['The Village of the Kobolds', [14, 21]],
    ['Moravia', [16, 37]],
    ['The Dragon Knights’ Fortress', [19, 29, 77]],
    ['Qlon’s temple', [18]],
    ['Teien', [20, 67]],
    ['Seika', [27]],
    ['Scarleticia', [28]],
    ['Neclord’s Castle', [33, 63]],
    ['Antei', [34, 45]],
    ['The Village of the Elves', [36]],
    ['The Secret Factory', [40, 78]],
    ['The Northern Checkpoint', [42, 83]],
    ['The roadside, after a battle', [48, 49]],
    ['Home, in Gregminster', [8]],
];
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const WHERE: ReadonlyMap<number, string> = new Map([
    ...COMES_AT.flatMap(([where, people]) => people.map((who): [number, string] => [who, where])),
    ...SUIKODEN_RECRUITS.map(({ who, spot }): [number, string] => [who, capital(spot)]),
]);
function placeOfJoining(who: number): string {
    const where = WHERE.get(who);
    guardNotNull(where, `no place for person ${who}`);
    return where;
}

export const SUIKODEN_STARS_SET: CollectibleSet = {
    id: 'stars_of_destiny',
    title: 'Stars of Destiny',
    noun: 'Star of Destiny',
    counter: SUIKODEN_STARS_COUNTER.id,
    entries: SUIKODEN_PEOPLE.slice(0, SUIKODEN_STARS).map((name, who) => ({
        id: `star_${who}`,
        name,
        where: placeOfJoining(who),
        collectedBy: { all: [bit(SUIKODEN_JOINED_SET, who, SUIKODEN_JOINED.here), { not: bit(SUIKODEN_JOINED_SET, who, SUIKODEN_JOINED.gone) }] },
        revealWhen: bit(SUIKODEN_MET_SET, who, 1),
    })),
};

/**
 * Stars whose names are ordinary words here, or on a thing whose name is shown only while it is held: "Max HP", the
 * castle's "Window Setting"s, a letter that names who wrote it, the temple that is called Qlon. None says that somebody joins.
 */
export const SUIKODEN_NAMED_ANYWAY: readonly string[] = ['Max', 'Window', 'Mathiu', 'Qlon'];
