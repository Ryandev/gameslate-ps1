import { RE2_ITEMS, RE2_PAPERS } from './items.js';

/* What the things are called, and what kind each is: the Map's pins and the Inventory both ask here. */

/** Before a thing's id: how many of it are in the item box. */
export const RE2_BOX = 'box-';

export type Re2ThingKind = 'supplies' | 'weapons' | 'keys' | 'files';

/** The game's own names where its number's isn't one, so that a direction, a pin and the game's screen say the same. */
const WHOLE: Readonly<Record<string, string>> = {
    'handgun-leon': 'Handgun', 'handgun-claire': 'Handgun', 'colt-saa': 'Colt S.A.A.', 'c4-explosive': 'Plastic Bomb', 'c4-detonator': 'Bomb and Detonator', 'mo-disk': 'MO Disk', 'g-virus': 'G-Virus',
    'grenade-launcher-flame': 'Grenade Launcher (Flame)', 'grenade-launcher-acid': 'Grenade Launcher (Acid)',
    'mixed-herb-green-green': 'Mixed Herbs (G+G)', 'mixed-herb-green-red': 'Mixed Herbs (G+R)', 'mixed-herb-green-blue': 'Mixed Herbs (G+B)',
    'mixed-herb-green-green-green': 'Mixed Herbs (G+G+G)', 'mixed-herb-green-green-blue': 'Mixed Herbs (G+G+B)', 'mixed-herb-green-red-blue': 'Mixed Herbs (G+R+B)',
    'jaguar-stone-left': 'Blue Stone (left half)', 'jaguar-stone-right': 'Blue Stone (right half)', 'joint-plug-blue': 'Joint S Plug', 'joint-plug-red': 'Joint N Plug',
    'red-key-card': 'Red Card Key', 'blue-key-card': 'Blue Card Key', 'umbrella-key-card': 'Lab Card Key', 'weapons-locker-key': 'Weapon Box Key', 'vaccine-base': 'Base Vaccine', 'fuel-tank': 'Fuel',
};
export const re2ThingLabel = (id: string): string => WHOLE[id] ?? id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

/** By the game's numbers: weapons, then what loads them, the ribbon, parts and healing, then what the story needs. */
const LAST_WEAPON = 18;
const LAST_SUPPLY = 46;
const SMALL_KEY = 31;
/** Numbers past the last thing carried are papers to read, kept apart from the bag. */
const FIRST_FILE = 100;

export function re2KindOf(item: number): Re2ThingKind {
    if (item >= FIRST_FILE) return 'files';
    if (item <= LAST_WEAPON) return 'weapons';
    return item <= LAST_SUPPLY && item !== SMALL_KEY ? 'supplies' : 'keys';
}

/** What heals has a kind of its own on the Map: it is looked for when bullets aren't. */
export type Re2PinCategory = Re2ThingKind | 'healing';
export const re2PinCategoryOf = (item: number): Re2PinCategory => (/herb|spray/.test(RE2_ITEMS.get(item) ?? '') ? 'healing' : re2KindOf(item));

/** What tells nothing of the story is named whatever is carried: every weapon, and all that loads, heals or saves. */
export const RE2_NAMED_ANYWAY: readonly string[] = [...RE2_ITEMS].filter(([item]) => re2KindOf(item) !== 'keys').map(([, id]) => re2ThingLabel(id));

/** What a number is called on a pin. */
export const re2ItemLabel = (item: number): string => {
    const id = RE2_ITEMS.get(item);
    return id === undefined ? (RE2_PAPERS.get(item) ?? 'File') : re2ThingLabel(id);
};
