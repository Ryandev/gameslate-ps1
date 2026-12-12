/*! Derived from ser-pounce/rood-reverse (CC0-1.0) */
/*
 * Vagrant Story (SLUS-01040) Lea Monde areas (`sceneId` 1..30, excluding unused dev slot 18).
 * Kept free of `.js`-suffixed relative imports so plain `node tools/registry-specs.ts` can load it.
 */

export interface VsAreaSpec {
    readonly sceneId: number;
    readonly id: string;
    readonly name: string;
}

export const VS_AREAS: readonly VsAreaSpec[] = [
    { sceneId: 1, id: 'wine-cellar', name: 'Wine Cellar' },
    { sceneId: 2, id: 'catacombs', name: 'Catacombs' },
    { sceneId: 3, id: 'sanctum', name: 'Sanctum' },
    { sceneId: 4, id: 'abandoned-mines-b1', name: 'Abandoned Mines B1' },
    { sceneId: 5, id: 'abandoned-mines-b2', name: 'Abandoned Mines B2' },
    { sceneId: 6, id: 'limestone-quarry', name: 'Limestone Quarry' },
    { sceneId: 7, id: 'temple-of-kiltia', name: 'Temple of Kiltia' },
    { sceneId: 8, id: 'great-cathedral-b1', name: 'Great Cathedral B1' },
    { sceneId: 9, id: 'great-cathedral-l1', name: 'Great Cathedral L1' },
    { sceneId: 10, id: 'great-cathedral-l2', name: 'Great Cathedral L2' },
    { sceneId: 11, id: 'great-cathedral-l3', name: 'Great Cathedral L3' },
    { sceneId: 12, id: 'great-cathedral-l4', name: 'Great Cathedral L4' },
    { sceneId: 13, id: 'forgotten-pathway', name: 'Forgotten Pathway' },
    { sceneId: 14, id: 'escapeway', name: 'Escapeway' },
    { sceneId: 15, id: 'iron-maiden-b1', name: 'Iron Maiden B1' },
    { sceneId: 16, id: 'iron-maiden-b2', name: 'Iron Maiden B2' },
    { sceneId: 17, id: 'iron-maiden-b3', name: 'Iron Maiden B3' },
    { sceneId: 19, id: 'undercity-west', name: 'Undercity West' },
    { sceneId: 20, id: 'undercity-east', name: 'Undercity East' },
    { sceneId: 21, id: 'the-keep', name: 'The Keep' },
    { sceneId: 22, id: 'city-walls-west', name: 'City Walls West' },
    { sceneId: 23, id: 'city-walls-south', name: 'City Walls South' },
    { sceneId: 24, id: 'city-walls-east', name: 'City Walls East' },
    { sceneId: 25, id: 'city-walls-north', name: 'City Walls North' },
    { sceneId: 26, id: 'snowfly-forest', name: 'Snowfly Forest' },
    { sceneId: 27, id: 'snowfly-forest-east', name: 'Snowfly Forest East' },
    { sceneId: 28, id: 'town-center-west', name: 'Town Center West' },
    { sceneId: 29, id: 'town-center-south', name: 'Town Center South' },
    { sceneId: 30, id: 'town-center-east', name: 'Town Center East' },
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
