/*
 * What each number in a slot is, in the order of the program's own list of names and checked against its own words on each. Not here: 0, for
 * an empty slot, the numbers it has no thing for, and one it calls a dummy. Where the list has one name for several numbers they have one
 * here too, unless its words on each tell them apart. The numbers from 176 on are the names some things have once they have been looked at.
 * The README's Verification names those seen on the status screen. 20 is a second mine thrower, whose own name nothing but the list has: it is called what it is.
 */
const inOrder = (first: number, names: readonly string[]): [number, string][] => names.map((name, i) => [first + i, name]);
const same = (from: number, to: number, name: string): [number, string][] => inOrder(from, Array.from({ length: to - from + 1 }, () => name));

export const RE3_ITEMS: ReadonlyMap<number, string> = new Map([
    ...inOrder(1, ['knife', 'mercs-handgun', 'handgun', 'shotgun', 'magnum']),
    ...same(6, 9, 'grenade-launcher'),
    ...inOrder(10, ['rocket-launcher', 'gatling-gun', 'mine-thrower', 'eagle']),
    ...same(14, 15, 'assault-rifle'),
    ...inOrder(16, ['western-custom', 'sigpro-enhanced', 'm92f-enhanced', 'benelli-m3s-enhanced', 'mine-thrower', 'handgun-bullets', 'magnum-bullets', 'shotgun-shells', 'grenade-rounds', 'flame-rounds', 'acid-rounds', 'freeze-rounds', 'mine-thrower-rounds', 'assault-rifle-bullets', 'handgun-bullets-enhanced', 'shotgun-shells-enhanced', 'first-aid-spray', 'green-herb', 'blue-herb', 'red-herb']),
    ...inOrder(36, ['mixed-herb-green-green', 'mixed-herb-green-blue', 'mixed-herb-green-red', 'mixed-herb-green-green-green', 'mixed-herb-green-green-blue', 'mixed-herb-green-red-blue']),
    ...inOrder(42, ['first-aid-box', 'crank']),
    [47, 'stars-card'],
    ...inOrder(49, ['battery', 'fire-hook', 'power-cable', 'fuse']),
    ...inOrder(54, ['oil-additive', 'card-case', 'stars-card', 'machine-oil', 'mixed-oil']),
    ...inOrder(60, ['wrench', 'iron-pipe']),
    ...inOrder(63, ['fire-hose', 'tape-recorder', 'lighter-oil', 'empty-lighter', 'lighter', 'green-gem', 'blue-gem', 'amber-ball', 'obsidian-ball', 'crystal-ball']),
    ...inOrder(76, ['gold-gear', 'silver-gear', 'chronos-gear', 'bronze-book', 'bronze-compass', 'vaccine-medium', 'vaccine-base']),
    [85, 'vaccine'],
    ...inOrder(88, ['medium-base', 'eagle-parts-a', 'eagle-parts-b', 'm37-parts-a', 'm37-parts-b']),
    ...inOrder(94, ['chronos-chain', 'rusted-crank', 'card-key', 'gun-powder-a', 'gun-powder-b', 'gun-powder-c', 'gun-powder-aa', 'gun-powder-bb', 'gun-powder-ac', 'gun-powder-bc', 'gun-powder-cc', 'gun-powder-aaa', 'gun-powder-aab', 'gun-powder-bba', 'gun-powder-bbb', 'gun-powder-ccc', 'infinite-bullets', 'water-sample', 'system-disk']),
    ...inOrder(114, ['lockpick', 'warehouse-key', 'sickroom-key', 'emblem-key']),
    ...inOrder(119, ['clock-tower-key-bezel', 'clock-tower-key-winder', 'chronos-key']),
    ...inOrder(123, ['park-main-gate-key', 'park-graveyard-key', 'park-rear-gate-key']),
    ...inOrder(126, ['facility-key', 'coded-facility-key', 'boutique-key', 'ink-ribbon', 'reloading-tool', 'game-inst-a', 'game-inst-b']),
    [176, 'backdoor-key'],
    ...inOrder(178, ['stars-key', 'empty-lighter', 'sapphire', 'emerald', 'rusted-hex-crank']),
    [184, 'graveyard-key'],
    ...inOrder(187, ['book-of-wisdom', 'future-compass', 'square-crank', 'bezel-key', 'winder-key', 'main-gate-key', 'rear-gate-key']),
]);

/** The numbers past those are papers to read. The names are ours, for what each is and nothing it tells. */
export const RE3_PAPERS: ReadonlyMap<number, string> = new Map([
    [134, 'Memo left in the trailer'],
    [135, 'Diary of a hired soldier'],
    [136, 'Order form'],
    [137, 'Report of a wounded officer'],
    [138, 'Memo in the darkroom'],
    [139, 'Leaflet about the city'],
    [140, 'Notes of a newspaper writer'],
    [141, 'Orders for getting out'],
    [142, 'Notebook of a hired soldier'],
    [143, 'Postcard of three clocks'],
    [144, 'Report from the hidden room'],
    [145, 'Orders from above'],
    [146, 'Diary of the head of the hospital'],
    [147, 'Diary of the head of the factory'],
    [148, 'Rules for the water check'],
    [149, 'Notes on mending the train'],
    [150, 'Fax from the gun shop'],
    [151, 'Rules for the storeroom'],
    [152, 'How to use the synthesizer'],
    [153, 'Fax in the hidden room'],
    [154, 'How to use the power units'],
    [155, 'Photo from the narrow passage'],
    [156, 'Photo from the newspaper’s hall'],
    [157, 'Photo from the newspaper’s office'],
    [158, 'Photo from the park’s office'],
    [159, 'Photo from the hospital'],
    [160, 'Postcard from the bar'],
    [162, 'File on a big machine'],
]);
/** And these are the maps, each of a whole area. */
export const RE3_AREA_MAPS: ReadonlyMap<number, string> = new Map([
    [164, 'Map of Uptown'],
    [165, 'Map of Downtown'],
    [166, 'Map of the Clock Tower'],
    [167, 'Map of the Park'],
    [168, 'Map of the Dead Factory'],
    [169, 'Map of the Police Station'],
    [170, 'Map of the Hospital'],
]);
