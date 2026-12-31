import type { Condition } from '@mabelguide/sdk';
import type { Ff8Ware } from './archive.js';
import { FF8_ITEMS } from './names.js';
import { ff8FieldLocation } from './places.js';
import { FF8_TOWNS_SHUT } from './steps.js';
import { ff8Before } from './world-ways.js';

/*
 * The shops on the Map. What each sells is read off the player's disc as the Maps are built; which town is open when
 * is the story's, for an item's own "Show on map".
 */
/** From this number a script opens the menu that makes weapons. */
const FIRST_JUNK_SHOP = 32;
const NAMED: Readonly<Record<number, string>> = { 0: 'Pet shop', 17: 'Pet shop', 18: 'Book shop' };
/** The app's limit for a pin's line. */
const LONGEST = 600;

export const ff8ShopPinId = (field: number, key: string): string => `shop_f${field}_${key}`;
export const ff8ShopName = (shop: number): string => (shop >= FIRST_JUNK_SHOP ? 'Junk shop' : (NAMED[shop] ?? 'Shop'));

const listOf = (wares: readonly Ff8Ware[]): string => wares.flatMap(w => FF8_ITEMS[w.item] ?? []).join(', ');
function wordsFor(shop: number, wares: readonly Ff8Ware[]): string {
    if (shop >= FIRST_JUNK_SHOP) return 'Makes better weapons out of parts you find.';
    const [plain, familiar] = [listOf(wares.filter(w => !w.isFamiliar)), listOf(wares.filter(w => w.isFamiliar))];
    return `${plain === '' ? '' : `${plain}.`}${familiar === '' ? '' : `${plain === '' ? '' : ' '}With Familiar: ${familiar}.`}`;
}
/** One mark for a counter, whatever number of shops it opens. */
export function ff8ShopWords(shops: readonly number[], sold: readonly (readonly Ff8Ware[])[]): { readonly label: string; readonly context: string } {
    const names = [...new Set(shops.map(ff8ShopName))];
    const [name = 'Shop'] = names;
    const said = shops.map(shop => { const words = wordsFor(shop, sold[shop] ?? []); return names.length > 1 ? `${ff8ShopName(shop)}: ${words}` : words; }).filter((w, i, all) => all.indexOf(w) === i);
    const context = said.join(' ');
    return { label: names.length > 1 ? 'Shops' : name, context: context.length > LONGEST ? `${context.slice(0, LONGEST - 1).replace(/,[^,]*$/, '')}…` : context };
}

interface Stall {
    readonly field: number;
    readonly key: string;
    readonly from: number;
    readonly until: number;
}
const [EXAM_CAR, HOME_MOVES, TOWNS, FH, ESTHAR] = [40, 483, 290, 640, 2000];
/** A counter that sells the common things, and the pet shop, by when the story lets the party in. The first open is shown. */
const STALLS: readonly Stall[] = [
    { field: 431, key: 'line_4', from: ESTHAR, until: FF8_TOWNS_SHUT },
    { field: 615, key: 'other_6', from: FH, until: ESTHAR },
    { field: 922, key: 'line_1', from: TOWNS, until: HOME_MOVES },
    { field: 127, key: 'other_12', from: EXAM_CAR, until: TOWNS },
];
const PET_STALLS: readonly Stall[] = [
    { field: 431, key: 'line_4', from: ESTHAR, until: FF8_TOWNS_SHUT },
    { field: 919, key: 'line_1', from: TOWNS, until: ESTHAR },
];
const LATER_STALLS = STALLS.slice(0, 1);
const pinsFor = (stalls: readonly Stall[]): { locationId: string; pinId: string; when: Condition }[] =>
    stalls.map(({ field, key, from, until }) => ({ locationId: ff8FieldLocation(field), pinId: ff8ShopPinId(field, key), when: { all: [{ counter: 'story', gte: from }, ff8Before(until)] } }));
export const FF8_SHOP_PINS = { towns: pinsFor(STALLS), pets: pinsFor(PET_STALLS), later: pinsFor(LATER_STALLS) } as const;
export type Ff8SoldBy = keyof typeof FF8_SHOP_PINS;
