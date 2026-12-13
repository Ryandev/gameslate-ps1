/*
 * All 43 Ivalice World Map locations (`0..42`), the `ivalice-world-map` overview location,
 * `ivalice-interlude` for generic interior event maps, and deterministic `MAP001..MAP119` ->
 * Ivalice location assignment for Final Fantasy Tactics (`SCUS-94221`).
 */

export const FFT_WORLD_MAP_LOCATION_ID = 'ivalice-world-map';
export const FFT_INTERLUDE_LOCATION_ID = 'ivalice-interlude';

export interface FftWorldNodeSpec {
    readonly nodeId: number;
    readonly id: string;
    readonly name: string;
    readonly kind: 'castle' | 'town' | 'story' | 'dungeon' | 'wilderness';
    /** Exact retail `WLDCORE.BIN` (`0x2ddfc`) world coordinates in `[-256..256, -192..192]`. */
    readonly worldX: number;
    readonly worldY: number;
    /** `MAP###` (`1..119`) battlefields belonging to this location. */
    readonly mapIds: readonly number[];
}

export const FFT_WORLD_NODES: readonly FftWorldNodeSpec[] = [
    {
        nodeId: 0,
        id: 'lesalia-imperial-capital',
        name: 'Lesalia Imperial Capital',
        kind: 'castle',
        worldX: 0,
        worldY: 0,
        mapIds: [2, 4, 97, 98, 99, 100],
    },
    {
        nodeId: 1,
        id: 'riovanes-castle',
        name: 'Riovanes Castle',
        kind: 'castle',
        worldX: 0,
        worldY: 0,
        mapIds: [5, 6, 7, 8],
    },
    {
        nodeId: 2,
        id: 'igros-castle',
        name: 'Igros Castle',
        kind: 'castle',
        worldX: 0,
        worldY: 0,
        mapIds: [1, 9, 10, 11, 92],
    },
    {
        nodeId: 3,
        id: 'lionel-castle',
        name: 'Lionel Castle',
        kind: 'castle',
        worldX: 0,
        worldY: 0,
        mapIds: [12, 13, 14],
    },
    {
        nodeId: 4,
        id: 'limberry-castle',
        name: 'Limberry Castle',
        kind: 'castle',
        worldX: 0,
        worldY: 0,
        mapIds: [15, 16, 17, 18, 19],
    },
    {
        nodeId: 5,
        id: 'zeltennia-castle',
        name: 'Zeltennia Castle',
        kind: 'castle',
        worldX: 0,
        worldY: 0,
        mapIds: [20, 21, 45],
    },
    {
        nodeId: 6,
        id: 'magic-city-gariland',
        name: 'Magic City Gariland',
        kind: 'town',
        worldX: 0,
        worldY: 0,
        mapIds: [22, 23, 24, 104],
    },
    {
        nodeId: 7,
        id: 'yardow-fort-city',
        name: 'Yardow Fort City',
        kind: 'town',
        worldX: 0,
        worldY: 0,
        mapIds: [25, 26],
    },
    {
        nodeId: 8,
        id: 'goland-coal-city',
        name: 'Goland Coal City',
        kind: 'town',
        worldX: 0,
        worldY: 0,
        mapIds: [27, 28, 29, 30, 39],
    },
    {
        nodeId: 9,
        id: 'dorter-trade-city',
        name: 'Dorter Trade City',
        kind: 'town',
        worldX: 0,
        worldY: 0,
        mapIds: [31, 32, 33, 34],
    },
    {
        nodeId: 10,
        id: 'zaland-fort-city',
        name: 'Zaland Fort City',
        kind: 'town',
        worldX: 0,
        worldY: 0,
        mapIds: [35, 36, 37],
    },
    {
        nodeId: 11,
        id: 'goug-machine-city',
        name: 'Goug Machine City',
        kind: 'town',
        worldX: 0,
        worldY: 0,
        mapIds: [38, 40, 41],
    },
    {
        nodeId: 12,
        id: 'warjilis-trade-city',
        name: 'Warjilis Trade City',
        kind: 'town',
        worldX: 0,
        worldY: 0,
        mapIds: [42, 43],
    },
    {
        nodeId: 13,
        id: 'bervenia-free-city',
        name: 'Bervenia Free City',
        kind: 'town',
        worldX: 0,
        worldY: 0,
        mapIds: [44, 46],
    },
    {
        nodeId: 14,
        id: 'zarghidas-trade-city',
        name: 'Zarghidas Trade City',
        kind: 'town',
        worldX: 0,
        worldY: 0,
        mapIds: [47, 48],
    },
    {
        nodeId: 15,
        id: 'fort-zeakden',
        name: 'Fort Zeakden',
        kind: 'story',
        worldX: 0,
        worldY: 0,
        mapIds: [49, 115],
    },
    {
        nodeId: 16,
        id: 'murond-holy-place',
        name: 'Murond Holy Place',
        kind: 'story',
        worldX: 0,
        worldY: 0,
        mapIds: [3, 50, 51, 52],
    },
    {
        nodeId: 17,
        id: 'thieves-fort',
        name: 'Thieves Fort',
        kind: 'story',
        worldX: 0,
        worldY: 0,
        mapIds: [91],
    },
    {
        nodeId: 18,
        id: 'orbonne-monastery',
        name: 'Orbonne Monastery',
        kind: 'story',
        worldX: 0,
        worldY: 0,
        mapIds: [56, 57, 58, 59, 60, 61, 62],
    },
    {
        nodeId: 19,
        id: 'golgorand-execution-site',
        name: 'Golgorand Execution Site',
        kind: 'story',
        worldX: 0,
        worldY: 0,
        mapIds: [63],
    },
    {
        nodeId: 20,
        id: 'murond-death-city',
        name: 'Murond Death City',
        kind: 'story',
        worldX: 0,
        worldY: 0,
        mapIds: [53, 54, 55, 69],
    },
    {
        nodeId: 21,
        id: 'bethla-garrison',
        name: 'Bethla Garrison',
        kind: 'story',
        worldX: 0,
        worldY: 0,
        mapIds: [64, 65, 66, 67, 68],
    },
    {
        nodeId: 22,
        id: 'deep-dungeon',
        name: 'Deep Dungeon',
        kind: 'dungeon',
        worldX: 0,
        worldY: 0,
        mapIds: [105, 106, 107, 108, 109, 110, 111, 112, 113, 114],
    },
    {
        nodeId: 23,
        id: 'nelveska-temple',
        name: 'Nelveska Temple',
        kind: 'dungeon',
        worldX: 0,
        worldY: 0,
        mapIds: [70],
    },
    {
        nodeId: 24,
        id: 'mandalia-plains',
        name: 'Mandalia Plains',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [85],
    },
    {
        nodeId: 25,
        id: 'fovoham-plains',
        name: 'Fovoham Plains',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [72, 73, 103],
    },
    {
        nodeId: 26,
        id: 'sweegy-woods',
        name: 'Sweegy Woods',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [74],
    },
    {
        nodeId: 27,
        id: 'bervenia-volcano',
        name: 'Bervenia Volcano',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [75],
    },
    {
        nodeId: 28,
        id: 'zeklaus-desert',
        name: 'Zeklaus Desert',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [76],
    },
    {
        nodeId: 29,
        id: 'lenalia-plateau',
        name: 'Lenalia Plateau',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [77],
    },
    {
        nodeId: 30,
        id: 'zigolis-swamp',
        name: 'Zigolis Swamp',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [78],
    },
    {
        nodeId: 31,
        id: 'yuguo-woods',
        name: 'Yuguo Woods',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [79],
    },
    {
        nodeId: 32,
        id: 'araguay-woods',
        name: 'Araguay Woods',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [80],
    },
    {
        nodeId: 33,
        id: 'grog-hill',
        name: 'Grog Hill',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [81],
    },
    {
        nodeId: 34,
        id: 'bed-desert',
        name: 'Bed Desert',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [82],
    },
    {
        nodeId: 35,
        id: 'zirekile-falls',
        name: 'Zirekile Falls',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [83],
    },
    {
        nodeId: 36,
        id: 'dolbodar-swamp',
        name: 'Dolbodar Swamp',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [71],
    },
    {
        nodeId: 37,
        id: 'bariaus-hill',
        name: 'Bariaus Hill',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [84],
    },
    {
        nodeId: 38,
        id: 'doguola-pass',
        name: 'Doguola Pass',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [86],
    },
    {
        nodeId: 39,
        id: 'bariaus-valley',
        name: 'Bariaus Valley',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [87],
    },
    {
        nodeId: 40,
        id: 'finath-river',
        name: 'Finath River',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [88],
    },
    {
        nodeId: 41,
        id: 'poeskas-lake',
        name: 'Poeskas Lake',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [89],
    },
    {
        nodeId: 42,
        id: 'germinas-peak',
        name: 'Germinas Peak',
        kind: 'wilderness',
        worldX: 0,
        worldY: 0,
        mapIds: [90],
    },
];

/* Generic interior/tutorial maps (`93..96`, `101..102`, `116..119`) */
export const FFT_INTERLUDE_MAP_IDS: readonly number[] = [93, 94, 95, 96, 101, 102, 116, 117, 118, 119];

const NODE_BY_ID = new Map<number, FftWorldNodeSpec>();
const NAME_BY_LOC_ID = new Map<string, string>([
    [FFT_WORLD_MAP_LOCATION_ID, 'Ivalice World Map'],
    [FFT_INTERLUDE_LOCATION_ID, 'Ivalice Interiors & Tutorials'],
]);
const LOC_BY_MAP_ID = new Map<number, string>();

for (const node of FFT_WORLD_NODES) {
    NODE_BY_ID.set(node.nodeId, node);
    NAME_BY_LOC_ID.set(node.id, node.name);
    for (const m of node.mapIds) {
        LOC_BY_MAP_ID.set(m, node.id);
    }
}
for (const m of FFT_INTERLUDE_MAP_IDS) {
    LOC_BY_MAP_ID.set(m, FFT_INTERLUDE_LOCATION_ID);
}

export const FFT_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = Object.fromEntries(
    NAME_BY_LOC_ID.entries(),
);

export function fftNodeForWorldId(nodeId: number): FftWorldNodeSpec | null {
    return NODE_BY_ID.get(nodeId) ?? null;
}

export function fftLocationForBattleMap(mapId: number, fallbackWorldNodeId: number): string {
    const direct = LOC_BY_MAP_ID.get(mapId);
    if (direct) return direct;
    return NODE_BY_ID.get(fallbackWorldNodeId)?.id ?? FFT_INTERLUDE_LOCATION_ID;
}

export function fftLocationName(locationId: string): string {
    if (locationId === 'menus') return 'Menus';
    return NAME_BY_LOC_ID.get(locationId) ?? locationId;
}
