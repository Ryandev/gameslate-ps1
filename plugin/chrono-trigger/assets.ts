import {
    isCoreInput,
    type AssetList,
    type AssetOutput,
    type InputFile,
} from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { CT_DISC_FILES, CT_US_BUILD } from './addresses.js';
import { CHECKLISTS_ASSET_ID, ctChecklistsFile } from './checklists.js';
import { extractCtIcons } from './icons.js';
import { buildCtFieldLocationMap, buildCtOverworldMap } from './map.js';
import { CT_ERA_WORLDS, CT_FIELD_LOCATIONS } from './places.js';
import {
    parseCtDiscMetadata,
    parseCtFieldRoomGrid,
    parseCtOverworldGrid,
    type CtDiscMetadata,
} from './terrain.js';

const CT_SERIAL_RE = /^S[LC][UP][SM]-01363\./i;
const ICONS_ASSET_ID = 'icons';
const CHAPTER_LABELS_ASSET_ID = 'chapters';

interface CachedCtDisc {
    readonly file: InputFile;
    readonly disc: PsxDisc;
    readonly submapLba: number;
    readonly meta: CtDiscMetadata;
}

export function ctExtractor(): AssetExtractor {
    let cached: CachedCtDisc | null = null;

    const loadDisc = (inputs: readonly InputFile[]): CachedCtDisc | null => {
        for (const file of inputs) {
            if (isCoreInput(file.name)) continue;
            if (cached?.file === file) return cached;
            const disc = openPsxDisc(file);
            if (disc && disc.buildId === CT_US_BUILD) {
                const submap = disc.findFile(CT_DISC_FILES.SUBMAP_DAT);
                if (!submap) {
                    throw new Error(`Missing ${CT_DISC_FILES.SUBMAP_DAT} on Chrono Trigger disc`);
                }
                cached = {
                    file,
                    disc,
                    submapLba: submap.lba,
                    meta: parseCtDiscMetadata(disc),
                };
                return cached;
            }
        }
        return null;
    };

    return {
        listAssets(inputs): AssetList {
            const nonCore = inputs.filter(f => !isCoreInput(f.name));
            const matching = nonCore.find(f => openPsxDisc(f)?.buildId === CT_US_BUILD);
            if (matching) {
                return {
                    assets: [
                        { id: ICONS_ASSET_ID, label: 'Character portraits & equipment/tech icons' },
                        { id: CHAPTER_LABELS_ASSET_ID, label: 'Official Chrono Trigger chapter titles' },
                        { id: CHECKLISTS_ASSET_ID, label: 'Techs and treasure chests still to find' },
                        ...CT_ERA_WORLDS.map(w => ({ id: w.id, label: `${w.name} world map` })),
                        ...CT_FIELD_LOCATIONS.map(l => ({ id: l.id, label: `${l.name} floorplans` })),
                    ],
                    notes: [],
                };
            }
            const other = nonCore
                .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
                .find(f => f.id && CT_SERIAL_RE.test(f.id));
            return {
                assets: [],
                notes: [
                    other
                        ? `${other.name} is Chrono Trigger ${other.id}; assets are built from the US disc (${CT_US_BUILD}).`
                        : 'No Chrono Trigger US disc image found: choose your SLUS-01363 .bin or .iso dump.',
                ],
            };
        },

        buildAsset(id, inputs): AssetOutput[] {
            const parsed = loadDisc(inputs);
            if (!parsed) {
                throw new Error('no Chrono Trigger US disc image in the chosen files');
            }
            if (id === ICONS_ASSET_ID) {
                return extractCtIcons(parsed.disc);
            }
            if (id === CHAPTER_LABELS_ASSET_ID) {
                return [
                    {
                        kind: 'labels',
                        id: CHAPTER_LABELS_ASSET_ID,
                        missions: { ...parsed.meta.chapterLabels },
                    },
                ];
            }
            if (id === CHECKLISTS_ASSET_ID) {
                const lists = ctChecklistsFile(parsed.meta);
                return [{ kind: 'notes', id: CHECKLISTS_ASSET_ID, json: JSON.stringify(lists) }];
            }
            const eraWorld = CT_ERA_WORLDS.find(w => w.id === id);
            if (eraWorld) {
                const grid = parseCtOverworldGrid(parsed.disc, eraWorld.eraIndex, parsed.meta);
                const { drawings, location } = buildCtOverworldMap(grid);
                return [
                    ...drawings.map(
                        (d): AssetOutput => ({ kind: 'floorplan', id: d.id, drawing: d.drawing }),
                    ),
                    { kind: 'location', id: eraWorld.id, location },
                ];
            }
            const fieldLoc = CT_FIELD_LOCATIONS.find(l => l.id === id);
            if (!fieldLoc) {
                throw new Error(`unknown Chrono Trigger location "${id}"`);
            }
            const rooms = fieldLoc.mapIds.map(m =>
                parseCtFieldRoomGrid(parsed.disc, parsed.submapLba, m, parsed.meta),
            );
            const { drawings, location } = buildCtFieldLocationMap(
                { id: fieldLoc.id, name: fieldLoc.name },
                rooms,
            );
            return [
                ...drawings.map(
                    (d): AssetOutput => ({ kind: 'floorplan', id: d.id, drawing: d.drawing }),
                ),
                { kind: 'location', id: fieldLoc.id, location },
            ];
        },
    };
}
