/*
 * What the game calls each kind of enemy, in the order of the alphabet: a name's place here is the number the
 * state gives for it. Names only: how strong each is stays on the disc. `fields.disc.test.ts` holds the list to
 * the player's disc (FF7-20). Nine left over from the Japanese game are out.
 */
export const FF7_ENEMY_NAMES: readonly string[] = [
    '1st Ray', '2-Faced', '8 eye', 'Acrophies', 'Adamantaimai', 'Aero Combatant', 'Air Buster', 'Allemagne',
    'Ancient Dragon', 'Aps', 'Ark Dragon', 'Armored Golem', 'Attack Squad', 'Bad Rap', 'Bad Rap Sample',
    'Bagnadrana', 'Bagrisk', 'Bahba Velamyu', 'Bandersnatch', 'Bandit', 'Battery Cap', 'Beachplug', 'Behemoth',
    'Bizarre Bug', 'Bizarro·Sephiroth', 'Black Bat', 'Bloatfloat', 'Blood Taste', 'Blue Dragon', 'Blugu', 'Bomb',
    'Bottomswell', 'Boundfat', 'Brain Pod', 'Bullmotor', 'CMD.Grand Horn', 'Cactuar', 'Cactuer', 'Capparwire',
    'Captain', 'Carry Armor', 'Castanets', 'Ceasar', 'Chain', 'Chekhov', 'Chocobo', 'Christopher', 'Chuse Tank',
    'Cokatolis', 'Corneo’s Lackey', 'Corvette', 'Crawler', 'Crazy Saw', 'Cripshay', 'Cromwell', 'Crown Lance',
    'Crysales', 'Cuahl', 'Custom Sweeper', 'Dark Dragon', 'Dark Nation', 'Death Claw', 'Death Dealer',
    'Death Machine', 'Deenglow', 'Demons Gate', 'Desert Sahagin', 'Devil Ride', 'Diablo', 'Diamond Weapon',
    'Diver Nest', 'Doorbull', 'Dorky Face', 'Dragon', 'Dragon Rider', 'Dragon Zombie', 'Dual Horn', 'Dyne',
    'Eagle Gun', 'Edgehead', 'Elfadunk', 'Eligor', 'Emerald Weapon', 'Epiolnis', 'Evilhead', 'Eye', 'Flapbeat',
    'Flower Prong', 'Formula', 'Foulander', 'Frozen Nail', 'Gagighandi', 'Gargoyle', 'Garuda', 'Gas Ducter',
    'Ghirofelgo', 'Ghost', 'Ghost Ship', 'Gi Nattak', 'Gi Spector', 'Gigas', 'Gighee', 'Goblin', 'Godo', 'Golem',
    'Gorkii', 'Grand Horn', 'Grangalan', 'Grangalan Jr.', 'Grangalan Jr.Jr.', 'Grashtrike', 'Gremlin', 'Grenade',
    'Grenade Combatant', 'Griffin', 'Grimguard', 'Grosspanzer·Big', 'Grosspanzer·Mobile', 'Grosspanzer·Small',
    'Grunt', 'Guard Hound', 'Guard Scorpion', 'Guard System', 'Guardian', 'Guardian(Left)', 'Guardian(Right)',
    'Gun Carrier', 'Hammer Blaster', 'Hard Attacker', 'Harpy', 'Head Hunter', 'Headbomber', 'Heavy Tank',
    'Hedgehog Pie', 'Heg', 'Heli Gunner', 'Hell House', 'Hell Rider VR2', 'Helletic Hojo', 'Hippogriff', 'Ho-chu',
    'Hojo', 'Hundred Gunner', 'Hungry', 'Ice Golem', 'Icicle', 'Iron Man', 'Ironite', 'Jamar Armor', 'Jayjujayme',
    'Jemnezmy', 'Jenova·BIRTH', 'Jenova·DEATH', 'Jenova·LIFE', 'Jenova·SYNTHESIS', 'Jersey', 'Joker', 'Jumping',
    'Kalm Fang', 'Kelzmelzer', 'Killbin', 'Kimara Bug', 'King Behemoth', 'Kyuvilduns', 'Land Worm', 'Laser Cannon',
    'Left Arm', 'Leg', 'Lessaloploth', 'Levrikon', 'Lifeform-Hojo N', 'Lost Number', 'MP', 'Machine Gun', 'Madouge',
    'Magic Pot', 'Magnade', 'Malboro', 'Malldancer', 'Mandragora', 'Manhole', 'Manhole(Lid)', 'Marine',
    'Master Tonberry', 'Materia Keeper', 'Maximum Kimaira', 'Midgar Zolom', 'Mighty Grunt', 'Mirage', 'Mono Drive',
    'Moth Slasher', 'Motor Ball', 'Mover', 'Mu', 'Mystery Ninja', 'Needle Kiss', 'Nerosuferoth', 'Nibel Wolf',
    'Palmer', 'Parasite', 'Pedestal', 'Pollensalta', 'Poodler', 'Poodler Sample', 'Proto Machinegun', 'Proud Clod',
    'Prowler', 'Pyramid', 'Quick Machine Gun', 'Rapps', 'Razor Weed', 'Red Dragon', 'Right Arm', 'Rilfsak',
    'Rocket Launcher', 'Roulette Cannon', 'Ruby Weapon', 'Ruby’s Tentacle', 'Rufus', 'SOLDIER:1st', 'SOLDIER:2nd',
    'SOLDIER:3rd', 'Safer·Sephiroth', 'Sahagin', 'Sample:H0512', 'Sample:H0512-opt', 'Schizo(Left)',
    'Schizo(Right)', 'Scissors', 'Scissors(Lower)', 'Scissors(Upper)', 'Scotch', 'Screamer', 'Scrutin Eye',
    'Sculpture', 'Sea Worm', 'Search Crown', 'Senior Grunt', 'Sephiroth', 'Serpent', 'Shadow Maker', 'Shake',
    'Shred', 'Skeeskee', 'Slalom', 'Slaps', 'Smogger', 'Sneaky Step', 'Snow', 'Sonic Speed', 'Soul Fire',
    'Special Combatant', 'Spencer', 'Spiral', 'Staniv', 'Stilva', 'Stinger', 'Submarine Crew', 'Sweeper',
    'Sword Dance', 'Tail Vault', 'Thunderbird', 'Tonadu', 'Tonberry', 'Touch Me', 'Toxic Frog', 'Trickplay',
    'Turks:Elena', 'Turks:Reno', 'Turks:Rude', 'Twin Brain', 'Ultimate Weapon', 'Under Lizard', 'Underwater MP',
    'Unknown', 'Unknown 2', 'Unknown 3', 'Valron', 'Vargid Police', 'Velcher Task', 'Vice', 'Vlakorados',
    'Warning Board', 'Waterpolo', 'Whole Eater', 'Wind Wing', 'Wolfmeister', 'XCannon', 'Yang', 'Ying', 'Ying/Yang',
    'Zemzelett', 'Zenene', 'Zolokalter', 'Zuu',
];

/** The ones that stand in the way once and are named for it: the story's and those one can choose to fight. */
export const FF7_BOSSES: ReadonlySet<string> = new Set([
    'Guard Scorpion', 'Air Buster', 'Aps', 'Turks:Reno', 'Turks:Rude', 'Turks:Elena', 'Sample:H0512', 'Hundred Gunner',
    'Heli Gunner', 'Rufus', 'Motor Ball', 'Midgar Zolom', 'Bottomswell', 'Jenova·BIRTH', 'Dyne', 'Gi Nattak',
    'Lost Number', 'Materia Keeper', 'Palmer', 'Rapps', 'Gorkii', 'Shake', 'Chekhov', 'Staniv', 'Godo', 'Red Dragon',
    'Demons Gate', 'Jenova·LIFE', 'Schizo(Left)', 'Schizo(Right)', 'Jenova·DEATH', 'Ultimate Weapon', 'Carry Armor',
    'Diamond Weapon', 'Ruby Weapon', 'Emerald Weapon', 'Proud Clod', 'Hojo', 'Helletic Hojo', 'Lifeform-Hojo N',
    'Jenova·SYNTHESIS', 'Bizarro·Sephiroth', 'Safer·Sephiroth', 'Sephiroth',
]);

/** The elements by the number the game's own records give them (Final Fantasy Inside wiki). */
export const FF7_ELEMENTS = ['Fire', 'Ice', 'Bolt', 'Earth', 'Poison', 'Gravity', 'Water', 'Wind', 'Holy'] as const;

/** What the card of an enemy is filed under: some names come at several levels, each its own enemy. */
export const ff7EnemyKey = (name: string, level: number): string => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}-level-${level}`;
