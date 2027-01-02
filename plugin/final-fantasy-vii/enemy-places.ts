import type { ActorNotesReference, Condition } from '@mabelguide/sdk';
import { FF7_MENUS_ID, ff7FieldLocation } from './places.js';

/*
 * Where each kind of enemy is met, for the Manual's list of them (FF7-42): the part of the world, and the story number from which
 * the player may be there, so be told its name. A great fight has its own number, from after it is won: a name can tell the story.
 * The parts and their words are ours. `manual.disc.test.ts` holds each line to the fights the disc has in those places.
 */
export interface Ff7EnemyPlace {
    readonly id: string;
    readonly label: string;
    readonly from: number;
    /**
     * By the story number each group is met from: a part of the world opens a place at a time. By name, with the level after a dash
     * where kinds of one name are met in different parts.
     */
    readonly foes: Readonly<Record<number, readonly string[]>>;
    readonly bosses: Readonly<Record<string, number>>;
}

/** The story never comes to it: nothing is saved after the last fight. */
const AFTER_THE_LAST = 2000;
/** The first number the story has once a new game is under way. */
const FIRST_FIGHT = 1;

export const FF7_ENEMY_PLACES: readonly Ff7EnemyPlace[] = [
    {
        id: 'reactors',
        label: 'Midgar’s reactors',
        from: FIRST_FIGHT,
        foes: {
            [FIRST_FIGHT]: ['MP', 'Guard Hound', 'Mono Drive', 'Grunt', '1st Ray', 'Sweeper'],
            117: ['Grashtrike', 'Chuse Tank', 'Rocket Launcher-5', 'Blugu', 'Special Combatant', 'Blood Taste', 'Proto Machinegun', 'Smogger'],
        },
        bosses: { 'Guard Scorpion': 27, 'Air Buster': 140 },
    },
    {
        id: 'slums',
        label: 'Midgar’s slums',
        from: 140,
        foes: {
            140: ['MP'],
            158: ['Guard Hound', 'Hedgehog Pie', 'Whole Eater', 'Vice'],
            176: ['Hell House'],
            191: ['Corneo’s Lackey', 'Scotch'],
            206: ['Sahagin', 'Ceasar'],
            212: ['Mono Drive', 'Sweeper', 'Ghost', 'Cripshay', 'Deenglow', 'Eligor'],
            215: ['Aero Combatant'],
        },
        bosses: { Aps: 212, 'Turks:Reno-17': 236, Pyramid: 236 },
    },
    {
        id: 'shinra',
        label: 'The Shinra building',
        from: 260,
        foes: { 260: ['Mighty Grunt', 'Grenade Combatant', 'Hammer Blaster', 'Sword Dance', 'Warning Board', 'Machine Gun', 'Laser Cannon', 'SOLDIER:3rd', 'Moth Slasher', 'Brain Pod', 'Vargid Police', 'Zenene'] },
        bosses: { 'Sample:H0512': 284, 'Sample:H0512-opt': 284, 'Hundred Gunner': 320, 'Heli Gunner': 320, Rufus: 320, 'Dark Nation': 320, 'Motor Ball': 335 },
    },
    { id: 'midgar_plain', label: 'Round Midgar and Kalm', from: 335, foes: { 335: ['Kalm Fang', 'Prowler', 'Devil Ride', 'Custom Sweeper'] }, bosses: {} },
    {
        id: 'grasslands',
        label: 'Chocobo Farm, Mythril Mine',
        from: 385,
        foes: { 385: ['Levrikon', 'Mu', 'Mandragora', 'Elfadunk', 'Chocobo-13', 'Chocobo-16', 'Ark Dragon', 'Madouge', 'Crawler', 'Castanets'] },
        bosses: { 'Midgar Zolom': 387 },
    },
    {
        id: 'junon',
        label: 'Junon and the cargo ship',
        from: 387,
        foes: {
            387: ['Nerosuferoth', 'Formula', 'Zemzelett', 'Capparwire', 'Chocobo-19', 'Hell Rider VR2', 'Mystery Ninja', 'CMD.Grand Horn'],
            409: ['Scrutin Eye', 'Marine'],
        },
        bosses: { Bottomswell: 388, Waterpolo: 388, 'Jenova·BIRTH': 422 },
    },
    {
        id: 'corel',
        label: 'Costa del Sol, Mt. Corel',
        from: 422,
        foes: { 422: ['Grangalan', 'Grangalan Jr.', 'Grangalan Jr.Jr.', 'Needle Kiss', 'Cokatolis', 'Beachplug', 'Search Crown', 'Bagnadrana', 'Bloatfloat', 'Bomb'] },
        bosses: {},
    },
    {
        id: 'gold_saucer',
        label: 'The desert and its prison',
        from: 446,
        foes: { 446: ['2-Faced', 'Bandit', 'Death Claw', 'Bullmotor', 'Land Worm', 'Cactuar', 'Spencer', 'Flapbeat', 'Joker', 'Chocobo-29', 'Chocobo-22', 'Harpy', 'Ho-chu', 'Grangalan', 'Grangalan Jr.', 'Grangalan Jr.Jr.', 'Beachplug'] },
        bosses: { Dyne: 466, 'Ruby Weapon': 1580, 'Ruby’s Tentacle': 1580 },
    },
    {
        id: 'gongaga',
        label: 'Gongaga',
        from: 469,
        foes: { 469: ['Grand Horn', 'Gagighandi', 'Touch Me', 'Kimara Bug', 'Flower Prong', 'Heavy Tank', 'Grangalan', 'Grangalan Jr.', 'Grangalan Jr.Jr.', 'Beachplug'] },
        bosses: { 'Turks:Reno-22': 493, 'Turks:Rude-23': 493 },
    },
    {
        id: 'cosmo',
        label: 'Cosmo Canyon',
        from: 469,
        foes: {
            469: ['Grand Horn', 'Gagighandi', 'Bagrisk', 'Griffin', 'Desert Sahagin', 'Skeeskee', 'Golem', 'Crown Lance'],
            502: ['Sneaky Step', 'Heg', 'Gi Spector', 'Stinger', 'Soul Fire'],
        },
        bosses: { 'Gi Nattak': 523 },
    },
    {
        id: 'nibel',
        label: 'Nibelheim, Rocket Town',
        from: 523,
        foes: { 523: ['Nibel Wolf', 'Valron', 'Bahba Velamyu', 'Battery Cap', 'Velcher Task', 'Kyuvilduns', 'Chocobo-22', 'Crown Lance', 'Dorky Face', 'Ghirofelgo', 'Chain', 'Mirage', 'Jersey', 'Black Bat', 'Ying', 'Yang', 'Ying/Yang', 'Sonic Speed', 'Zuu', 'Twin Brain', 'Screamer', 'Dragon'] },
        bosses: { 'Lost Number': 535, 'Materia Keeper': 535, Palmer: 566 },
    },
    {
        id: 'wutai',
        label: 'Wutai',
        from: 566,
        foes: { 566: ['Tail Vault', 'Razor Weed', 'Edgehead', 'Thunderbird', 'Bizarre Bug', 'Chocobo-30', 'Adamantaimai', 'Jayjujayme', 'Foulander', 'Garuda', 'Attack Squad'] },
        bosses: { Rapps: 566, Gorkii: 566, Shake: 566, Chekhov: 566, Staniv: 566, Godo: 566 },
    },
    {
        id: 'temple',
        label: 'Temple of the Ancients',
        from: 604,
        foes: { 604: ['Under Lizard', 'Dual Horn', 'Tonadu', 'Slaps', 'Kelzmelzer', 'Toxic Frog', 'Doorbull', 'Ancient Dragon', 'Jemnezmy', '8 eye'] },
        bosses: { 'Red Dragon': 630, 'Demons Gate': 641 },
    },
    {
        id: 'forest',
        label: 'Sleeping Forest',
        from: 652,
        foes: {
            652: ['Trickplay', 'Boundfat', 'Malldancer', 'Hungry'],
            677: ['Grimguard', 'Acrophies'],
        },
        bosses: { 'Jenova·LIFE': 677 },
    },
    {
        id: 'north',
        label: 'The snow and Gaea’s Cliff',
        from: 677,
        foes: { 677: ['Vlakorados', 'Trickplay', 'Tonadu', 'Hungry', 'Bandersnatch', 'Jumping', 'Chocobo-33', 'Lessaloploth', 'Ice Golem', 'Shred', 'Frozen Nail', 'Snow', 'Magnade', 'Malboro', 'Headbomber', 'Zolokalter', 'Stilva', 'Evilhead', 'Blue Dragon', 'Cuahl', 'Icicle'] },
        bosses: { 'Schizo(Right)': 770, 'Schizo(Left)': 770 },
    },
    {
        id: 'crater_rim',
        label: 'Whirlwind Maze',
        from: 677,
        foes: { 677: ['Gigas', 'Grenade', 'Gremlin', 'Ironite', 'Sculpture', 'Wind Wing', 'Dragon Rider', 'Killbin', 'Tonberry'] },
        bosses: { 'Jenova·DEATH': 770 },
    },
    {
        id: 'islands',
        label: 'Mideel and the far islands',
        from: 1033,
        foes: {
            1033: ['Hippogriff', 'Spiral', 'Head Hunter', 'Crysales', 'Chocobo-36', 'Sea Worm', 'Cactuer', 'Goblin', 'Under Lizard', 'Dual Horn', 'Tonadu'],
            1580: ['Rilfsak', 'Diablo', 'Epiolnis'],
        },
        bosses: { 'Ultimate Weapon': 1250 },
    },
    {
        id: 'junon_again',
        label: 'Junon, the second time',
        from: 1010,
        foes: {
            1010: ['Roulette Cannon', 'Pedestal', 'SOLDIER:2nd', 'Attack Squad'],
            1253: ['Slalom', 'Death Machine', 'Guard System', 'Quick Machine Gun', 'Rocket Launcher-20', 'Submarine Crew'],
        },
        bosses: {},
    },
    {
        id: 'coal_train',
        label: 'The coal train',
        from: 1110,
        foes: { 1110: ['Gas Ducter', 'Wolfmeister', 'Eagle Gun', 'Attack Squad'] },
        bosses: {},
    },
    {
        id: 'reactor_deep',
        label: 'Underwater Reactor',
        from: 1253,
        foes: {
            1253: ['Ghost Ship', 'Corvette', 'Diver Nest', 'Underwater MP', 'Submarine Crew', 'Senior Grunt', 'Hard Attacker', 'Gun Carrier', 'Guardian', 'Guardian(Right)', 'Guardian(Left)'],
            1280: ['Captain'],
        },
        bosses: { 'Carry Armor': 1280, 'Right Arm-45': 1280, 'Left Arm-45': 1280 },
    },
    {
        id: 'rocket',
        label: 'The rocket',
        from: 1299,
        foes: { 1299: ['Senior Grunt', 'Attack Squad'] },
        bosses: { 'Turks:Rude-42': 1318 },
    },
    {
        id: 'seabed',
        label: 'The seabed',
        from: 1299,
        foes: { 1299: ['Poodler', 'Bad Rap', 'Unknown', 'Unknown 2', 'Unknown 3', 'Serpent'] },
        bosses: { 'Turks:Reno-42': 1299, 'Turks:Rude-49': 1299, 'Emerald Weapon': 1299, Leg: 1299, Eye: 1299 },
    },
    {
        id: 'midgar_again',
        label: 'Midgar, the second time',
        from: 1601,
        foes: { 1601: ['Cromwell', 'Manhole', 'Manhole(Lid)', 'Behemoth', 'Crazy Saw', 'Shadow Maker', 'Grosspanzer·Big', 'Grosspanzer·Small', 'Grosspanzer·Mobile', 'SOLDIER:1st', 'XCannon', 'Maximum Kimaira'] },
        bosses: {
            'Diamond Weapon': 1580, 'Turks:Elena': 1602, 'Turks:Reno-50': 1602, 'Turks:Rude-51': 1602, 'Proud Clod': 1603, 'Jamar Armor': 1603,
            Hojo: 1604, 'Bad Rap Sample': 1604, 'Poodler Sample': 1604, 'Helletic Hojo': 1604, 'Right Arm-55': 1604, 'Left Arm-55': 1604, 'Lifeform-Hojo N': 1604,
        },
    },
    {
        id: 'northern_cave',
        label: 'Northern Crater',
        from: 1620,
        foes: { 1620: ['Scissors', 'Scissors(Upper)', 'Scissors(Lower)', 'Gargoyle', 'Dark Dragon', 'Master Tonberry', 'Parasite', 'Malboro', 'Pollensalta', 'Death Dealer', 'Dragon Zombie', 'Magic Pot', 'Christopher', 'Gighee', 'Allemagne', 'Mover', 'King Behemoth', 'Armored Golem', 'Iron Man'] },
        bosses: { 'Jenova·SYNTHESIS': 1999, 'Bizarro·Sephiroth': AFTER_THE_LAST, 'Safer·Sephiroth': AFTER_THE_LAST, Sephiroth: AFTER_THE_LAST },
    },
];

/** The title has no story number, and what isn't known is drawn: nobody would wait there. */
const NOT_ON_THE_TITLE: Condition = { not: { at: FF7_MENUS_ID } };
const from = (gte: number): Condition => ({ all: [NOT_ON_THE_TITLE, { counter: 'storyProgress', gte }] });

/** The great ones whose win nothing in the save shows: one comes back, three can be walked past, and the last ones have no save after them. */
const UNRECORDED: ReadonlySet<string> = new Set(['Midgar Zolom', 'Turks:Elena', 'Turks:Reno-50', 'Turks:Rude-51', 'Jenova·SYNTHESIS', 'Bizarro·Sephiroth', 'Safer·Sephiroth', 'Sephiroth']);
/** One the story's number doesn't place: its name waits for the field after its own. */
const NAMED_IN: Readonly<Record<string, number>> = { 'Jenova·SYNTHESIS': 768 };

/** The choices above the list take several parts of the world together, so that there are few: a card still says which part. */
const REGIONS: readonly { readonly id: string; readonly label: string; readonly places: readonly string[] }[] = [
    { id: 'midgar', label: 'Midgar', places: ['reactors', 'slums', 'shinra', 'midgar_again'] },
    { id: 'east', label: 'Kalm to Junon', places: ['midgar_plain', 'grasslands', 'junon', 'junon_again', 'reactor_deep'] },
    { id: 'west', label: 'Costa del Sol to Rocket Town', places: ['corel', 'gold_saucer', 'gongaga', 'cosmo', 'nibel', 'coal_train', 'rocket'] },
    { id: 'islands', label: 'The islands and the sea', places: ['wutai', 'temple', 'islands', 'seabed'] },
    { id: 'north', label: 'The north', places: ['forest', 'north', 'crater_rim', 'northern_cave'] },
];

export const FF7_ENEMY_KIND = 'kind';
export const FF7_ENEMY_AREA = 'area';
const BOSS = 'boss';

/** The choices above the list. A part of the world the player hasn't come to isn't offered. */
export const FF7_ENEMY_FILTERS: NonNullable<ActorNotesReference['filters']> = [
    { id: FF7_ENEMY_KIND, label: 'Kind', choices: [{ id: BOSS, label: 'Bosses' }] },
    { id: FF7_ENEMY_AREA, label: 'Where', choices: REGIONS.map(({ id, label, places }) => ({ id, label, revealWhen: from(FF7_ENEMY_PLACES.filter(p => places.includes(p.id)).reduce((first, p) => Math.min(first, p.from), AFTER_THE_LAST)) })) },
];

export interface Ff7EnemyMet {
    readonly where: string[];
    /** A great one is beaten, which the save shows. Of the others it keeps nothing, so they are never said to be met. */
    readonly seenWhen?: Condition;
    /** The story has come to where an ordinary one lives, or is past a great one that nothing shows beaten. */
    readonly namedWhen?: Condition;
    /** Until then nothing says that a great one is to come. */
    readonly absentUntilNamed?: true;
    readonly filters: Record<string, string[]>;
}

/** From when one of these names is met there, as one of its ordinary enemies. */
const metFrom = ({ foes }: Ff7EnemyPlace, names: readonly string[]): number | undefined => Object.entries(foes).flatMap(([story, there]) => (names.some(n => there.includes(n)) ? [Number(story)] : []))[0];

/** Where in the list a kind comes: by the first part of the world that has it, a place's great ones after its others. */
export function ff7EnemyOrder(name: string, level: number): number {
    const names = [name, `${name}-${level}`];
    const [foe, boss] = [(p: Ff7EnemyPlace) => metFrom(p, names) !== undefined, (p: Ff7EnemyPlace) => names.some(n => n in p.bosses)];
    const first = FF7_ENEMY_PLACES.findIndex(p => foe(p) || boss(p));
    const place = FF7_ENEMY_PLACES[first];
    return place === undefined ? 2 * FF7_ENEMY_PLACES.length : 2 * first + (foe(place) ? 0 : 1);
}

/** Where this kind is met; null for one that is met nowhere. */
export function ff7EnemyMet(name: string, level: number): Ff7EnemyMet | null {
    const names = [name, `${name}-${level}`];
    const met = FF7_ENEMY_PLACES.flatMap(place => {
        const won = names.flatMap(n => place.bosses[n] ?? []);
        const story = won[0] ?? metFrom(place, names);
        return story === undefined ? [] : [{ place, story, isBoss: won.length > 0 }];
    });
    if (met.length === 0) return null;
    const first = (isBoss: boolean): number[] => met.flatMap(m => (m.isBoss === isBoss ? [m.story] : [])).sort((a, b) => a - b).slice(0, 1);
    const [[past], [lives]] = [first(true), first(false)];
    const isRecorded = !names.some(n => UNRECORDED.has(n));
    const room = names.flatMap(n => NAMED_IN[n] ?? [])[0];
    return {
        where: met.map(({ place }) => place.label),
        ...(lives === undefined ? {} : { namedWhen: from(lives) }),
        ...(past === undefined ? {} : { [isRecorded ? 'seenWhen' : 'namedWhen']: room === undefined ? from(past) : { at: ff7FieldLocation(room) }, absentUntilNamed: true }),
        filters: { [FF7_ENEMY_AREA]: REGIONS.filter(({ places }) => met.some(({ place }) => places.includes(place.id))).map(({ id }) => id), ...(met.some(m => m.isBoss) ? { [FF7_ENEMY_KIND]: [BOSS] } : {}) },
    };
}
