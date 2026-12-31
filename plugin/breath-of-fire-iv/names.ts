/*
 * The names the game gives to what can be held and to who can be led, each by the game's own number; a number with no name
 * is none. story.disc.test.ts holds the first five lists to the player's own disc.
 */
export const BOF4_PEOPLE = ['Ryu', 'Nina', 'Cray', 'Scias', 'Ursula', 'Ershin', 'Fou-Lu'] as const;

/** The lists of what is held, in the save's order. */
export const BOF4_HELD_LISTS = ['item', 'weapon', 'armor', 'other', 'key'] as const;
export type Bof4HeldList = (typeof BOF4_HELD_LISTS)[number];

export const BOF4_NAMES: Readonly<Record<Bof4HeldList, readonly string[]>> = {
    item: [
        '', 'Healing Herb', 'Vitamin', 'MultiVitamin', 'SuperVitamin', 'Vitamins', 'Berries', 'Apple', 'Wisdom Seed', 'Wisdom Fruit', 'Croc Tear', 'Antidote', 'Eye drops',
        'Jabbergrass', 'Panacea', 'Ammonia', 'Life Shard', 'Magic Shard', 'Power food', 'Protein', 'Swallow Eye', 'Fish-head', 'Ambrosia', 'Weather Vane', 'Void Sphere', 'Molotov',
        'Firecracker', 'Electrode', 'Dynamite', 'Water Bomb', 'Icicle', 'Napalm', 'Taser', 'Belladonna', 'ScorchedRice', 'Aurum', 'Moon Tears', 'Ginseng', 'Ivory Dice',
        'Dragon Scale', 'Headband', 'Knockout Gas', 'FlashGrenade', 'PoisonPowder', 'Mouth Gag', 'Jellyfish', 'Piranha', 'Bass', 'Blue Gill', 'Sweetfish', 'Browntail',
        'Black Bass', 'Angelfish', 'Trout', 'RainbowTrout', 'Bullcat', 'MartianSquid', 'Dorado', 'Salmon', 'Barandy', 'Sturgeon', 'Man-o\'-War', 'Flying fish', 'Blowfish',
        'Moorfish', 'Sea Bass', 'Flatfish', 'Sea Bream', 'Octopus', 'Bonito', 'Black Porgy', 'Angler', 'Spearfish', 'Whale', 'Acheron', 'Rice Ball', 'Mozweed', 'Straw',
        'Faerie Drop', 'Stamp Card', 'Ship Parts', 'Glass Shard', 'Iron Scraps', 'LotteryStub', 'Ribs', 'Roast', 'Flank', 'Loins', 'Fire Seed', 'Wind Seed', 'Water Seed',
        'Earth Seed', 'Spirit Seed', 'Vigor Seed', 'Phoenix Seed', 'Holy Seed', 'StrengthSeed', 'Hard Seed', 'Speed Seed', 'Sage Seed', 'Strike Seed', 'Reflex Seed', 'Dodge Seed',
        'Sight Seed', 'Target Seed', 'Elixer', 'Elixer +', 'Wassail', 'Wassail +', 'Draught', 'Draught +', 'Dark Draught', 'Bird Drop', 'Rotten Meat', 'Bent Screw', 'Old Tire',
        'Dirty Filter', 'Burnt Plug', 'Rusty Pipe',
    ],
    weapon: [
        'Nothing', 'King\'s Sword', 'Flame Sword', 'Bowie Knife', 'Broken Sword', 'Short Sword', 'Moon Sword', 'Scramasax', 'Katzbalger', 'Broad Sword', 'BastardSword', 'Claymore',
        'PiercingEdge', 'Firangi', 'FeatherSword', 'Barbarossa', 'Ascension', 'Slicer', 'DamascusSwd', 'Dragon Blade', 'Royal Sword', 'GooKingSword', 'Cursed Sword', 'Chopsticks',
        'Jang\'do', 'Taegum', 'Ice Blade', 'Biter', 'Cleaver', 'Render', 'HiddenDagger', 'PointedStick', 'Baton', 'Sage\'s Staff', 'Magic Wand', 'Ruby Scepter', 'Reed Baton',
        'Wand of Air', 'WardingStaff', 'Rune Staff', 'BlessedStaff', 'Ouroboros', 'Skull Staff', 'Bamboo Stick', 'Log', 'Steel Bat', 'Spiked Rod', 'Mace', 'Quarterstaff',
        'Stone Club', 'Flail', 'Crusher', 'Giant Club', 'Pole', 'Nunchaku', 'Earthbreaker', 'Cudgel', 'Linked Pole', 'MultiGun', 'Scattershot', 'Flintlock', 'Sparkler', 'Arquebus',
        'Flamethrower', 'Repeater', 'Electrifier', 'Mortar', 'Culverin', 'Red Knuckles', 'Fork', 'Raptor Claws', 'Drill Punch', 'Homing Bomb', 'Rocket Punch', 'Toxic Claws',
        'Stunner', 'Atomic Punch', 'Ghostbuster', 'Mass Driver', 'Power Glove', 'Flame Punch', 'Ice Punch', 'Weather Wand', 'Rusted Sword', 'Slayer', 'Earth Claws', 'Dragonslayer',
        'Battle Rod',
    ],
    armor: [
        'Nothing', 'LeatherArmor', 'Chain Cap', 'Cuirass', 'Scale Mail', 'AsbestosArmr', 'Amber BPlate', 'Brigandine', 'Full Plate', 'Silver Mail', 'Magma Armor', 'MithrilArmor',
        'BlizzardMail', 'Force Armor', 'DamascusMail', 'Mist Armor', 'King\'s Armor', 'Life Armor', 'Dragon Armor', 'Gargantua', 'Chopam Plate', 'Clothing', 'Waistcloth',
        'Ranger Garb', 'FightingRobe', 'Wetsuit', 'Lgt.Clothing', 'Armored Vest', 'Wolfskin', 'Burglar Garb', 'Gideon\'sGarb', 'ManlyClothes', 'Fancy Dress', 'Crepe Cape',
        'Mage\'s Robes', 'Short Skirt', 'Party Dress', 'Robe of Wind', 'Sage\'s Frock', 'Holy Robe', 'PhantomDress', 'Diana\'sDress', 'Angel\'s Vest', 'Star Dress', 'Royal Armor',
        'Steel BPlate', 'Midas\' Armor', 'Stout Mail', 'Stout Mail', 'Booster', 'Panzer', 'Maelstrom', 'Gravedigger', 'Orihalcyon', 'Defender', 'Quicksilver', 'Mithril Rig',
        'Psychometer', 'Lightning', 'Fire Rig', 'Whirlwind', 'Water Rig', 'Earth Rig', 'Heavy Armor', 'Spirit Armor', 'Light Armor', 'Flame Armor', 'Wind Armor', 'Hydro Armor',
        'Earth Armor',
    ],
    other: [
        'Nothing', 'Bandana', 'Hairband', 'Brass Helm', 'Glass Domino', 'Long Boots', 'Dress Shoes', 'Divine Helm', 'Combat Boots', 'Spats', 'DamacsusHelm', 'Dragon Helm',
        'Titan\'s Boots', 'Wisdom Ring', 'Speed Boots', 'Hawk\'s Ring', 'Artemis\' Cap', 'Hunting Cap', 'Winged Boots', 'Dream Ring', 'UV Goggles', 'Balance Ring', 'Bell Collar',
        'Holy Mantle', 'Cupid\'s Lyre', 'Ivory Bangle', 'Ring of Fire', 'Ring of Wind', 'Ring of Ice', 'Ring of Clay', 'Aura Ring', 'Barrier Ring', 'Life Sandals', 'Light Bangle',
        'Talisman', 'Diamond Ring', 'Topaz Tear', 'Poison Ward', 'Healing Ring', 'Dragon Tear', 'Shaman\'sRing', 'Soul Ring', 'Spirit Ring', 'Soul Gem', 'Midas Stone', 'Coupons',
        'Fire Ward', 'Wind Ward', 'Water Ward', 'Earth Ward', 'Astral Ward', 'Body Ward', 'HarmonicRing', 'Red Cape', 'Toothpick', 'Wooden Rod', 'Bamboo Rod', 'Deluxe Rod',
        'Angling Rod', 'Spanner', 'Master\'s Rod', 'Silver Top', 'Gold Top', 'Platinum Top', 'Twister', 'Warbler', 'Dancer', 'Popper', 'Flattop', 'Swisher', 'Floater', 'Hanger',
        'Deep Diver', 'Baby Frog', 'Toad', 'Fat Frog', 'Straight', 'Tail', 'Crab', 'Spoon', 'King Frog', 'Demon\'s Helm', 'BronzeShield', 'Buckler', 'Face Guard', 'Medallion',
    ],
    key: [
        '', 'Sluice Key', 'Fire Gem', 'Wind Gem', 'Water Gem', 'Earth Gem', 'Flawed Gem', 'Wind Flute', 'Jadestone', 'Crank', 'Insurance', 'Insurance', 'Insurance', 'Insurance',
        'Insurance', 'Insurance', 'Insurance', 'Insurance', 'Salt Stone', 'Wave Stone', 'Jar', 'Blue Charm', 'Yellow Charm', 'Red Charm', 'Lead Ball', 'Lead Ball', 'Lead Ball',
        'Lead Ball', 'Lead Ball', 'Lead Ball', 'Lead Ball', 'Bronze Ball', 'Iron Ball', 'Brass Ball', 'Tin Ball', 'Copper Ball', 'Silver Ball', 'ElectrumBall', 'Gold Ball',
        'PlatinumBall', 'Castle Key', 'Won-qu\'s Gem', 'Bead', 'Bond', 'Bell',
    ],
};
