/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import type { Condition } from '@gameslate/sdk';
import type { WaysIn } from '../ways-in.js';

const XG_TITLE_FIELD_ID = 490;

export const XG_WORLD_MAP_ID = 'ignis-world-map';
export const XG_MENUS_ID = 'menus';

export interface XgLocationSpec {
    readonly id: string;
    readonly name: string;
    readonly region: string;
    /** Inclusive `[minFieldId, maxFieldId]` spans in `Dir 4` (`0..729`, excluding `490` Title Screen). */
    readonly fieldRanges: ReadonlyArray<readonly [number, number]>;
}

function expandRanges(ranges: ReadonlyArray<readonly [number, number]>): number[] {
    const out: number[] = [];
    for (const [lo, hi] of ranges) {
        for (let id = lo; id <= hi; id++) out.push(id);
    }
    return out;
}

/*
 * Clean-room partition of all 729 playable Xenogears Field IDs (`0..729` minus `490` Title Screen)
 * derived solely from the disc's World Map entrance table (`Dir 0x24`), save-block scenario
 * chapter boundaries (`Dir 0x11 File 1`), and Field doorway transition graph (`OP 0x98/0x47/0x12`).
 */
export const XG_FIELD_LOCATIONS: readonly XgLocationSpec[] = [
    {
        id: 'lahan-village',
        name: "Lahan Village & Fei's House",
        region: 'Ignas',
        /* 684 is the village's meadow again, a copy of 1 whose one door is Fei's house's (XG-34) */
        fieldRanges: [
            [1, 14],
            [684, 684],
        ],
    },
    {
        id: 'mountain-path',
        name: 'Mountain Path',
        region: 'Ignas',
        fieldRanges: [[15, 16]],
    },
    {
        id: 'citans-house',
        name: "Citan's House & Workshop",
        region: 'Ignas',
        fieldRanges: [[17, 21]],
    },
    {
        id: 'blackmoon-forest',
        name: 'Blackmoon Forest',
        region: 'Ignas',
        fieldRanges: [[22, 34]],
    },
    {
        id: 'dazil-desert',
        name: 'Dazil, Aveh Desert & Duneman Isle',
        region: 'Ignas (Aveh)',
        fieldRanges: [[35, 63]],
    },
    {
        id: 'stalactite-cave',
        name: 'Stalactite Cave',
        region: 'Ignas (Aveh)',
        fieldRanges: [[64, 73]],
    },
    {
        id: 'pirates-lair',
        name: "Bart's Lair",
        region: 'Ignas (Aveh)',
        fieldRanges: [[74, 84]],
    },
    {
        id: 'nisan-sanctuary',
        name: 'Nisan & Road to Nisan',
        region: 'Ignas (Nisan)',
        /* 85 is a shop of the town: its door opens on the same street as 86 to 92's. 474 is the town again, with
           guards in it: its one door is the cathedral's, and what is said there is of Nisan (XG-34) */
        fieldRanges: [
            [85, 100],
            [474, 474],
        ],
    },
    {
        id: 'bledavik-aveh',
        name: 'Bledavik & Fatima Castle',
        region: 'Ignas (Aveh)',
        fieldRanges: [[101, 171]],
    },
    {
        id: 'kislev-border',
        name: 'Aveh-Kislev Border & Mountain Fleet',
        region: 'Ignas',
        fieldRanges: [[172, 193]],
    },
    {
        id: 'nortune-kislev',
        name: 'Nortune (Kislev Capital)',
        region: 'Ignas (Kislev)',
        fieldRanges: [[194, 238]],
    },
    {
        id: 'nortune-sewers',
        name: 'Nortune D-Block Sewers',
        region: 'Ignas (Kislev)',
        fieldRanges: [[239, 250]],
    },
    {
        id: 'gear-dock-goliath',
        name: 'Kislev Gear Dock & Goliath Factory',
        region: 'Ignas (Kislev)',
        fieldRanges: [[251, 271]],
    },
    {
        id: 'yggdrasil',
        name: 'Sand Cruiser Yggdrasil',
        region: 'Yggdrasil',
        fieldRanges: [[272, 311]],
    },
    {
        id: 'thames-aquvy',
        name: 'Thames (Sea Supply Ship)',
        region: 'Aquvy',
        fieldRanges: [[312, 325]],
    },
    {
        id: 'ethos-orphanage',
        name: "Orphanage & Reaper's Ship",
        region: 'Aquvy',
        fieldRanges: [[326, 338]],
    },
    {
        id: 'ethos-hq',
        name: "The 'Ethos' H.Q.",
        region: 'Aquvy',
        fieldRanges: [[339, 360]],
    },
    {
        id: 'zeboim-dig-site',
        name: "'Ethos' Dig Site & Zeboim Lighthouse",
        region: 'Aquvy',
        fieldRanges: [[361, 404]],
    },
    {
        id: 'babel-tower',
        name: 'Babel Tower',
        region: 'Shevat',
        fieldRanges: [[405, 422]],
    },
    {
        id: 'shevat',
        name: 'Sky City Shevat',
        region: 'Shevat',
        fieldRanges: [[423, 473]],
    },
    {
        id: 'ft-jasper',
        name: 'Nisan Mausoleum & Ft. Jasper',
        region: 'Ignas (Nisan)',
        fieldRanges: [
            [475, 489],
            [491, 493],
        ],
    },
    {
        id: 'sargasso-gate-caves',
        name: "Hermit's Hole, Sargasso & Gate Caves",
        region: 'Aquvy',
        fieldRanges: [[494, 506]],
    },
    {
        id: 'solaris-etrenank',
        name: 'Etrenank (Solaris Capital)',
        region: 'Solaris',
        fieldRanges: [
            [509, 515],
            [517, 554],
        ],
    },
    {
        id: 'soylent-krelian-lab',
        name: "Soylent System & Krelian's Lab",
        region: 'Solaris',
        /* 507 is where Krelian holds Elly, reached from 579; 508 and 516 have their only doors on 601, 606 and 607 */
        fieldRanges: [
            [555, 611],
            [507, 508],
            [516, 516],
        ],
    },
    {
        id: 'tauras-house-mahanon',
        name: "Taura's House & Mahanon",
        region: 'Disc 2 Sanctuary',
        /* 652 to 655 are the way through Mahanon, reached from the scenes of 612 to 626 */
        fieldRanges: [
            [612, 626],
            [652, 655],
        ],
    },
    {
        id: 'anima-dungeon-1',
        name: 'Anima Relic 1',
        region: 'Ignas',
        fieldRanges: [[627, 638]],
    },
    {
        id: 'anima-dungeon-2',
        name: 'Anima Relic 2',
        region: 'Aquvy',
        /* 639 and 640 are its last rooms and 641 its lake: their doors open on 643 and 650 */
        fieldRanges: [[639, 651]],
    },
    {
        id: 'golgoda-merkava',
        name: 'Golgoda, Point Bethlehem & Merkava',
        region: 'Merkava',
        /* 709 to 716 are Merkava's central core, first walked before the Snowfield and again on the way to 717 */
        fieldRanges: [
            [656, 683],
            [709, 716],
        ],
    },
    {
        id: 'snowfield-hideout',
        name: 'Snowfield Hideout & Mass Driver',
        region: 'Snowfield',
        fieldRanges: [[685, 701]],
    },
    {
        id: 'deus',
        name: 'Deus',
        region: 'Bethlehem',
        fieldRanges: [
            [702, 708],
            [717, 719],
        ],
    },
    {
        id: 'scenario-chambers',
        name: 'Scenario & Debug Chambers',
        region: 'Special',
        fieldRanges: [
            [0, 0],
            [720, 729],
        ],
    },
];

const FIELD_TO_LOCATION = new Map<number, XgLocationSpec>();
for (const loc of XG_FIELD_LOCATIONS) {
    for (const fid of expandRanges(loc.fieldRanges)) {
        FIELD_TO_LOCATION.set(fid, loc);
    }
}

export const XG_LOCATION_BY_ID: ReadonlyMap<string, XgLocationSpec> = new Map(
    XG_FIELD_LOCATIONS.map(l => [l.id, l] as const),
);

export function xgFieldIdsForLocation(loc: XgLocationSpec): number[] {
    return expandRanges(loc.fieldRanges);
}

/** The location a field belongs to: the title screen's is menus; a field no location lists is undefined. */
export function findXgLocationForField(fieldId: number): string | undefined {
    if (fieldId === XG_TITLE_FIELD_ID) return XG_MENUS_ID;
    return FIELD_TO_LOCATION.get(fieldId)?.id;
}

/** As `findXgLocationForField`, but a live field no location lists throws: the table or the read is wrong. */
export function getXgLocationForField(fieldId: number): string {
    const id = findXgLocationForField(fieldId);
    if (id === undefined) throw new Error(`xenogears: field ${fieldId} is in no location`);
    return id;
}

export function xgRoomId(fieldId: number): string {
    return `field_${String(fieldId).padStart(3, '0')}`;
}

export function xgLocationName(locationId: string): string {
    if (locationId === XG_WORLD_MAP_ID) return 'World of Xenogears';
    if (locationId === XG_MENUS_ID) return 'Menus';
    return XG_LOCATION_BY_ID.get(locationId)?.name ?? locationId;
}

export const XG_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = {
    [XG_WORLD_MAP_ID]: 'World of Xenogears',
    ...Object.fromEntries(XG_FIELD_LOCATIONS.map(l => [l.id, l.name])),
};

/*
 * The way in to a step's place on the World Map, where it is where the step starts (NEXT-01). Left out:
 * places reached another way (Ft. Jasper from Nisan, Mahanon in a scene), the gate caves, one place of several,
 * the Gear Dock, whose first step starts in Nortune, and Deus, with places to visit before it.
 */
export const XG_WAYS_IN: WaysIn = {
    'lahan-village': 'Lahan Village',
    'blackmoon-forest': 'Blackmoon Forest',
    'dazil-desert': 'Dazil',
    'pirates-lair': "Bart's Lair",
    'bledavik-aveh': 'Bledavik (Aveh)',
    'nisan-sanctuary': 'Nisan',
    'nortune-kislev': 'Nortune (Kislev)',
    'ethos-hq': "The 'Ethos' H.Q.",
    'ethos-orphanage': 'Orphanage',
    'zeboim-dig-site': "'Ethos' Dig Site",
    'babel-tower': 'Babel Tower',
    'anima-dungeon-1': 'Anima Relic 1',
    'anima-dungeon-2': 'Anima Relic 2',
    'snowfield-hideout': 'SnowfieldHideout',
};

/** Places the story reaches on Disc 2: their names on the World Map wait until the player has been there (XG-29). */
export const XG_DISC_2_PLACES: ReadonlySet<string> = new Set([
    'tauras-house-mahanon',
    'anima-dungeon-1',
    'anima-dungeon-2',
    'snowfield-hideout',
    'deus',
]);

/** The story's last events of Disc 1 are behind the player (XG-28). */
export const XG_ON_DISC_2: Condition = { counter: 'storyProgress', gte: 241 };
/** From Ft. Jasper's step on, the ship flies. */
export const XG_SHIP_FLIES: Condition = { counter: 'storyProgress', gte: 187 };

/**
 * Places a door of an early one leads to that the story reaches an act or more later, each from its first
 * chapter: the door is there from the start, its name isn't (XG-35).
 */
export const XG_LATE_BEYOND: Readonly<Record<string, Condition>> = {
    'ft-jasper': XG_SHIP_FLIES,
    'ethos-orphanage': { counter: 'storyProgress', gte: 152 },
};

/** Late spots on the World Map, by the disc's name, whose place has an early part too: named as their side quests are (XG-32). */
export const XG_LATE_WAYS_IN: Readonly<Record<string, Condition>> = {
    Lighthouse: XG_ON_DISC_2,
    'Duneman Isle': XG_SHIP_FLIES,
};
