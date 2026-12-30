import type { Catalogue, CatalogueMission, Condition } from '@mabelguide/sdk';
import { FF9_KEY_ITEM_NAMES } from './names.js';
import { FF9_MARKS_SET, ff9FieldLocation } from './places.js';
import { FF9_WORLDS } from './world-times.js';

/*
 * What the story never asks for, and what in the save says it is done. A mark is a byte and a bit of the save's
 * marks, as the disc's scripts set it; what is given, and where, is what they say too.
 */
interface Pin {
    readonly field: number;
    readonly entry: number;
    /** Where the same thing lies from a later point of the story, when the first place is gone. */
    readonly later?: { readonly from: number; readonly field: number; readonly entry: number };
}
interface Side {
    /** Never changes once released. */
    readonly id: string;
    readonly title: string;
    readonly section: string;
    readonly where: string;
    readonly needs?: string;
    readonly reward?: string;
    readonly detail: string;
    readonly done: Condition;
    /** The story's count from which it can be done, so may be told. */
    readonly from: number;
    /** From this count on there is no way back to it. */
    readonly lostFrom?: number;
    readonly pin?: Pin;
}

const fromStory = (gte: number): Condition => ({ counter: 'storyProgress', gte });
const mark = (index: number, mask: number): Condition => ({ bit: { set: FF9_MARKS_SET, index, mask } });
const keyItem = (name: string): string => `key_${FF9_KEY_ITEM_NAMES.lastIndexOf(name)}`;

/* when each can first be done, by the story's count */
const FOREST_CROSSED = 2600;
const LINDBLUM = 3180;
const BURMECIA = 3800;
const TRENO = 4400;
const OUTER_CONTINENT = 5990;
const MAGE_VILLAGE = 6207;
const MADAIN_SARI = 6600;
const DISC_3 = 7010;
const LINDBLUM_AGAIN = 8800;
const SHIP = 9400;
const AIRSHIP = 10100;
const IPSEN = 10400;
const LAST_DISC = 11100;
const MEMORIA = 11200;
/** The World Map's roads to many places are shut from here on. */
const ROADS_SHUT = 11090;

/* Queen Stella keeps a bit for each coin she has, and whoever holds one has found it */
const STELLA = 355;
const COINS = 'Coins for the Queen';
interface Coin {
    readonly name: string;
    readonly where: string;
    readonly detail: string;
    readonly from: number;
    readonly pin?: Side['pin'];
}
const LOOK_ABOUT = 'Walk about until a mark shows over Zidane’s head.';
const COIN_PLACES: readonly Coin[] = [
    { name: 'Aries', where: 'Dali, the windmill', detail: 'Look about on the ground floor.', from: FOREST_CROSSED },
    { name: 'Taurus', where: 'Treno, the slums', detail: LOOK_ABOUT, from: TRENO },
    { name: 'Gemini', where: 'Treno, the gate', detail: 'Throw coins into the water by the gate, more than once.', from: TRENO },
    { name: 'Cancer', where: 'Burmecia, the suburb', detail: LOOK_ABOUT, from: BURMECIA, pin: { field: 751, entry: 13 } },
    { name: 'Leo', where: 'Alexandria Castle, the Neptune statue', detail: 'It is still there later in the story.', from: DISC_3, pin: { field: 1817, entry: 8, later: { from: LINDBLUM_AGAIN, field: 2400, entry: 8 } } },
    { name: 'Virgo', where: 'Black Mage Village, the inn', detail: LOOK_ABOUT, from: MAGE_VILLAGE },
    { name: 'Libra', where: 'Madain Sari, the open area', detail: LOOK_ABOUT, from: MADAIN_SARI },
    { name: 'Scorpio', where: 'Quan’s Dwelling, the cave', detail: LOOK_ABOUT, from: TRENO },
    { name: 'Sagittarius', where: 'Lindblum, the shopping area', detail: 'It is there once the town is being built up again.', from: LINDBLUM_AGAIN, pin: { field: 2105, entry: 7 } },
    { name: 'Capricorn', where: 'Daguerreo, the entrance', detail: LOOK_ABOUT, from: SHIP },
    { name: 'Aquarius', where: 'Ipsen’s Castle, the hall', detail: LOOK_ABOUT, from: IPSEN, pin: { field: 2502, entry: 12 } },
    { name: 'Pisces', where: 'The Invincible, the core', detail: 'Once the ship is yours.', from: LAST_DISC, pin: { field: 2753, entry: 17 } },
    { name: 'Ophiuchus', where: 'Quan’s Dwelling, the cave', detail: 'Only after the other twelve are with the Queen. Look where the first one of that cave was.', from: LAST_DISC },
];
const FIRST_COIN = FF9_KEY_ITEM_NAMES.indexOf('Aries');
/* a title that said which coin it is would be held back as the name of a thing not found yet, and the place with it */
const coins: readonly Side[] = COIN_PLACES.map(({ name, ...coin }, n) => ({
    ...coin, id: `coin_${name.toLowerCase()}`, title: `Coin ${n + 1}: ${coin.where.split(', ')[1] ?? coin.where}`, section: COINS,
    done: { any: [{ has: `key_${FIRST_COIN + n}` }, mark(STELLA + (n >> 3), 1 << (n & 7))] },
}));

/* what a chocograph shows: a bit each for found and for dug up, in the order the game counts them */
const CHOCOGRAPHS_FOUND = 187;
const CHOCOGRAPHS_DUG = 184;
const CHOCOBO = 'Chocobo Treasure';
const ABILITY = 'Choco learns to go where he could not';
/** The names they have. What lies there isn't told: the whole of it is the game's own table. */
export const FF9_CHOCOGRAPHS: readonly string[] = [
    'Streamside', 'Between Mountains', 'Uncultivated Land', 'Healing Shore', 'Abandoned Beach', 'Cold Field',
    'Forgotten Lagoon', 'Faraway Lagoon', 'Abandoned Lagoon', 'Bird’s-Eye Lagoon', 'Small Beach', 'Dawn Lagoon',
    'Forbidden Forest', 'Green Plains', 'Dusk Plains', 'Forgotten Plains', 'Sea at Dusk', 'Ocean',
    'Cold Lagoon', 'Mist Ocean', 'Outer Island', 'Outer Island 2', 'Fairy Island', 'Forgotten Island',
];
/** The four that hold nothing but this. */
const TEACH_HIM: readonly number[] = [4, 12, 14, 20];
const nthBit = (first: number, n: number): Condition => mark(first + (n >> 3), 1 << (n & 7));
/** Both go by a chocograph's number, from 1. One dug up counts as found. */
export const ff9ChocographDug = (number: number): Condition => nthBit(CHOCOGRAPHS_DUG, number - 1);
export const ff9ChocographFound = (number: number): Condition => ({ any: [nthBit(CHOCOGRAPHS_FOUND, number - 1), ff9ChocographDug(number)] });

/* the kind ones among the monsters, a bit each once it has had what it asks for */
const KIND_ONES = 194;
const LATER_KIND_ONES = 198;
const FRIENDLY = 'Friendly Monsters';
const friendly = (name: string, asks: string, from: number, where: string, done: Condition): Side => ({
    id: `friendly_${name.toLowerCase().replaceAll(' ', '_')}`, title: name, section: FRIENDLY, from, where, needs: asks, done,
    detail: 'It stands still and asks. Give it what it wants from the items in the fight, and don’t hit it.',
});
const friends: readonly Side[] = [
    friendly('Mu', 'Ore', LINDBLUM, 'Grass at Gunitas Basin, Melda Plains and Nolrich Heights', mark(KIND_ONES, 0x01)),
    friendly('Ghost', 'Ore', LINDBLUM, 'Bentini Heights and Bohden Heights, near Treno and Dali', mark(KIND_ONES, 0x02)),
    friendly('Ladybug', 'Ore', OUTER_CONTINENT, 'Forests from Tuhanda Shores to Eunorus Plains, and Magdalene Forest', mark(KIND_ONES, 0x04)),
    friendly('Yeti', 'Ore', OUTER_CONTINENT, 'Forests at Eleanor Coast, Daines-Horse Basin and Lucid Plains', mark(KIND_ONES, 0x08)),
    friendly('Nymph', 'Ore', OUTER_CONTINENT, 'Forests at Eesistern Coast, Pualei Plains and Moteore Peninsula', mark(KIND_ONES, 0x10)),
    friendly('Feather Circle', 'Moonstone', SHIP, 'The Lost Continent’s ice fields', mark(KIND_ONES, 0x20)),
    friendly('Jabberwock', 'Emerald', SHIP, 'Pilkiras Island, Seaways Canyon and Blairsurpass Plains', mark(KIND_ONES, 0x40)),
    friendly('Garuda', 'Lapis Lazuli', AIRSHIP, 'The forest at Popos Heights', mark(KIND_ONES, 0x80)),
    friendly('Yan', 'Diamond', AIRSHIP, 'The forest on Vile Island', mark(LATER_KIND_ONES, 0x01)),
];

/* a byte's bits for the stones once they are found, and the whole byte once each is in its place */
const STONES = 358;
const ALL_PLACED = 0xff;
const COFFEE_HANDED_OVER = mark(302, 0x08);
/* set as the grease is handed over; every moogle asks it from then on */
const MAIL_MENDED = mark(505, 0x40);
/* each set as the sword is given, whatever becomes of it after */
const GIVEN_EXCALIBUR = mark(920, 0x01);
const TAKEN_EXCALIBUR_2 = mark(966, 0x04);
const coffee = (name: string, where: string, from: number, detail: string): Side => ({
    id: `coffee_${name.toLowerCase()}`, title: `Coffee for the old man: ${where.split(', ')[0] ?? where}`, section: 'Errands', from, where, detail, lostFrom: ROADS_SHUT, done: { any: [{ has: keyItem(`${name} Coffee`) }, COFFEE_HANDED_OVER] },
});
const errands: readonly Side[] = [
    { id: 'jump_rope', title: 'Jump rope with the girls', section: 'Errands', where: 'Alexandria, the square', reward: 'More for each longer run, and King of Jump Rope for a thousand jumps', from: 1150, done: { has: keyItem('King of Jump Rope') }, detail: 'Press the button as the rope comes round. It turns faster as you go. They are back near the end of the story.' },
    { id: 'morrid_model', title: 'Bring the old man his coffee', section: 'Errands', where: 'The shack on Observatory Mountain', needs: 'Three rare kinds of coffee', reward: 'The model of the theatre ship', from: 2810, lostFrom: ROADS_SHUT, done: COFFEE_HANDED_OVER, detail: 'He names the three when you ask him about the model.' },
    coffee('Moccha', 'South Gate, Bohden Arch', 3900, LOOK_ABOUT),
    coffee('Kirman', 'Madain Sari, the kitchen', MADAIN_SARI, LOOK_ABOUT),
    coffee('Burman', 'Dali, the windmill', FOREST_CROSSED, LOOK_ABOUT),
    { id: 'mountain_stones', title: 'Bring back the four coloured stones', section: 'Errands', where: 'Conde Petie Mountain Path', needs: 'The Red, Blue, Yellow and Green Stone', reward: 'Moonstone', from: 6300, lostFrom: ROADS_SHUT, done: { byte: { set: FF9_MARKS_SET, index: STONES, eq: ALL_PLACED } }, detail: 'All four lie along the path. Put each into the stone figure.' },
    { id: 'hippaul_races', title: 'Race Hippaul to the end', section: 'Errands', where: 'Alexandria, the main street', reward: 'Items on the way, and Athlete Queen', from: DISC_3, lostFrom: 8000, done: { has: keyItem('Athlete Queen') }, detail: 'Vivi can race him while he walks the town. Each race you win makes him better, and the last prize is for level 80.' },
    { id: 'ragtime_mouse', title: 'Answer the riddles in the forests', section: 'Errands', where: 'Any forest on the World Map', reward: 'Gil, and a Protect Ring at the end', from: LINDBLUM, done: mark(201, 0x04), detail: 'Somebody there asks one thing at each meeting. Hit True or False.' },
    { id: 'chocobo_paradise', title: 'Find the Chocobo’s Paradise', section: CHOCOBO, where: 'An island on the World Map', needs: 'Choco able to fly', from: AIRSHIP, done: mark(101, 0x40), detail: 'Give Choco a Dead Pepper where the rock is cracked, or the sea bubbles: something is behind it.' },
    { id: 'mognet_central', title: 'Mend the moogles’ mail', section: 'Errands', where: 'Mognet Central, and the little theatre in Alexandria', needs: 'Choco able to fly', from: AIRSHIP, done: MAIL_MENDED, detail: 'Their machine needs a grease that somebody in Alexandria has. Carry the moogles’ letters as you go: they tell of it.' },
    { id: 'excalibur', title: 'Give the old knight what he looks for', section: 'Extra Fights and Swords', where: 'Daguerreo, the second floor', needs: 'Magical Fingertip, from the auction in Treno', reward: 'Excalibur', from: LAST_DISC, done: GIVEN_EXCALIBUR, detail: 'He asks for it by name. The auction doesn’t always have the same things, so come back often.' },
    { id: 'excalibur_2', title: 'Take the sword of the quickest', section: 'Extra Fights and Swords', where: 'Memoria, the gate to space', needs: 'Twelve hours or less on the clock', reward: 'Excalibur II', from: MEMORIA, done: TAKEN_EXCALIBUR_2, detail: 'It is there only while the clock in the menu says no more.' },
    { id: 'ozma', title: 'Fight what sleeps in the Air Garden', section: 'Extra Fights and Swords', where: 'Chocobo’s Air Garden', needs: 'Choco able to fly', from: LAST_DISC, done: mark(199, 0x08), detail: 'Give the kind monsters of the World Map what they ask for first: once all have it, ordinary weapons reach this one too.' },
];

const chocographs: readonly CatalogueMission[] = FF9_CHOCOGRAPHS.map((name, n) => ({
    id: `chocograph_${n + 1}`, title: `Chocograph ${n + 1}: ${name}`, group: 'side', section: CHOCOBO, ...(TEACH_HIM.includes(n + 1) ? { reward: ABILITY } : {}),
    detail: 'Its spot is on the Map. Choose its picture in Choco’s menu first, ride there, and call for a peck.',
    done: ff9ChocographDug(n + 1),
    /* a chocograph is nothing to look for until it has been dug up in the forest */
    revealWhen: ff9ChocographFound(n + 1),
    /* the World Map as it is by then, the last with nothing to wait for */
    pins: FF9_WORLDS.map(({ id, to }, i) => ({ locationId: id, pinId: `buried_${n + 1}`, ...(i < FF9_WORLDS.length - 1 ? { when: { not: fromStory(to + 1) } } : {}) })),
}));

const findAt = ({ field, entry }: { readonly field: number; readonly entry: number }): { locationId: string; pinId: string } => ({ locationId: ff9FieldLocation(field), pinId: `find_f${field}_${entry}` });
const pinsOf = ({ later, ...first }: Pin): NonNullable<CatalogueMission['pins']> =>
    later === undefined ? [findAt(first)] : [{ ...findAt(first), when: { not: fromStory(later.from) } }, findAt(later)];

const missionOf = ({ id, title, section, where, needs, reward, detail, done, from, lostFrom, pin }: Side): CatalogueMission => ({
    id: `side_${id}`, title, group: 'side', section, where, detail, done,
    ...(needs === undefined ? {} : { needsText: needs }),
    ...(reward === undefined ? {} : { reward }),
    ...(lostFrom === undefined ? {} : { failed: fromStory(lostFrom) }),
    revealWhen: fromStory(from),
    ...(pin === undefined ? {} : { pins: pinsOf(pin) }),
});

export const FF9_SIDE: readonly Side[] = [...coins, ...friends, ...errands];
export const FF9_SIDE_MISSIONS: Pick<Catalogue, 'missions' | 'missionSections'> = {
    missions: [...FF9_SIDE.map(missionOf), ...chocographs],
    missionSections: [
        { section: COINS, note: 'Queen Stella in Treno pays for each: Gil at first, then Phoenix Pinion, Blood Sword, Elixir, Black Belt, Rosetta Ring, Robe of Lords, and a Hammer for the last.', revealWhen: fromStory(TRENO) },
        { section: FRIENDLY, note: 'One of a kind among ordinary monsters on the World Map. Each pays well.', revealWhen: fromStory(LINDBLUM) },
        { section: CHOCOBO, note: 'Play Hot and Cold in the Chocobo’s Forest, east of Lindblum, to dig up the pictures. Each shows where something is buried on the World Map.', revealWhen: fromStory(LINDBLUM) },
        { section: 'Errands', note: 'The story asks for none of these.' },
        { section: 'Extra Fights and Swords', note: 'For a strong party.', revealWhen: fromStory(LAST_DISC) },
    ],
};
