import { FF8_SAVE } from './addresses.js';

/* The names the game shows, by its own number for a thing; number 0 is nothing. `fields.disc.test.ts` holds them to a disc's own. */
export const FF8_SPELLS: readonly string[] = [
    '', 'Fire', 'Fira', 'Firaga', 'Blizzard', 'Blizzara', 'Blizzaga', 'Thunder', 'Thundara', 'Thundaga', 'Water', 'Aero', 'Bio', 'Demi', 'Holy',
    'Flare', 'Meteor', 'Quake', 'Tornado', 'Ultima', 'Apocalypse', 'Cure', 'Cura', 'Curaga', 'Life', 'Full-life', 'Regen', 'Esuna', 'Dispel',
    'Protect', 'Shell', 'Reflect', 'Aura', 'Double', 'Triple', 'Haste', 'Slow', 'Stop', 'Blind', 'Confuse', 'Sleep', 'Silence', 'Break', 'Death',
    'Drain', 'Pain', 'Berserk', 'Float', 'Zombie', 'Meltdown', 'Scan',
];

export const FF8_ITEMS: readonly string[] = [
    '', 'Potion', 'Potion+', 'Hi-Potion', 'Hi-Potion+', 'X-Potion', 'Mega-Potion', 'Phoenix Down', 'Mega Phoenix', 'Elixir', 'Megalixir', 'Antidote',
    'Soft', 'Eye Drops', 'Echo Screen', 'Holy Water', 'Remedy', 'Remedy+', 'Hero-trial', 'Hero', 'Holy War-trial', 'Holy War', 'Shell Stone',
    'Protect Stone', 'Aura Stone', 'Death Stone', 'Holy Stone', 'Flare Stone', 'Meteor Stone', 'Ultima Stone', 'Gysahl Greens', 'Phoenix Pinion',
    'Friendship', 'Tent', 'Pet House', 'Cottage', 'G-Potion', 'G-Hi-Potion', 'G-Mega-Potion', 'G-Returner', 'Rename Card', 'Amnesia Greens',
    'HP-J Scroll', 'Str-J Scroll', 'Vit-J Scroll', 'Mag-J Scroll', 'Spr-J Scroll', 'Spd-J Scroll', 'Luck-J Scroll', 'Aegis Amulet', 'Elem Atk',
    'Elem Guard', 'Status Atk', 'Status Guard', 'Rosetta Stone', 'Magic Scroll', 'GF Scroll', 'Draw Scroll', 'Item Scroll', 'Gambler Spirit',
    'Healing Ring', 'Phoenix Spirit', 'Med Kit', 'Bomb Spirit', 'Hungry Cookpot', 'Mog’s Amulet', 'Steel Pipe', 'Star Fragment', 'Energy Crystal',
    'Samantha Soul', 'Healing Mail', 'Silver Mail', 'Gold Armor', 'Diamond Armor', 'Regen Ring', 'Giant’s Ring', 'Gaea’s Ring', 'Strength Love',
    'Power Wrist', 'Hyper Wrist', 'Turtle Shell', 'Orihalcon', 'Adamantine', 'Rune Armlet', 'Force Armlet', 'Magic Armlet', 'Circlet', 'Hypno Crown',
    'Royal Crown', 'Jet Engine', 'Rocket Engine', 'Moon Curtain', 'Steel Curtain', 'Glow Curtain', 'Accelerator', 'Monk’s Code', 'Knight’s Code',
    'Doc’s Code', 'Hundred Needles', 'Three Stars', 'Ribbon', 'Normal Ammo', 'Shotgun Ammo', 'Dark Ammo', 'Fire Ammo', 'Demolition Ammo', 'Fast Ammo',
    'AP Ammo', 'Pulse Ammo', 'M-Stone Piece', 'Magic Stone', 'Wizard Stone', 'Ochu Tentacle', 'Healing Water', 'Cockatrice Pinion', 'Zombie Powder',
    'Lightweight', 'Sharp Spike', 'Screw', 'Saw Blade', 'Mesmerize Blade', 'Vampire Fang', 'Fury Fragment', 'Betrayal Sword', 'Sleep Powder',
    'Life Ring', 'Dragon Fang', 'Spider Web', 'Coral Fragment', 'Curse Spike', 'Black Hole', 'Water Crystal', 'Missile', 'Mystery Fluid',
    'Running Fire', 'Inferno Fang', 'Malboro Tentacle', 'Whisper', 'Laser Cannon', 'Barrier', 'Power Generator', 'Dark Matter', 'Bomb Fragment',
    'Red Fang', 'Arctic Wind', 'North Wind', 'Dynamo Stone', 'Shear Feather', 'Venom Fang', 'Steel Orb', 'Moon Stone', 'Dino Bone', 'Windmill',
    'Dragon Skin', 'Fish Fin', 'Dragon Fin', 'Silence Powder', 'Poison Powder', 'Dead Spirit', 'Chef’s Knife', 'Cactus Thorn', 'Shaman Stone', 'Fuel',
    'Girl Next Door', 'Sorceress’ Letter', 'Chocobo’s Tag', 'Pet Nametag', 'Solomon Ring', 'Magical Lamp', 'HP Up', 'Str Up', 'Vit Up', 'Mag Up',
    'Spr Up', 'Spd Up', 'Luck Up', 'LuvLuv G', 'Weapons Mon 1st', 'Weapons Mon Mar', 'Weapons Mon Apr', 'Weapons Mon May', 'Weapons Mon Jun',
    'Weapons Mon Jul', 'Weapons Mon Aug', 'Combat King 001', 'Combat King 002', 'Combat King 003', 'Combat King 004', 'Combat King 005',
    'Pet Pals Vol.1', 'Pet Pals Vol.2', 'Pet Pals Vol.3', 'Pet Pals Vol.4', 'Pet Pals Vol.5', 'Pet Pals Vol.6', 'Occult Fan I', 'Occult Fan II',
    'Occult Fan III', 'Occult Fan IV',
];
/** The last three are those of the dream. */
export const FF8_PEOPLE = ['Squall', 'Zell', 'Irvine', 'Quistis', 'Rinoa', 'Selphie', 'Seifer', 'Edea', 'Laguna', 'Kiros', 'Ward'] as const;
export const FF8_GUARDIANS = ['Quezacotl', 'Shiva', 'Ifrit', 'Siren', 'Brothers', 'Diablos', 'Carbuncle', 'Leviathan', 'Pandemona', 'Cerberus', 'Alexander', 'Doomtrain', 'Bahamut', 'Cactuar', 'Tonberry', 'Eden'] as const;
/** The cards, the last 33 of them one of a kind. */
export const FF8_CARDS: readonly string[] = [
    'Geezard', 'Funguar', 'Bite Bug', 'Red Bat', 'Blobra', 'Gayla', 'Gesper', 'Fastitocalon-F', 'Blood Soul', 'Caterchipillar', 'Cockatrice', 'Grat', 'Buel',
    'Mesmerize', 'Glacial Eye', 'Belhelmel', 'Thrustaevis', 'Anacondaur', 'Creeps', 'Grendel', 'Jelleye', 'Grand Mantis', 'Forbidden', 'Armadodo', 'Tri-Face',
    'Fastitocalon', 'Snow Lion', 'Ochu', 'SAM08G', 'Death Claw', 'Cactuar', 'Tonberry', 'Abyss Worm', 'Turtapod', 'Vysage', 'T-Rexaur', 'Bomb', 'Blitz',
    'Wendigo', 'Torama', 'Imp', 'Blue Dragon', 'Adamantoise', 'Hexadragon', 'Iron Giant', 'Behemoth', 'Chimera', 'PuPu', 'Elastoid', 'GIM47N', 'Malboro',
    'Ruby Dragon', 'Elnoyle', 'Tonberry King', 'Wedge, Biggs', 'Fujin, Raijin', 'Elvoret', 'X-ATM092', 'Granaldo', 'Gerogero', 'Iguion', 'Abadon', 'Trauma',
    'Oilboyle', 'Shumi Tribe', 'Krysta', 'Propagator', 'Jumbo Cactuar', 'Tri-Point', 'Gargantua', 'Mobile Type 8', 'Sphinxara', 'Tiamat', 'BGH251F2',
    'Red Giant', 'Catoblepas', 'Ultima Weapon', 'Chubby Chocobo', 'Angelo', 'Gilgamesh', 'MiniMog', 'Chicobo', 'Quezacotl', 'Shiva', 'Ifrit', 'Siren', 'Sacred',
    'Minotaur', 'Carbuncle', 'Diablos', 'Leviathan', 'Odin', 'Pandemona', 'Cerberus', 'Alexander', 'Phoenix', 'Bahamut', 'Doomtrain', 'Eden', 'Ward', 'Kiros',
    'Laguna', 'Selphie', 'Quistis', 'Irvine', 'Zell', 'Rinoa', 'Edea', 'Seifer', 'Squall',
];
export const FF8_COMMON_CARDS = 77;
/** Fields inside something that moves, which the disc gives no name. Ours. */
export const FF8_VEHICLES: Readonly<Record<number, string>> = { 260: 'Boat', 261: 'Boat', 262: 'Car' };

/** By the game's number; the one between has none, for her hands are bare. `items.disc.test.ts` holds each to the player's disc. */
export const FF8_WEAPONS: readonly string[] = [
    'Revolver', 'Shear Trigger', 'Cutting Trigger', 'Flame Saber', 'Twin Lance', 'Punishment', 'Lion Heart',
    'Metal Knuckle', 'Maverick', 'Gauntlet', 'Ehrgeiz', 'Valiant', 'Ulysses', 'Bismarck',
    'Exeter', 'Chain Whip', 'Slaying Tail', 'Red Scorpion', 'Save the Queen', 'Pinwheel', 'Valkyrie',
    'Rising Sun', 'Cardinal', 'Shooting Star', 'Flail', 'Morning Star', 'Crescent Wish', 'Strange Vision',
    'Hyperion',
    '', 'Machine Gun', 'Katal', 'Harpoon',
];
/** The first weapon of each person awake who has more than their hands, and the first that is somebody else's. */
const HELD_BY: readonly (readonly [first: number, next: number])[] = [[0, 7], [7, 11], [11, 15], [15, 19], [19, 24], [24, 28], [28, 29]];
/**
 * The numbers of the weapons this person can hold: one each for the three in the dream, and none for her whose hands are bare.
 */
export function ff8WeaponsOf(who: number): number[] {
    if (who >= FF8_SAVE.party.dreamers) return [FF8_WEAPONS.indexOf('Machine Gun') + who - FF8_SAVE.party.dreamers];
    const [first, next] = HELD_BY[who] ?? [0, 0];
    return Array.from({ length: next - first }, (_, i) => first + i);
}
/** What they hold, by the number in their record. In the dream that number is still the dreamer's, and each has only one of their own. */
export function ff8WeaponHeld({ who, recorded }: { who: number; recorded: number }): number | undefined {
    const own = ff8WeaponsOf(who);
    return who >= FF8_SAVE.party.dreamers ? own[0] : own.find(weapon => weapon === recorded);
}
