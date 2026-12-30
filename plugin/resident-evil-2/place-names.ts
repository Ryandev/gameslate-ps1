/*
 * The names of the game's areas and of their floors, on their own: `tools/registry-specs.ts` reads them in plain Node, which can't load
 * what `places.ts` imports.
 */

export interface Re2PageName {
    readonly floor: number;
    readonly name: string;
}
interface Place {
    readonly name: string;
    /** From the lowest up. */
    readonly pages: readonly Re2PageName[];
}

export const RE2_PLACES = {
    city: { name: 'City Area', pages: [{ floor: 0, name: 'Front streets' }, { floor: 1, name: 'Back streets' }] },
    'police-station': { name: 'Police Station', pages: [{ floor: 5, name: 'B1' }, { floor: 2, name: '1F' }, { floor: 3, name: '2F' }, { floor: 4, name: '3F' }] },
    'sewage-disposal': { name: 'Sewage Disposal', pages: [{ floor: 6, name: 'Sewage Disposal' }] },
    sewer: { name: 'Sewer', pages: [{ floor: 8, name: 'B2' }, { floor: 7, name: 'B1' }] },
    factory: { name: 'Vacant Factory', pages: [{ floor: 9, name: 'B1' }, { floor: 11, name: '1F' }, { floor: 10, name: '1F, lift up' }, { floor: 12, name: 'Lift' }] },
    laboratory: { name: 'Laboratory', pages: [{ floor: 17, name: 'B5' }, { floor: 16, name: 'B4' }, { floor: 15, name: 'B3' }, { floor: 14, name: 'B2' }, { floor: 13, name: 'B1' }] },
    transport: { name: 'Transport', pages: [{ floor: 18, name: 'Transport' }, { floor: 19, name: 'Train' }] },
} as const satisfies Readonly<Record<string, Place>>;

/** What the title and the menus are filed under. */
export const RE2_REGISTRY_LOCATIONS: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(RE2_PLACES).map(([id, { name }]) => [id, name]));
