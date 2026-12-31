import type { Condition } from '@mabelguide/sdk';
import { ff7FieldLocation } from './places.js';

/*
 * The places a thing can be had at, in the order the story comes to them, for an item's card (FF7-35). A place is
 * told only from the story number it is reached at. The names are ours or the game's own names of towns.
 */
export interface Ff7ItemPlace {
    /** "In Kalm", as a line says it. */
    readonly at: string;
    readonly name: string;
    readonly from: number;
    /** Out of reach from this number on, for good or for most of the game: nothing there is worth pointing at. */
    readonly until?: number;
    /** While this holds one can be there all the same. */
    readonly unless?: Condition;
    readonly fields: readonly (readonly [first: number, last: number])[];
}

const place = (at: string, name: string, from: number, fields: Ff7ItemPlace['fields'], until?: number, unless?: Condition): Ff7ItemPlace => ({
    at: `${at} ${name}`,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    from,
    fields,
    ...(until === undefined ? {} : { until }),
    ...(unless === undefined ? {} : { unless }),
});

/** Midgar's gates shut behind the party. */
const MIDGAR_LEFT = 335;
/** The gate to Sector 5 can be opened again with the key from Bone Village, and the way goes on to Wall Market. */
const WITH_THE_KEY: Condition = { has: 'key_29' };
const RAID = 1601;
/** The cave's last fight leaves this number, and from it on the door says that only Bugenhagen can open it, who no longer stands there. */
const GI_CAVE_LEFT = 514;
const GI_CAVE = [546, 550] as const;
/** What lies there can still be taken on the way out of it. */
const IN_THE_GI_CAVE: Condition = { any: Array.from({ length: GI_CAVE[1] - GI_CAVE[0] + 1 }, (_, i) => ({ at: ff7FieldLocation(GI_CAVE[0] + i) })) };
/** From this number on the ladder at the foot of the cliff takes nobody up: what is said there changes, and the climb is no longer asked for. */
const CLIFF_CLIMBED = 999;

export const FF7_ITEM_PLACES: readonly Ff7ItemPlace[] = [
    place('in', 'the first reactor', 1, [[116, 125]], 33),
    place('in', 'Midgar’s Sector 8', 33, [[133, 137]], 48),
    place('on', 'the last train', 48, [[138, 142]], 117),
    place('in', 'the Sector 7 slums', 63, [[148, 157]], 236),
    place('in', 'the train tunnel and the pipes above Sector 4', 117, [[161, 169]], 140),
    place('in', 'the fifth reactor', 117, [[126, 132]], 140),
    place('in', 'the Sector 5 slums', 158, [[170, 190]], MIDGAR_LEFT, WITH_THE_KEY),
    place('in', 'the park of Sector 6', 176, [[191, 194]], MIDGAR_LEFT, WITH_THE_KEY),
    place('in', 'Wall Market', 188, [[195, 205]], MIDGAR_LEFT, WITH_THE_KEY),
    place('in', 'Don Corneo’s mansion', 191, [[206, 211]], MIDGAR_LEFT),
    place('in', 'the sewers', 206, [[212, 213]], MIDGAR_LEFT),
    place('in', 'the train graveyard', 212, [[144, 145]], MIDGAR_LEFT),
    place('in', 'the Shinra building', 257, [[227, 269]], MIDGAR_LEFT),
    place('in', 'Kalm', 335, [[328, 342]]),
    place('at', 'the Chocobo Farm', 385, [[343, 346]]),
    place('in', 'the Mythril Mine', 385, [[349, 352]]),
    place('at', 'Fort Condor', 387, [[353, 358]]),
    place('in', 'the village below Junon', 387, [[428, 435]]),
    place('in', 'Junon', 400, [[359, 404]]),
    place('on', 'the cargo ship', 409, [[436, 440]], 422),
    place('in', 'Costa del Sol', 415, [[441, 449]]),
    place('on', 'Mt. Corel', 422, [[458, 470]]),
    place('in', 'North Corel', 427, [[450, 455]]),
    place('at', 'the Gold Saucer', 436, [[484, 513]]),
    place('in', 'Corel Prison', 446, [[471, 482]]),
    place('in', 'Gongaga', 469, [[514, 524]]),
    place('in', 'Cosmo Canyon', 469, [[525, 545]]),
    place('in', 'the Cave of the Gi', 502, [GI_CAVE], GI_CAVE_LEFT, IN_THE_GI_CAVE),
    place('in', 'Nibelheim', 523, [[270, 296]]),
    place('in', 'the Shinra mansion', 523, [[297, 310]]),
    place('on', 'Mt. Nibel', 523, [[311, 321]]),
    place('in', 'Rocket Town', 535, [[551, 568]]),
    place('in', 'the weapon seller’s house near Gongaga', 566, [[79, 79]]),
    place('in', 'Wutai', 566, [[575, 591]]),
    place('on', 'Da-chao, above Wutai', 566, [[592, 599]]),
    place('in', 'the Temple of the Ancients', 604, [[600, 616]], 641),
    place('in', 'Bone Village', 641, [[617, 617]]),
    place('in', 'the Sleeping Forest', 652, [[618, 619]]),
    place('near', 'the Forgotten Capital', 652, [[625, 627], [630, 646]]),
    place('in', 'the cave behind the Forgotten Capital', 677, [[628, 629]]),
    place('in', 'Icicle Inn', 677, [[650, 657]]),
    place('on', 'the Great Glacier', 677, [[658, 684]]),
    place('on', 'Gaea’s Cliff', 677, [[689, 699]], CLIFF_CLIMBED),
    place('in', 'the Whirlwind Maze', 677, [[700, 711]], 1000),
    place('in', 'Mideel', 1033, [[712, 713], [717, 722]], 1120),
    place('in', 'Mideel, or what is left of it', 1250, [[714, 714]]),
    place('at', 'the hermit’s house', 1033, [[80, 80]]),
    place('in', 'the cave of materia near Wutai', 1033, [[82, 82]]),
    place('in', 'the cave of materia near North Corel', 1033, [[83, 83]]),
    place('in', 'the cave of materia near Mideel', 1033, [[84, 84]]),
    place('on', 'the round island', 1033, [[85, 85]]),
    place('in', 'the Underwater Reactor', 1250, [[417, 427]], 1299),
    place('in', 'the sunken plane', 1299, [[88, 91]]),
    place('in', 'the Ancient Forest', 1580, [[620, 624]]),
    place('under', 'Midgar', RAID, [[733, 737]], 1604),
    place('on', 'the way to the great cannon', RAID, [[738, 741]], 1604),
    place('in', 'the Northern Cave', 1604, [[747, 764]]),
];

/** Chests of the Shinra building that open only on the second visit, by the mark each leaves: the first is long over by then. */
export const FF7_SECOND_VISIT: Ff7ItemPlace = { ...place('in', 'the Shinra building, on the second visit', RAID, [], 1604) };

/** What the boy or the seller there has only once the train has come (field 454's script asks for its mark): the race for it begins at this number. */
export const FF7_COREL_LATER: Ff7ItemPlace = { ...place('in', 'North Corel, on a later visit', 1108, []) };

/** By each run's first field, highest first, so the first run that starts at or before a field is the only one that can hold it. */
const RUNS = FF7_ITEM_PLACES.flatMap(where => where.fields.map(([first, last]) => ({ first, last, where }))).sort((a, b) => b.first - a.first);

export function ff7ItemPlaceOf(field: number): Ff7ItemPlace | undefined {
    const run = RUNS.find(({ first }) => first <= field);
    return run && field <= run.last ? run.where : undefined;
}
