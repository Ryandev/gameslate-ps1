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
/** The counts kept for each level, by what they count. */
export const spyro1Count = (what: 'treasure' | 'dragons' | 'eggs', { id }: Spyro1Level): string => `${what}_${id}`;
export const spyro1Most = (count: string): string => `${count}_most`;
/** The bits of what is taken, 32 bytes for each level. */
export const SPYRO1_TAKEN = 'taken';
