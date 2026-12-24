import {
    isCoreInput,
    type AssetList,
    type AssetOutput,
    type InputFile,
    type MapLandmark,
} from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { FFT_US_BUILD } from './addresses.js';
import {
    FFT_CHECKLISTS_ASSET_ID,
    FFT_LAND_COUNT,
    FFT_LAND_NAMES_SECTION,
    FFT_TREASURE_JOB_COUNT,
    FFT_TREASURE_NAMES_SECTION,
    fftChecklistsFile,
} from './checklists.js';
import { fftHiddenItemPins, readFftHiddenItems, readFftItemNames } from './hidden-items.js';
import { extractFftIcons } from './icons.js';
import { buildFftBattleLocationMap, buildFftIvaliceWorldMap } from './map.js';
import {
    FFT_INTERLUDE_LOCATION_ID,
    FFT_INTERLUDE_MAP_IDS,
    FFT_WORLD_MAP_LOCATION_ID,
    FFT_WORLD_NODES,
} from './places.js';
import { FFT_PORTRAITS_ASSET_ID, fftPortraitOutputs } from './portraits.js';
import {
    parseFftIvaliceWorldGraph,
    parseFftTacticalGrid,
    readFftBattleMapTitles,
    readFftTextSection,
    type FftIvaliceWorldGraph,
} from './terrain.js';

const FFT_SERIAL_RE = /^S[LC][UP][SM]-(?:94221|00770)\./i;
const ICONS_ASSET_ID = 'icons';

interface CachedFftDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly mapTitles: ReadonlyMap<number, string>;
    readonly worldGraph: FftIvaliceWorldGraph;
    readonly hiddenItemPins: ReadonlyMap<number, readonly MapLandmark[]>;
}

function readHiddenItemPins(disc: PsxDisc): ReadonlyMap<number, readonly MapLandmark[]> {
    const names = readFftItemNames(disc);
    return new Map(
        [...readFftHiddenItems(disc)].map(([mapId, items]) => [
            mapId,
            fftHiddenItemPins(mapId, items, names),
        ]),
    );
}

/** The names the lists are drawn with, in the save's own bit order. */
export function readFftChecklistNames(disc: PsxDisc) {
    return {
        treasures: readFftTextSection(disc, FFT_TREASURE_NAMES_SECTION, FFT_TREASURE_JOB_COUNT),
        lands: readFftTextSection(disc, FFT_LAND_NAMES_SECTION, FFT_LAND_COUNT),
    };
}

export function fftExtractor(): AssetExtractor {
    let cached: CachedFftDisc | null = null;

    const loadDisc = (inputs: readonly InputFile[]): CachedFftDisc | null => {
        for (const file of inputs) {
            if (isCoreInput(file.name)) continue;
            if (cached?.file === file) return cached;
            const disc = openPsxDisc(file);
            if (disc && disc.buildId === FFT_US_BUILD) {
                cached = {
                    file,
                    disc,
                    mapTitles: readFftBattleMapTitles(disc),
                    worldGraph: parseFftIvaliceWorldGraph(disc),
                    hiddenItemPins: readHiddenItemPins(disc),
                };
                return cached;
            }
        }
        return null;
    };

    return {
        listAssets(inputs): AssetList {
            const nonCore = inputs.filter(f => !isCoreInput(f.name));
            const matching = nonCore.find(f => openPsxDisc(f)?.buildId === FFT_US_BUILD);
            if (matching) {
                return {
                    assets: [
                        { id: ICONS_ASSET_ID, label: 'Zodiac Stone, Scripture, and Legendary Arm icons' },
                        { id: FFT_PORTRAITS_ASSET_ID, label: 'Character portraits' },
                        { id: FFT_CHECKLISTS_ASSET_ID, label: 'Treasures and Unexplored Lands still to find' },
                        { id: FFT_WORLD_MAP_LOCATION_ID, label: 'Ivalice World Map (43 locations & 48 routes)' },
                        ...FFT_WORLD_NODES.map(n => ({ id: n.id, label: `${n.name} tactical battlefields` })),
                        { id: FFT_INTERLUDE_LOCATION_ID, label: 'Ivalice Interiors & Tutorial tactical grids' },
                    ],
                    notes: [],
                };
            }
            const other = nonCore
                .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
                .find(f => f.id && FFT_SERIAL_RE.test(f.id));
            return {
                assets: [],
                notes: [
                    other
                        ? `${other.name} is Final Fantasy Tactics ${other.id}; assets are built from the US disc (${FFT_US_BUILD}).`
                        : 'No Final Fantasy Tactics US disc image found: choose your SCUS-94221 .bin or .iso dump.',
                ],
            };
        },

        buildAsset(id, inputs): AssetOutput[] {
            const parsed = loadDisc(inputs);
            if (!parsed) {
                throw new Error('no Final Fantasy Tactics US disc image in the chosen files');
            }
            if (id === ICONS_ASSET_ID) {
                return extractFftIcons(parsed.disc);
            }
            if (id === FFT_PORTRAITS_ASSET_ID) {
                return fftPortraitOutputs(parsed.disc);
            }
            if (id === FFT_CHECKLISTS_ASSET_ID) {
                const lists = fftChecklistsFile(readFftChecklistNames(parsed.disc));
                return [{ kind: 'notes', id, json: JSON.stringify(lists) }];
            }
            if (id === FFT_WORLD_MAP_LOCATION_ID) {
                const { drawings, location } = buildFftIvaliceWorldMap(parsed.worldGraph);
                return [
                    ...drawings.map(
                        (d): AssetOutput => ({ kind: 'floorplan', id: d.id, drawing: d.drawing }),
                    ),
                    { kind: 'location', id, location },
                ];
            }
            if (id === FFT_INTERLUDE_LOCATION_ID) {
                const grids = FFT_INTERLUDE_MAP_IDS.map(m =>
                    parseFftTacticalGrid(parsed.disc, m, parsed.mapTitles),
                );
                const { drawings, location } = buildFftBattleLocationMap(
                    { id, name: 'Ivalice Interiors & Tutorials' },
                    grids,
                    parsed.hiddenItemPins,
                );
                return [
                    ...drawings.map(
                        (d): AssetOutput => ({ kind: 'floorplan', id: d.id, drawing: d.drawing }),
                    ),
                    { kind: 'location', id, location },
                ];
            }
            const node = FFT_WORLD_NODES.find(n => n.id === id);
            if (!node) throw new Error(`unknown Final Fantasy Tactics location "${id}"`);
            const grids = node.mapIds.map(m =>
                parseFftTacticalGrid(parsed.disc, m, parsed.mapTitles),
            );
            const { drawings, location } = buildFftBattleLocationMap(
                { id: node.id, name: node.name },
                grids,
                parsed.hiddenItemPins,
            );
            return [
                ...drawings.map(
                    (d): AssetOutput => ({ kind: 'floorplan', id: d.id, drawing: d.drawing }),
                ),
                { kind: 'location', id: node.id, location },
            ];
        },
    };
}
