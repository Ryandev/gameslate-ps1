/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
/*
 * All 27 playable Fa'Diel Lands in Legend of Mana (SLUS-01013), plus World Map and Story Scene
 * locations. Kept free of `.js` imports so `node tools/registry-specs.ts` runs directly under Node.
 */

export interface LomLandSpec {
    readonly id: string;
    readonly landId: number;
    readonly name: string;
    readonly scenePrefix: string;
    readonly entrySceneId: number;
}

export const LOM_LANDS: readonly LomLandSpec[] = [
    { id: 'home', landId: 0, name: 'Home', scenePrefix: 'MHM', entrySceneId: 16 },
    { id: 'orchard', landId: 32, name: 'Orchard', scenePrefix: 'MHM_GDN', entrySceneId: 22 },
    { id: 'domina', landId: 1, name: 'Domina', scenePrefix: 'HTW', entrySceneId: 36 },
    { id: 'luon-highway', landId: 18, name: 'Luon Highway', scenePrefix: 'WST', entrySceneId: 106 },
    { id: 'mekiv-caverns', landId: 13, name: 'Mekiv Caverns', scenePrefix: 'CV1', entrySceneId: 83 },
    { id: 'gato-grottoes', landId: 2, name: 'Gato Grottoes', scenePrefix: 'WAL', entrySceneId: 280 },
    { id: 'lake-kilma', landId: 10, name: 'Lake Kilma', scenePrefix: 'LAK', entrySceneId: 220 },
    { id: 'jungle', landId: 21, name: 'Jungle', scenePrefix: 'JGL', entrySceneId: 130 },
    { id: 'junkyard', landId: 19, name: 'Junkyard', scenePrefix: 'GRB', entrySceneId: 400 },
    { id: 'lumina', landId: 4, name: 'Lumina', scenePrefix: 'MON', entrySceneId: 60 },
    { id: 'duma-desert', landId: 17, name: 'Duma Desert', scenePrefix: 'DST', entrySceneId: 160 },
    { id: 'madora-beach', landId: 7, name: 'Madora Beach', scenePrefix: 'SEA', entrySceneId: 190 },
    { id: 'polpota-harbor', landId: 3, name: 'Polpota Harbor', scenePrefix: 'PRT', entrySceneId: 470 },
    { id: 'ss-buccaneer', landId: 27, name: 'SS Buccaneer', scenePrefix: 'SHP', entrySceneId: 520 },
    { id: 'ulkan-mines', landId: 8, name: 'Ulkan Mines', scenePrefix: 'MIN', entrySceneId: 570 },
    { id: 'underworld', landId: 16, name: 'The Underworld', scenePrefix: 'HEL', entrySceneId: 330 },
    { id: 'the-flames', landId: 23, name: 'The Flames', scenePrefix: 'DRL', entrySceneId: 740 },
    { id: 'geo', landId: 5, name: 'Geo', scenePrefix: 'MGC', entrySceneId: 620 },
    { id: 'mindas-ruins', landId: 30, name: 'Mindas Ruins', scenePrefix: 'RUI', entrySceneId: 250 },
    { id: 'norn-peaks', landId: 15, name: 'Norn Peaks', scenePrefix: 'MNT', entrySceneId: 650 },
    { id: 'bone-fortress', landId: 9, name: 'The Bone Fortress', scenePrefix: 'BON', entrySceneId: 800 },
    { id: 'white-forest', landId: 12, name: 'The White Forest', scenePrefix: 'WD1', entrySceneId: 690 },
    { id: 'tower-of-leires', landId: 11, name: 'Tower of Leires', scenePrefix: 'TWR', entrySceneId: 850 },
    { id: 'fieg-snowfields', landId: 26, name: 'Fieg Snowfields', scenePrefix: 'SNW', entrySceneId: 310 },
    { id: 'lucemia', landId: 24, name: 'Lucemia', scenePrefix: 'ESL', entrySceneId: 710 },
    { id: 'bejeweled-city', landId: 25, name: 'Bejeweled City', scenePrefix: 'JUL', entrySceneId: 770 },
    { id: 'tree-of-mana', landId: 31, name: 'Tree of Mana', scenePrefix: 'SEI', entrySceneId: 900 },
];

const LAND_ID_TO_PLACE = new Map<number, LomLandSpec>([
    ...LOM_LANDS.map((land): [number, LomLandSpec] => [land.landId, land]),
]);

const PREFIX_TO_PLACE = new Map<string, LomLandSpec>(
    LOM_LANDS.map((land): [string, LomLandSpec] => [land.scenePrefix, land]),
);

/* Orchard scenes (`MHM_GDN0`, `MHM_GDN1`, `MHM_GDN2`) share `g_current_land == 0` with Home */
const ORCHARD_SCENE_IDS = new Set<number>([22, 707, 776]);

/* World-map one-shot story scenes (`56..62`) mapped to their corresponding Fa'Diel land */
const STORY_LAND_OVERRIDES: Readonly<Record<number, string>> = {
    6: 'geo',
    33: 'lucemia',
    56: 'gato-grottoes',
    57: 'tree-of-mana',
    58: 'the-flames',
    59: 'underworld',
    60: 'duma-desert',
    61: 'home',
    62: 'home',
};

export const LOM_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = {
    ...Object.fromEntries(LOM_LANDS.map(land => [land.id, land.name])),
    'world-map': "Fa'Diel World Map",
    cutscene: 'Story Scene',
};

/**
 * A Land is entered from the World Map, but for the Orchard, which is behind the house. The disc's rooms hold
 * marks into other Lands too, often several to a room: scenes that carry the hero off, and marks no story uses (LOM-27).
 */
export const lomLandsMeet = (one: string, other: string): boolean =>
    one === other || (one === 'home' && other === 'orchard') || (one === 'orchard' && other === 'home');

export function lomLandBySceneCode(code: string): LomLandSpec | null {
    const upper = code.toUpperCase();
    if (upper.startsWith('MHM_GDN')) {
        return PREFIX_TO_PLACE.get('MHM_GDN') ?? null;
    }
    const prefix = upper.split('_')[0] ?? '';
    return PREFIX_TO_PLACE.get(prefix) ?? null;
}

export function lomResolveFieldLocation(landId: number, sceneId: number): string | null {
    if (ORCHARD_SCENE_IDS.has(sceneId)) return 'orchard';
    const override = STORY_LAND_OVERRIDES[landId];
    if (override) return override;
    return LAND_ID_TO_PLACE.get(landId)?.id ?? null;
}

export function lomLocationName(locationId: string): string {
    if (locationId === 'menus') return 'Menus';
    return LOM_REGISTRY_LOCATIONS[locationId] ?? locationId;
}
