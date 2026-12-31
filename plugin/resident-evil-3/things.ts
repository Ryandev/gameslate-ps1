import { RE3_AREA_MAPS, RE3_ITEMS, RE3_PAPERS } from './items.js';

/* What the things are called, and what kind each is: the Map's pins, the Inventory and the Manual all ask here. */

export type Re3ThingKind = 'weapons' | 'supplies' | 'keys' | 'files';

/** The name the game's own screen has, in full where it is cut short there, and told apart where it has one name for several. A gun with
 * enhanced bullets in it has a name of its own there that no other source gives: it is called the gun it is. */
const WHOLE: Readonly<Record<string, string>> = {
    handgun: 'Hand Gun', 'mercs-handgun': 'Merc’s Handgun', eagle: 'EAGLE 6.0', 'sigpro-enhanced': 'Merc’s Handgun (enhanced)', 'm92f-enhanced': 'Hand Gun (enhanced)', 'benelli-m3s-enhanced': 'Shotgun (enhanced)',
    'handgun-bullets': 'Hand Gun Bullets', 'handgun-bullets-enhanced': 'Hand Gun Bullets E', 'shotgun-shells-enhanced': 'Shotgun Shells E',
    'mixed-herb-green-green': 'Mixed Herb (G+G)', 'mixed-herb-green-blue': 'Mixed Herb (G+B)', 'mixed-herb-green-red': 'Mixed Herb (G+R)',
    'mixed-herb-green-green-green': 'Mixed Herb (G+G+G)', 'mixed-herb-green-green-blue': 'Mixed Herb (G+G+B)', 'mixed-herb-green-red-blue': 'Mixed Herb (G+R+B)',
    'stars-card': 'S.T.A.R.S. Card', 'stars-key': 'S.T.A.R.S. Key', 'empty-lighter': 'Empty Lighter',
    'eagle-parts-a': 'EAGLE Parts A', 'eagle-parts-b': 'EAGLE Parts B', 'm37-parts-a': 'M37 Parts A', 'm37-parts-b': 'M37 Parts B',
    'park-main-gate-key': 'Park Key (main gate)', 'park-graveyard-key': 'Park Key (graveyard)', 'park-rear-gate-key': 'Park Key (rear gate)',
    'clock-tower-key-bezel': 'Clock Tower Key (Bezel)', 'clock-tower-key-winder': 'Clock Tower Key (Winder)', 'coded-facility-key': 'Facility Key (coded)',
    'rusted-hex-crank': 'Rust Hex Crank', 'game-inst-a': 'Game Inst. A', 'game-inst-b': 'Game Inst. B', 'book-of-wisdom': 'Book of Wisdom',
};
const POWDER = /^gun-powder-([abc]+)$/;
export const re3ThingLabel = (id: string): string => {
    const powder = POWDER.exec(id)?.[1];
    if (powder !== undefined) return `Gun Powder ${powder.toUpperCase()}`;
    return WHOLE[id] ?? id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
};

/** By the game's numbers. */
const LAST_WEAPON = 20;
const FIRST_PAPER = 134;
const LAST_PAPER = 170;
const SUPPLIES: readonly (readonly [from: number, to: number])[] = [[21, 42], [89, 92], [97, 110], [129, 130]];

export function re3KindOf(item: number): Re3ThingKind {
    if (item >= FIRST_PAPER && item <= LAST_PAPER) return 'files';
    if (item <= LAST_WEAPON) return 'weapons';
    return SUPPLIES.some(([from, to]) => item >= from && item <= to) ? 'supplies' : 'keys';
}

/** What heals has a kind of its own on the Map: it is looked for when bullets aren't. */
export type Re3PinCategory = Re3ThingKind | 'healing';
export const re3PinCategoryOf = (item: number): Re3PinCategory => (/herb|first-aid/.test(RE3_ITEMS.get(item) ?? '') ? 'healing' : re3KindOf(item));

/** In the bag from the first minute. */
const STARTED_WITH: readonly string[] = ['handgun', 'reloading-tool', 'game-inst-a', 'game-inst-b', 'knife'];
/** A weapon, what it is made of, and what is only for it: the name of one gives away the others'. */
const GO_TOGETHER: readonly (readonly string[])[] = [
    ['mercs-handgun', 'sigpro-enhanced'],
    ['m92f-enhanced', 'handgun-bullets-enhanced'],
    ['shotgun', 'benelli-m3s-enhanced', 'shotgun-shells', 'shotgun-shells-enhanced'],
    ['magnum', 'magnum-bullets'],
    ['grenade-launcher', 'grenade-rounds', 'flame-rounds', 'acid-rounds', 'freeze-rounds'],
    ['mine-thrower', 'mine-thrower-rounds'],
    ['eagle', 'eagle-parts-a', 'eagle-parts-b'],
    ['western-custom', 'm37-parts-a', 'm37-parts-b'],
    ['assault-rifle', 'assault-rifle-bullets'],
];
export const re3WeaponsLot = (id: string): readonly string[] | undefined => GO_TOGETHER.find(ids => ids.includes(id));

/** Whether a thing's name waits until it is carried or a step names it: a key's, a story thing's, and a weapon's with all that is only for it. */
export const re3Waits = (item: number, id: string): boolean => {
    if (STARTED_WITH.includes(id)) return false;
    const kind = re3KindOf(item);
    return kind === 'keys' || kind === 'weapons' || re3WeaponsLot(id) !== undefined;
};

/** Named whatever is carried: what a new game has, what heals, saves or is for the first gun, and the powders its own manual is about. */
export const RE3_NAMED_ANYWAY: readonly string[] = [...new Set([...RE3_ITEMS].filter(([item, id]) => !re3Waits(item, id)).map(([, id]) => re3ThingLabel(id)))];

/** Names that are part of a longer one, and are told with it (`manual.ts`). */
export const RE3_WITHIN_ANOTHER: readonly string[] = ['Lighter', 'Crank', 'Vaccine', 'Facility Key'];

/** What a number is called on a pin. */
export const re3ItemLabel = (item: number): string => {
    const id = RE3_ITEMS.get(item);
    return id === undefined ? (RE3_PAPERS.get(item) ?? RE3_AREA_MAPS.get(item) ?? 'File') : re3ThingLabel(id);
};
