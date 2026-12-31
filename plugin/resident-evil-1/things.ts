import { RE1_AREA_MAPS, RE1_ITEMS, RE1_PAPERS } from './items.js';

/* What the things are called, and what kind each is: the Map's pins and the Inventory both ask here. */

export type Re1ThingKind = 'weapons' | 'supplies' | 'healing' | 'keys' | 'files';

/** Where the words of the id aren't the name. */
const WHOLE: Readonly<Record<string, string>> = {
    'mixed-herb-green-red': 'Mixed Herbs (G+R)', 'mixed-herb-green-green': 'Mixed Herbs (G+G)', 'mixed-herb-green-blue': 'Mixed Herbs (G+B)', 'mixed-herb-green-red-blue': 'Mixed Herbs (G+R+B)',
    'mixed-herb-green-green-green': 'Mixed Herbs (G+G+G)', 'mixed-herb-green-green-blue': 'Mixed Herbs (G+G+B)',
    'first-aid-spray': 'First Aid Spray', 'umb-no-2': 'UMB No. 2', 'umb-no-4': 'UMB No. 4', 'umb-no-7': 'UMB No. 7', 'umb-no-13': 'UMB No. 13', 'np-003': 'NP-003', 'yellow-6': 'Yellow-6', 'v-jolt': 'V-Jolt',
    'hex-crank': 'Hex. Crank', 'mo-disk': 'MO Disk', 'com-radio': 'Com. Radio',
};
export const re1ThingLabel = (id: string): string => WHOLE[id] ?? id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

/** What a number is called on a pin. */
export const re1ItemLabel = (item: number): string => {
    const id = RE1_ITEMS.get(item);
    return id === undefined ? (RE1_PAPERS.get(item) ?? RE1_AREA_MAPS.get(item) ?? 'Something') : re1ThingLabel(id);
};

const WEAPONS = /^(combat-knife|beretta|shotgun|colt-python|flamethrower|bazooka|rocket-launcher)$/;
const SUPPLIES = /^(clip|shells|ink-ribbon|fuel)$|-rounds$/;
const HEALING = /^(first-aid-spray|serum)$|herb/;
export function re1KindOf(item: number): Re1ThingKind {
    const id = RE1_ITEMS.get(item);
    if (id === undefined) return 'files';
    if (WEAPONS.test(id)) return 'weapons';
    if (SUPPLIES.test(id)) return 'supplies';
    return HEALING.test(id) ? 'healing' : 'keys';
}

/** What a player has without a square for it: the game keeps it by a mark of the story, and the picture its record names is another thing's. */
export const RE1_NEVER_IN_A_SQUARE: readonly string[] = ['lockpick', 'com-radio'];

/** What there is only one of has no number: the game keeps 0 for some of them. */
export const re1IsSingle = (item: number): boolean => re1KindOf(item) === 'keys' || RE1_ITEMS.get(item) === 'combat-knife';

/** What is had from the start, and water, whose name tells nothing. */
const TELLS_NOTHING = ['combat-knife', 'beretta', 'water'];
/** Whether a thing's name waits until it is had: a key's, a story thing's, a weapon's and what is only for it. */
export const re1Waits = (item: number, id: string): boolean => {
    if (TELLS_NOTHING.includes(id)) return false;
    const kind = re1KindOf(item);
    return kind === 'keys' || kind === 'weapons' || /^(shells|fuel)$|-rounds$/.test(id);
};

/** A name that is part of a longer one is told with it: whoever has the longer one has read both. */
const WITHIN: Readonly<Record<string, readonly string[]>> = { shotgun: ['broken-shotgun'], emblem: ['gold-emblem'] };
export const RE1_WITHIN_ANOTHER: readonly string[] = Object.keys(WITHIN).map(re1ThingLabel);
export const re1NamedBy = (id: string): readonly string[] => [id, ...(WITHIN[id] ?? [])];
