/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
/*
 * Vagrant Story (SLUS-01040) Lea Monde areas (`sceneId` 1..30, excluding unused dev slot 18).
 * Kept free of `.js`-suffixed relative imports so plain `node tools/registry-specs.ts` can load it.
 */

export interface VsAreaSpec {
    readonly sceneId: number;
    readonly id: string;
    readonly name: string;
    /** how many rooms its map has: counted by the build from the disc's own rooms, and wanted before one is read; a disc that has another count fails the build */
    readonly rooms: number;
}

export const VS_AREAS: readonly VsAreaSpec[] = [
    { sceneId: 1, id: 'wine-cellar', name: 'Wine Cellar', rooms: 22 },
    { sceneId: 2, id: 'catacombs', name: 'Catacombs', rooms: 19 },
    { sceneId: 3, id: 'sanctum', name: 'Sanctum', rooms: 14 },
    { sceneId: 4, id: 'abandoned-mines-b1', name: 'Abandoned Mines B1', rooms: 24 },
    { sceneId: 5, id: 'abandoned-mines-b2', name: 'Abandoned Mines B2', rooms: 29 },
    { sceneId: 6, id: 'limestone-quarry', name: 'Limestone Quarry', rooms: 32 },
    { sceneId: 7, id: 'temple-of-kiltia', name: 'Temple of Kiltia', rooms: 8 },
    { sceneId: 8, id: 'great-cathedral-b1', name: 'Great Cathedral B1', rooms: 6 },
    { sceneId: 9, id: 'great-cathedral-l1', name: 'Great Cathedral L1', rooms: 9 },
    { sceneId: 10, id: 'great-cathedral-l2', name: 'Great Cathedral L2', rooms: 11 },
    { sceneId: 11, id: 'great-cathedral-l3', name: 'Great Cathedral L3', rooms: 5 },
    { sceneId: 12, id: 'great-cathedral-l4', name: 'Great Cathedral L4', rooms: 4 },
    { sceneId: 13, id: 'forgotten-pathway', name: 'Forgotten Pathway', rooms: 5 },
    { sceneId: 14, id: 'escapeway', name: 'Escapeway', rooms: 8 },
    { sceneId: 15, id: 'iron-maiden-b1', name: 'Iron Maiden B1', rooms: 23 },
    { sceneId: 16, id: 'iron-maiden-b2', name: 'Iron Maiden B2', rooms: 22 },
    { sceneId: 17, id: 'iron-maiden-b3', name: 'Iron Maiden B3', rooms: 4 },
    { sceneId: 19, id: 'undercity-west', name: 'Undercity West', rooms: 28 },
    { sceneId: 20, id: 'undercity-east', name: 'Undercity East', rooms: 13 },
    { sceneId: 21, id: 'the-keep', name: 'The Keep', rooms: 7 },
    { sceneId: 22, id: 'city-walls-west', name: 'City Walls West', rooms: 3 },
    { sceneId: 23, id: 'city-walls-south', name: 'City Walls South', rooms: 5 },
    { sceneId: 24, id: 'city-walls-east', name: 'City Walls East', rooms: 5 },
    { sceneId: 25, id: 'city-walls-north', name: 'City Walls North', rooms: 6 },
    { sceneId: 26, id: 'snowfly-forest', name: 'Snowfly Forest', rooms: 26 },
    { sceneId: 27, id: 'snowfly-forest-east', name: 'Snowfly Forest East', rooms: 3 },
    { sceneId: 28, id: 'town-center-west', name: 'Town Center West', rooms: 10 },
    { sceneId: 29, id: 'town-center-south', name: 'Town Center South', rooms: 8 },
    { sceneId: 30, id: 'town-center-east', name: 'Town Center East', rooms: 10 },
];

export const VS_SCENE_LOCATIONS: Readonly<Record<string, string>> = {
    cutscene: 'Lea Monde (Cutscene)',
    ending: 'Ending',
};

export const VS_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = {
    ...Object.fromEntries(VS_AREAS.map(a => [a.id, a.name])),
    ...VS_SCENE_LOCATIONS,
};

const AREA_BY_SCENE_ID = new Map<number, VsAreaSpec>(VS_AREAS.map(a => [a.sceneId, a]));

/** Great Cathedral Atrium & Dome boss rooms (`MAP100..102.MPD`, `znd 26..27`) omit `MENU5` `sceneId` (`0`), belonging to `Great Cathedral L4` (`12`). */
export function vsEffectiveSceneId(sceneId: number, mpdId: number | null): number {
    if (sceneId === 0 && (mpdId === 100 || mpdId === 101 || mpdId === 102)) {
        return 12;
    }
    return sceneId;
}

export function vsLocationForScene(sceneId: number, mpdId: number | null = null): string | null {
    const effective = vsEffectiveSceneId(sceneId, mpdId);
    if (effective === 0) return 'cutscene';
    return AREA_BY_SCENE_ID.get(effective)?.id ?? null;
}

export function vsLocationName(locationId: string): string {
    if (locationId === 'menus') return 'Menus';
    return VS_REGISTRY_LOCATIONS[locationId] ?? locationId;
}
