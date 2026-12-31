/*! Derived from retro-save-docs (CC0-1.0) and opensuiko (MIT, Copyright (c) 2026 菊花男) */

/*
 * The game's places. It names one by a zone of the World Map and a number in it, and keeps each in a file of its
 * own; a place that is in several zones, or in several files, is one place here. Its screens are the Map's floors.
 */
export const SUIKODEN_GAME_ID = 'suikoden';
export const SUIKODEN_MENUS_ID = 'menus';
/** The story's marks, a byte at a time, and who has joined, a byte each. */
export const SUIKODEN_MARKS_SET = 'marks';
export const SUIKODEN_JOINED_SET = 'joined';
/** Everyone who is or was with the party, on the game's own list or not. */
export const SUIKODEN_MET_SET = 'met';
/** Who can join now, and who waits for something: made by the decoder, a byte each. */
export const SUIKODEN_CALLS_SET = 'calls';

export interface SuikodenPlace {
    readonly id: string;
    readonly name: string;
    /** Its files on the disc; most have one. */
    readonly files: readonly string[];
    /** Whether its first screen is out of doors with houses around it. */
    readonly isTown?: true;
    /** What the disc's screens don't say of themselves, by file and screen. */
    readonly rooms?: Readonly<Record<string, string>>;
}

const place = (file: string, name: string, more: Pick<SuikodenPlace, 'isTown' | 'rooms'> = {}): SuikodenPlace => ({ id: file.toLowerCase(), name, files: [file], ...more });
const town = (file: string, name: string, rooms: Readonly<Record<string, string>> = {}): SuikodenPlace => place(file, name, { isTown: true, rooms });
const castle = (level: number, letter: string, files: string, rooms: Readonly<Record<string, string>> = {}): SuikodenPlace => ({
    id: `headquarters-${level}`, name: 'Headquarters', files: [...files].map(end => `VB5${letter}${end}`), rooms,
});

/* Whose house it is stays out of its name when they are a Star: nobody is named before they are met (SUIKO-06). */
const GREGMINSTER = {
    1: 'Home', 2: 'Home, upstairs', 3: 'Inn', 4: 'Inn, upstairs', 5: 'Room at the inn', 6: 'Shops', 8: 'Rune shop', 9: 'Mansion', 10: 'Mansion, room', 11: 'Appraiser', 16: 'Kraze’s mansion', 17: 'Gate',
};
const ROCKLAND = { 3: 'Grady’s mansion', 4: 'Inn', 5: 'Item shop', 6: 'Armory', 7: 'Grady’s mansion, room 1', 8: 'Grady’s mansion, room 2', 9: 'Grady’s mansion, room 3', 10: 'Grady’s dungeon' };
const LENANKAMP = { 1: 'Under the inn', 2: 'Inn', 3: 'Inn, upstairs' };
const SARADY = { 1: 'Inn', 2: 'Shop', 3: 'Back room' };

export const SUIKODEN_PLACES: readonly SuikodenPlace[] = [
    town('VA1', 'Gregminster', GREGMINSTER),
    place('VAA', 'Imperial Palace'),
    town('VA2', 'Rockland', ROCKLAND),
    town('VA3', 'Lenankamp', LENANKAMP),
    place('VA4', 'Magician’s Island'),
    place('VA4B', 'The Sky'),
    town('VA5', 'Sarady', SARADY),
    place('VA6', 'Kwaba'),
    place('VA7', 'Mt. Seifu'),
    place('VA8', 'Mt. Tigerwolf', { rooms: { 10: 'Inn' } }),
    place('VA9', 'Flying Garden'),
    place('VAAD', 'Clearing'),
    town('VB1', 'Seika', { 5: 'School' }),
    town('VB2', 'Kaku', { 5: 'Tavern', 6: 'Under the tavern' }),
    town('VB3', 'Kouan', { 2: 'Inn', 11: 'Mansion, roof', 12: 'Mansion, attic', 13: 'Mansion, east', 14: 'Mansion, store', 15: 'Mansion, room', 17: 'Mansion, trap room', 20: 'Mansion', 28: 'Mansion, wheel', 29: 'Mansion, passage', 30: 'Mansion, last room' }),
    place('VB4', 'Garan'),
    place('VB5', 'Castle of Toran'),
    place('VB5G', 'Castle of Toran, caves'),
    place('VB6', 'Great Forest', { rooms: { 0: 'Entrance', 6: 'Village of the Kobolds' } }),
    place('VB7', 'Castle of Toran, hall'),
    place('VB7A', 'Castle of Toran, great hall'),
    place('VB7D', 'Roadside'),
    place('VB8', 'Pirates’ Fortress'),
    place('VB9', 'Headquarters, by night'),
    { id: 'lake-toran', name: 'Lake Toran', files: ['VB5I0', 'VB5I2', 'VB5I3', 'VB5I4'] },
    castle(1, 'A', 'G12B'),
    castle(2, 'B', 'G1234AB'),
    castle(3, 'C', 'G1234ABC'),
    place('VC1', 'Dwarf Trail'),
    town('VC2', 'Village of the Dwarves'),
    place('VC3', 'Dwarves’ Vault'),
    place('VC4', 'Village of the Elves'),
    place('VC5', 'Village of the Elves, below'),
    place('VC6', 'Pannu Yakuta'),
    place('VCD', 'Village of the Elves, by dusk'),
    town('VD1', 'Antei'),
    town('VD2', 'Teien'),
    town('VD3', 'Rikon'),
    place('VD4', 'Hermitage', { rooms: { 0: 'Outside', 1: 'Inside' } }),
    place('VD5', 'Soniere'),
    place('VD6', 'Scarleticia'),
    place('VD7', 'Northern Checkpoint'),
    town('VE1', 'Warriors’ Village'),
    place('VE2', 'Qlon', { rooms: { 0: 'Outside', 1: 'Temple' } }),
    place('VE3', 'Neclord’s Castle', { rooms: { 0: 'Outside' } }),
    place('VE4', 'Lorimar'),
    place('VE6', 'Neclord’s Castle, outside'),
    place('VF1', 'Dragon’s Den'),
    place('VF2', 'Seek Valley'),
    place('VF3', 'Dragon Knights’ Fortress'),
    place('VF4', 'Seek Valley, below the peak'),
    town('VG1', 'Kirov'),
    town('VG2', 'Kalekka'),
    place('VG3', 'Secret Factory'),
    place('VH1', 'Moravia', { rooms: { 0: 'Outside' } }),
    place('VH2', 'Maneuvers Site'),
    town('VI1', 'Hidden Village'),
    town('VI2', 'Hidden Village (later)'),
    place('VS2', 'Shasarazade'),
    place('VS1', 'Shasarazade (later)'),
    town('VAC', 'Gregminster (later)', GREGMINSTER),
    place('VAD', 'Imperial Palace (later)'),
    town('VZ2', 'Rockland (later)', ROCKLAND),
    town('VZ3', 'Lenankamp (later)', LENANKAMP),
    town('VZ5', 'Sarady (later)', SARADY),
    place('VZ1', 'Outside Gregminster'),
];

/** The last three files of zone 11 have no ground: they are the film after the last fight, and what follows it. */
export const SUIKODEN_FILMS: ReadonlySet<string> = new Set(['VZ7', 'VZ8', 'VZV']);

const HEADQUARTERS = ['CG', 'C1', 'C2', 'C3', 'C4', 'CA', 'CB', 'CC', 'BG', 'B1', 'B2', 'B3', 'B4', 'BA', 'BB', null, 'AG', 'A1', 'A2', null, null, null, 'AB'].map(end => (end === null ? null : `VB5${end}`));
const list = (files: string): (string | null)[] => files.split(' ').map(file => (file === '-' ? null : `V${file}`));
/** The areas of the lake's shore and of the lake itself share those from 0x10 on. */
const LAKE_FROM_16 = [...HEADQUARTERS, null, ...list('B7A B7D B8 B9 B5I0 B5I2 B5I3 B5I4 B5G')];
const upTo16 = (files: string): (string | null)[] => [...list(files), ...Array.from({ length: 16 }, () => null)].slice(0, 16);

/** An earlier form of Qlon's caves, whose doors don't fit its own screens: nothing in the game leads there. */
export const SUIKODEN_LEFT_OUT: ReadonlySet<string> = new Set(['VE5']);

/** Each zone's files, by the area's number in it. */
export const SUIKODEN_ZONES: readonly (readonly (string | null)[])[] = [
    list('A1 A2 A3 A4 A5 A6 A7 A8 A8 AA A4B AAD'),
    [...upTo16('B1 B2 B3 B4 B5 B6 B7 A6'), ...LAKE_FROM_16],
    list('C1 C2 C3 C4 C5 C6 B6 C1 CD'),
    list('D1 D2 D3 D5 D6 D7 B4 E4 F1'),
    list('E1 E2 E3 E4 E5 E6'),
    list('F1 F2 F3 A9 F4'),
    list('G1 G2 G3 G2'),
    list('H1 D7 H2'),
    list('I1 I2'),
    [...upTo16('S2 B2 G1 B8 B5 D2 B7'), ...LAKE_FROM_16, 'VS1'],
    list('D4 D4 D3'),
    list('AC Z2 Z3 Z5 A6 A7 A8 A8 AD Z7 Z8 Z1 ZV'),
];

export interface SuikodenWorldPart {
    readonly zone: number;
    readonly letter: string;
    readonly id: string;
    readonly name: string;
}
/** The parts of the World Map, by the zone each belongs to; the eighth has none. */
export const SUIKODEN_WORLDS: readonly SuikodenWorldPart[] = (
    [[0, 'A', 'Gregminster'], [1, 'B', 'Toran'], [2, 'C', 'Great Forest'], [3, 'D', 'Antei'], [4, 'E', 'Lorimar'], [5, 'F', 'Seek Valley'], [6, 'G', 'Kalekka'], [7, 'H', 'Moravia'], [9, 'J', 'Lake Toran'], [10, 'K', 'Dunan River'], [11, 'Z', 'Gregminster (later)']] as const
).map(([zone, letter, name]) => ({ zone, letter, id: `world-${letter.toLowerCase()}`, name: `World Map, ${name}` }));

const OF_FILE: ReadonlyMap<string, { place: SuikodenPlace; part: number }> = new Map(SUIKODEN_PLACES.flatMap(p => p.files.map((file, part) => [file, { place: p, part }] as const)));
/** A place's screens are numbered apart by the file they are in. */
const SCREENS_A_FILE = 100;

export const suikodenPlaceOf = (file: string): SuikodenPlace | undefined => OF_FILE.get(file)?.place;
export const suikodenFileOf = (zone: number, area: number): string | null => SUIKODEN_ZONES[zone]?.[area] ?? null;
export const suikodenRoom = (file: string, screen: number): number => (OF_FILE.get(file)?.part ?? 0) * SCREENS_A_FILE + screen;
export const suikodenWorldOf = (zone: number): SuikodenWorldPart | undefined => SUIKODEN_WORLDS.find(w => w.zone === zone);

/** What a screen is called: by what it is where that is known, by its number where not. */
export function suikodenRoomName({ files, isTown, rooms, name }: SuikodenPlace, file: string, screen: number): string {
    const [room, part] = [suikodenRoom(file, screen), files.indexOf(file)];
    const known = rooms?.[String(room)];
    if (known !== undefined) return known;
    if (isTown) return screen === 0 ? 'Outside' : `House ${screen}`;
    if (files.length === 1) return screen === 0 ? name : `Part ${screen + 1}`;
    return screen === 0 ? `Area ${part + 1}` : `Area ${part + 1}, part ${screen + 1}`;
}
