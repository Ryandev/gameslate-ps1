/*
 * Chrono Cross (SLUS-01041 / SLUS-01080) canonical locations and Room ID (8..544) mapping.
 * Kept free of `.js`-suffixed relative imports so plain `node tools/registry-specs.ts` can load it.
 */

import type { WaysIn } from '../ways-in.js';

export interface CcLocationSpec {
    readonly id: string;
    readonly name: string;
    /** Room IDs belonging to this location. */
    readonly rooms: readonly number[];
    /**
     * When set, these room IDs belong to this location only on that physical disc (rooms 458..530
     * reuse slot numbers between Disc 1's Dead Sea / NG+ endings and Disc 2's Sea of Eden /
     * Chronopolis / Forbidden Island / Terra Tower).
     */
    readonly disc?: 1 | 2;
}

const range = (start: number, endInclusive: number): number[] =>
    Array.from({ length: endInclusive - start + 1 }, (_, i) => start + i);

/** Attract-mode demo rooms (`dem_01..dem_12`) run by `field.prg` from the Title Screen. */
export const isAttractDemoRoom = (roomId: number): boolean => roomId >= 10 && roomId <= 21;

export const isWorldMapRoom = (roomId: number): boolean => roomId >= 250 && roomId <= 261;

/**
 * The places a door joins, both ways (CC-34). Every other door from one place into another, but for `CC_ONE_WAY_DOORS`, is a scene that
 * carries the player off: they can't walk there, and its name tells what comes.
 */
export const CC_JOINED_PLACES: ReadonlyArray<readonly [string, string]> = [
    ['viper-manor', 'viper-manor-sewers'],
    ['shadow-forest', 'viper-manor-sewers'],
];

/** The one door the player walks through from a place into another that has none leading back, as [from, to]. */
export const CC_ONE_WAY_DOORS: ReadonlyArray<readonly [string, string]> = [['deaths-door', 'the-dead-sea']];

export type CcWorld = 'home' | 'another';

/** The way in to a place on each world's own map, by the name the disc gives it there (NEXT-01). */
export const CC_WAYS_IN: Readonly<Record<CcWorld, WaysIn>> = {
    home: {
        'arni-village': 'Arni Village',
        'lizard-rock': 'Lizard Rock - North -',
        'opassa-beach-home': 'Opassa Beach',
        termina: 'Termina',
        guldove: 'Guldove',
        'viper-manor': 'Viper Manor',
        'fort-dragonia': 'Fort Dragonia',
        marbule: 'Marbule',
        'ss-zelbess': 'Cruise Ship - S.S. Zelbess -',
        'deaths-door': "Death's Door",
        'hermits-hideaway': "Hermit's Hideaway",
        'isle-of-the-damned': 'Isle of the Damned',
        'water-dragon-isle': 'Water Dragon Isle',
        'earth-dragon-isle': 'Earth Dragon Isle',
        'sky-dragon-isle': 'Sky Dragon Isle',
        'el-nido-triangle': 'El Nido Triangle',
        'the-dead-sea': 'Tower of Geddon',
    },
    another: {
        'arni-village': 'Arni Village',
        'cape-howl': 'Cape Howl',
        termina: 'Termina',
        guldove: 'Guldove',
        /* the fog off Pyre Shore: the step is done at sea */
        'world-map-another': 'To S.S. Invincible',
        'mount-pyre': 'Pyre Shore',
        'fort-dragonia': 'Fort Dragonia',
        'fossil-valley': 'Fossil Valley - South -',
        'viper-manor': 'Viper Manor',
        'hermits-hideaway': "Burned-out Hermit's Hideout",
        marbule: 'Marbule',
        'sky-dragon-isle': 'Sky Dragon Isle',
        'el-nido-triangle': 'El Nido Triangle',
        chronopolis: 'Time Fortress - Chronopolis -',
        'terra-tower': 'Terra Tower',
    },
};

/** All playable map-extractable locations in Chrono Cross. */
export const CC_MAP_LOCATIONS: readonly CcLocationSpec[] = [
    {
        id: 'fort-dragonia-prologue',
        name: 'Fort Dragonia (Prologue)',
        rooms: range(22, 26),
    },
    {
        id: 'arni-village',
        name: 'Arni Village',
        /* 37 and 38 are its pier, in each world */
        rooms: range(27, 49),
    },
    {
        id: 'lizard-rock',
        name: 'Lizard Rock',
        rooms: range(50, 55),
    },
    {
        id: 'cape-howl',
        name: 'Cape Howl',
        rooms: range(58, 65),
    },
    {
        id: 'fossil-valley',
        name: 'Fossil Valley',
        rooms: range(66, 70),
    },
    {
        id: 'termina',
        name: 'Termina',
        rooms: range(71, 121),
    },
    {
        id: 'shadow-forest',
        name: 'Shadow Forest',
        rooms: range(122, 132),
    },
    {
        id: 'viper-manor-sewers',
        name: 'Viper Manor Sewers',
        rooms: range(133, 140),
    },
    {
        id: 'viper-manor',
        name: 'Viper Manor & Bluffs',
        rooms: range(141, 202),
    },
    {
        id: 'guldove',
        name: 'Guldove',
        rooms: range(203, 229),
    },
    {
        id: 'hydra-marshes',
        name: 'Hydra Marshes',
        rooms: range(230, 249),
    },
    {
        id: 'world-map-home',
        name: 'World Map (Home World)',
        rooms: [250, 252, 254, 256, 258, 260],
    },
    {
        id: 'world-map-another',
        name: 'World Map (Another World)',
        rooms: [251, 253, 255, 257, 259, 261],
    },
    {
        id: 'ss-invincible',
        name: 'S.S. Invincible',
        rooms: range(262, 278),
    },
    {
        id: 'hermits-hideaway',
        name: "Hermit's Hideaway",
        rooms: range(279, 284),
    },
    {
        id: 'water-dragon-isle',
        name: 'Water Dragon Isle',
        rooms: range(285, 296),
    },
    {
        id: 'mount-pyre',
        name: 'Mount Pyre',
        rooms: range(297, 310),
    },
    {
        id: 'fort-dragonia',
        name: 'Fort Dragonia',
        rooms: [...range(311, 344), ...range(346, 370)],
    },
    {
        id: 'ss-zelbess',
        name: 'S.S. Zelbess',
        rooms: [345, ...range(375, 395)],
    },
    {
        id: 'temporal-vortex',
        name: 'Temporal Vortex',
        rooms: range(371, 374),
    },
    {
        id: 'marbule',
        name: 'Marbule',
        rooms: range(396, 409),
    },
    {
        id: 'opassa-beach-home',
        name: 'Opassa Beach (Home World)',
        rooms: [56],
    },
    {
        id: 'opassa-beach-another',
        name: 'Opassa Beach (Another World)',
        rooms: [57],
    },
    {
        id: 'earth-dragon-isle',
        name: 'Earth Dragon Isle',
        rooms: range(412, 419),
    },
    {
        id: 'isle-of-the-damned',
        name: 'Isle of the Damned',
        rooms: range(420, 428),
    },
    {
        id: 'deaths-door',
        name: "Death's Door",
        rooms: [410, ...range(429, 432)],
    },
    {
        id: 'sky-dragon-isle',
        name: 'Sky Dragon Isle',
        rooms: range(433, 442),
    },
    {
        id: 'el-nido-triangle',
        name: 'El Nido Triangle',
        rooms: range(443, 449),
    },
    {
        id: 'gaeas-navel',
        name: "Gaea's Navel",
        rooms: range(450, 457),
    },
    {
        id: 'the-dead-sea',
        name: 'The Dead Sea',
        rooms: [...range(458, 473), 538],
        disc: 1,
    },
    {
        id: 'sea-of-eden',
        name: 'Sea of Eden',
        rooms: [411, ...range(474, 476)],
        disc: 2,
    },
    {
        id: 'chronopolis',
        name: 'Chronopolis',
        rooms: range(477, 495),
        disc: 2,
    },
    {
        id: 'forbidden-island',
        name: 'Forbidden Island',
        rooms: range(496, 504),
        disc: 2,
    },
    {
        id: 'terra-tower',
        name: 'Terra Tower',
        rooms: range(505, 530),
        disc: 2,
    },
    {
        id: 'bend-of-time',
        name: 'The Bend of Time',
        rooms: [531, 532],
    },
    {
        id: 'darkness-beyond-time',
        name: 'Darkness Beyond Time',
        rooms: range(534, 537),
        disc: 2,
    },
];

export const CC_SCENE_LOCATIONS: Readonly<Record<string, string>> = {
    opening: 'Opening',
    ending: 'Ending',
    cutscene: 'Cutscene',
};

/** Registry locations map (playable areas + non-map scenes; `registry-specs.ts` adds `menus`). */
export const CC_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = {
    ...Object.fromEntries(CC_MAP_LOCATIONS.map(loc => [loc.id, loc.name])),
    ...CC_SCENE_LOCATIONS,
};

const DISC1_ROOMS = new Map<number, CcLocationSpec>();
const DISC2_ROOMS = new Map<number, CcLocationSpec>();
for (const loc of CC_MAP_LOCATIONS) {
    for (const r of loc.rooms) {
        if (loc.disc !== 2) DISC1_ROOMS.set(r, loc);
        if (loc.disc !== 1) DISC2_ROOMS.set(r, loc);
    }
}
/* Room 477 (Chronopolis entrance) and Room 411 (Sea of Eden outer barrier) exist on Disc 1 too */
const CHRONOPOLIS_SPEC = CC_MAP_LOCATIONS.find(l => l.id === 'chronopolis');
if (CHRONOPOLIS_SPEC) DISC1_ROOMS.set(477, CHRONOPOLIS_SPEC);
const SEA_OF_EDEN_SPEC = CC_MAP_LOCATIONS.find(l => l.id === 'sea-of-eden');
if (SEA_OF_EDEN_SPEC) DISC1_ROOMS.set(411, SEA_OF_EDEN_SPEC);

/**
 * Resolves `(roomId, discNumber)` to a registered Chrono Cross `locationId`, or `null` when
 * `roomId` is outside the valid room table (`8..544`) or unmapped.
 */
export function locationIdForRoom(roomId: number, discNumber: 1 | 2): string | null {
    if (roomId < 8 || roomId > 544) return null;
    if (isAttractDemoRoom(roomId)) return 'menus';
    if (roomId === 8) return 'opening';
    if (roomId === 533) return 'cutscene';
    if (roomId === 9 || (roomId >= 539 && roomId <= 544)) return 'ending';

    const table = discNumber === 2 ? DISC2_ROOMS : DISC1_ROOMS;
    const hit = table.get(roomId);
    if (hit) return hit.id;

    /* Disc-reused NG+ ending slots (`fin_*` at 488..505 on Disc 1, 459..471 on Disc 2) */
    if (
        (discNumber === 1 && roomId >= 478 && roomId <= 530) ||
        (discNumber === 2 && roomId >= 458 && roomId <= 473)
    ) {
        return 'ending';
    }
    return null;
}

export function locationNameOf(locationId: string): string {
    if (locationId === 'menus') return 'Menus';
    return CC_REGISTRY_LOCATIONS[locationId] ?? locationId;
}
