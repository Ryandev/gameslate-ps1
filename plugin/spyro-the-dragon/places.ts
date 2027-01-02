/*
 * The levels, by the game's own number for each: tens for the world, ones for the level in it, 0 its home. The names are
 * written here as facts; everything else of a level is read from the player's disc.
 */
export type Spyro1Kind = 'home' | 'level' | 'boss' | 'flight';
export interface Spyro1Level {
    readonly number: number;
    /** Where it is in each of the game's lists. */
    readonly at: number;
    readonly id: string;
    readonly name: string;
    readonly world: string;
    readonly kind: Spyro1Kind;
}
const WORLDS: readonly (readonly [string, ...string[]])[] = [
    ['Artisans', 'Stone Hill', 'Dark Hollow', 'Town Square', 'Toasty', 'Sunny Flight'],
    ['Peace Keepers', 'Dry Canyon', 'Cliff Town', 'Ice Cavern', 'Doctor Shemp', 'Night Flight'],
    ['Magic Crafters', 'Alpine Ridge', 'High Caves', 'Wizard Peak', 'Blowhard', 'Crystal Flight'],
    ['Beast Makers', 'Terrace Village', 'Misty Bog', 'Tree Tops', 'Metalhead', 'Wild Flight'],
    ['Dream Weavers', 'Dark Passage', 'Lofty Castle', 'Haunted Towers', 'Jacques', 'Icy Flight'],
    ['Gnorc Gnexus', 'Gnorc Cove', 'Twilight Harbor', 'Gnasty Gnorc', 'Gnasty’s Loot'],
];
const LEVELS_A_WORLD = 6;
const [BOSS, FLIGHT] = [4, 5];
const LAST_WORLD = WORLDS.length - 1;

function kindOf(world: number, level: number): Spyro1Kind {
    if (level === 0) return 'home';
    if (world === LAST_WORLD) return level === BOSS - 1 ? 'boss' : 'level';
    return level === BOSS ? 'boss' : level === FLIGHT ? 'flight' : 'level';
}
const idOf = (name: string): string => name.toLowerCase().replace(/’/g, '').replace(/ /g, '_');

export const SPYRO1_PLACES: readonly Spyro1Level[] = WORLDS.flatMap(([home, ...levels], world) =>
    [home, ...levels].map((name, level): Spyro1Level => ({ number: 10 * (world + 1) + level, at: LEVELS_A_WORLD * world + level, id: idOf(name), name, world: home, kind: kindOf(world, level) })),
);
/** The title, and all before a game is chosen. */
export const SPYRO1_MENUS_ID = 'menus';

const byNumber = new Map(SPYRO1_PLACES.map(place => [place.number, place]));
const byId = new Map(SPYRO1_PLACES.map(place => [place.id, place]));
export const spyro1Level = (number: number): Spyro1Level | undefined => byNumber.get(number);
export const spyro1Place = (id: string): Spyro1Level | undefined => byId.get(id);
/** The home of a level's world, by its number. */
export const spyro1Home = (number: number): Spyro1Level | undefined => byNumber.get(number - (number % 10));

export const spyro1Visited = ({ id }: Spyro1Level): string => `visited_${id}`;
/** He is through with the way to it: what else is there to find in it is a side quest. */
export const spyro1Over = ({ id }: Spyro1Level): string => `over_${id}`;
/** Each boss by the game's number for his kind (`actor_type.h`); the first world's is a kind of the dogs' keeper that only his level has. */
export const SPYRO1_BOSS_KINDS: ReadonlyMap<string, number> = new Map([['toasty', 314], ['doctor_shemp', 371], ['blowhard', 495], ['metalhead', 48], ['jacques', 150], ['gnasty_gnorc', 161]]);
/**
 * What a boss's card and picture are filed under. His name alone is his level's too, so it stands on the portal to it: filed by that, his picture would be
 * on the portal before he was ever met.
 */
export const spyro1BossKey = ({ id }: Spyro1Level): string => `boss_${id}`;
/** The thing of a boss's level whose treasure is his: it is marked as taken once he is beaten. */
export const SPYRO1_BOSS_THINGS: ReadonlyMap<string, number> = new Map([['toasty', 51], ['doctor_shemp', 2], ['blowhard', 11], ['metalhead', 34], ['jacques', 42], ['gnasty_gnorc', 0]]);
/**
 * Who stands for him until he is beaten, where that is another thing. The first world's boss is two: the first is hit twice, hands over to the second and
 * stays about unseen; the second lies unseen under the level until then, takes the last hit, and is the one marked (`GuardState`, `AlarmGuardMode`).
 */
export const SPYRO1_BOSS_BEGINS: ReadonlyMap<string, number> = new Map([['toasty', 11]]);
/** What the first of them does from then on: nothing, and he isn't drawn. */
export const SPYRO1_BOSS_HANDED_ON = 98;
/** The levels of each world, its home first, in the game's order. */
export const SPYRO1_WORLDS: readonly (readonly Spyro1Level[])[] = WORLDS.map((_, world) => SPYRO1_PLACES.slice(LEVELS_A_WORLD * world, LEVELS_A_WORLD * (world + 1)));
/** What each world's balloonist wants before he flies on, as he says it himself; the last world has nowhere further. */
interface Asks {
    readonly counter: 'dragons' | 'treasure' | 'eggs';
    readonly gte: number;
    readonly words: string;
}
const ASKS: readonly Asks[] = [
    { counter: 'dragons', gte: 10, words: '10 dragons freed' },
    { counter: 'treasure', gte: 1200, words: '1,200 treasure' },
    { counter: 'eggs', gte: 5, words: '5 eggs' },
    { counter: 'dragons', gte: 50, words: '50 dragons freed' },
    { counter: 'treasure', gte: 6000, words: '6,000 treasure' },
];
export const spyro1WorldAsks = (world: number): Asks | undefined => ASKS[world];
/** Treasure, dragons and eggs of a level, as every guide to the game gives them; `disc.test.ts` holds them against the game's own tables. */
export const SPYRO1_HOLDS: Readonly<Record<string, readonly [treasure: number, dragons?: number, eggs?: number]>> = {
    artisans: [100, 4], stone_hill: [200, 4, 1], dark_hollow: [100, 3], town_square: [200, 4, 1], toasty: [100, 1], sunny_flight: [300],
    peace_keepers: [200, 3, 1], dry_canyon: [400, 4, 1], cliff_town: [400, 3, 1], ice_cavern: [400, 5], doctor_shemp: [300, 1], night_flight: [300],
    magic_crafters: [300, 3, 2], alpine_ridge: [500, 4, 1], high_caves: [500, 3, 2], wizard_peak: [500, 3, 2], blowhard: [400, 1], crystal_flight: [300],
    beast_makers: [300, 2], terrace_village: [400, 2], misty_bog: [500, 4], tree_tops: [500, 3], metalhead: [500, 1], wild_flight: [300],
    dream_weavers: [300, 3], dark_passage: [500, 5], lofty_castle: [400, 3], haunted_towers: [500, 3], jacques: [500, 2], icy_flight: [300],
    gnorc_gnexus: [200, 2], gnorc_cove: [400, 2], twilight_harbor: [400, 2], gnasty_gnorc: [500], gnastys_loot: [2000],
};
/** The levels whose whirlwind home opens the next gate of the last world. */
export const SPYRO1_GATE_LEVELS: readonly string[] = ['gnorc_cove', 'twilight_harbor'];
/** The one level that opens only once everything before it is found. */
export const SPYRO1_LAST_GATE = 'gnastys_loot';
/** The counts kept for each level, by what they count. */
export const spyro1Count = (what: 'treasure' | 'dragons' | 'eggs', { id }: Spyro1Level): string => `${what}_${id}`;
/** He has all there is of it in a level. */
export const spyro1FoundAll = (what: 'treasure' | 'dragons' | 'eggs', { id }: Spyro1Level): string => `all_${what}_${id}`;
export const spyro1Most = (count: string): string => `${count}_most`;
/** The bits of what is taken, 32 bytes for each level. */
export const SPYRO1_TAKEN = 'taken';
