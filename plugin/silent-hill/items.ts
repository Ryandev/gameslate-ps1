import { CONSTANTS } from './decomp-addresses.js';

/*
 * What can be held, by the game's own numbers (the decomp's `InvItemId_`, `include/bodyprog/items/items.h`)
 * and the names two guides give (named in the message of the commit that added this file). The disc's own list has the
 * same 76, but for capitals and "(s)" (README). The numbers of things only a scene shows are left out.
 */
type Constant = Extract<keyof typeof CONSTANTS, `InvItemId_${string}`>;
export type ShItem = Exclude<Constant extends `InvItemId_${infer Name}` ? Name : never, 'Unequipped'>;
export type ShItemKind = 'supplies' | 'weapons' | 'keys' | 'things';

interface ShItemInfo {
    readonly label: string;
    readonly kind: ShItemKind;
    /** Its slot's number is how many are held; a gun's is its rounds, and the rest are had once. */
    readonly counted?: true;
}

const supply = (label: string): ShItemInfo => ({ label, kind: 'supplies', counted: true });
const weapon = (label: string): ShItemInfo => ({ label, kind: 'weapons' });
const key = (label: string): ShItemInfo => ({ label, kind: 'keys' });
const thing = (label: string): ShItemInfo => ({ label, kind: 'things' });

/** In the order each list draws them. */
export const SH_ITEMS: Readonly<Record<ShItem, ShItemInfo>> = {
    HealthDrink: supply('Health Drink'),
    FirstAidKit: supply('First Aid Kit'),
    Ampoule: supply('Ampoule'),
    HandgunBullets: supply('Handgun Bullets'),
    ShotgunShells: supply('Shotgun Shells'),
    RifleShells: supply('Rifle Shells'),
    KitchenKnife: weapon('Kitchen Knife'),
    SteelPipe: weapon('Steel Pipe'),
    Hammer: weapon('Hammer'),
    Axe: weapon('Axe'),
    Handgun: weapon('Handgun'),
    Shotgun: weapon('Shotgun'),
    HuntingRifle: weapon('Hunting Rifle'),
    Katana: weapon('Katana'),
    Chainsaw: weapon('Chainsaw'),
    RockDrill: weapon('Rock Drill'),
    HyperBlaster: weapon('Hyper Blaster'),
    HouseKey: key('House Key'),
    KeyOfWoodman: key('Key of “Woodman”'),
    KeyOfLion: key('Key of “Lion”'),
    KeyOfScarecrow: key('Key of “Scarecrow”'),
    PictureCard: key('Picture Card'),
    LibraryReserveKey: key('Library Reserve Key'),
    ClassroomKey: key('Classroom Key'),
    KGordonKey: key('K. Gordon Key'),
    DrawbridgeKey: key('Drawbridge Key'),
    LobbyKey: key('Lobby Key'),
    BasementKey: key('Basement Key'),
    BasementStoreroomKey: key('Basement Storeroom Key'),
    ExaminationRoomKey: key('Examination Room Key'),
    AntiqueShopKey: key('Antique Shop Key'),
    SewerKey: key('Sewer Key'),
    SewerExitKey: key('Sewer Exit Key'),
    KaufmannKey: key('Kaufmann Key'),
    SafeKey: key('Safe Key'),
    MotorcycleKey: key('Motorcycle Key'),
    KeyOfOphiel: key('Key of “Ophiel”'),
    KeyOfHagith: key('Key of “Hagith”'),
    BirdCageKey: key('Bird Cage Key'),
    KeyOfPhaleg: key('Key of “Phaleg”'),
    KeyOfBethor: key('Key of “Bethor”'),
    KeyOfAratron: key('Key of “Aratron”'),
    Flashlight: thing('Flashlight'),
    PocketRadio: thing('Pocket Radio'),
    NoteToSchool: thing('Note: school'),
    NoteDoghouse: thing('Note: doghouse'),
    Chemical: thing('Chemical'),
    GoldMedallion: thing('Gold Medallion'),
    SilverMedallion: thing('Silver Medallion'),
    RubberBall: thing('Rubber Ball'),
    Flauros: thing('Flauros'),
    PlasticBottle: thing('Plastic Bottle'),
    UnknownLiquid: thing('Unknown Liquid'),
    PlateOfTurtle: thing('Plate of “Turtle”'),
    PlateOfHatter: thing('Plate of “Hatter”'),
    PlateOfCat: thing('Plate of “Cat”'),
    PlateOfQueen: thing('Plate of “Queen”'),
    BloodPack: thing('Blood Pack'),
    DisinfectingAlcohol: thing('Disinfecting Alcohol'),
    Lighter: thing('Lighter'),
    VideoTape: thing('Video Tape'),
    Receipt: thing('Receipt'),
    Magnet: thing('Magnet'),
    Pliers: thing('Pliers'),
    Screwdriver: thing('Screwdriver'),
    Camera: thing('Camera'),
    RingOfContract: thing('Ring of Contract'),
    StoneOfTime: thing('Stone of Time'),
    AmuletOfSolomon: thing('Amulet of Solomon'),
    CrestOfMercury: thing('Crest of Mercury'),
    Ankh: thing('Ankh'),
    DaggerOfMelchior: thing('Dagger of Melchior'),
    DiskOfOuroboros: thing('Disk of Ouroboros'),
    GasolineTank: thing('Gasoline Tank'),
    ChannelingStone: thing('Channeling Stone'),
};

const isShItem = (name: string): name is ShItem => Object.hasOwn(SH_ITEMS, name);
export const SH_ITEM_NAMES: readonly ShItem[] = Object.keys(SH_ITEMS).filter(isShItem);

export const shItemNumber = (item: ShItem): number => CONSTANTS[`InvItemId_${item}`];
/** Its id in the catalogue, which is its counter's too: "item_65". */
export const shItemId = (item: ShItem): string => `item_${shItemNumber(item)}`;

const BY_NUMBER: ReadonlyMap<number, ShItem> = new Map(SH_ITEM_NAMES.map(item => [shItemNumber(item), item]));
export const shItemOf = (number: number): ShItem | undefined => BY_NUMBER.get(number);

/** What each gun fires. The Hyper Blaster needs nothing. */
export const SH_ROUNDS_FOR: ReadonlyMap<ShItem, ShItem> = new Map<ShItem, ShItem>([
    ['Handgun', 'HandgunBullets'],
    ['Shotgun', 'ShotgunShells'],
    ['HuntingRifle', 'RifleShells'],
]);

/**
 * The maps he picks up. The game keeps one bit for each floor and form of a place, and most pickups set several
 * at once (`Event_PaperMapTake`, `src/bodyprog/events/events_util.c`): any of them is the map held.
 */
export const SH_SHEETS: readonly { readonly id: string; readonly label: string; readonly first: number; readonly last: number }[] = [
    { id: 'map_old_town', label: 'Old Silent Hill map', first: CONSTANTS.PaperMapIdx_OldTown, last: CONSTANTS.PaperMapIdx_OldTown },
    { id: 'map_school', label: 'School map', first: CONSTANTS.PaperMapIdx_FogSchoolBF, last: CONSTANTS.PaperMapIdx_AltSchoolRF },
    { id: 'map_central', label: 'Central Silent Hill map', first: CONSTANTS.PaperMapIdx_FogCentralTown, last: CONSTANTS.PaperMapIdx_AltCentralTown },
    { id: 'map_hospital', label: 'Hospital map', first: CONSTANTS.PaperMapIdx_FogHospitalBF, last: CONSTANTS.PaperMapIdx_AltHospital3F },
    { id: 'map_sewers', label: 'Sewer map', first: CONSTANTS.PaperMapIdx_FogSewer1F, last: CONSTANTS.PaperMapIdx_FogSewer2F },
    { id: 'map_resort', label: 'Resort area map', first: CONSTANTS.PaperMapIdx_ResortTown, last: CONSTANTS.PaperMapIdx_ResortTown },
    { id: 'map_lake_sewers', label: 'Lakeside sewer map', first: CONSTANTS.PaperMapIdx_AltSewer, last: CONSTANTS.PaperMapIdx_AltSewer },
];
