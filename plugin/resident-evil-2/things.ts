import { RE2_ITEMS, RE2_PAPERS } from './items.js';

/* What the things are called, and what kind each is: the Map's pins and the Inventory both ask here. */

/** Before a thing's id: how many of it are in the item box. */
export const RE2_BOX = 'box-';
/** The thing is carried or in the item box. False says it is in neither, which no count says of what isn't there. */
export const re2HaveFlag = (id: string): string => `have_${id}`;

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

/** Carried from the first minute, by one character or the other. */
const STARTED_WITH: readonly string[] = ['knife', 'handgun-leon', 'handgun-claire'];
/** A weapon, what it is made into, and what is only for it: the name of one gives away the others'. */
const GO_TOGETHER: readonly (readonly string[])[] = [
    ['custom-handgun'],
    ['shotgun', 'custom-shotgun', 'shotgun-shells', 'shotgun-parts'],
    ['magnum', 'custom-magnum', 'magnum-bullets', 'magnum-parts'],
    ['grenade-launcher', 'grenade-launcher-flame', 'grenade-launcher-acid', 'grenade-rounds', 'flame-rounds', 'acid-rounds'],
    ['bowgun', 'bowgun-bolts'],
    ['sparkshot', 'sparkshot-rounds'],
    ['submachine-gun', 'submachine-gun-bullets'],
    ['flamethrower', 'fuel-tank'],
];
export const re2WeaponsLot = (id: string): readonly string[] | undefined => GO_TOGETHER.find(ids => ids.includes(id));

/** Whether a thing's name waits. A key's and a story thing's does, and a weapon's with all that is only for it, but for those a character starts with. */
export const re2Waits = (item: number, id: string): boolean => {
    const kind = re2KindOf(item);
    return kind === 'keys' || (kind === 'weapons' ? !STARTED_WITH.includes(id) : re2WeaponsLot(id) !== undefined);
};

/** Named whatever is carried: what a character starts with, and what heals, saves or is for the handgun. */
export const RE2_NAMED_ANYWAY: readonly string[] = [...RE2_ITEMS].filter(([item, id]) => !re2Waits(item, id)).map(([, id]) => re2ThingLabel(id));

/** What a number is called on a pin. */
export const re2ItemLabel = (item: number): string => {
    const id = RE2_ITEMS.get(item);
    return id === undefined ? (RE2_PAPERS.get(item) ?? 'File') : re2ThingLabel(id);
};
