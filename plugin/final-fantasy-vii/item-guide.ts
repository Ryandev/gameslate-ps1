import { guardNotNull, type Condition, type ReferenceEntry } from '@mabelguide/sdk';
import { FF7_ITEM } from './addresses.js';
import { ff7Marked } from './find-pins.js';
import { ff7NamedFromStep } from './guide.js';
import { FF7_COREL_LATER, ff7ItemPlaceOf, FF7_SECOND_VISIT, type Ff7ItemPlace } from './item-places.js';
import { FF7_CARRIED, FF7_FOUND, FF7_SHOP_GOODS, FF7_SHOP_LISTS } from './item-sources.js';
import { FF7_ACCESSORY_WORDS, FF7_ARMOUR_WORDS, FF7_ITEM_WORDS, FF7_KEY_WORDS, FF7_MATERIA_WORDS, FF7_WEAPON_WORDS, type Ff7ThingWords } from './notes/item-words.js';
import { ff7FieldLocation } from './places.js';
import { beforeStory, fromStory } from './story.js';
import { FF7_ITEMS } from './things.js';

/*
 * What a tap on a thing in Items says (FF7-35): what it does, where it comes from, and a pin of the Map for one that is still to
 * be had. The first place it can be had at is told at once, for the player holds one. Every later place
 * waits until the story is there, and so does the first when an enemy may have given the thing before it.
 */

/** From here on the shops of disc 1 have other goods, in the game's own scripts. */
const NEW_GOODS_FROM = 1008;
/** The lists of a shop that changes its goods: until then, and from then on. */
const OLD_LISTS: ReadonlySet<number> = new Set([16, 17, 19, 20, 22, 23, 24, 28, 41, 42]);
const NEW_LISTS: ReadonlySet<number> = new Set([51, 52, 54, 55, 57, 58, 59, 60, 61, 62, 63, 64]);
/** The bar at Costa del Sol: the one list of these with no number of its own kind beside it. */
const COSTA_BAR_OLD = 26;
/** Sold at more places than this, a thing is sold nearly everywhere, and a list of towns says less than that. */
const MANY_SHOPS = 5;
/** The Shinra building's chests that open on the second visit (its fields' scripts ask for story 1008). */
const SECOND_VISIT_PINS: ReadonlySet<string> = new Set([...(FF7_FOUND.item_187 ?? []), ...(FF7_FOUND.item_157 ?? []), ...(FF7_FOUND.item_173 ?? []), ...(FF7_FOUND.item_241 ?? [])]);
const LATER_VISITS: ReadonlyMap<string, Ff7ItemPlace> = new Map([
    ...[...SECOND_VISIT_PINS].map(pin => [pin, FF7_SECOND_VISIT] as const),
    ...(FF7_FOUND.materia_72 ?? []).map(pin => [pin, FF7_COREL_LATER] as const),
]);

interface Source {
    readonly how: 'lying' | 'sold';
    readonly place: Ff7ItemPlace;
    readonly from: number;
    readonly pinId: string;
    readonly locationId: string;
    /** It is there now: reached, not shut again, not taken. One object a shop, so its goods share it (`named-conditions.ts`). */
    readonly when: Condition;
}

const FIND_PIN = /^find_f(\d+)_(?:(\d+)_(\d)|p\d+)$/;
const SHOP_PIN = /^shop_f(\d+)_\d+$/;

function placeOf(field: number): Ff7ItemPlace {
    const place = ff7ItemPlaceOf(field);
    guardNotNull(place, `field ${field} is in no place an item can be had at`);
    return place;
}

/** The way there isn't shut: nothing to ask of a place that never is. */
function isOpen({ until, unless }: Ff7ItemPlace): Condition[] {
    if (until === undefined) return [];
    const before: Condition = beforeStory(until);
    return [unless === undefined ? before : { any: [before, unless] }];
}

/** `more`: that it isn't taken, or that a shop still has these goods. */
function thereNow(place: Ff7ItemPlace, from: number, more: readonly Condition[]): Condition {
    const all = [fromStory(from), ...isOpen(place), ...more];
    const [only] = all;
    return all.length === 1 && only ? only : { all };
}

function lying(pinId: string): Source {
    const [, field, index, bit] = FIND_PIN.exec(pinId) ?? [];
    guardNotNull(field, `"${pinId}" is no pin of a thing`);
    const place = LATER_VISITS.get(pinId) ?? placeOf(Number(field));
    const taken = index === undefined ? null : ff7Marked({ index: Number(index), bit: Number(bit) });
    return { how: 'lying', place, from: place.from, pinId, locationId: ff7FieldLocation(Number(field)), when: thereNow(place, place.from, taken ? [{ not: taken }] : []) };
}

const isOld = (list: number): boolean => OLD_LISTS.has(list) || list === COSTA_BAR_OLD;

function sold(pinId: string, list: number): Source {
    const [, field] = SHOP_PIN.exec(pinId) ?? [];
    guardNotNull(field, `"${pinId}" is no pin of a shop`);
    const place = placeOf(Number(field));
    const from = NEW_LISTS.has(list) ? Math.max(place.from, NEW_GOODS_FROM) : place.from;
    return { how: 'sold', place, from, pinId, locationId: ff7FieldLocation(Number(field)), when: thereNow(place, from, isOld(list) ? [beforeStory(NEW_GOODS_FROM)] : []) };
}

/** Every source by its thing: made in one pass, for the app gives a plugin little time to load (LOAD-01). */
const SOURCES = new Map<string, Source[]>();
function addSource(id: string, source: Source): void {
    const known = SOURCES.get(id);
    if (known) known.push(source);
    else SOURCES.set(id, [source]);
}
for (const [id, pins] of Object.entries(FF7_FOUND)) for (const pinId of pins) addSource(id, lying(pinId));
for (const [pinId, lists] of Object.entries(FF7_SHOP_LISTS)) for (const list of lists) {
    const source = sold(pinId, list);
    for (const id of FF7_SHOP_GOODS[list] ?? []) addSource(id, source);
}
for (const sources of SOURCES.values()) sources.sort((a, b) => a.from - b.from);

/** Where a thing lies and is sold, in the story's order. */
export const ff7SourcesOf = (id: string): readonly Source[] => SOURCES.get(id) ?? [];

/** The latest place first: it is the nearest the story has come, and an early one may be shut. What is taken, or out of reach, isn't shown. */
function pinsOf(sources: readonly Source[]): Pick<ReferenceEntry, 'pins'> {
    const pins = [...sources].reverse().map(({ when, pinId, locationId }) => ({ when, pinId, locationId }));
    return pins.length === 0 ? {} : { pins };
}

const WAYS = { lying: 'To pick up', sold: 'On sale' } as const;

function anyOf(conditions: readonly Condition[]): Condition {
    const [only] = conditions;
    return conditions.length === 1 && only ? only : { any: [...conditions] };
}

/** Each other place once, while one is still to be had there: not before it is reached, nor once it is taken or shut. */
function laterRows(sources: readonly Source[], named: Ff7ItemPlace | undefined): NonNullable<ReferenceEntry['rows']> {
    const byPlace = new Map<Ff7ItemPlace, Source[]>();
    for (const source of sources) if (source.place !== named) byPlace.set(source.place, [...(byPlace.get(source.place) ?? []), source]);
    return [...byPlace].map(([place, here]) => {
        const hows = [...new Set(here.map(s => WAYS[s.how]))];
        return { label: place.name, detail: `${hows.join('. ')}.`, revealWhen: anyOf(here.map(s => s.when)) };
    });
}

/** What the card says first of where a thing is from, and the place that line already names. */
function toldFirst(id: string, words: Pick<Ff7ThingWords, 'where' | 'foe'>, first: Source | undefined, isEverywhere: boolean): { line: Pick<ReferenceEntry, 'where' | 'droppedBy'>; named?: Ff7ItemPlace } {
    if (words.where !== undefined || words.foe !== undefined) return { line: { ...(words.where === undefined ? {} : { where: words.where }), ...(words.foe === undefined ? {} : { droppedBy: words.foe }) } };
    if (isEverywhere) return { line: { where: id.startsWith('materia_') ? 'Most shops for materia sell it.' : 'Most shops for items sell it.' } };
    if (FF7_CARRIED.has(id)) return { line: { droppedBy: 'Some enemies carry it.' } };
    guardNotNull(first, `nothing says where ${id} is from`);
    return { line: { where: `${WAYS[first.how]} ${first.place.at}.` }, named: first.place };
}

/** What our words say of later places, each while it is to be had there. */
const toldLater = ({ later = [] }: Pick<Ff7ThingWords, 'later'>): NonNullable<ReferenceEntry['rows']> => later.map(({ field, how, from, place, gone }) => {
    const where = placeOf(field);
    return { label: place ?? where.name, detail: how, revealWhen: thereNow(where, from ?? where.from, gone ? [{ not: ff7Marked(gone) }] : []) };
});

function whereOf(id: string, words: Pick<Ff7ThingWords, 'where' | 'foe' | 'later'>): Pick<ReferenceEntry, 'where' | 'droppedBy' | 'rows' | 'pins'> {
    const all = ff7SourcesOf(id);
    const isEverywhere = new Set(all.filter(s => s.how === 'sold').map(s => s.place)).size > MANY_SHOPS;
    const { line, named } = toldFirst(id, words, all[0], isEverywhere);
    /* what most shops sell needs no list of the places it lies at as well */
    const rows = [...(isEverywhere ? [] : laterRows(all, named)), ...toldLater(words)];
    return { ...line, ...(rows.length === 0 ? {} : { rows }), ...pinsOf(all) };
}

interface WeaponKind {
    readonly what: string;
    readonly first: number;
}
/** Whose each run of weapons is, by the first number of it. */
const WEAPON_KINDS: readonly WeaponKind[] = [
    { what: 'A sword for Cloud.', first: 128 },
    { what: 'Gloves for Tifa.', first: 144 },
    { what: 'A gun or a tool for Barret’s arm.', first: 160 },
    { what: 'A comb or a clip for Red XIII.', first: 176 },
    { what: 'A staff for Aeris.', first: 190 },
    { what: 'A spear for Cid.', first: 201 },
    { what: 'A weapon for Yuffie to throw.', first: 215 },
    { what: 'A megaphone for Cait Sith.', first: 229 },
    { what: 'A gun for Vincent.', first: 242 },
    { what: 'A sword for Sephiroth.', first: 255 },
];

/** What the disc says of a weapon that a player chooses by, by number (`items.disc.test.ts`). */
export const FF7_WEAPON_TRAITS = {
    /** Hits as hard from the back row. */
    far: [160, 161, 164, 166, 167, 168, 170, 172, 174, 175, 185, ...Array.from({ length: 14 }, (_, i) => 215 + i), ...Array.from({ length: 13 }, (_, i) => 242 + i)],
    growsTwice: [135, 136, 152, 153, 156, 168, 169, 182, 183, 196, 197, 206, 207, 221, 222, 226, 234, 235, 247, 248],
    growsThrice: [140, 211],
    noMateria: [138, 155, 171, 185, 199, 209, 224, 237, 250],
    noGrowth: [143, 159, 173, 175, 189, 214, 228, 239, 241, 252, 254, 255],
} as const satisfies Record<string, readonly number[]>;

const TRAIT_WORDS: readonly (readonly [keyof typeof FF7_WEAPON_TRAITS, string])[] = [
    ['far', 'It hits as hard from the back row.'],
    ['growsTwice', 'Materia grows twice as fast in it.'],
    ['growsThrice', 'Materia grows three times as fast in it.'],
    ['noMateria', 'It holds no materia.'],
    ['noGrowth', 'Materia in it doesn’t grow.'],
];

const weaponsWith = (trait: keyof typeof FF7_WEAPON_TRAITS): readonly number[] => FF7_WEAPON_TRAITS[trait];

function weaponWords(number: number): Ff7ThingWords {
    const own = FF7_WEAPON_WORDS[number];
    const kind = WEAPON_KINDS.filter(k => k.first <= number).at(-1);
    guardNotNull(kind, `${number} is no weapon`);
    const traits = TRAIT_WORDS.filter(([trait]) => weaponsWith(trait).includes(number)).map(([, words]) => words);
    return { ...own, does: [kind.what, ...(own?.does ? [own.does] : []), ...traits].join(' ') };
}

/** Our words for a thing by its id in the catalogue; none for a person, and for what the game never gives. */
export function ff7WordsOf(id: string): Ff7ThingWords | undefined {
    const [kind, digits] = id.split('_');
    const number = Number(digits);
    if (kind === 'materia') return FF7_MATERIA_WORDS[number];
    if (kind === 'key') return FF7_KEY_WORDS[number];
    if (kind !== 'item') return undefined;
    if (number >= FF7_ITEM.accessories) return FF7_ACCESSORY_WORDS[number];
    if (number >= FF7_ITEM.armour) return FF7_ARMOUR_WORDS[number];
    return number >= FF7_ITEM.weapons ? weaponWords(number) : FF7_ITEM_WORDS[number];
}

export const FF7_ITEM_GUIDE: ReferenceEntry[] = FF7_ITEMS.flatMap(({ id, label }): ReferenceEntry[] => {
    const words = ff7WordsOf(id);
    if (words === undefined) return [];
    const named = id.startsWith('key_') && label !== 'Mythril' ? ff7NamedFromStep(label) : {};
    return [{ id: `about_${id}`, title: label, item: id, summary: words.does, ...whereOf(id, words), ...named }];
});
