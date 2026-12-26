/*
 * Everything Alucard can carry besides the key gear (SOTN-47): each hand item of `g_EquipDefs`
 * and each worn piece of `g_AccessoryDefs` (DRA.BIN), by its index in `g_Status.equipHandCount`
 * or `equipBodyCount`, its name as the Equip screen writes it, and the list it's shown in, from
 * the def's `itemCategory` (`ItemCategory`) or `equipType` (head, body, cloak, accessory). The
 * empty entries ("Empty hand" and each worn kind's "----") and the key gear (`SOTN_KEY_GEAR`,
 * its own grid) are left out. Item names may be committed (data-licensing.md); the
 * disc-gated test in `equipment.test.ts` holds each row against the player's DRA.BIN, and the
 * pictures are cut from it on the PC (`icons.ts`).
 */

export type SotnBagGroup =
    | 'weapon'
    | 'shield'
    | 'usable'
    | 'food'
    | 'thrown'
    | 'head'
    | 'armor'
    | 'cloak'
    | 'accessory';

export interface SotnBagItem {
    readonly label: string;
    readonly kind: 'hand' | 'body';
    /** index in `equipHandCount` (hand) or `equipBodyCount` (body) */
    readonly tableIndex: number;
    readonly group: SotnBagGroup;
    /** its item, in `inventory` while he owns one: a slot of its list */
    readonly id: string;
    /** the counter holding how many are owned, held and worn ones counted: its slot's ×N */
    readonly countId: string;
    readonly iconId: string;
}

type Row = readonly [tableIndex: number, label: string, group: SotnBagGroup];

const HAND_ROWS: readonly Row[] = [
    [1, 'Monster vial 1', 'thrown'],
    [2, 'Monster vial 2', 'thrown'],
    [3, 'Monster vial 3', 'thrown'],
    [5, 'Leather shield', 'shield'],
    [6, 'Knight shield', 'shield'],
    [7, 'Iron shield', 'shield'],
    [8, 'AxeLord shield', 'shield'],
    [9, 'Herald shield', 'shield'],
    [10, 'Dark shield', 'shield'],
    [11, 'Goddess shield', 'shield'],
    [12, 'Shaman shield', 'shield'],
    [13, 'Medusa shield', 'shield'],
    [14, 'Skull shield', 'shield'],
    [15, 'Fire shield', 'shield'],
    [17, 'Sword of Dawn', 'weapon'],
    [18, 'Basilard', 'weapon'],
    [19, 'Short sword', 'weapon'],
    [20, 'Combat knife', 'weapon'],
    [21, 'Nunchaku', 'weapon'],
    [22, 'Were Bane', 'weapon'],
    [23, 'Rapier', 'weapon'],
    [24, 'Karma Coin', 'thrown'],
    [25, 'Magic Missile', 'thrown'],
    [26, 'Red Rust', 'weapon'],
    [27, 'Takemitsu', 'weapon'],
    [28, 'Shotel', 'weapon'],
    [29, 'Orange', 'food'],
    [30, 'Apple', 'food'],
    [31, 'Banana', 'food'],
    [32, 'Grapes', 'food'],
    [33, 'Strawberry', 'food'],
    [34, 'Pineapple', 'food'],
    [35, 'Peanuts', 'food'],
    [36, 'Toadstool', 'food'],
    [37, 'Shiitake', 'food'],
    [38, 'Cheesecake', 'food'],
    [39, 'Shortcake', 'food'],
    [40, 'Tart', 'food'],
    [41, 'Parfait', 'food'],
    [42, 'Pudding', 'food'],
    [43, 'Ice cream', 'food'],
    [44, 'Frankfurter', 'food'],
    [45, 'Hamburger', 'food'],
    [46, 'Pizza', 'food'],
    [47, 'Cheese', 'food'],
    [48, 'Ham and eggs', 'food'],
    [49, 'Omelette', 'food'],
    [50, 'Morning set', 'food'],
    [51, 'Lunch A', 'food'],
    [52, 'Lunch B', 'food'],
    [53, 'Curry rice', 'food'],
    [54, 'Gyros plate', 'food'],
    [55, 'Spaghetti', 'food'],
    [56, 'Grape juice', 'food'],
    [57, 'Barley tea', 'food'],
    [58, 'Green tea', 'food'],
    [59, 'Natou', 'food'],
    [60, 'Ramen', 'food'],
    [61, 'Miso soup', 'food'],
    [62, 'Sushi', 'food'],
    [63, 'Pork bun', 'food'],
    [64, 'Red bean bun', 'food'],
    [65, 'Chinese bun', 'food'],
    [66, 'Dim Sum set', 'food'],
    [67, 'Pot roast', 'food'],
    [68, 'Sirloin', 'food'],
    [69, 'Turkey', 'food'],
    [70, 'Meal ticket', 'food'],
    [71, 'Neutron bomb', 'thrown'],
    [72, 'Power of Sire', 'thrown'],
    [73, 'Pentagram', 'thrown'],
    [74, 'Bat Pentagram', 'thrown'],
    [75, 'Shuriken', 'thrown'],
    [76, 'Cross shuriken', 'thrown'],
    [77, 'Buffalo star', 'thrown'],
    [78, 'Flame star', 'thrown'],
    [79, 'TNT', 'thrown'],
    [80, 'Bwaka knife', 'thrown'],
    [81, 'Boomerang', 'thrown'],
    [82, 'Javelin', 'thrown'],
    [83, 'Tyrfing', 'weapon'],
    [84, 'Namakura', 'weapon'],
    [85, 'Knuckle duster', 'weapon'],
    [86, 'Gladius', 'weapon'],
    [87, 'Scimitar', 'weapon'],
    [88, 'Cutlass', 'weapon'],
    [89, 'Saber', 'weapon'],
    [90, 'Falchion', 'weapon'],
    [91, 'Broadsword', 'weapon'],
    [92, 'Bekatowa', 'weapon'],
    [93, 'Damascus sword', 'weapon'],
    [94, 'Hunter sword', 'weapon'],
    [95, 'Estoc', 'weapon'],
    [96, 'Bastard sword', 'weapon'],
    [97, 'Jewel knuckles', 'weapon'],
    [98, 'Claymore', 'weapon'],
    [99, 'Talwar', 'weapon'],
    [100, 'Katana', 'weapon'],
    [101, 'Flamberge', 'weapon'],
    [102, 'Iron Fist', 'weapon'],
    [103, 'Zwei hander', 'weapon'],
    [104, 'Sword of Hador', 'weapon'],
    [105, 'Luminus', 'weapon'],
    [106, 'Harper', 'weapon'],
    [107, 'Obsidian sword', 'weapon'],
    [108, 'Gram', 'weapon'],
    [109, 'Jewel sword', 'weapon'],
    [110, 'Mormegil', 'weapon'],
    [111, 'Firebrand', 'weapon'],
    [112, 'Thunderbrand', 'weapon'],
    [113, 'Icebrand', 'weapon'],
    [114, 'Stone sword', 'weapon'],
    [115, 'Holy sword', 'weapon'],
    [116, 'Terminus Est', 'weapon'],
    [117, 'Marsil', 'weapon'],
    [118, 'Dark Blade', 'weapon'],
    [119, 'Heaven sword', 'weapon'],
    [120, 'Fist of Tulkas', 'weapon'],
    [121, 'Gurthang', 'weapon'],
    [122, 'Mourneblade', 'weapon'],
    [124, 'Mablung Sword', 'weapon'],
    [125, 'Badelaire', 'weapon'],
    [126, 'Sword Familiar', 'weapon'],
    [127, 'Great Sword', 'weapon'],
    [128, 'Mace', 'weapon'],
    [129, 'Morningstar', 'weapon'],
    [130, 'Holy rod', 'weapon'],
    [131, 'Star flail', 'weapon'],
    [132, 'Moon rod', 'weapon'],
    [133, 'Chakram', 'weapon'],
    [134, 'Fire boomerang', 'thrown'],
    [135, 'Iron ball', 'thrown'],
    [136, 'Holbein dagger', 'weapon'],
    [137, 'Blue knuckles', 'weapon'],
    [138, 'Dynamite', 'thrown'],
    [139, 'Osafune katana', 'weapon'],
    [140, 'Masamune', 'weapon'],
    [141, 'Muramasa', 'weapon'],
    [142, 'Heart Refresh', 'usable'],
    [143, 'Runesword', 'weapon'],
    [144, 'Antivenom', 'usable'],
    [145, 'Uncurse', 'usable'],
    [146, 'Life apple', 'usable'],
    [147, 'Hammer', 'usable'],
    [148, 'Str. potion', 'usable'],
    [149, 'Luck potion', 'usable'],
    [150, 'Smart potion', 'usable'],
    [151, 'Attack potion', 'usable'],
    [152, 'Shield potion', 'usable'],
    [153, 'Resist fire', 'usable'],
    [154, 'Resist thunder', 'usable'],
    [155, 'Resist ice', 'usable'],
    [156, 'Resist stone', 'usable'],
    [157, 'Resist holy', 'usable'],
    [158, 'Resist dark', 'usable'],
    [159, 'Potion', 'usable'],
    [160, 'High potion', 'usable'],
    [161, 'Elixir', 'usable'],
    [162, 'Manna prism', 'usable'],
    [163, 'Vorpal blade', 'weapon'],
    [164, 'Crissaegrim', 'weapon'],
    [165, 'Yasutsuna', 'weapon'],
    [166, 'Library card', 'usable'],
    [167, 'Alucart shield', 'shield'],
    [168, 'Alucart sword', 'weapon'],
];

const BODY_ROWS: readonly Row[] = [
    [1, 'Cloth tunic', 'armor'],
    [2, 'Hide cuirass', 'armor'],
    [3, 'Bronze cuirass', 'armor'],
    [4, 'Iron cuirass', 'armor'],
    [5, 'Steel cuirass', 'armor'],
    [6, 'Silver plate', 'armor'],
    [7, 'Gold plate', 'armor'],
    [8, 'Platinum mail', 'armor'],
    [9, 'Diamond plate', 'armor'],
    [10, 'Fire mail', 'armor'],
    [11, 'Lightning mail', 'armor'],
    [12, 'Ice mail', 'armor'],
    [13, 'Mirror cuirass', 'armor'],
    [16, 'Dark armor', 'armor'],
    [17, 'Healing mail', 'armor'],
    [18, 'Holy mail', 'armor'],
    [19, 'Walk armor', 'armor'],
    [20, 'Brilliant mail', 'armor'],
    [21, 'Mojo mail', 'armor'],
    [22, 'Fury plate', 'armor'],
    [23, 'Dracula tunic', 'armor'],
    [24, "God's Garb", 'armor'],
    [25, 'Axe Lord armor', 'armor'],
    [27, 'Sunglasses', 'head'],
    [28, 'Ballroom mask', 'head'],
    [29, 'Bandanna', 'head'],
    [30, 'Felt hat', 'head'],
    [31, 'Velvet hat', 'head'],
    [32, 'Goggles', 'head'],
    [33, 'Leather hat', 'head'],
    [35, 'Steel helm', 'head'],
    [36, 'Stone mask', 'head'],
    [37, 'Circlet', 'head'],
    [38, 'Gold circlet', 'head'],
    [39, 'Ruby circlet', 'head'],
    [40, 'Opal circlet', 'head'],
    [41, 'Topaz circlet', 'head'],
    [42, 'Beryl circlet', 'head'],
    [43, 'Cat-eye circl.', 'head'],
    [44, 'Coral circlet', 'head'],
    [46, 'Silver crown', 'head'],
    [47, 'Wizard hat', 'head'],
    [49, 'Cloth cape', 'cloak'],
    [50, 'Reverse cloak', 'cloak'],
    [51, 'Elven cloak', 'cloak'],
    [52, 'Crystal cloak', 'cloak'],
    [53, 'Royal cloak', 'cloak'],
    [54, 'Blood cloak', 'cloak'],
    [55, "Joseph's cloak", 'cloak'],
    [58, 'Moonstone', 'accessory'],
    [59, 'Sunstone', 'accessory'],
    [60, 'Bloodstone', 'accessory'],
    [61, 'Staurolite', 'accessory'],
    [62, 'Ring of Pales', 'accessory'],
    [63, 'Zircon', 'accessory'],
    [64, 'Aquamarine', 'accessory'],
    [65, 'Turquoise', 'accessory'],
    [66, 'Onyx', 'accessory'],
    [67, 'Garnet', 'accessory'],
    [68, 'Opal', 'accessory'],
    [69, 'Diamond', 'accessory'],
    [70, 'Lapis lazuli', 'accessory'],
    [71, 'Ring of Ares', 'accessory'],
    [74, 'Ring of Varda', 'accessory'],
    [75, 'Ring of Arcana', 'accessory'],
    [76, 'Mystic pendant', 'accessory'],
    [77, 'Heart broach', 'accessory'],
    [78, 'Necklace of J', 'accessory'],
    [79, 'Gauntlet', 'accessory'],
    [80, 'Ankh of Life', 'accessory'],
    [81, 'Ring of Feanor', 'accessory'],
    [82, 'Medal', 'accessory'],
    [83, 'Talisman', 'accessory'],
    [84, 'Duplicator', 'accessory'],
    [85, "King's stone", 'accessory'],
    [86, 'Covenant stone', 'accessory'],
    [87, 'Nauglamir', 'accessory'],
    [88, 'Secret boots', 'accessory'],
    [89, 'Alucart mail', 'armor'],
];

const slug = (label: string): string =>
    label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

const toItem =
    (kind: 'hand' | 'body') =>
    ([tableIndex, label, group]: Row): SotnBagItem => ({
        label,
        kind,
        tableIndex,
        group,
        id: `piece_${slug(label)}`,
        countId: `held_${slug(label)}`,
        iconId: `sotn_equip_${kind}_${tableIndex}`,
    });

export const SOTN_BAG_ITEMS: readonly SotnBagItem[] = [
    ...HAND_ROWS.map(toItem('hand')),
    ...BODY_ROWS.map(toItem('body')),
];

/** each list of the bag, in the order the Equip screen's lists come */
export const SOTN_BAG_GRIDS: readonly { readonly group: SotnBagGroup; readonly title: string }[] = [
    { group: 'weapon', title: 'Weapons' },
    { group: 'shield', title: 'Shields' },
    { group: 'usable', title: 'Potions & Usable Items' },
    { group: 'food', title: 'Food' },
    { group: 'thrown', title: 'Thrown Items & Bombs' },
    { group: 'head', title: 'Helmets & Hats' },
    { group: 'armor', title: 'Armor' },
    { group: 'cloak', title: 'Cloaks' },
    { group: 'accessory', title: 'Accessories' },
];

/** the hand items whose `itemCategory` is `ITEM_TWOHAND`: equipped, one fills both hands */
export const SOTN_TWO_HANDED: ReadonlySet<number> = new Set([
    17, 21, 26, 27, 84, 95, 98, 100, 101, 103, 107, 127, 139, 140, 141, 165,
]);

/** how many of hand item `id` the two hands hold: a two-handed weapon in both is one */
export function handsHolding(id: number, left: number, right: number): number {
    const held = (left === id ? 1 : 0) + (right === id ? 1 : 0);
    return held === 2 && SOTN_TWO_HANDED.has(id) ? 1 : held;
}

/** the counter holding how many of a key gear piece are owned (SOTN-47) */
export const keyGearCountId = (gearId: string): string => `held_${gearId}`;

/** how many of a piece the player owns, held or worn counted (`equipOwned`, hand items first) */
export function ownedCount(
    equipOwned: readonly number[],
    handItemCount: number,
    piece: { readonly kind: 'hand' | 'body'; readonly tableIndex: number },
): number {
    const at = piece.kind === 'hand' ? piece.tableIndex : handItemCount + piece.tableIndex;
    const n = equipOwned[at];
    if (n === undefined) throw new RangeError(`no owned count read for ${piece.kind} item ${piece.tableIndex}`);
    return n;
}

