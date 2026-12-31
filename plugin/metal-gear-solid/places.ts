/*
 * The game's places, as the Map lists them. The disc has a file for each part of the base, and often two or three of one
 * part, for how it is set out at other times of the story: those are one place here, drawn from one of them.
 */
export interface MgsDrawnFrom {
    /** The disc's own file it is drawn from. */
    readonly stage: string;
    /** The other files of the same rooms. */
    readonly also?: readonly string[];
    /** What its floors are called, where the place has more than this one. */
    readonly name?: string;
    /** Only these of its floors, from the lowest: the rest are another file's. */
    readonly floors?: readonly number[];
    /** It is there only from some point of the story on, so it isn't listed before it is seen. */
    readonly isLater?: true;
}
export interface MgsPlaceOnMap {
    readonly name: string;
    readonly from: readonly MgsDrawnFrom[];
}

export const MGS_PLACES = {
    loading_dock: { name: 'Loading Dock', from: [{ stage: 's00a', also: ['s00aa'] }] },
    heliport: { name: 'Heliport', from: [{ stage: 's01a' }] },
    tank_hangar: { name: 'Tank Hangar', from: [{ stage: 's02e', also: ['s02a', 's02c'] }, { stage: 's02d', also: ['s02b'], floors: [2] }] },
    holding_cells: { name: 'Holding Cells', from: [{ stage: 's03a', also: ['s03d', 's03e'] }] },
    medical_room: { name: 'Medical Room', from: [{ stage: 's03c', also: ['s03b'] }] },
    armory: { name: 'Armory', from: [{ stage: 's04a' }] },
    armory_south: { name: 'Armory South', from: [{ stage: 's04c', also: ['s04b', 's04br'] }] },
    canyon: { name: 'Canyon', from: [{ stage: 's05a' }] },
    warhead_storage: { name: 'Nuclear Warhead Storage Building', from: [{ stage: 's08a', name: 'B2' }, { stage: 's07a', also: ['s07c'], name: 'B1' }, { stage: 's06a', name: '1F' }] },
    laboratory: { name: 'Laboratory', from: [{ stage: 's08b', also: ['s08br'] }] },
    laboratory_corridor: { name: 'Laboratory Corridor', from: [{ stage: 's08c', also: ['s08cr'] }] },
    commanders_room: { name: 'Commander’s Room', from: [{ stage: 's07b' }] },
    caves: { name: 'Caves', from: [{ stage: 's09a' }] },
    underground_passage: { name: 'Underground Passage', from: [{ stage: 's10a', also: ['s10ar'] }] },
    tower_a: { name: 'Communication Tower A', from: [{ stage: 's11a' }] },
    tower_a_roof: { name: 'Communication Tower A, roof', from: [{ stage: 's11b' }, { stage: 's11g', name: 'Later', isLater: true }] },
    tower_a_wall: { name: 'Communication Tower A, wall', from: [{ stage: 's11d' }] },
    walkway: { name: 'Walkway', from: [{ stage: 's11i' }] },
    tower_b: { name: 'Communication Tower B', from: [{ stage: 's11c' }] },
    tower_b_lift: { name: 'Communication Tower B, lift', from: [{ stage: 's11e' }] },
    tower_b_roof: { name: 'Communication Tower B, roof', from: [{ stage: 's11h' }] },
    snowfield: { name: 'Snowfield', from: [{ stage: 's12c', also: ['s12a', 's12b'] }] },
    blast_furnace: { name: 'Blast Furnace', from: [{ stage: 's13a' }] },
    cargo_lift: { name: 'Cargo Elevator', from: [{ stage: 's14e' }] },
    warehouse: { name: 'Warehouse', from: [{ stage: 's15c', also: ['s15a'] }] },
    warehouse_north: { name: 'Warehouse North', from: [{ stage: 's15b' }] },
    underground_base: { name: 'Underground Base', from: [{ stage: 's16a', name: '1' }, { stage: 's16b', name: '2' }, { stage: 's16c', name: '3' }, { stage: 's16d', name: 'Control room' }] },
    supply_route: { name: 'Supply Route', from: [{ stage: 's17a', also: ['s17ar'] }] },
    escape_route: { name: 'Escape Route', from: [{ stage: 's19a' }] },
} as const satisfies Readonly<Record<string, MgsPlaceOnMap>>;

export type MgsPlaceId = keyof typeof MGS_PLACES;
export const isMgsPlaceId = (id: string): id is MgsPlaceId => id in MGS_PLACES;
export const mgsPlaceOnMap = (id: MgsPlaceId): MgsPlaceOnMap => MGS_PLACES[id];

const ids: readonly string[] = Object.keys(MGS_PLACES);
export const MGS_PLACE_IDS: readonly MgsPlaceId[] = ids.filter(isMgsPlaceId);

const OF_STAGE: ReadonlyMap<string, MgsPlaceId> = new Map(MGS_PLACE_IDS.flatMap(id => mgsPlaceOnMap(id).from.flatMap(({ stage, also }) => [stage, ...(also ?? [])].map(file => [file, id] as const))));
/** The place a file of the disc is of; undefined for a scene, the title and the training rooms. */
export const mgsPlaceOf = (stage: string): MgsPlaceId | undefined => OF_STAGE.get(stage);
/** Every file that is a part of the base. */
export const MGS_STAGES: readonly string[] = [...OF_STAGE.keys()];

/** A place's file as the Map's number for the room he is in; the game's own places are too many to number by hand. */
export const mgsRoomOf = (stage: string): number => MGS_STAGES.indexOf(stage);
export const mgsSeenFlag = (stage: string): string => `seen_${stage}`;

/** The title, the training rooms, and everything else that is no part of the base. */
export const MGS_MENUS_ID = 'menus';
/** A part of the base without a map: the drive and the fight at the end. */
export const MGS_ELSEWHERE_ID = 'elsewhere';
/** What the Map's list calls them all. */
export const MGS_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = { ...Object.fromEntries(MGS_PLACE_IDS.map(id => [id, MGS_PLACES[id].name])), [MGS_ELSEWHERE_ID]: 'Shadow Moses' };
/** The base's files are an s and a number; films of it between two parts are a d and one. */
export const mgsIsOfBase = (stage: string): boolean => /^[sd]\d\d/.test(stage);

/*
 * The stairs of a tower. The game has room for heights up to 32 m, so it cuts the shaft into three parts that overlap,
 * and moves him from one to the next. Here the shaft is one, counted from the first part.
 */
export const MGS_TOWER = { flightMm: 4000, flights: 16, partFlights: 8, lowMm: -32_250, partMm: 32_000 } as const;
/** The files that are such a shaft. */
export const MGS_TOWER_STAGES: readonly string[] = ['s11a', 's11c'];

/** A tower's flights as the Map lists them: the landings with a way out by themselves, and the stairs between them. */
export interface MgsTowerPart {
    readonly name: string;
    /** From this flight, counted from 0 at the foot of the shaft, up to the next part's. */
    readonly first: number;
}
const TOWER_PARTS: readonly MgsTowerPart[] = [
    { name: 'Foot of the tower', first: 0 },
    { name: 'Lower stairs', first: 2 },
    { name: 'Way out halfway', first: 12 },
    { name: 'Upper stairs', first: 13 },
    { name: 'Top', first: 29 },
];
/** The second tower stands on higher ground: its foot is some flights up the shaft. */
const FOOT: Readonly<Record<string, number>> = { s11a: 2, s11c: 5 };
export const mgsTowerParts = (stage: string): readonly MgsTowerPart[] => TOWER_PARTS.map((part, i) => (i === 1 ? { ...part, first: FOOT[stage] ?? part.first } : part));

/** The counter for the flight he is on; 0 where there is none. Each tower counts in its own hundred. */
export const MGS_FLIGHT = 'flight';
export const mgsFlightNumber = (stage: string, flight: number): number => 100 * (MGS_TOWER_STAGES.indexOf(stage) + 1) + flight;
/** The flight of a tower at a height, in metres from the foot of its shaft. */
export const mgsFlightAt = (metres: number): number => Math.max(0, Math.floor((metres * 1000 - MGS_TOWER.lowMm) / MGS_TOWER.flightMm));
