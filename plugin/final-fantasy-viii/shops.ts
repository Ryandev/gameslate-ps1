import { guard, type Condition } from '@mabelguide/sdk';
import type { Ff8Ware } from './archive.js';
import { FF8_ITEMS } from './names.js';
import { ff8FieldLocation } from './places.js';
import { FF8_STEPS, type Ff8Step } from './steps.js';
import { ff8Before } from './world-ways.js';

/*
 * The shops on the Map. What each sells is read off the player's disc as the Maps are built; which town is open when
 * is the story's, for an item's own "Show on map".
 */
/** From this number a script opens the menu that makes weapons. */
const FIRST_JUNK_SHOP = 32;
const NAMED: Readonly<Record<number, string>> = { 0: 'Pet shop', 17: 'Pet shop', 18: 'Book shop', 19: 'Medicine shop' };
/** The app's limit for a pin's line. */
const LONGEST = 600;

export const ff8ShopPinId = (field: number, key: string, shop: number): string => `shop_f${field}_${key}_${shop}`;
export const ff8ShopName = (shop: number): string => (shop >= FIRST_JUNK_SHOP ? 'Junk shop' : (NAMED[shop] ?? 'Shop'));

const listOf = (wares: readonly Ff8Ware[]): string => wares.flatMap(w => FF8_ITEMS[w.item] ?? []).join(', ');
/** One mark a shop, though one counter may open several: each has its own list. */
export function ff8ShopWords(shop: number, wares: readonly Ff8Ware[]): { readonly label: string; readonly context: string } {
    const label = ff8ShopName(shop);
    if (shop >= FIRST_JUNK_SHOP) return { label, context: 'Makes better weapons out of parts you find.' };
    const [plain, familiar] = [listOf(wares.filter(w => !w.isFamiliar)), listOf(wares.filter(w => w.isFamiliar))];
    const context = [...(plain === '' ? [] : [`${plain}.`]), ...(familiar === '' ? [] : [`With Familiar: ${familiar}.`])].join(' ');
    guard(context.length <= LONGEST, () => `shop ${shop}’s list has ${context.length} letters, more than a card shows`);
    return { label, context };
}

type StepId = Ff8Step['id'];
interface Stall {
    readonly field: number;
    readonly key: string;
    readonly shop: number;
    /** The steps in which the party can walk in: in any other they are shut in somewhere, far away, or it isn't known. */
    readonly steps: readonly StepId[];
}
const LAND: readonly StepId[] = ['step_balamb_hotel', 'step_trabia', 'step_orphanage_sea', 'step_house', 'step_bedside', 'step_white_ship', 'step_fh_again'];
const CITY: readonly StepId[] = ['step_lunar_gate', 'step_odine', 'step_memorial', 'step_flowers', 'step_flowers_back', 'step_president', 'step_everything', 'step_ram'];
const inCity = (shop: number): Stall => ({ field: 431, key: 'line_4', shop, steps: CITY });
const TIMBER_DAY: readonly StepId[] = ['step_timber_screen', 'step_tv_station'];
const IN_TOWNS: readonly Stall[] = [
    { field: 615, key: 'other_6', shop: 6, steps: ['step_fh_mayor', 'step_band', ...LAND] },
    { field: 742, key: 'line_1', shop: 4, steps: ['step_find_house', 'step_tomb', 'step_general'] },
    { field: 922, key: 'line_1', shop: 3, steps: TIMBER_DAY },
    { field: 127, key: 'other_12', shop: 1, steps: ['step_results', 'step_train'] },
];
const TIMBER_PETS: Stall = { field: 919, key: 'line_1', shop: 0, steps: [...TIMBER_DAY, 'step_tomb', ...LAND] };
/** Where each kind of thing is sold: the first that is open is shown. In the city one shop has what heals and another the ammo and the fuel. */
const STALLS = {
    towns: [inCity(19), ...IN_TOWNS], supplies: [inCity(8), ...IN_TOWNS],
    pets: [inCity(17), TIMBER_PETS], timberPets: [TIMBER_PETS], laterPets: [inCity(17)],
    later: [inCity(8)], laterBest: [inCity(19)], laterBooks: [inCity(18)],
} satisfies Record<string, readonly Stall[]>;

/** The count of the story while any of the steps is next, those that follow each other as one stretch. */
function whileIn(steps: readonly StepId[]): Condition {
    const spans: { from: number; until: number }[] = [];
    FF8_STEPS.forEach(({ id, until }, i) => {
        const [from, last] = [FF8_STEPS[i - 1]?.until ?? 0, spans.at(-1)];
        if (!steps.includes(id)) return;
        if (last?.until === from) last.until = until;
        else spans.push({ from, until });
    });
    const conditions = spans.map(({ from, until }): Condition => ({ all: [{ counter: 'story', gte: from }, ff8Before(until)] }));
    const [only] = conditions;
    guard(only !== undefined, 'a shop that is never open');
    return conditions.length === 1 ? only : { any: conditions };
}
const pinsFor = (stalls: readonly Stall[]): { locationId: string; pinId: string; when: Condition }[] =>
    stalls.map(({ field, key, shop, steps }) => ({ locationId: ff8FieldLocation(field), pinId: ff8ShopPinId(field, key, shop), when: whileIn(steps) }));
export type Ff8SoldBy = keyof typeof STALLS;
export const FF8_SHOP_PINS: Readonly<Record<Ff8SoldBy, ReturnType<typeof pinsFor>>> = {
    towns: pinsFor(STALLS.towns), supplies: pinsFor(STALLS.supplies), pets: pinsFor(STALLS.pets), timberPets: pinsFor(STALLS.timberPets),
    laterPets: pinsFor(STALLS.laterPets), later: pinsFor(STALLS.later), laterBest: pinsFor(STALLS.laterBest), laterBooks: pinsFor(STALLS.laterBooks),
};
