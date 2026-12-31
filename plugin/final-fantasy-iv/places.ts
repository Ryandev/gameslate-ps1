/*
 * The game's places. It has 384 maps by number, and shows most of them a name such as "2F" as one comes in; which of them
 * make one place is told here, and so is what the unnamed ones are. The numbers are the game's, in base sixteen as its
 * own lists have them.
 */
export const FFIV_GAME_ID = 'final-fantasy-iv';
export const FFIV_MENUS_ID = 'menus';
/** What the game keeps a mark for, a byte at a time: what has happened, and which chests are open. */
export const FFIV_EVENTS_SET = 'events';
export const FFIV_CHESTS_SET = 'chests';
/** The app's own: which things are in the bag or worn, a bit each. */
export const FFIV_OWNED_SET = 'owned';

export interface FfivFloor {
    readonly map: number;
    readonly name: string;
}
export interface FfivPlace {
    readonly id: string;
    readonly name: string;
    readonly floors: readonly FfivFloor[];
}

/** "024 Outside, 02a 1F" as floors. */
const place = (id: string, name: string, floors: string): FfivPlace => ({
    id, name, floors: floors.split(', ').map(floor => ({ map: Number.parseInt(floor.slice(0, 3), 16), name: floor.slice(4) })),
});

export const FFIV_PLACES: readonly FfivPlace[] = [
    place('baron', 'Baron', '000 Outside, 00b Inn, 00c Weapon Shop, 0ec Item Shop, 00d West house, 00e East house, 044 Old house, 069 Training Room, 097 Devil’s Road'),
    place('castle-baron', 'Castle Baron', '024 Outside, 02a 1F, 02b 2F, 08a 3F, 02c Throne Room, 0d5 Throne Room (later), 02d West stairs, 02e East store, 031 Barracks, 02f Dungeon stairs, 030 Dungeon, 032 West Tower 1F, 033 West Tower 2F, 034 West Tower room, 035 East Tower 1F, 036 East Tower 2F, 037 East Tower 3F, 038 East Tower B1F, 039 East Tower B2F, 066 Black Magic Lab, 067 White Magic Lab, 0c3 Airship dock'),
    place('waterway', 'Old Waterway', '03a Waterway, 03b B3F, 03e B2F, 03d Save room, 03c B1F'),
    place('mist', 'Mist', '001 Outside, 0e0 Inn, 0e1 Weapon Shop, 0e2 Armor Shop, 00f House'),
    place('mist-cave', 'Mist Cave', '06c Mist Cave'),
    place('kaipo', 'Kaipo', '002 Outside, 010 Inn, 011 Pub, 012 House, 0e3 Weapon Shop, 0e4 Armor Shop'),
    place('water-cavern', 'Water Cavern', '06f South, 070 B2F, 054 Save room, 071 B3F, 072 B2F north, 073 North, 083 Secret Area'),
    place('waterfall', 'Waterfall', '076 Lake, 075 B2F, 074 Waterfall'),
    place('damcyan', 'Damcyan Castle', '025 Outside, 03f 1F, 040 2F, 041 3F, 042 Dungeon, 043 B1F'),
    place('antlion', 'Antlion Cave', '077 B1F, 07a Save room, 078 B2F, 07b Side room, 079 Antlion’s Nest'),
    place('mt-hobs', 'Mt. Hobs', '07e West, 081 Save point, 07f Summit, 080 East'),
    place('fabul', 'Fabul', '026 Outside, 047 1F, 048 2F, 049 Throne Room, 04a Crystal Room, 04b Weapons/Armor, 04c Inn, 04d East Tower, 04e East Tower 2F, 04f East Tower 3F, 050 West Tower, 051 West Tower 2F, 052 West Tower 3F'),
    place('mysidia', 'Mysidia', '003 Outside, 013 Pub, 014 Inn, 0e5 Weapon Shop, 0e6 Armor Shop, 0e7 Item Shop, 016 House of Prayer, 088 Crystal Room, 017 Prayer Room, 133 Prayer Room (later), 089 Devil’s Road'),
    place('mt-ordeals', 'Mt. Ordeals', '084 Foot, 085 Elev. 3, 086 Elev. 7, 087 Summit'),
    place('mythril', 'Mythril Village', '004 Outside, 0e8 Inn, 0e9 Weapon Shop, 0ea Armor Shop, 0eb Item Shop'),
    place('troia', 'Troia', '005 Outside, 007 Inn, 008 Weapon Shop, 009 Armor Shop, 00a Item Shop, 018 Pub, 019 Pub 2F, 01a Court of Kings, 01c Black Chocobo Farm, 01d Black Chocobo Farm yard'),
    place('troia-castle', 'Troia Castle', '027 Outside, 055 1F, 056 2F, 057 Crystal Room, 058 Sickroom, 059 Stores, 05a Stores B1F west, 05b Stores B1F middle, 05c Stores B1F east, 05d Stores B2F'),
    place('magnetic-cavern', 'Magnetic Cavern', '08c B1F, 08d B2F, 08e B2F side room, 08f B3F, 092 Save room, 090 B3F side room, 091 B3F passage, 093 B4F, 0a1 Save room (B4F), 094 Crystal Room'),
    place('zot', 'Tower of Zot', '098 1F, 099 2F, 09a 3F, 09c 4F, 09d 5F, 0a2 Save room, 09e 6F, 09f 7F'),
    place('agart', 'Agart', '006 Outside, 045 Weapon Shop, 046 Armor Shop, 01e Observatory, 01f Telescope Room, 020 Inn, 08b Well'),
    place('chocobo-village', 'Chocobo Village', '021 Chocobo Village'),
    place('chocobo-forest-fabul', 'Chocobo Forest', '0cf Chocobo Forest'),
    place('chocobo-forest-ordeals', 'Chocobo Forest', '0d1 Chocobo Forest'),
    place('chocobo-forest-baron', 'Chocobo Forest', '0d2 Chocobo Forest'),
    place('chocobo-forest-troia', 'Chocobo Forest', '0d3 Chocobo Forest'),
    place('chocobo-forest-mist', 'Chocobo Forest', '0d4 Chocobo Forest'),
    place('eblan-castle', 'Eblan Castle', '028 Outside, 05e 1F, 05f 2F, 060 Throne Room, 061 West Tower, 062 West Tower 2F, 063 East Tower, 064 East Tower 2F, 065 Basement'),
    place('cave-eblan', 'Cave Eblan', '0c7 B1F, 0c8 B2F, 0cb Inn, 0cc Weapons/Armor, 0ce Sickroom, 0c9 Pass to Babil, 0ca Upper pass, 0cd Save room'),
    place('babil', 'Tower of Babil', '0a7 1F, 0a8 B2F, 0a9 B3F, 0a6 Save room, 0aa B4F, 0ac B5F, 0ab Crystal Room'),
    place('adamant-grotto', 'Adamant Grotto', '0a0 Adamant Grotto'),
    place('giant', 'Giant of Babil', '0b5 Mouth, 0b6 Neck, 0b7 Chest, 0b9 Stomach, 0ba Passage, 0bc Stairwell, 0bd Core'),
    place('dwarven-castle', 'Dwarven Castle', '107 Outside, 108 1F, 109 Throne Room, 10d Crystal Room, 10e 2F east, 111 2F west, 10a B1F, 112 Sickroom, 10b B2F, 10f Dwarven Base, 110 East Tower, 113 West Tower, 11b 4F, 119 East Tower 5F, 11a West Tower 5F, 120 Rally-ho Pub, 129 Developers’ Room, 12a Music Room, 12b Nap Room'),
    place('babil-below', 'Tower of Babil', '121 1F, 122 2F, 116 2F west room, 115 2F east room, 123 3F, 124 4F, 118 4F north room, 117 4F south room, 114 Save rooms, 125 5F, 12d Super Cannons, 126 6F, 127 7F, 128 8F'),
    place('babil-underworld', 'Babil-Underworld', '11d Babil-Underworld, 11e 7F, 11f 6F'),
    place('tomra', 'Tomra', '101 Outside, 104 Inn, 105 Weapons/Armor, 132 Item Shop, 106 Store'),
    place('kokkol', 'Kokkol’s Smithy', '100 Outside, 102 1F, 103 2F'),
    place('cave-of-summons', 'Cave of Summons', '136 B1F, 137 B2F, 138 B3F, 13a B4F, 13b Way out'),
    place('land-of-summons', 'Land of Summons', '13c Outside, 13d House, 13e Library, 13f Library below, 140 Library hall, 141 Weapon Shop, 142 Armor Shop, 143 Inn'),
    place('sealed-cave', 'Sealed Cave', '144 Entrance, 14a B1F, 14b B1F east room, 14c B1F west room, 14d B2F, 14e B2F west room, 14f B2F middle room, 150 B2F east room, 151 B2F passage, 153 B2F lower passage, 152 B3F, 154 B3F store, 156 Save room, 158 Small rooms, 155 B4F, 157 B5F, 159 Crystal Room'),
    place('sylvan-cave', 'Sylvan Cave', '145 B1F, 146 B2F, 147 B3F, 148 Treasury, 149 House'),
    place('lunar-whale', 'Lunar Whale', '12c Inside, 12f Inside (later)'),
    place('cave-bahamut', 'Cave Bahamut', '15a B1F, 15b B2F, 15c B3F'),
    place('crystal-palace', 'Crystal Palace', '160 1F, 161 2F'),
    place('lunar-path-west', 'Lunar Path', '163 Lunar Path'),
    place('lunar-path-east', 'Lunar Path', '164 Lunar Path'),
    place('hummingway-cave', 'Hummingway’s Cave', '165 1F'),
    place('lunar-subterrane', 'Lunar Subterrane', '167 B1, 168 B2, 169 B3, 16a B4, 173 B4 west room, 174 B4 east passage, 16b B5, 175 B5 middle passage, 176 B5 south passage, 177 B5 east room, 178 B5 save room, 16c B6, 179 B6 passage, 16d B7, 17a B7 middle room, 17b B7 save room, 17c B7 east room'),
    place('lunar-core', 'Lunar Core', '16e Upper, 16f Second, 170 Third, 171 Fourth, 172 Lowest'),
];

/** The worlds, by the game's number. Their maps say no more than that: which there are is the story's to tell. */
export const FFIV_WORLDS = [{ id: 'overworld' }, { id: 'underworld' }, { id: 'moon' }] as const;
export const FFIV_WORLD_NAME = 'World Map';

const maps = (list: string): ReadonlySet<number> => new Set(list.split(' ').map(n => Number.parseInt(n, 16)));
/** Maps only a scene goes to: the player walks nowhere there. */
export const FFIV_FILMS = maps('015 053 068 06a 07c 096 09b 0a3 0a4 0a5 0ad 0c0 0c1 0c2 0c4 0c6 0d0 0d6 0d7 0d9 0da 0ed 0ee 0ef 0f0 12e');
/** Maps nothing in the game leads to: earlier forms, copies and empty numbers. */
export const FFIV_LEFT_OUT = maps(
    '01b 022 023 029 06b 06d 06e 07d 082 095 0ae 0af 0b0 0b1 0b2 0b3 0b4 0b8 0bb 0be 0bf 0c5 0d8 0db 0dc 0dd 0de 0df 0f1 0f2 0f3 0f4 0f5 0f6 0f7 0f8 0f9 0fa 0fb 0fc 0fd 0fe 0ff 10c 11c 130 131 134 135 139 15d 15e 15f 162 166 17d 17e 17f',
);

const OF_MAP: ReadonlyMap<number, { readonly place: FfivPlace; readonly floor: FfivFloor }> = new Map(FFIV_PLACES.flatMap(p => p.floors.map(floor => [floor.map, { place: p, floor }] as const)));
export const ffivPlaceOf = (map: number): FfivPlace | undefined => OF_MAP.get(map)?.place;
export const ffivFloorOf = (map: number): FfivFloor | undefined => OF_MAP.get(map)?.floor;
