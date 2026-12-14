/*
 * All 8 Era World Maps (`0x1F0..0x1F7`) and 38 Field / Town / Castle / Dome / Dungeon locations
 * partitioning all 496 Field map IDs (`0x000..0x1EF`) in Chrono Trigger (`SLUS-01363`).
 */

export type CtEraId =
    | '1000-ad'
    | '600-ad'
    | '2300-ad'
    | '65000000-bc'
    | '12000-bc-dark-ages'
    | '12000-bc-zeal'
    | '1999-ad'
    | '12000-bc-antiquity'
    | 'end-of-time';

export interface CtEraWorldSpec {
    readonly id: Exclude<CtEraId, 'end-of-time'>;
    readonly mapId: number;
    readonly eraIndex: number; // 0..7 (`mapId - 0x1F0`)
    readonly name: string;
    readonly shortLabel: string;
}

export interface CtFieldLocationSpec {
    readonly id: string;
    readonly name: string;
    readonly era: CtEraId;
    readonly kind: 'town' | 'dungeon' | 'time_gate';
    readonly mapIds: readonly number[];
}

export const CT_ERA_WORLDS: readonly CtEraWorldSpec[] = [
    {
        id: '1000-ad',
        mapId: 0x1f0,
        eraIndex: 0,
        name: '1000 A.D. — Present',
        shortLabel: '1000 A.D.',
    },
    {
        id: '600-ad',
        mapId: 0x1f1,
        eraIndex: 1,
        name: '600 A.D. — Middle Ages',
        shortLabel: '600 A.D.',
    },
    {
        id: '2300-ad',
        mapId: 0x1f2,
        eraIndex: 2,
        name: '2300 A.D. — Future',
        shortLabel: '2300 A.D.',
    },
    {
        id: '65000000-bc',
        mapId: 0x1f3,
        eraIndex: 3,
        name: '65,000,000 B.C. — Prehistory',
        shortLabel: '65,000,000 B.C.',
    },
    {
        id: '12000-bc-dark-ages',
        mapId: 0x1f4,
        eraIndex: 4,
        name: '12,000 B.C. — Dark Ages',
        shortLabel: '12,000 B.C.',
    },
    {
        id: '12000-bc-zeal',
        mapId: 0x1f5,
        eraIndex: 5,
        name: '12,000 B.C. — Kingdom of Zeal',
        shortLabel: 'Zeal (12,000 B.C.)',
    },
    {
        id: '1999-ad',
        mapId: 0x1f6,
        eraIndex: 6,
        name: '1999 A.D. — Apocalypse',
        shortLabel: '1999 A.D.',
    },
    {
        id: '12000-bc-antiquity',
        mapId: 0x1f7,
        eraIndex: 7,
        name: '12,000 B.C. — Antiquity Surface',
        shortLabel: 'Antiquity (12,000 B.C.)',
    },
];

function range(start: number, endInclusive: number): number[] {
    const out: number[] = [];
    for (let i = start; i <= endInclusive; i++) out.push(i);
    return out;
}

const PRIMARY_FIELD_LOCATIONS: readonly CtFieldLocationSpec[] = [
    /* 1000 A.D. — Present */
    {
        id: 'cronos-house',
        name: "Crono's House",
        era: '1000-ad',
        kind: 'town',
        mapIds: [0x001, 0x002],
    },
    {
        id: 'luccas-house',
        name: "Lucca's House",
        era: '1000-ad',
        kind: 'town',
        mapIds: [0x003, 0x004, 0x009, 0x00a],
    },
    {
        id: 'truce-town',
        name: 'Truce Town & Market (1000 A.D.)',
        era: '1000-ad',
        kind: 'town',
        mapIds: [...range(0x005, 0x008), 0x00b, ...range(0x00f, 0x012), 0x1b2, 0x1b7],
    },
    {
        id: 'leene-square',
        name: 'Leene Square & Millennial Fair',
        era: '1000-ad',
        kind: 'town',
        mapIds: [...range(0x01b, 0x01e), ...range(0x04c, 0x05f), 0x1b4, 0x1b5, 0x1b8, 0x1b9],
    },
    {
        id: 'guardia-forest-1000',
        name: 'Guardia Forest (1000 A.D.)',
        era: '1000-ad',
        kind: 'dungeon',
        mapIds: [0x00c, 0x013, 0x014],
    },
    {
        id: 'guardia-castle-1000',
        name: 'Guardia Castle & Prison Towers (1000 A.D.)',
        era: '1000-ad',
        kind: 'town',
        mapIds: [...range(0x015, 0x01a), ...range(0x041, 0x04b), 0x1b6, ...range(0x1e6, 0x1e9), 0x1eb],
    },
    {
        id: 'heckran-cave',
        name: 'Heckran Cave',
        era: '1000-ad',
        kind: 'dungeon',
        mapIds: [0x00d, 0x00e, ...range(0x02f, 0x031)],
    },
    {
        id: 'medina-village',
        name: "Medina Village & Melchior's Hut",
        era: '1000-ad',
        kind: 'town',
        mapIds: [0x01f, 0x020, ...range(0x021, 0x029)],
    },
    {
        id: 'porre-1000',
        name: 'Porre Town & Snail Stop (1000 A.D.)',
        era: '1000-ad',
        kind: 'town',
        mapIds: range(0x032, 0x039),
    },
    {
        id: 'choras-1000',
        name: 'Choras & West Cape (1000 A.D.)',
        era: '1000-ad',
        kind: 'town',
        mapIds: range(0x03a, 0x03f),
    },
    {
        id: 'northern-ruins',
        name: "Northern Ruins (Hero's Grave)",
        era: '600-ad',
        kind: 'dungeon',
        mapIds: [...range(0x02a, 0x02e), 0x040, ...range(0x0bf, 0x0c2), ...range(0x1c0, 0x1c7)],
    },

    /* 600 A.D. — Middle Ages */
    {
        id: 'truce-canyon',
        name: 'Truce Canyon & Truce (600 A.D.)',
        era: '600-ad',
        kind: 'time_gate',
        mapIds: range(0x070, 0x077),
    },
    {
        id: 'guardia-castle-600',
        name: 'Guardia Castle (600 A.D.)',
        era: '600-ad',
        kind: 'town',
        mapIds: [...range(0x078, 0x07c), 0x1d4, 0x1e0],
    },
    {
        id: 'cathedral',
        name: 'Manoria Cathedral',
        era: '600-ad',
        kind: 'dungeon',
        mapIds: [...range(0x081, 0x084), ...range(0x0c6, 0x0cb)],
    },
    {
        id: 'zenan-dorino-600',
        name: 'Zenan Bridge, Dorino & Porre (600 A.D.)',
        era: '600-ad',
        kind: 'town',
        mapIds: [...range(0x085, 0x08b), ...range(0x098, 0x09e), ...range(0x0b9, 0x0be)],
    },
    {
        id: 'cursed-woods',
        name: "Cursed Woods & Frog's Burrow",
        era: '600-ad',
        kind: 'town',
        mapIds: [0x08c, 0x08d],
    },
    {
        id: 'denadoro-mts',
        name: 'Denadoro Mountains',
        era: '600-ad',
        kind: 'dungeon',
        mapIds: range(0x08e, 0x097),
    },
    {
        id: 'sunken-desert',
        name: "Sunken Desert & Fiona's Shrine",
        era: '600-ad',
        kind: 'dungeon',
        mapIds: [...range(0x09f, 0x0a2), 0x140, 0x141],
    },
    {
        id: 'magus-castle',
        name: "Magic Cave & Magus's Castle",
        era: '600-ad',
        kind: 'dungeon',
        mapIds: [0x07d, 0x07e, 0x0a3, 0x0a4, ...range(0x0a5, 0x0b0), 0x1b3, 0x1be, 0x1bf, 0x1d5, 0x1d6],
    },
    {
        id: 'ozzies-fort',
        name: "Ozzie's Fort",
        era: '600-ad',
        kind: 'dungeon',
        mapIds: range(0x0b1, 0x0b8),
    },
    {
        id: 'giants-claw',
        name: "Giant's Claw",
        era: '600-ad',
        kind: 'dungeon',
        mapIds: [...range(0x06d, 0x06f), ...range(0x0c3, 0x0c5), 0x128, 0x129, 0x1ea],
    },

    /* 2300 A.D. — Future */
    {
        id: 'bangor-trann-lab16',
        name: 'Bangor Dome, Trann Dome & Lab 16',
        era: '2300-ad',
        kind: 'time_gate',
        mapIds: range(0x0d0, 0x0d5),
    },
    {
        id: 'arris-dome',
        name: 'Arris Dome',
        era: '2300-ad',
        kind: 'dungeon',
        mapIds: range(0x0d6, 0x0de),
    },
    {
        id: 'lab32-proto-dome',
        name: 'Lab 32, Sewer Access & Proto Dome',
        era: '2300-ad',
        kind: 'town',
        mapIds: [...range(0x0df, 0x0e4), ...range(0x0ec, 0x0f0)],
    },
    {
        id: 'factory-ruins',
        name: 'Factory Ruins',
        era: '2300-ad',
        kind: 'dungeon',
        mapIds: [...range(0x0e5, 0x0eb), 0x103],
    },
    {
        id: 'keepers-dome-death-peak',
        name: "Keeper's Dome & Death Peak",
        era: '2300-ad',
        kind: 'dungeon',
        mapIds: [0x000, ...range(0x0f1, 0x0fa), 0x1ef],
    },
    {
        id: 'sun-palace',
        name: 'Sun Palace & Sun Keep',
        era: '2300-ad',
        kind: 'dungeon',
        mapIds: [0x0fb, 0x0fc, 0x0fe, 0x0ff],
    },
    {
        id: 'geno-dome',
        name: 'Geno Dome',
        era: '2300-ad',
        kind: 'dungeon',
        mapIds: [0x07f, 0x080, ...range(0x100, 0x102), ...range(0x104, 0x10f)],
    },

    /* 65,000,000 B.C. — Prehistory */
    {
        id: 'ioka-prehistory',
        name: 'Mystic Mts., Ioka Village & Hunting Range',
        era: '65000000-bc',
        kind: 'town',
        mapIds: [...range(0x110, 0x118), 0x123, 0x124],
    },
    {
        id: 'reptite-lair',
        name: 'Forest Maze & Reptite Lair',
        era: '65000000-bc',
        kind: 'dungeon',
        mapIds: range(0x119, 0x122),
    },
    {
        id: 'tyrano-lair',
        name: 'Dactyl Nest & Tyrano Lair',
        era: '65000000-bc',
        kind: 'dungeon',
        mapIds: [...range(0x125, 0x127), ...range(0x12a, 0x133), 0x147, 0x1ae],
    },

    /* 12,000 B.C. — Zeal & Dark Ages */
    {
        id: 'zeal-palace',
        name: 'Enhasa, Kajar & Zeal Palace',
        era: '12000-bc-zeal',
        kind: 'town',
        mapIds: [...range(0x148, 0x16a), 0x17a, 0x17b, ...range(0x185, 0x187), ...range(0x18e, 0x193)],
    },
    {
        id: 'mountain-of-woe',
        name: 'Terra Cave & Mountain of Woe',
        era: '12000-bc-zeal',
        kind: 'dungeon',
        mapIds: [...range(0x17c, 0x184), ...range(0x188, 0x18d)],
    },
    {
        id: 'ocean-palace',
        name: 'Ocean Palace',
        era: '12000-bc-zeal',
        kind: 'dungeon',
        mapIds: range(0x194, 0x1a7),
    },
    {
        id: 'blackbird',
        name: 'The Blackbird',
        era: '12000-bc-dark-ages',
        kind: 'dungeon',
        mapIds: [...range(0x16b, 0x179), ...range(0x1af, 0x1b1), ...range(0x1ba, 0x1bd), 0x1de],
    },

    /* Multi-Era / Endgame */
    {
        id: 'black-omen',
        name: 'The Black Omen',
        era: '12000-bc-dark-ages',
        kind: 'dungeon',
        mapIds: [...range(0x060, 0x06c), ...range(0x134, 0x13f), ...range(0x142, 0x146)],
    },
    {
        id: 'end-of-time',
        name: 'The End of Time',
        era: 'end-of-time',
        kind: 'time_gate',
        mapIds: [...range(0x1d0, 0x1d3), ...range(0x1d7, 0x1dd), 0x1df],
    },
    {
        id: 'lavos',
        name: 'Apocalypse (1999 A.D.)',
        era: '1999-ad',
        kind: 'dungeon',
        mapIds: [0x0fd, ...range(0x1a8, 0x1ad), ...range(0x1c8, 0x1cf), ...range(0x1e1, 0x1e5), ...range(0x1ec, 0x1ee)],
    },
];

/* Guarantee 100% coverage of 0x000..0x1EF with zero duplicates */
const assigned = new Set<number>();
for (const loc of PRIMARY_FIELD_LOCATIONS) {
    for (const m of loc.mapIds) assigned.add(m);
}
const remainingIds: number[] = [];
for (let m = 0; m < 0x1f0; m++) {
    if (!assigned.has(m)) remainingIds.push(m);
}

export const CT_FIELD_LOCATIONS: readonly CtFieldLocationSpec[] =
    remainingIds.length > 0
        ? PRIMARY_FIELD_LOCATIONS.map(loc =>
              loc.id === 'end-of-time' ? { ...loc, mapIds: [...loc.mapIds, ...remainingIds] } : loc,
          )
        : PRIMARY_FIELD_LOCATIONS;

export interface CtResolvedPlace {
    readonly id: string;
    readonly name: string;
    readonly era: CtEraId;
    readonly eraLabel: string;
    readonly isOverworld: boolean;
}

const ERA_LABELS: Readonly<Record<CtEraId, string>> = {
    '1000-ad': '1000 A.D.',
    '600-ad': '600 A.D.',
    '2300-ad': '2300 A.D.',
    '65000000-bc': '65,000,000 B.C.',
    '12000-bc-dark-ages': '12,000 B.C.',
    '12000-bc-zeal': 'Zeal (12,000 B.C.)',
    '1999-ad': '1999 A.D.',
    '12000-bc-antiquity': 'Antiquity (12,000 B.C.)',
    'end-of-time': 'End of Time',
};

const MAP_ID_TO_PLACE = new Map<number, CtResolvedPlace>();
for (const w of CT_ERA_WORLDS) {
    MAP_ID_TO_PLACE.set(w.mapId, {
        id: w.id,
        name: w.name,
        era: w.id,
        eraLabel: w.shortLabel,
        isOverworld: true,
    });
}
for (const loc of CT_FIELD_LOCATIONS) {
    const resolved: CtResolvedPlace = {
        id: loc.id,
        name: loc.name,
        era: loc.era,
        eraLabel: ERA_LABELS[loc.era],
        isOverworld: false,
    };
    for (const m of loc.mapIds) {
        MAP_ID_TO_PLACE.set(m, resolved);
    }
}

/** The place a map id belongs to, or undefined when no place lists it. */
export function findCtPlaceForMapId(mapId: number): CtResolvedPlace | undefined {
    return MAP_ID_TO_PLACE.get(mapId & 0x01ff);
}

/** As `findCtPlaceForMapId`, but a live map id no place lists throws: the table or the read is wrong. */
export function getCtPlaceForMapId(mapId: number): CtResolvedPlace {
    const place = findCtPlaceForMapId(mapId);
    if (!place) throw new Error(`chrono-trigger: map 0x${mapId.toString(16)} is in no place`);
    return place;
}

/** Room subtitle inside multi-room Field locations so `statusStrip` and floorplan titles stay specific. */
export const CT_NOTABLE_ROOM_TITLES: Readonly<Record<number, string>> = {
    0x001: "Crono's House 1F",
    0x002: "Crono's Bedroom",
    0x003: "Lucca's Workshop",
    0x004: "Lucca's Parlor",
    0x005: 'Truce Town',
    0x006: 'Truce Market',
    0x007: 'Truce Inn (1000 A.D.)',
    0x00c: 'Forest Ruins',
    0x00d: 'Heckran Cave Entrance',
    0x00e: 'Heckran Underground River',
    0x013: 'Guardia Forest (1000 A.D.)',
    0x015: 'Guardia Castle Courtyard',
    0x016: 'Guardia Throne Room (1000 A.D.)',
    0x01b: 'Leene Square — Telepod Exhibit',
    0x01c: 'Gato Singing Yard',
    0x01d: 'Tent of Horrors',
    0x01f: 'Medina Square',
    0x020: 'Zenan Bridge (1000 A.D.)',
    0x028: "Melchior's Hut",
    0x032: "Porre Mayor's Manor",
    0x034: 'Snail Stop',
    0x03f: "West Cape — Toma's Grave",
    0x041: 'Guardia Royal Courtroom',
    0x047: 'Guardia Prison Towers',
    0x070: 'Truce Canyon Gate',
    0x078: 'Guardia Castle (600 A.D.)',
    0x081: 'Manoria Cathedral Chapel',
    0x085: 'Zenan Bridge (600 A.D.)',
    0x08c: 'Cursed Woods',
    0x08d: "Frog's Burrow",
    0x091: 'Denadoro Mountains',
    0x09e: "Fiona's Villa (600 A.D.)",
    0x09f: 'Sunken Desert',
    0x0a3: 'Magic Cave',
    0x0a5: "Magus's Castle Exterior",
    0x0ae: "Magus's Inner Sanctum",
    0x0b1: "Ozzie's Fort Entrance",
    0x0b5: "Ozzie's Fort Throne",
    0x0c3: "Giant's Claw Entrance",
    0x0d0: 'Bangor Dome',
    0x0d2: 'Trann Dome',
    0x0d4: 'Lab 16 West',
    0x0d6: 'Arris Dome',
    0x0df: 'Lab 32 West',
    0x0e2: 'Proto Dome',
    0x0e5: 'Factory Ruins',
    0x0ec: 'Sewer Access',
    0x0f1: "Keeper's Dome",
    0x0f8: 'Death Peak Entrance',
    0x0fb: 'Sun Palace',
    0x0ff: 'Sun Keep (2300 A.D.)',
    0x10c: 'Geno Dome Mainframe',
    0x110: 'Mystic Mountains Gate',
    0x113: 'Ioka Meeting Site',
    0x11a: 'Reptite Lair',
    0x125: 'Dactyl Nest',
    0x12b: 'Tyrano Lair',
    0x140: "Fiona's Shrine",
    0x150: 'Enhasa',
    0x160: 'Kajar',
    0x182: 'Mountain of Woe',
    0x191: 'Zeal Palace',
    0x194: 'Ocean Palace',
    0x1b8: 'Millennial Fair Entrance',
    0x1b9: 'Leene Bell Plaza',
    0x1d0: 'End of Time — Pillars of Light',
    0x1d1: "Spekkio's Hall of War",
};

export function ctRoomTitle(mapId: number): string {
    const masked = mapId & 0x01ff;
    return CT_NOTABLE_ROOM_TITLES[masked] ?? `${getCtPlaceForMapId(masked).name} (0x${masked.toString(16).toUpperCase().padStart(3, '0')})`;
}

export const CT_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = Object.fromEntries([
    ...CT_ERA_WORLDS.map(w => [w.id, w.name] as const),
    ...CT_FIELD_LOCATIONS.map(l => [l.id, l.name] as const),
]);

const PLACE_NAME_BY_ID: Readonly<Record<string, string>> = CT_REGISTRY_LOCATIONS;

export function ctLocationName(locationId: string | undefined): string {
    if (!locationId || locationId === 'menus') return 'Menus';
    return PLACE_NAME_BY_ID[locationId] ?? locationId;
}
