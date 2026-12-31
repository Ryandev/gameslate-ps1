import { guardNotNull, type CatalogueCounter, type CollectibleSet, type Condition } from '@mabelguide/sdk';
import { SUIKODEN2_JOINED } from './addresses.js';
import { SUIKODEN2_HERO, SUIKODEN2_PEOPLE } from './people.js';
import { SUIKODEN2_JOINED_SET, SUIKODEN2_MET_SET } from './places.js';
import { SUIKODEN2_RECRUITS } from './recruits.js';

/*
 * The 108 Stars of Destiny: who has joined, by the game's own mark. Somebody the player hasn't had with them has no name
 * here yet, for who joins, and that they do, is the story. Who can join now is on Missions (recruits.ts).
 */
export const SUIKODEN2_STARS = 108;
export const SUIKODEN2_STARS_COUNTER: CatalogueCounter = { id: 'stars', label: 'Stars of Destiny', max: SUIKODEN2_STARS };

const bit = (set: string, index: number, mask: number): Condition => ({ bit: { set, index, mask } });
const joined = (who: number): Condition => bit(SUIKODEN2_JOINED_SET, who, SUIKODEN2_JOINED.here);
const not = (condition: Condition): Condition => ({ not: condition });

/** Places of the list that one of two takes, and the two that three beasts share: who has a row, and when. */
const [VALERIA, KASUMI, RIDLEY, BORIS, ABIZBOAH, FEATHER, SIGFRIED] = [12, 73, 117, 122, 49, 50, 72];
const INSTEAD: ReadonlyMap<number, Condition> = new Map([
    [VALERIA, not(joined(KASUMI))], [KASUMI, joined(KASUMI)],
    [RIDLEY, not(joined(BORIS))], [BORIS, joined(BORIS)],
    [ABIZBOAH, joined(ABIZBOAH)],
    [FEATHER, { any: [joined(FEATHER), not({ all: [joined(ABIZBOAH), joined(SIGFRIED)] })] }],
    [SIGFRIED, { any: [joined(SIGFRIED), not(joined(ABIZBOAH))] }],
]);
const [LAST_WHO_FIGHTS, FIRST_WHO_DOESNT, LAST_STAR] = [72, 85, 121];
export const SUIKODEN2_STAR_PEOPLE: readonly number[] = SUIKODEN2_PEOPLE.flatMap((_, who) =>
    ((who >= 1 && who <= LAST_WHO_FIGHTS) || (who >= FIRST_WHO_DOESNT && who <= LAST_STAR) || INSTEAD.has(who) ? [who] : []));

/** Where the story itself brings somebody in, or somebody comes with one of recruits.ts; the others are there. */
const COMES_AT: readonly [string, readonly number[]][] = [
    ['Kyaro', [18]], ['The Mercenary Fortress', [28, 91, 98]], ['Toto', [85]], ['The Unicorn Woods', [26, 52]], ['Muse', [22]], ['Coronet', [19, 20, 21]],
    ['South Window', [2, 3, 35, 95]], ['Radat', [89]], ['Greenhill', [15, 55, 101]], ['Two River', [54, 88, 117]], ['Gregminster', [5, 12, 73]], ['Rockaxe', [32, 33]],
    ['Tinto', [34, 36, 45, 58, 59, 60, 93, 120]], ['Your headquarters, as the story goes', [53, 87, 92, 118, 122]], ['A war battle', [121]],
    ['The Kobold Village', [8]], ['Highway Village', [10]], ['Kuskus’s harbor', [100]], ['The Muse-Greenhill Checkpoint', [42]], ['Rokkaku Hamlet', [63]],
];
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const WHERE: ReadonlyMap<number, string> = new Map([
    ...COMES_AT.flatMap(([where, people]) => people.map((who): [number, string] => [who, where])),
    ...SUIKODEN2_RECRUITS.map(({ who, spot }): [number, string] => [who, capital(spot)]),
]);
function placeOfJoining(who: number): string {
    const where = WHERE.get(who);
    guardNotNull(where, `no place for person ${who}`);
    return where;
}

export const SUIKODEN2_STARS_SET: CollectibleSet = {
    id: 'stars_of_destiny',
    title: 'Stars of Destiny',
    noun: 'Star of Destiny',
    counter: SUIKODEN2_STARS_COUNTER.id,
    entries: SUIKODEN2_STAR_PEOPLE.map(who => {
        const when = INSTEAD.get(who);
        return {
            id: `star_${who}`, name: SUIKODEN2_PEOPLE[who] ?? '', ...(who === SUIKODEN2_HERO ? {} : { where: placeOfJoining(who) }),
            ...(when ? { when } : {}), collectedBy: joined(who), revealWhen: bit(SUIKODEN2_MET_SET, who, 1),
        };
    }),
};
/** A Star whose name is a word here: "Max HP" says nobody joins. */
export const SUIKODEN2_NAMED_ANYWAY: readonly string[] = ['Max'];
