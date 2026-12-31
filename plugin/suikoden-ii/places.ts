/*! Derived from retro-save-docs (CC0-1.0) */
import { guardNotNull } from '@mabelguide/sdk';

/*
 * The game's places. It names one by a zone of the World Map and a number in it, and keeps each in a file of its own.
 * A place here is the files one walks between. The same town at another time of the story has files of its own, and is
 * a place of its own here, called "later": what has changed is seen only once one is there.
 */
export const SUIKODEN2_GAME_ID = 'suikoden-ii';
export const SUIKODEN2_MENUS_ID = 'menus';
/** The story's marks, and what was taken, a byte at a time. */
export const SUIKODEN2_MARKS_SET = 'marks';
export const SUIKODEN2_TAKEN_SET = 'taken';
/** Who has joined, whom the player has met as one of theirs, and who can join now, a byte for each person. */
export const [SUIKODEN2_JOINED_SET, SUIKODEN2_MET_SET, SUIKODEN2_CALLS_SET] = ['joined', 'met', 'calls'] as const;
/** The towns that were come to, by the game's own numbers for them. */
export const SUIKODEN2_TOWNS_SET = 'towns';

export interface Suikoden2Place {
    readonly id: string;
    readonly name: string;
    /** Its files on the disc, by the zone's letter and their number: VA03. */
    readonly files: readonly string[];
    /** What a screen is called, by its file and number. */
    readonly rooms: Readonly<Record<string, string>>;
}

const files = (list: string): string[] => list.split(' ').map(file => `V${file}`);
/** `rooms`: each screen's name, as "A03:0 Outside". */
const place = (name: string, list: string, rooms: readonly string[] = []): Suikoden2Place => {
    const own = files(list);
    return {
        id: (own[0] ?? '').toLowerCase(), name, files: own,
        rooms: Object.fromEntries(rooms.map(room => [`V${room.slice(0, room.indexOf(' '))}`, room.slice(room.indexOf(' ') + 1)])),
    };
};
const later = (name: string, times = 1): string => `${name} (later${times === 1 ? '' : `, ${times}`})`;
/** A town with its streets on the first screen and its houses on the second. */
const town = (name: string, file: string): Suikoden2Place => place(name, file, [`${file}:0 Outside`, `${file}:1 Indoors`]);
const cityOf = (file: string): string[] => [`${file}:0 Gate`, `${file}:1 Outside`];

export const SUIKODEN2_PLACES: readonly Suikoden2Place[] = [
    place('Tenzan Pass, camp', 'A01 A09', ['A01:0 Camp']),
    place('Tenzan Pass', 'A11 A23 A10'),
    place(later('Tenzan Pass'), 'A25 A22 A24'),
    place('Kyaro', 'A03 A05 A12', ['A03:0 Outside', 'A03:1 Indoors', 'A05:0 Dojo', 'A12:0 Dojo, indoors']),
    place('Kyaro, barracks', 'A06 A07', ['A06:0 Outside', 'A06:1 Yard', 'A07:0 Cells']),
    place('Mercenary Fortress', 'B02 B11 B13', ['B02:0 Outside', 'B11:0 Ground floor', 'B11:1 Upstairs', 'B11:2 Below', 'B13:0 Balcony']),
    place(later('Mercenary Fortress'), 'B14', ['B14:0 Ground floor', 'B14:1 Upstairs', 'B14:2 Below']),
    place(later('Mercenary Fortress', 2), 'B15 B19', ['B15:0 Outside', 'B19:0 Ground floor', 'B19:1 Upstairs', 'B19:2 Below']),
    place(later('Mercenary Fortress', 3), 'B10'),
    town('Toto', 'B03'),
    place(later('Toto'), 'B04 B12', ['B04:0 Outside', 'B12:0 Shrine']),
    town('Ryube', 'B05'),
    town(later('Ryube'), 'B18'),
    place(later('Ryube', 2), 'B06 B16', ['B06:0 Outside', 'B16:0 Outside, at dusk']),
    place('Unicorn Woods', 'B07 B09'),
    place('North Sparrow Pass', 'B08'),
    place(later('North Sparrow Pass'), 'B17'),
    place(later('North Sparrow Pass', 2), 'B21'),
    place('Muse', 'C01 C21 C09 C10 C11', [...cityOf('C01'), 'C21:0 Indoors', 'C09:0 City hall', 'C10:0 Hall', 'C10:1 Cells', 'C11:0 Hill']),
    place(later('Muse'), 'C02 C28', [...cityOf('C02'), 'C02:2 Indoors', 'C28:0 City hall']),
    place(later('Muse', 2), 'C16', cityOf('C16')),
    place(later('Muse', 3), 'C24', cityOf('C24')),
    place(later('Muse', 4), 'C25 C27', [...cityOf('C25'), 'C27:0 City hall']),
    place(later('Muse', 5), 'C26 C31', [...cityOf('C26'), 'C31:0 Hill']),
    place('White Deer Inn', 'C04', ['C04:0 Outside', 'C04:1 Indoors']),
    place('Coronet', 'C06 C17 C18 C19 C23', ['C06:0 Outside', 'C06:1 Indoors', 'C18:0 Harbor']),
    place('Muse-Highland Checkpoint', 'C07'),
    place(later('Muse-Highland Checkpoint'), 'C22'),
    place('Highland camp', 'C30 C08', ['C30:0 Way in', 'C30:1 Camp', 'C08:0 Tents']),
    place('Sindar Ruins', 'C12'),
    place(later('Sindar Ruins'), 'C13 C14'),
    place('Kuskus', 'D01 D15 D16', ['D01:0 Outside', 'D01:1 Indoors', 'D16:0 Harbor']),
    place(later('Kuskus'), 'D20', ['D20:0 Outside', 'D20:1 Indoors']),
    place('Radat', 'D05 D19 D18 D02', ['D05:0 Outside', 'D19:0 Indoors', 'D18:0 Road', 'D02:0 Bridge and banks']),
    place(later('Radat'), 'D08'),
    place('South Window', 'D03 D17', ['D03:0 Outside', 'D17:0 Indoors']),
    place('North Window', 'D04 D10 D11 D12 D13 D14', ['D04:0 Outside', 'D11:0 Hall']),
    place('Cave of the Wind', 'D06'),
    place('Woods, by night', 'D07 D09'),
    place('Greenhill', 'E01 E06 E07 E10', [...cityOf('E01'), 'E06:0 Academy, outside', 'E07:0 Academy, ground floor', 'E07:1 Academy, upstairs', 'E10:0 Indoors']),
    place('Greenhill, woods', 'E03 E14'),
    place(later('Greenhill, woods'), 'E15 E08'),
    place(later('Greenhill'), 'E16 E17', [...cityOf('E16'), 'E17:0 Academy, ground floor', 'E17:1 Academy, upstairs']),
    place(later('Greenhill', 2), 'E13', cityOf('E13')),
    town('Forest Village', 'E02'),
    place('Path to Matilda', 'E04'),
    place(later('Path to Matilda'), 'E09'),
    place('Muse-Greenhill Checkpoint', 'E05'),
    place('Rokkaku Hamlet', 'F01'),
    place('Gregminster', 'F04 F02 F03', ['F04:0 Palace', 'F02:0 Outside', 'F03:0 Indoors', 'F03:7 Indoors, more houses']),
    place('Banner', 'F05', ['F05:0 Outside', 'F05:1 Indoors']),
    place('Banner Pass', 'F06 F07'),
    place('Tinto', 'G01 G08 G09 G14', ['G01:0 Outside', 'G08:0 Indoors', 'G08:1 Indoors, upstairs', 'G09:0 Mayor’s house', 'G14:0 Outside, by night']),
    place(later('Tinto'), 'G17 G18', ['G17:0 Outside', 'G18:0 Indoors', 'G18:1 Indoors, upstairs']),
    place('Tinto Mine', 'G02 G15 G10 G11'),
    place('Crom', 'G03 G13', ['G03:0 Outside', 'G13:0 Indoors', 'G13:1 Indoors, upstairs']),
    place('Twin Head Pass', 'G04 G16 G05'),
    town('Drakemouth Village', 'G06'),
    town('Tigermouth Village', 'G07'),
    place('Lakewest', 'H02', ['H02:0 Outside', 'H02:1 Indoors']),
    place('Two River', 'H01 H05 H06 H11 H04', ['H01:0 Human district', 'H11:0 Human district, indoors', 'H05:0 Kobold district', 'H05:1 Kobold district, indoors', 'H06:0 Winger district', 'H06:1 Winger district, indoors', 'H04:0 Sewers']),
    place(later('Two River'), 'H12'),
    place(later('Two River', 2), 'H13 H14 H15 H16 H17', ['H13:0 Human district', 'H17:0 Human district, indoors', 'H14:0 Kobold district', 'H14:1 Kobold district, indoors', 'H16:0 Winger district', 'H16:1 Winger district, indoors', 'H15:0 Sewers']),
    place('Kobold Village', 'H03 H09', ['H03:0 Outside', 'H03:1 Indoors']),
    place('Kobold Village, woods', 'H10'),
    place('Rockaxe', 'I01 I02 I04 I05', ['I01:0 Outside', 'I01:1 Indoors']),
    place('Rockaxe Castle', 'I06 I07 I03 I08 I09 I10'),
    place('Muse-Matilda Checkpoint', 'I11'),
    town('Highway Village', 'I12'),
    place('Rakutei Mountain', 'I13 I15'),
    place('L’Renouille', 'J01 J02 J03 J10 J11 J04 J05 J07 J08 J16 J19'),
    town('Sajah', 'J17'),
    place('Headquarters, outside', 'K01', ['K01:0 Outside', 'K01:1 Outside, grown', 'K01:2 Outside, grown again']),
    place(later('Headquarters, outside'), 'K34', ['K34:0 Outside', 'K34:1 Outside, grown', 'K34:2 Outside, grown again']),
    place('Headquarters', 'K02 K03 K04 K05 K06 K07 K08 K09 K10 K11 K12 K13 K14 K15 K16 K17 K18 K19 K20 K21 K22 K23 K24 K25 K26', [
        'K02:1 Shops', 'K04:0 Rooms', 'K07:0 Great hall', 'K08:0 Tavern, inn and kitchen', 'K15:0 Roof', 'K22:0 Docks',
    ]),
    place(later('Headquarters'), 'K29 K30 K31 K32 K33 K35 K36 K37'),
];

/** Whether a floor has many houses on it, each with a door of its own. */
export const suikoden2HasHouses = (name: string): boolean => /^Indoors|district, indoors$/.test(name);

/** Pictures that only a scene shows, and the ones the game left out: nobody walks there, and the Map has nothing of them. */
export const SUIKODEN2_SCENES: ReadonlySet<string> = new Set(files([
    'A02 A04 A08 A13 A14 A15 A16 A17 A18 A19 A20 A21 A26 B01 B20 C03 C05 C15 C20 C29 E11 E12 G12 H07 H08 I14',
    'J06 J09 J12 J13 J14 J15 J18 J20 J21 J22 J23 J24 K27 K28',
].join(' ')));

export interface Suikoden2WorldPart {
    readonly letter: string;
    readonly id: string;
    readonly name: string;
}
const [ZONES, WORLD_ZONE] = ['ABCDEFGHIJK', 12];
/** The parts of the World Map, by the letter of the zone each belongs to; the sixth has none. */
export const SUIKODEN2_WORLDS: readonly Suikoden2WorldPart[] = (
    [['A', 'Kyaro'], ['B', 'Ryube'], ['C', 'Muse'], ['D', 'South Window'], ['E', 'Greenhill'], ['G', 'Tinto'], ['H', 'Two River'], ['I', 'Rockaxe'], ['J', 'Highland'], ['K', 'the lake']] as const
).map(([letter, name]) => ({ letter, id: `world-${letter.toLowerCase()}`, name: `World Map, ${name}` }));

const OF_FILE: ReadonlyMap<string, { place: Suikoden2Place; part: number }> = new Map(SUIKODEN2_PLACES.flatMap(p => p.files.map((file, part) => [file, { place: p, part }] as const)));
/** A place's screens are numbered apart by the file they are in. */
const SCREENS_A_FILE = 100;

export const suikoden2PlaceOf = (file: string): Suikoden2Place | undefined => OF_FILE.get(file)?.place;
export const suikoden2Room = (file: string, screen: number): number => (OF_FILE.get(file)?.part ?? 0) * SCREENS_A_FILE + screen;

/** A place's file, by the game's numbers for it; null for the World Map, and for what isn't a place. */
export function suikoden2FileOf(zone: number, area: number): string | null {
    const letter = ZONES[zone];
    return letter === undefined ? null : `V${letter}${String(area + 1).padStart(2, '0')}`;
}
export const suikoden2WorldOf = (zone: number, area: number): Suikoden2WorldPart | undefined => (zone === WORLD_ZONE ? SUIKODEN2_WORLDS.find(w => w.letter === ZONES[area]) : undefined);
export const isSuikoden2World = (zone: number): boolean => zone === WORLD_ZONE;

/** What a screen is called: by what it is where that is known, by its number where not. */
export function suikoden2RoomName({ name, files: own, rooms }: Suikoden2Place, file: string, screen: number): string {
    const known = rooms[`${file}:${screen}`];
    if (known !== undefined) return known;
    const part = own.indexOf(file);
    guardNotNull(OF_FILE.get(file), () => `${file} is no part of ${name}`);
    if (own.length === 1) return screen === 0 ? name : `Part ${screen + 1}`;
    return screen === 0 ? `Area ${part + 1}` : `Area ${part + 1}, part ${screen + 1}`;
}
