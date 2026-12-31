/*
 * The levels, in the order of the game's lists, with the game's own number for each: tens for its chapter, ones for the level in it, 0
 * its home. Names and how many orbs a level has are written here as facts; everything else of a level is read from the player's disc.
 */
export type Spyro2Kind = 'home' | 'level' | 'boss' | 'speedway' | 'park';
export interface Spyro2Level {
    readonly number: number;
    /** Where it is in each of the game's lists. */
    readonly at: number;
    readonly id: string;
    readonly name: string;
    readonly home: string;
    readonly kind: Spyro2Kind;
    readonly orbs: number;
    readonly hasTalisman: boolean;
}
type Row = readonly [number: number, name: string, kind: Spyro2Kind, orbs: number, hasTalisman?: boolean];
const HOMES: readonly (readonly [Row, ...Row[]])[] = [
    [
        [10, 'Summer Forest', 'home', 4],
        [11, 'Glimmer', 'level', 3, true],
        [12, 'Idol Springs', 'level', 2, true],
        [13, 'Colossus', 'level', 3, true],
        [21, 'Hurricos', 'level', 3, true],
        [22, 'Aquaria Towers', 'level', 3, true],
        [23, 'Sunny Beach', 'level', 3, true],
        [25, 'Ocean Speedway', 'speedway', 1],
        [26, 'Crush’s Dungeon', 'boss', 0],
    ],
    [
        [30, 'Autumn Plains', 'home', 2],
        [31, 'Skelos Badlands', 'level', 3, true],
        [32, 'Crystal Glacier', 'level', 2, true],
        [33, 'Breeze Harbor', 'level', 2, true],
        [34, 'Zephyr', 'level', 4, true],
        [35, 'Metro Speedway', 'speedway', 1],
        [41, 'Scorch', 'level', 2, true],
        [42, 'Shady Oasis', 'level', 2, true],
        [43, 'Magma Cone', 'level', 3, true],
        [44, 'Fracture Hills', 'level', 3, true],
        [45, 'Icy Speedway', 'speedway', 1],
        [46, 'Gulp’s Overlook', 'boss', 0],
    ],
    [
        [50, 'Winter Tundra', 'home', 3],
        [51, 'Mystic Marsh', 'level', 3],
        [52, 'Cloud Temples', 'level', 3],
        [55, 'Canyon Speedway', 'speedway', 1],
        [61, 'Robotica Farms', 'level', 3],
        [62, 'Metropolis', 'level', 4],
        [65, 'Dragon Shores', 'park', 0],
        [66, 'Ripto’s Arena', 'boss', 0],
    ],
];
const idOf = (name: string): string => name.toLowerCase().replace(/’/g, '').replace(/ /g, '_');

export const SPYRO2_PLACES: readonly Spyro2Level[] = HOMES.flatMap(rows => rows.map(row => [rows[0][1], row] as const)).map(
    ([home, [number, name, kind, orbs, hasTalisman = false]], at): Spyro2Level => ({ number, at, id: idOf(name), name, home, kind, orbs, hasTalisman }),
);
/** The title, all before a game is chosen, and the story told between levels. */
export const SPYRO2_MENUS_ID = 'menus';

const byNumber = new Map(SPYRO2_PLACES.map(place => [place.number, place]));
const byId = new Map(SPYRO2_PLACES.map(place => [place.id, place]));
export const spyro2Level = (number: number): Spyro2Level | undefined => byNumber.get(number);
export const spyro2Place = (id: string): Spyro2Level | undefined => byId.get(id);

export const spyro2Visited = ({ id }: Spyro2Level): string => `visited_${id}`;
/** A level that has gems has this much of them, a speedway for its targets. */
export const SPYRO2_GEMS_A_LEVEL = 400;
export const spyro2HasGems = ({ kind }: Spyro2Level): boolean => kind !== 'boss' && kind !== 'park';
/** The counts kept for each level, by what they count. */
export const spyro2Count = (what: 'gems' | 'orbs' | 'talisman', { id }: Spyro2Level): string => `${what}_${id}`;
/** The bits of what is taken, 32 bytes for each level; of the orbs, a byte for each; and what Moneybags is paid for, a byte for each. */
export const [SPYRO2_TAKEN, SPYRO2_ORBS, SPYRO2_PAID] = ['taken', 'orbs_got', 'paid'];

/** What Moneybags sells, by its place in the game's list, with what he asks for it. */
export interface Spyro2Toll {
    readonly gems: number;
    readonly what: string;
}
export const SPYRO2_TOLL_LIST: ReadonlyMap<number, Spyro2Toll> = new Map([
    [0, { gems: 200, what: 'a bridge' }],
    [1, { gems: 100, what: 'a ride in his submarine' }],
    [2, { gems: 200, what: 'the lift' }],
    [3, { gems: 100, what: 'the bridge' }],
    [4, { gems: 500, what: 'a lesson in swimming under water' }],
    [5, { gems: 500, what: 'a lesson in climbing' }],
    [6, { gems: 1000, what: 'a lesson in the headbash' }],
    [7, { gems: 400, what: 'opening the wall' }],
    [10, { gems: 400, what: 'opening the portal' }],
    [11, { gems: 400, what: 'opening the portal' }],
    [12, { gems: 100, what: 'opening the portal' }],
    [18, { gems: 200, what: 'opening the portal' }],
]);
/** The moves he teaches, each by its place in that list. */
export const SPYRO2_MOVES = [
    { id: 'move_swim', label: 'Swim under water', toll: 4, home: 'summer_forest' },
    { id: 'move_climb', label: 'Climb', toll: 5, home: 'autumn_plains' },
    { id: 'move_headbash', label: 'Headbash', toll: 6, home: 'winter_tundra' },
] as const;
